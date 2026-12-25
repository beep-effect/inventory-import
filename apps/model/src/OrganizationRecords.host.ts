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
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { ModelHost, ViewKit } from "@alchemy.run/domain/Platform"

import { AccessRecords } from "@inventory/access-domain/People/AccessRecords.view"
import { CatalogRecords } from "@inventory/catalog-domain/Import/CatalogRecords.view"
import { Invariant } from "@inventory/kernel/Invariant"
import type { OrganizationRecordsShape } from "@inventory/kernel/OrganizationRecords"
import { HistoricalAddress } from "@inventory/kernel/OrganizationRecords"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { KnowledgeRecords } from "@inventory/knowledge-domain/WorkItem/KnowledgeRecords.view"
import { UsageRecords } from "@inventory/usage-domain/Allowance/UsageRecords.view"

import type { HostedModelsShape } from "./Models.host.ts"

type Directory = Pick<
  Context.Service.Shape<typeof AccessRecords | typeof CatalogRecords | typeof KnowledgeRecords | typeof UsageRecords>,
  "history"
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

const addressOf = S.decodeUnknownEffect(
  S.Struct({ aggregate: HistoricalAddress.fields.aggregate, instance: HistoricalAddress.fields.instance })
)
const verified = S.decodeUnknownEffect(HistoricalAddress)
const directories = ["AccessRecords", "CatalogRecords", "UsageRecords", "KnowledgeRecords"]

/** Link the D1 write to applying a view input, including a backfill. The command has already
 * committed independently. A failed insert leaves the input for retry. Keep the wait short
 * because the view holds its own transaction until apply returns.
 * @category constructors
 */
export const withDirectory =
  ({ host, records }: { readonly host: ModelHost; readonly records: OrganizationRecordsShape }): ModelHost["view"] =>
  (view, kit) => {
    if (!A.contains(directories, kit.name)) return host.view(view, kit)
    const apply: ViewKit["apply"] = (key, snapshot, deliveries) =>
      kit.apply(key, snapshot, deliveries).pipe(
        Effect.tap(({ entries }) =>
          Effect.forEach(
            entries,
            ({ event }) =>
              addressOf(event).pipe(
                Effect.flatMap((address) =>
                  verified({ ...address, organizationId: A.headNonEmpty(Str.split(key, "|")) })
                )
              ),
            { concurrency: 1 }
          ).pipe(
            Effect.flatMap(records.remember),
            Effect.timeout("2 seconds"),
            // ViewKit.apply must abort the delivery on failure so its input remains replayable.
            Effect.catchTags({
              SchemaError: () =>
                Effect.die(Invariant.make({ message: "An ownership view emitted an invalid address" })),
              StorageUnavailable: () =>
                Effect.die(
                  Invariant.make({ message: "The ownership delivery cannot commit without its directory entry" })
                ),
              TimeoutError: () =>
                Effect.die(Invariant.make({ message: "The ownership delivery exceeded its directory write deadline" }))
            })
          )
        )
      )
    // The kernel installs versions after registration. Read its routing and generation
    // getters from the original kit when the host uses them, never while registering.
    return host.view(
      view,
      new Proxy(kit, {
        get: (target, property): unknown => (property === "apply" ? apply : Reflect.get(target, property))
      })
    )
  }

/** Explicit keyOf routes take the scanner's ready pass. That pass waits for application
 * of the last buffered delivery before the view can report complete.
 * @category programs
 */
export const historyReady = (directories: ReadonlyArray<Directory>) =>
  Effect.forEach(directories, (directory) => directory.history, { concurrency: 1 }).pipe(
    Effect.map((histories) => A.every(histories, (history) => history.complete))
  )

/** Recheck after closing. D1 already contains each address, including those under removed imports.
 * @category programs
 */
export const fillRecords = Effect.fn("OrganizationRecords.fill")(function* ({
  directories,
  records
}: {
  readonly directories: ReadonlyArray<Directory>
  readonly records: OrganizationRecordsShape
}): Effect.fn.Return<O.Option<number>, StorageUnavailable> {
  if (!(yield* historyReady(directories))) return O.none()
  return yield* Effect.asSome(records.unresolved)
})
