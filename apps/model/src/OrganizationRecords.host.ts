/**
 * Freeze the model views into the departure's D1 work list. A view has applied its history when it
 * reports completion. A projection would only have accepted that history into its input log.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { AccessRecords } from "@inventory/access-domain/People/AccessRecords.view"
import { CatalogRecords } from "@inventory/catalog-domain/Import/CatalogRecords.view"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { OrganizationRecordsShape } from "@inventory/kernel/OrganizationRecords"
import { OrganizationRecordKey, unknownOwner } from "@inventory/kernel/OrganizationRecords"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { KnowledgeRecords } from "@inventory/knowledge-domain/WorkItem/KnowledgeRecords.view"
import { UsageRecords } from "@inventory/usage-domain/Allowance/UsageRecords.view"

import type { HostedModelsShape } from "./Models.host.ts"

type Directory = Pick<
  Context.Service.Shape<typeof AccessRecords | typeof CatalogRecords | typeof KnowledgeRecords | typeof UsageRecords>,
  "history" | "list" | "get"
>

/**
 * The four private views. The username registry has no organization-owned instances.
 *
 * @category getters
 */
export const directoriesOf = (models: HostedModelsShape): ReadonlyArray<Directory> => [
  Context.get(models.access, AccessRecords),
  Context.get(models.catalog, CatalogRecords),
  Context.get(models.knowledge, KnowledgeRecords),
  Context.get(models.usage, UsageRecords)
]

/**
 * Run after writer exclusion. A retry copies surviving addresses again. D1 ignores an exact replay.
 * None means history is incomplete. Otherwise the number counts unresolved addresses across all
 * organizations. No malformed address may be used as a deletion target.
 *
 * @category programs
 */
export const fillRecords = Effect.fn("OrganizationRecords.fill")(function* ({
  directories,
  organizationId,
  records
}: {
  readonly directories: ReadonlyArray<Directory>
  readonly organizationId: OrganizationId
  readonly records: OrganizationRecordsShape
}): Effect.fn.Return<O.Option<number>, StorageUnavailable> {
  for (const directory of directories) {
    const history = yield* directory.history
    if (!history.complete) return O.none()
  }
  let unresolved = 0
  for (const directory of directories) {
    for (const partition of [organizationId, unknownOwner]) {
      const expected = yield* directory
        .get(partition)
        .pipe(Effect.catchTag("ConsistencyTimeout", () => Effect.fail(StorageUnavailable.make({ during: "Read" }))))
      let seen = 0
      let cursor = O.some(0)
      while (O.isSome(cursor)) {
        const page = yield* directory.list(partition, { after: cursor.value, take: 64 })
        seen += page.entries.length
        if (partition === unknownOwner) {
          unresolved += page.entries.length
        } else {
          const keys = A.map(page.entries, ({ event }) =>
            OrganizationRecordKey.make({
              organizationId,
              aggregate: event.aggregate,
              instance: event.instance
            })
          )
          yield* records.remember(keys)
        }
        cursor = O.fromNullOr(page.cursor)
      }
      if (O.isSome(expected) ? seen !== expected.value : seen !== 0) return O.none()
    }
  }
  return O.some(unresolved)
})
