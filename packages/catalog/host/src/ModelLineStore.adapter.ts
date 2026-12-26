/**
 * Reads Activity's confirm and take-back lines from `importLineRow`, where `ImportBatches` keeps them, and names the
 * `activity` lines they stand in for. The memory store reads the twin's lines. The one thing not to break: a press is
 * said once, never by a line of each table.
 *
 * **Details**
 *
 * decision: 2026-12-10-activity-reads-both-tables-without-doubles
 *
 * A model line names its press (`pressId`): the confirm's batch id, or the take-back's command id. The trail holds the
 * lines written before the model answered confirms and take-backs, and those kept for an import removed then. Where
 * both tables hold a line of one press:
 *
 * - a confirm's trail line stands aside for the model's, and a late confirm's for the model's late line,
 * - a take-back's model line is left out, so the counts told when it was pressed stay,
 * - a line that said nothing was written stands aside once the press it names is recorded.
 *
 * **Gotchas**
 *
 * Every query names the organization. The lines stood in for are all of the organization's, not only the newest. A
 * line written before `pressId` was kept names no press: it is never read, and its own `activity` line stays. Removing
 * an import leaves its lines here.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, count, desc, eq, exists, inArray, isNotNull, not, notExists, or, sql } from "drizzle-orm"

import type { D1Error } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import { activity } from "@inventory/access-host/Activity.table"
import type { ModelLineStoreShape } from "@inventory/catalog-domain/Draft/ModelLineStore.port"
import { ModelLineStore } from "@inventory/catalog-domain/Draft/ModelLineStore.port"
import { failedAction } from "@inventory/catalog-domain/Import/values/FailedKind.value"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { ActivityId, MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { ImportLine, ImportLines } from "@inventory/kernel/ImportLine"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { DisplayName } from "@inventory/kernel/Text"

import { importBatchRow } from "./ImportBatchRow.table.ts"
import { importLineRow } from "./ImportLineRow.table.ts"
import { $I } from "./internal/identity.ts"
import { confirmActions, lateConfirmActions, takeBackActions } from "./internal/lineActions.ts"
import type { Selects } from "./internal/modelAlone.ts"
import { decodeStoredRows, storageRefused } from "./internal/storage.ts"

/** One organization's newest lines, as many as asked. */
class LinesAsked extends S.Opaque<LinesAsked, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization whose lines are read" })),
    most: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(S.annotateKey({ description: "How many of the newest" }))
  }).pipe($I.annotate("LinesAsked", { description: "One organization's newest model lines, as many as asked" }))
) {}

/** One organization, as a read of the lines stood in for names it. */
class OrganizationAsked extends S.Opaque<OrganizationAsked, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization whose lines are read" }))
  }).pipe($I.annotate("OrganizationAsked", { description: "One organization, as a read of its lines names it" }))
) {}

/** A row of `importLineRow` under its stored names, decoded into the line's own values. */
class StoredLineRow extends S.Opaque<StoredLineRow, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the line belongs to" })),
    id: ActivityId.pipe(S.annotateKey({ description: "The line's id" })),
    actorId: MemberId.pipe(S.annotateKey({ description: "The member who pressed" })),
    actorName: DisplayName.pipe(S.annotateKey({ description: "Their name when the line was written" })),
    operator: DisplayName.pipe(
      S.OptionFromNullOr,
      S.annotateKey({ description: "The operator signed in as the member who acted" })
    ),
    action: S.String.pipe(S.annotateKey({ description: "The stored action" })),
    detail: S.String.pipe(S.annotateKey({ description: "The stored detail" })),
    createdAt: D1Instant.pipe(S.annotateKey({ description: "When the items the line speaks of were written" })),
    fact: ActivityFact.pipe(S.fromJsonString, S.OptionFromNullOr, S.annotateKey({ description: "The recorded fact" }))
  }).pipe($I.annotate("StoredLineRow", { description: "A row of importLineRow, decoded into the line's values" }))
) {}

/** The id of an `activity` line a model line stands in for. */
class StoodIn extends S.Opaque<StoodIn, { readonly brand: unique symbol }>()(
  S.Struct({ id: ActivityId.pipe(S.annotateKey({ description: "The activity line's id" })) }).pipe(
    $I.annotate("StoodIn", { description: "The id of an activity line a model line stands in for" })
  )
) {}

/** How many of the model's lines one organization's Activity shows. */
class LineCount extends S.Opaque<LineCount, { readonly brand: unique symbol }>()(
  S.Struct({
    lines: S.Natural.pipe(S.annotateKey({ description: "The number of lines returned by COUNT(*)" }))
  }).pipe($I.annotate("LineCount", { description: "How many of the model's lines one organization's Activity shows" }))
) {}

const samePress = eq(activity.pressId, importLineRow.pressId)

// The model holds a line of the same press as the trail's, its action one of these.
const heldBeside = (input: {
  readonly db: Selects
  readonly org: string
  readonly actions: typeof confirmActions | typeof lateConfirmActions
}) =>
  exists(
    input.db
      .select({ one: sql`1` })
      .from(importLineRow)
      .where(and(eq(importLineRow.organizationId, input.org), samePress, inArray(importLineRow.action, input.actions)))
  )

/**
 * `ModelLineStore` over `importLineRow` and the tables beside it on D1.
 *
 * @category layers
 */
export const ModelLineStoreD1: Layer.Layer<ModelLineStore, never, D1Client.D1Client> = Layer.effect(
  ModelLineStore,
  Effect.gen(function* () {
    const query = yield* drizzleReads

    // A line that names its press, but for a take-back's whose own line the trail already holds.
    const shown = ({ db, org }: { readonly db: Selects; readonly org: string }) =>
      and(
        eq(importLineRow.organizationId, org),
        isNotNull(importLineRow.pressId),
        or(
          not(inArray(importLineRow.action, takeBackActions)),
          notExists(
            db
              .select({ one: sql`1` })
              .from(activity)
              .where(and(eq(activity.organizationId, org), samePress, inArray(activity.action, takeBackActions)))
          )
        )
      )

    const findLines = SqlSchema.findAll({
      Request: LinesAsked,
      Result: S.Unknown,
      execute: ({ organizationId, most }) =>
        query((db) =>
          db
            .select({
              organizationId: importLineRow.organizationId,
              id: importLineRow.id,
              actorId: importLineRow.actorId,
              actorName: importLineRow.actorName,
              operator: importLineRow.operator,
              action: importLineRow.action,
              detail: importLineRow.detail,
              createdAt: importLineRow.createdAt,
              fact: importLineRow.fact
            })
            .from(importLineRow)
            .where(shown({ db, org: organizationId }))
            .orderBy(desc(importLineRow.createdAt))
            .limit(most)
        )
    })
    const countLines = SqlSchema.findOne({
      Request: OrganizationAsked,
      Result: LineCount,
      execute: ({ organizationId }) =>
        query((db) =>
          db
            .select({ lines: count() })
            .from(importLineRow)
            .where(shown({ db, org: organizationId }))
        )
    })
    const decodeLines = decodeStoredRows({ row: StoredLineRow, step: "ModelLineStore.recent" })

    const stoodInFor = ({ db, org }: { readonly db: Selects; readonly org: string }) =>
      and(
        eq(activity.organizationId, org),
        or(
          and(inArray(activity.action, confirmActions), heldBeside({ db, org, actions: confirmActions })),
          and(inArray(activity.action, lateConfirmActions), heldBeside({ db, org, actions: lateConfirmActions })),
          and(
            inArray(activity.action, ["ConfirmFailed", failedAction.Confirm]),
            inArray(
              activity.id,
              db
                .select({ id: importBatchRow.id })
                .from(importBatchRow)
                .where(and(eq(importBatchRow.organizationId, org), isNotNull(importBatchRow.created)))
            )
          ),
          and(
            inArray(activity.action, ["TakeBackFailed", failedAction.TakeBack]),
            inArray(
              activity.id,
              db
                .select({ id: importBatchRow.takeBackId })
                .from(importBatchRow)
                .where(and(eq(importBatchRow.organizationId, org), isNotNull(importBatchRow.takeBackId)))
            )
          )
        )
      )
    const findStoodIn = SqlSchema.findAll({
      Request: OrganizationAsked,
      Result: StoodIn,
      execute: ({ organizationId }) =>
        query((db) =>
          db
            .select({ id: activity.id })
            .from(activity)
            .where(stoodInFor({ db, org: organizationId }))
        )
    })

    const recent: ModelLineStoreShape["recent"] = Effect.fn("ModelLineStore.recent")(
      function* (
        asked
      ): Effect.fn.Return<ImportLines, S.SchemaError | D1Error | SqlError.SqlError | StorageUnavailable> {
        const rows = yield* decodeLines(
          findLines(LinesAsked.make({ organizationId: asked.organizationId, most: asked.most }))
        )
        const organization = OrganizationAsked.make({ organizationId: asked.organizationId })
        const stoodIn = yield* findStoodIn(organization)
        return ImportLines.make({
          lines: A.map(rows, (row) => ImportLine.make(Struct.assign(row, {}))),
          standIn: A.map(stoodIn, (row) => row.id)
        })
      },
      storageRefused({ step: "ModelLineStore.recent", during: "Read" })
    )

    const added: ModelLineStoreShape["added"] = Effect.fn("ModelLineStore.added")(
      function* (
        organizationId
      ): Effect.fn.Return<number, S.SchemaError | D1Error | SqlError.SqlError | Cause.NoSuchElementError> {
        const organization = OrganizationAsked.make({ organizationId })
        const { lines } = yield* countLines(organization)
        const stoodIn = yield* findStoodIn(organization)
        return lines - stoodIn.length
      },
      storageRefused({ step: "ModelLineStore.added", during: "Read" })
    )

    return ModelLineStore.of({ recent, added })
  })
).pipe(Layer.provide(Drizzle.layer))
