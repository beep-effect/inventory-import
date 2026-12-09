/**
 * The audit trail's read side on D1. Lines are written by the adapters that do the thing a line records, in the same
 * batch as that thing (an upload, an import, a change of role), never on their own, but for the line of a confirm or
 * take-back that died on our side, written after it (`ImportStore.failed`).
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SqlSchema from "effect/sql/SqlSchema"

import { count as countRows, desc, eq } from "drizzle-orm"

import { Drizzle } from "@beep/d1/Drizzle"
import * as English from "@beep/locale/English"

import type { AuditTrailStoreShape } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityFact, activityActionCode, sayActivity } from "@inventory/kernel/ActivityCatalog"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { activity } from "./Activity.table.ts"
import { $I } from "./internal/identity.ts"
import { drizzleReads } from "./internal/reads.ts"
import { readRefused } from "./internal/storage.ts"

/**
 * The columns of an Activity line before wording it for the reader
 *
 * **Details**
 *
 * A historical literal line or a recorded fact, with its original actor and time.
 *
 * @category models
 */
export class StoredActivity extends S.Opaque<StoredActivity, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Struct.omit(Activity.fields, ["actionLabel"]),
    fact: ActivityFact.pipe(S.fromJsonString, S.OptionFromNullOr)
  }).pipe(
    $I.annotate("StoredActivity", {
      description: "The columns of an Activity line before wording it for the reader"
    })
  )
) {
  static readonly Collection = this.pipe(
    S.Array,
    withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
  )
}
export declare namespace StoredActivity {
  /**
   * The persisted audit fields accepted by the storage decoder.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly organizationId: string
    readonly actorId: string
    readonly actorName: string
    readonly operator: string | null
    readonly action: string
    readonly detail: string
    readonly agent: string | null
    readonly reference: string | null
    readonly createdAt: string
    readonly fact: string | null
  }
}

/** How many lines of the audit trail one organization has, as the count query answers it. */
class ActivityCount extends S.Opaque<ActivityCount, { readonly brand: unique symbol }>()(
  S.Struct({
    n: S.Natural.pipe(S.annotateKey({ description: "The number of audit lines returned by COUNT(*)" }))
  }).pipe($I.annotate("ActivityCount", { description: "The total number of audit lines in one organization" }))
) {}

/**
 * `AuditTrailStore` over the `activity` table, read through Drizzle. Every query names the organization, so none can
 * forget its tenant.
 *
 * @category layers
 */
export const AuditTrailStoreD1: Layer.Layer<AuditTrailStore, never, D1Client.D1Client> = Layer.effect(
  AuditTrailStore,
  Effect.gen(function* () {
    const query = yield* drizzleReads
    // Decode stored activity separately so malformed records trigger a warning before the read fails.
    const findRecent = SqlSchema.findAll({
      Request: OrganizationId,
      Result: S.Unknown,
      execute: (organizationId) =>
        query((db) =>
          db
            .select()
            .from(activity)
            .where(eq(activity.organizationId, organizationId))
            .orderBy(desc(activity.createdAt))
            .limit(500)
        )
    })
    const countOf = SqlSchema.findOne({
      Request: OrganizationId,
      Result: ActivityCount,
      execute: (organizationId) =>
        query((db) => db.select({ n: countRows() }).from(activity).where(eq(activity.organizationId, organizationId)))
    })

    const recent: AuditTrailStoreShape["recent"] = Effect.fn("Activities.recent")(function* (
      query: Parameters<AuditTrailStoreShape["recent"]>[0]
    ): Effect.fn.Return<ReadonlyArray<Activity>, StorageUnavailable> {
      const { organization, words } = typeof query === "string" ? { organization: query, words: English.words } : query
      const recorded = yield* findRecent(organization).pipe(readRefused("Activities.recent"))
      const rows = yield* StoredActivity.Collection.decodeUnknownEffect(recorded).pipe(
        Effect.catchTag("SchemaError", () =>
          Effect.logWarning("Activities.recent: stored records could not be read").pipe(
            Effect.andThen(Effect.fail(StorageUnavailable.make({ during: "Read" })))
          )
        )
      )
      const render = sayActivity(words)
      return A.map(rows, ({ fact, ...row }) =>
        fact.pipe(
          O.match({
            onNone: () => row,
            onSome: (entry) => {
              const { action: actionLabel, detail } = render(entry)
              return { ...row, action: activityActionCode(entry), actionLabel, detail }
            }
          }),
          (activity) => Activity.make(activity)
        )
      )
    })
    const count: AuditTrailStoreShape["count"] = Effect.fn("Activities.count")(function* (
      organization: OrganizationId
    ): Effect.fn.Return<number, StorageUnavailable> {
      const row = yield* countOf(organization).pipe(
        Effect.catchTag("NoSuchElementError", () =>
          Effect.die(Invariant.make({ message: "COUNT(*) returned no activity count row" }))
        ),
        readRefused("Activities.count")
      )
      return row.n
    })
    return AuditTrailStore.of({ recent, count })
  })
).pipe(Layer.provide(Drizzle.layer))
import { withStatics } from "@beep/schema/SchemaUtils"
