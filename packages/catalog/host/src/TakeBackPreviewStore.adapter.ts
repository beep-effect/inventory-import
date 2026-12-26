/**
 * Reads what a take-back of an import would do now from the rows the model's projections write: `importBatchRow` for
 * the confirms and what their take-backs did, `itemRow` for the items, and `itemRowCopy` for what a replace put aside.
 * The rows are read here and judged by `takeBackPreviewOf`, which names an item's create version through the codec the
 * take-back's walk names it with. The one thing not to break: the three reads are one D1 batch, so every number describes
 * one moment.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import type * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { SQL } from "drizzle-orm"
import { and, asc, eq, sql } from "drizzle-orm"

import { D1 } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import { takeBackPreviewOf } from "@inventory/catalog-domain/Import/TakeBackPreview.rules"
import type { TakeBackPreviewStoreShape } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
import { TakeBackPreviewStore } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
import type { TakeBackPreviewRead } from "@inventory/catalog-domain/Import/values/TakeBackPreviewRead.value"
import {
  ConfirmStanding,
  CreatedInReach,
  ReplacedInReach,
  TakeBackReach
} from "@inventory/catalog-domain/Import/values/TakeBackReach.value"
import { OrganizationId } from "@inventory/kernel/Ids"

import { importBatchRow } from "./ImportBatchRow.table.ts"
import { itemRow } from "./ItemRow.table.ts"
import { itemRowCopy } from "./ItemRowCopy.table.ts"
import { $I } from "./internal/identity.ts"
import { storageRefused } from "./internal/storage.ts"

class ReachAsked extends S.Opaque<ReachAsked, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.annotateKey({ description: "Organization that owns the import" }),
    importId: S.String.annotateKey({ description: "The import a take-back would reach" })
  }).pipe($I.annotate("ReachAsked", { description: "One import of an organization, whose take-back is previewed" }))
) {}

/** One text of the item's record as it is now. */
const recorded = (path: "sku" | "name"): SQL => sql`json_extract(${itemRow.fields}, ${sql.raw(`'$.${path}'`)})`

/** What both kinds of reached item are read with: the item as it is now, and who changed it last. */
const reachedColumns = {
  sku: recorded("sku").as("sku"),
  name: recorded("name").as("name"),
  changedBy: itemRow.changedBy,
  changedAt: itemRow.changedAt,
  item: itemRow.item,
  version: itemRow.version
}

/**
 * `TakeBackPreviewStore` on D1, over the rows `ItemRows` and `ImportBatches` write.
 *
 * **Details**
 *
 * It reads one light row for every stored item the import created, so its cost grows with the import.
 *
 * @category layers
 */
export const TakeBackPreviewStoreD1: Layer.Layer<TakeBackPreviewStore, never, D1Client.D1Client | D1> = Layer.effect(
  TakeBackPreviewStore,
  Effect.gen(function* () {
    const { batch } = yield* D1
    const query = yield* drizzleReads

    const confirmsOf = yield* Drizzle.statement({
      Request: ReachAsked,
      Result: S.Array(ConfirmStanding),
      build: ({ request: { organizationId, importId }, db }) =>
        db
          .select({ id: importBatchRow.id, created: importBatchRow.created, removed: importBatchRow.removed })
          .from(importBatchRow)
          .where(and(eq(importBatchRow.organizationId, organizationId), eq(importBatchRow.importId, importId)))
          .orderBy(asc(importBatchRow.confirmedAt), asc(importBatchRow.id))
    })
    const createdBy = yield* Drizzle.statement({
      Request: ReachAsked,
      Result: S.Array(CreatedInReach),
      build: ({ request: { organizationId, importId }, db }) =>
        db
          .select({
            ...reachedColumns,
            confirm: itemRow.confirm,
            row: sql`${itemRow.sourceRow}`.as("row"),
            part: sql`${itemRow.sourcePart}`.as("part")
          })
          .from(itemRow)
          .where(and(eq(itemRow.organizationId, organizationId), eq(itemRow.importId, importId)))
    })
    const replacedBy = yield* Drizzle.statement({
      Request: ReachAsked,
      Result: S.Array(ReplacedInReach),
      build: ({ request: { organizationId, importId }, db }) =>
        db
          .select({
            ...reachedColumns,
            confirm: itemRowCopy.confirm,
            was: sql`${itemRowCopy.version}`.as("was"),
            replacedBy: itemRowCopy.replacedBy
          })
          .from(itemRowCopy)
          .innerJoin(
            itemRow,
            and(eq(itemRow.organizationId, itemRowCopy.organizationId), eq(itemRow.item, itemRowCopy.item))
          )
          .where(
            and(
              eq(itemRowCopy.organizationId, organizationId),
              eq(itemRowCopy.importId, importId),
              eq(itemRowCopy.restored, 0)
            )
          )
          // The order the copies were written in: SQLite's rowid, which no column declares.
          .orderBy(sql`${itemRowCopy}.rowid`)
    })

    const preview: TakeBackPreviewStoreShape["preview"] = dual(
      2,
      Effect.fn("TakeBackPreviewStore.preview")(
        function* (
          self: string,
          organizationId: OrganizationId
        ): Effect.fn.Return<O.Option<TakeBackPreviewRead>, D1Error> {
          const asked = ReachAsked.make({ organizationId, importId: self })
          const [confirms, created, replaced] = yield* batch([confirmsOf(asked), createdBy(asked), replacedBy(asked)])
          return takeBackPreviewOf(TakeBackReach.make({ confirms, created, replaced }))
        },
        storageRefused({ step: "TakeBackPreviewStore.preview", during: "Read" })
      )
    )

    // An item keeps the import, the row and the part it was created from whoever changes it, and a take-back that
    // removes it removes its row here.
    const findCreated = SqlSchema.findAll({
      Request: ReachAsked,
      Result: S.Struct({ rowNumber: S.Int, part: S.Int }),
      execute: ({ organizationId, importId }) =>
        query((db) =>
          db
            .select({ rowNumber: itemRow.sourceRow, part: itemRow.sourcePart })
            .from(itemRow)
            .where(and(eq(itemRow.organizationId, organizationId), eq(itemRow.importId, importId)))
            .orderBy(asc(itemRow.sourceRow), asc(itemRow.sourcePart))
        )
    })
    const created: TakeBackPreviewStoreShape["created"] = Effect.fn("TakeBackPreviewStore.created")(
      function* (
        asked
      ): Effect.fn.Return<
        ReadonlyArray<{ readonly rowNumber: number; readonly part: number }>,
        S.SchemaError | D1Error
      > {
        return yield* findCreated(ReachAsked.make(asked))
      },
      storageRefused({ step: "TakeBackPreviewStore.created", during: "Read" })
    )
    return TakeBackPreviewStore.of({ preview, created })
  })
).pipe(Layer.provide(Drizzle.layer))
