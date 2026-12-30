/**
 * The audit trail's read side on D1. Lines are written by the adapters that do the thing a line records, in the
 * same batch as that thing (an upload, an import, a change of role), never on their own, but for the line of a
 * confirm or take-back that died on our side, written after it (`ImportStore.failed`). Where the app runs the
 * catalog's model, the lines it keeps of confirms and take-backs ({@link ImportLineSource}) are merged in, and
 * a trail line one of them stands in for is left out: each confirm and take-back is said once.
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

import { count as countRows, desc, eq, sql } from "drizzle-orm"

import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"
import * as English from "@beep/locale/English"

import { newestTrail, ownLinesToRead, trailPage } from "@inventory/access-domain/Activity/ActivityTrail.rules"
import type { AuditTrailStoreShape } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { ImportLineSource } from "@inventory/access-domain/Activity/ImportLineSource.port"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityFact, activityActionCode, sayActivity } from "@inventory/kernel/ActivityCatalog"
import { OrganizationId } from "@inventory/kernel/Ids"
import { ImportLines } from "@inventory/kernel/ImportLine"
import { Invariant } from "@inventory/kernel/Invariant"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { activity } from "./Activity.table.ts"
import { $I } from "./internal/identity.ts"
import { readRefused } from "./internal/storage.ts"

/**
 * The columns of an Activity line before wording it for the reader
 *
 * **Details**
 *
 * An {@link Activity} holds a historical literal line or a recorded {@link ActivityFact}, with its original actor and time.
 *
 * @see {@link StoredActivity.Encoded} for the stored column values the decoder accepts
 * @category models
 */
export class StoredActivity extends S.Opaque<StoredActivity, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Struct.omit(Activity.fields, ["actionLabel"]),
    fact: ActivityFact.pipe(S.fromJsonString, S.OptionFromNullOr),
    pressId: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The confirm or take-back press id when the line records one" }),
      S.OptionFromNullOr
    )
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
   * @see {@link StoredActivity} for the schema that decodes these fields into an audit line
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
    readonly pressId: string | null
  }
}

/** One organization's newest lines, as many as the page needs. */
class RecentAsked extends S.Opaque<RecentAsked, { readonly brand: unique symbol }>()(
  S.Struct({
    organization: OrganizationId.pipe(S.annotateKey({ description: "The organization whose lines are read" })),
    most: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "How many of its newest lines to read" })
    )
  }).pipe($I.annotate("RecentAsked", { description: "One organization's newest audit lines, as many as a page needs" }))
) {}

/** How many lines of the audit trail one organization has, as the count query answers it. */
class ActivityCount extends S.Opaque<ActivityCount, { readonly brand: unique symbol }>()(
  S.Struct({
    n: S.Natural.pipe(S.annotateKey({ description: "The number of audit lines returned by COUNT(*)" }))
  }).pipe($I.annotate("ActivityCount", { description: "The total number of audit lines in one organization" }))
) {}

/**
 * {@link AuditTrailStore} over the {@link activity} table, read through Drizzle. Every query names the
 * organization, so none can forget its tenant.
 *
 * **Details**
 *
 * Where {@link ImportLineSource} is provided beneath it (the app, beside the catalog's model), a page merges the
 * model's lines in and leaves out the trail's lines they stand in for, reading that many more of the trail so the
 * page stays whole. The count is of the same lines. Without it, a page is the trail alone, as before the model kept
 * lines.
 *
 * @category layers
 */
export const AuditTrailStoreD1: Layer.Layer<AuditTrailStore, never, D1Client.D1Client> = Layer.effect(
  AuditTrailStore,
  Effect.gen(function* () {
    const query = yield* drizzleReads
    // The lines the catalog's model keeps, where the app runs it; none where it runs no model.
    const imports = yield* Effect.serviceOption(ImportLineSource)
    // Decode stored activity separately so malformed records trigger a warning before the read fails.
    const findRecent = SqlSchema.findAll({
      Request: RecentAsked,
      Result: S.Unknown,
      execute: ({ organization, most }) =>
        query((db) =>
          db
            .select()
            .from(activity)
            .where(eq(activity.organizationId, organization))
            // Lines written together share their time: the later written first, by SQLite's rowid.
            .orderBy(desc(activity.createdAt), sql`${activity}.rowid DESC`)
            .limit(most)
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
      const model = yield* O.match(imports, {
        onNone: () => Effect.succeed(ImportLines.none),
        onSome: (source) => source.recent({ organization, most: trailPage })
      })
      const recorded = yield* findRecent(RecentAsked.make({ organization, most: ownLinesToRead(model.standIn) })).pipe(
        readRefused("Activities.recent")
      )
      const rows = yield* StoredActivity.Collection.decodeUnknownEffect(recorded).pipe(
        Effect.catchTag("SchemaError", () =>
          Effect.logWarning("Activities.recent: stored records could not be read").pipe(
            Effect.andThen(Effect.fail(StorageUnavailable.make({ during: "Read" })))
          )
        )
      )
      const render = sayActivity(words)
      const worded = (stored: StoredActivity): Activity => {
        const row = Struct.omit(stored, ["fact", "pressId"])
        return stored.fact.pipe(
          O.match({
            onNone: () => row,
            onSome: (entry) => {
              const { action: actionLabel, detail } = render(entry)
              return { ...row, action: activityActionCode(entry), actionLabel, detail }
            }
          }),
          (activity) => Activity.make(activity)
        )
      }
      // The model's lines carry no agent or reference, and are worded as the trail's are.
      const kept = A.map(model.lines, (line) =>
        worded(StoredActivity.make(Struct.assign(line, { agent: O.none(), reference: O.none(), pressId: O.none() })))
      )
      return newestTrail({ own: A.map(rows, worded), model: kept, standIn: model.standIn })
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
      const added = yield* O.match(imports, {
        onNone: () => Effect.succeed(0),
        onSome: (source) => source.added(organization)
      })
      return row.n + added
    })
    return AuditTrailStore.of({ recent, count })
  })
).pipe(Layer.provide(Drizzle.layer))
import { withStatics } from "@beep/schema/SchemaUtils"
