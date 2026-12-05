/**
 * `ImportResultStore` on D1: the Result step's numbers and rows read from the tables `ImportBatches` writes,
 * `importBatchRow`, `importOutcomeRow` and `importChangeRow` (decision of 2026-11-30, "Tables of its own"), as its
 * memory twin reads the batches' twin. Today's `importBatch`, `importOutcome` and `importChange`, which the Result step
 * still reads through `ImportView`, are not read here.
 *
 * **Gotchas**
 *
 * The one thing not to break: nothing is counted before it is stored (Benjamin, 2026-11-29, "No counts until
 * written"): a confirm whose counts are not written yet reads as being written, with no row, and once they are the
 * numbers are tallied from the stored outcome rows, so they add up to the file's rows. Every read names the
 * organization first, so one organization's rows are never handed to another.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, count, desc, eq, inArray, sql } from "drizzle-orm"

import type { D1Error } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"
import { Drizzle } from "@beep/d1/Drizzle"

import type { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { outcomesPageOf, rowOutcomeOf } from "@inventory/catalog-domain/Draft/ImportResult.rules"
import type { ImportResultStoreShape } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { ImportResultStore } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { BatchOutcome } from "@inventory/catalog-domain/Draft/values/BatchOutcome.value"
import type { StoredResult } from "@inventory/catalog-domain/Draft/values/StoredResult.value"
import {
  FixedCounts,
  NotConfirmedResult,
  WritingResult,
  WrittenResult
} from "@inventory/catalog-domain/Draft/values/StoredResult.value"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { importBatchRow } from "./ImportBatchRow.table.ts"
import { StoredOutcome } from "./ImportBatchStore.adapter.ts"
import { importChangeRow } from "./ImportChangeRow.table.ts"
import { importOutcomeRow } from "./ImportOutcomeRow.table.ts"
import { $I } from "./internal/identity.ts"
import { drizzleReads } from "./internal/reads.ts"
import { decodeStoredRows, storageRefused } from "./internal/storage.ts"

class Asked extends S.Opaque<Asked, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: S.String, importId: S.String }).pipe(
    $I.annotate("ResultAsked", {
      description: "One organization's import, as a read names it"
    })
  )
) {}

// The columns are named as the result names them (`confirmedByName AS importedBy`), so the row is the result's own
// who and when, with whether its counts are written.
class NewestRow extends S.Opaque<NewestRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String,
    importedBy: WritingResult.fields.importedBy,
    importedAt: D1Instant,
    created: S.OptionFromNullOr(S.Int)
  }).pipe(
    $I.annotate("NewestRow", {
      description: "An import's newest confirm: its id, who and when, and whether its counts are written"
    })
  )
) {}

class InForce extends S.Opaque<InForce, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: S.String, importId: S.String, batch: S.String }).pipe(
    $I.annotate("InForce", {
      description: "One organization's import and the confirm the Result step shows"
    })
  )
) {}

/**
 * `ImportResultStore` over the tables `ImportBatches` writes on D1.
 *
 * **Gotchas**
 *
 * A page reads every outcome row of the import and hands out one page of them, as the twin does: a file of 50,000 rows
 * read to its end in pages of 500 reads its rows 100 times. A statement keyed by row and part is for when the Result
 * step reads this query.
 *
 * @category layers
 */
export const ImportResultStoreD1: Layer.Layer<ImportResultStore, never, D1Client.D1Client> = Layer.effect(
  ImportResultStore,
  Effect.gen(function* () {
    const query = yield* drizzleReads

    // The newest confirm stored under the organization: by when it was recorded, then by its id, as the twin orders.
    const findNewest = SqlSchema.findOneOption({
      Request: Asked,
      Result: NewestRow,
      execute: ({ organizationId, importId }) =>
        query((db) =>
          db
            .select({
              id: importBatchRow.id,
              importedBy: importBatchRow.confirmedByName,
              importedAt: importBatchRow.confirmedAt,
              created: importBatchRow.created
            })
            .from(importBatchRow)
            .where(and(eq(importBatchRow.organizationId, organizationId), eq(importBatchRow.importId, importId)))
            .orderBy(desc(importBatchRow.confirmedAt), desc(importBatchRow.id))
            .limit(1)
        )
    })
    const findRows = SqlSchema.findAll({
      Request: Asked,
      Result: S.Unknown,
      execute: ({ organizationId, importId }) =>
        query((db) =>
          db
            .select({
              importId: importOutcomeRow.importId,
              rowNumber: importOutcomeRow.rowNumber,
              part: importOutcomeRow.part,
              sku: importOutcomeRow.sku,
              name: importOutcomeRow.name,
              outcome: importOutcomeRow.outcome,
              reason: importOutcomeRow.reason,
              reasonFormat: importOutcomeRow.reasonFormat,
              decidedBy: importOutcomeRow.decidedBy
            })
            .from(importOutcomeRow)
            .where(and(eq(importOutcomeRow.organizationId, organizationId), eq(importOutcomeRow.importId, importId)))
            .orderBy(importOutcomeRow.rowNumber, importOutcomeRow.part)
        )
    })
    const decodeOutcomes = decodeStoredRows({ row: StoredOutcome, step: "ImportResultStore.rowsOf" })
    // A value a rule wrote counts where its row was created or replaced: each row once, each value once, and only
    // the confirm in force's (the one the outcome rows are of): a confirm taken back and made again wrote its own. A
    // count always reads one row.
    const findFixed = SqlSchema.findOne({
      Request: InForce,
      Result: FixedCounts,
      execute: ({ organizationId, importId, batch }) =>
        query((db) =>
          db
            .select({
              rows: sql<number>`count(distinct ${importChangeRow.rowNumber} || '.' || ${importChangeRow.part})`,
              cells: count()
            })
            .from(importChangeRow)
            .innerJoin(
              importOutcomeRow,
              and(
                eq(importOutcomeRow.organizationId, importChangeRow.organizationId),
                eq(importOutcomeRow.importId, importChangeRow.importId),
                eq(importOutcomeRow.rowNumber, importChangeRow.rowNumber),
                eq(importOutcomeRow.part, importChangeRow.part)
              )
            )
            .where(
              and(
                eq(importChangeRow.organizationId, organizationId),
                eq(importChangeRow.importId, importId),
                eq(importChangeRow.batch, batch),
                eq(importChangeRow.how, "AppliedByRule"),
                inArray(importOutcomeRow.outcome, ["Created", "Updated"])
              )
            )
        )
    })

    const rowsOf = Effect.fn("ImportResultStore.rowsOf")(function* (
      asked: Asked
    ): Effect.fn.Return<ReadonlyArray<RowOutcome>, S.SchemaError | D1Error | StorageUnavailable> {
      const rows = yield* decodeOutcomes(findRows(asked))
      return A.map(rows, (row) => rowOutcomeOf(BatchOutcome.make({ ...row })))
    })

    const latest: ImportResultStoreShape["latest"] = Effect.fn("ImportResultStore.latest")(
      function* (
        asked
      ): Effect.fn.Return<StoredResult, S.SchemaError | D1Error | Cause.NoSuchElementError | StorageUnavailable> {
        const at = Asked.make({ organizationId: asked.organizationId, importId: asked.importId })
        const newest = yield* findNewest(at)
        if (O.isNone(newest)) return NotConfirmedResult.make({})
        const { created, id, ...stamp } = newest.value
        if (O.isNone(created)) return WritingResult.make(stamp)
        const outcomes = yield* rowsOf(at)
        const fixed = yield* findFixed(InForce.make({ ...at, batch: id }))
        return WrittenResult.make({ ...stamp, outcomes, fixed })
      },
      storageRefused({ step: "ImportResultStore.latest", during: "Read" })
    )

    const outcomes: ImportResultStoreShape["outcomes"] = Effect.fn("ImportResultStore.outcomes")(
      function* (
        asked
      ): Effect.fn.Return<ReturnType<typeof outcomesPageOf>, S.SchemaError | D1Error | StorageUnavailable> {
        const at = Asked.make({ organizationId: asked.organizationId, importId: asked.importId })
        // Until the newest confirm's items are written there are no rows of it to page.
        const newest = yield* findNewest(at)
        const written = O.exists(newest, (confirm) => O.isSome(confirm.created))
        const rows = written ? yield* rowsOf(at) : A.empty<RowOutcome>()
        return outcomesPageOf({ rows, after: asked.after, take: asked.take })
      },
      storageRefused({ step: "ImportResultStore.outcomes", during: "Read" })
    )

    return ImportResultStore.of({ latest, outcomes })
  })
).pipe(Layer.provide(Drizzle.layer))
