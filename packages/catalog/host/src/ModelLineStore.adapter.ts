/**
 * Reads Activity's confirm and take-back lines from `importLineRow`, where `ImportBatches` keeps them, each once today's tables hold
 * its press, and names the `activity` lines they stand in for. The memory store reads the twin's lines. The one thing
 * not to break: a press shows no model line while D1 does not hold it, and never more than one line.
 *
 * **Details**
 *
 * decision: 2026-12-10-activity-reads-both-tables-without-doubles
 * decision: 2026-12-10-an-activity-line-is-tied-to-its-press
 * decision: 2026-12-10-a-take-back-s-activity-line-stays-d1-s-until-edititem
 *
 * A model line names its press (`pressId`): the confirm's batch id, or the take-back's command id. It is read once
 * `importBatch` holds that press. A confirm the model took and D1 then refused therefore shows no line until it is
 * finished, and then the model's. A take-back D1 refused shows its failure line and no model line, as does a confirm
 * that was once said to have failed. Removing an import preserves committed lines into `activity` before erasing
 * `importBatch`.
 * A take-back keeps any original D1 line. Only confirms can stand in for an older line.
 *
 * **Gotchas**
 *
 * Every query names the organization. The lines stood in for are all of the organization's, not only the newest. A
 * line written before `pressId` was kept names no press: it is never read, and its own `activity` line stays.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, desc, eq, inArray, or } from "drizzle-orm"

import type { D1Error } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import { activity } from "@inventory/access-host/Activity.table"
import type { ModelLineStoreShape } from "@inventory/catalog-domain/Draft/ModelLineStore.port"
import { ModelLineStore } from "@inventory/catalog-domain/Draft/ModelLineStore.port"
import { LineKept, takeBackLineKept } from "@inventory/catalog-domain/Import/values/LineKept.value"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { ActivityId, MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { ImportLine, ImportLines } from "@inventory/kernel/ImportLine"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { DisplayName } from "@inventory/kernel/Text"

import { importBatch } from "./ImportBatch.table.ts"
import { importLineRow } from "./ImportLineRow.table.ts"
import { $I } from "./internal/identity.ts"
import { confirmActions, noOriginalTakeBack } from "./internal/preserveConfirmLines.ts"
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

/**
 * `ModelLineStore` over `importLineRow` and the tables beside it on D1.
 *
 * @category layers
 */
export const ModelLineStoreD1: Layer.Layer<ModelLineStore, never, D1Client.D1Client> = Layer.effect(
  ModelLineStore,
  Effect.gen(function* () {
    const query = yield* drizzleReads

    // The stored action of a take-back line: the fact's tag, or the title on a line with none.
    const takeBackActions = ["TookBack", "TookBackAnImport"]
    const takeBacksRead = LineKept.is.ByTheModel(takeBackLineKept)
    // A confirm's line whose confirm today's tables hold; a take-back's whose take-back they hold.
    const confirmHeld = and(inArray(importLineRow.action, confirmActions), eq(importBatch.id, importLineRow.pressId))
    const takeBackHeld = and(
      inArray(importLineRow.action, takeBackActions),
      eq(importBatch.takeBackId, importLineRow.pressId)
    )

    // The newest lines first, as the trail is read, each once today's tables hold its press: a take-back stamps every
    // confirm it reverses, so one line can meet several `importBatch` rows, and is read once.
    const findLines = SqlSchema.findAll({
      Request: LinesAsked,
      Result: S.Unknown,
      execute: ({ organizationId, most }) =>
        query((db) =>
          db
            .selectDistinct({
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
            .innerJoin(
              importBatch,
              and(
                eq(importBatch.organizationId, importLineRow.organizationId),
                takeBacksRead ? or(confirmHeld, and(takeBackHeld, noOriginalTakeBack(db))) : confirmHeld
              )
            )
            .where(eq(importLineRow.organizationId, organizationId))
            .orderBy(desc(importLineRow.createdAt))
            .limit(most)
        )
    })
    const decodeLines = decodeStoredRows({ row: StoredLineRow, step: "ModelLineStore.recent" })

    // Only confirms replace a line of the original trail.
    const findConfirmsStoodIn = SqlSchema.findAll({
      Request: OrganizationAsked,
      Result: StoodIn,
      execute: ({ organizationId }) =>
        query((db) =>
          db
            .selectDistinct({ id: activity.id })
            .from(importBatch)
            .innerJoin(importLineRow, and(eq(importLineRow.organizationId, importBatch.organizationId), confirmHeld))
            .innerJoin(
              activity,
              and(
                eq(activity.organizationId, importBatch.organizationId),
                eq(activity.createdAt, importBatch.confirmedAt),
                eq(activity.actorId, importBatch.confirmedById),
                inArray(activity.action, confirmActions)
              )
            )
            .where(eq(importBatch.organizationId, organizationId))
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
        const confirms = yield* findConfirmsStoodIn(organization)
        return ImportLines.make({
          lines: A.map(rows, (row) => ImportLine.make(Struct.assign(row, {}))),
          standIn: A.dedupe(A.map(confirms, (row) => row.id))
        })
      },
      storageRefused({ step: "ModelLineStore.recent", during: "Read" })
    )

    return ModelLineStore.of({ recent })
  })
).pipe(Layer.provide(Drizzle.layer))
