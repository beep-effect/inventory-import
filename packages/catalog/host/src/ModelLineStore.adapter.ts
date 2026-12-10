/**
 * Reads Activity's confirm and take-back lines from `importLineRow`, where `ImportBatches` keeps them, and names the
 * `activity` lines they stand in for. The memory store reads the twin's lines.
 *
 * **Details**
 *
 * decision: 2026-12-10-activity-reads-both-tables-without-doubles
 *
 * An `activity` line carries no import, so it is found by what its write stored beside it: today's confirm writes its
 * `importBatch` row and its line in one batch, under the same member and the same instant (`confirmedById`,
 * `confirmedAt`), and today's take-back stamps every confirm it reverses with its member and instant (`takenBackById`,
 * `takenBackAt`). That row's confirm id, or its take-back id, names the same press in `importBatchRow`, whose counts
 * are written in the same batch as the model's line: a line is stood in for only once the model's own line is stored.
 *
 * **Gotchas**
 *
 * Every query names the organization. The lines stood in for are all of the organization's, not only the newest.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, desc, eq, inArray, isNotNull } from "drizzle-orm"

import type { D1Error } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import { activity } from "@inventory/access-host/Activity.table"
import type { ModelLineStoreShape } from "@inventory/catalog-domain/Draft/ModelLineStore.port"
import { ModelLineStore } from "@inventory/catalog-domain/Draft/ModelLineStore.port"
import { ModelLine, ModelLines } from "@inventory/catalog-domain/Draft/values/ModelLine.value"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { ActivityId, MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { DisplayName } from "@inventory/kernel/Text"

import { importBatch } from "./ImportBatch.table.ts"
import { importBatchRow } from "./ImportBatchRow.table.ts"
import { importLineRow } from "./ImportLineRow.table.ts"
import { $I } from "./internal/identity.ts"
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

    // The newest lines first, as the trail is read; `importLineRow_createdAt` serves the order.
    const findLines = SqlSchema.findAll({
      Request: LinesAsked,
      Result: S.Unknown,
      execute: ({ organizationId, most }) =>
        query((db) =>
          db
            .select()
            .from(importLineRow)
            .where(eq(importLineRow.organizationId, organizationId))
            .orderBy(desc(importLineRow.createdAt))
            .limit(most)
        )
    })
    const decodeLines = decodeStoredRows({ row: StoredLineRow, step: "ModelLineStore.recent" })

    // A confirm's `activity` line, found by its `importBatch` row (same member, same instant), whose confirm the model
    // has counted: its own line was stored in the same batch as those counts.
    const findConfirmsStoodIn = SqlSchema.findAll({
      Request: OrganizationAsked,
      Result: StoodIn,
      execute: ({ organizationId }) =>
        query((db) =>
          db
            .selectDistinct({ id: activity.id })
            .from(importBatch)
            .innerJoin(
              importBatchRow,
              and(
                eq(importBatchRow.organizationId, importBatch.organizationId),
                eq(importBatchRow.id, importBatch.id),
                isNotNull(importBatchRow.created)
              )
            )
            .innerJoin(
              activity,
              and(
                eq(activity.organizationId, importBatch.organizationId),
                eq(activity.createdAt, importBatch.confirmedAt),
                eq(activity.actorId, importBatch.confirmedById),
                inArray(activity.action, ["Imported", "ImportedItems"])
              )
            )
            .where(eq(importBatch.organizationId, organizationId))
        )
    })

    // A take-back's `activity` line, found by a confirm it stamped (same member, same instant), whose take-back the
    // model has walked: its own line was stored in the same batch as the walk's counts.
    const findTakeBacksStoodIn = SqlSchema.findAll({
      Request: OrganizationAsked,
      Result: StoodIn,
      execute: ({ organizationId }) =>
        query((db) =>
          db
            .selectDistinct({ id: activity.id })
            .from(importBatch)
            .innerJoin(
              importBatchRow,
              and(
                eq(importBatchRow.organizationId, importBatch.organizationId),
                eq(importBatchRow.id, importBatch.id),
                eq(importBatchRow.takeBackId, importBatch.takeBackId),
                isNotNull(importBatchRow.removed)
              )
            )
            .innerJoin(
              activity,
              and(
                eq(activity.organizationId, importBatch.organizationId),
                eq(activity.createdAt, importBatch.takenBackAt),
                eq(activity.actorId, importBatch.takenBackById),
                inArray(activity.action, ["TookBack", "TookBackAnImport"])
              )
            )
            .where(eq(importBatch.organizationId, organizationId))
        )
    })

    const recent: ModelLineStoreShape["recent"] = Effect.fn("ModelLineStore.recent")(
      function* (
        asked
      ): Effect.fn.Return<ModelLines, S.SchemaError | D1Error | SqlError.SqlError | StorageUnavailable> {
        const rows = yield* decodeLines(
          findLines(LinesAsked.make({ organizationId: asked.organizationId, most: asked.most }))
        )
        const organization = OrganizationAsked.make({ organizationId: asked.organizationId })
        const confirms = yield* findConfirmsStoodIn(organization)
        const takeBacks = yield* findTakeBacksStoodIn(organization)
        return ModelLines.make({
          lines: A.map(rows, (row) => ModelLine.make({ ...row })),
          standIn: A.dedupe(A.map(A.appendAll(confirms, takeBacks), (row) => row.id))
        })
      },
      storageRefused({ step: "ModelLineStore.recent", during: "Read" })
    )

    return ModelLineStore.of({ recent })
  })
).pipe(Layer.provide(Drizzle.layer))
