/**
 * Reads import results from the ImportBatches projection's `importBatchRow`, `importOutcomeRow`,
 * `importChangeRow` and `importLineRow` tables. The memory store reads the corresponding in-memory projection.
 *
 * **Details**
 *
 * decision: 2026-11-30-import-batches-writes-tables-of-its-own
 *
 * **Gotchas**
 *
 * A confirm whose counts are still being written returns the writing state without a result row.
 * Once written, counts come from the stored outcome rows so the totals match the file. Every query
 * scopes the result to the requesting organization.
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
import * as Struct from "effect/Struct"
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, count, eq, inArray, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"

import type { D1Error } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import type { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { outcomesPageOf, rowOutcomeOf } from "@inventory/catalog-domain/Draft/ImportResult.rules"
import type { ImportResultStoreShape } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { ImportResultStore } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import type { ConfirmRead } from "@inventory/catalog-domain/Draft/StoredHistory.rules"
import { storedHistoryOf } from "@inventory/catalog-domain/Draft/StoredHistory.rules"
import { BatchOutcome } from "@inventory/catalog-domain/Draft/values/BatchOutcome.value"
import { BatchCounts, TakeBackCounts } from "@inventory/catalog-domain/Draft/values/ImportBatch.value"
import { StoredEvent } from "@inventory/catalog-domain/Draft/values/StoredEvent.value"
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
import { importLineRow } from "./ImportLineRow.table.ts"
import { importOutcomeRow } from "./ImportOutcomeRow.table.ts"
import { $I } from "./internal/identity.ts"
import { confirmActions, takeBackActions } from "./internal/lineActions.ts"
import { lastConfirmFirst } from "./internal/modelAlone.ts"
import { outcomeRowsOf } from "./internal/outcomeRows.ts"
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

// A confirm with what is stored of its take-back, and the times of the two lines: null where nothing is stored yet.
class ConfirmRow extends S.Opaque<ConfirmRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String,
    confirmedByName: S.String,
    confirmedAt: D1Instant,
    created: S.OptionFromNullOr(BatchCounts.fields.created),
    updated: S.OptionFromNullOr(BatchCounts.fields.updated),
    already: S.OptionFromNullOr(BatchCounts.fields.already),
    notImported: S.OptionFromNullOr(BatchCounts.fields.notImported),
    writtenAt: S.OptionFromNullOr(D1Instant),
    takeBackId: S.OptionFromNullOr(S.String),
    takenBackByName: S.OptionFromNullOr(S.String),
    takenBackAt: S.OptionFromNullOr(D1Instant),
    removed: S.OptionFromNullOr(TakeBackCounts.fields.removed),
    restored: S.OptionFromNullOr(TakeBackCounts.fields.restored),
    kept: S.OptionFromNullOr(TakeBackCounts.fields.kept),
    finishedAt: S.OptionFromNullOr(D1Instant)
  }).pipe(
    $I.annotate("ConfirmRow", {
      description: "A confirm of an import with its take-back and the times of their Activity lines"
    })
  )
) {}

const writtenLine = alias(importLineRow, "writtenLine")
const walkedLine = alias(importLineRow, "walkedLine")

/** A confirm's row as the rule reads it: counts and a take-back are there only when every column of theirs is. */
const confirmReadOf = (row: ConfirmRow): ConfirmRead => ({
  confirmed: StoredEvent.cases.Confirmed.make({
    confirm: row.id,
    by: row.confirmedByName,
    at: row.confirmedAt,
    counts: O.map(
      O.all({ created: row.created, updated: row.updated, already: row.already, notImported: row.notImported }),
      (counts) => BatchCounts.make(counts)
    ),
    writtenAt: row.writtenAt
  }),
  takenBack: O.map(
    O.all({ takeBack: row.takeBackId, by: row.takenBackByName, at: row.takenBackAt }),
    ({ takeBack, by, at }) =>
      StoredEvent.cases.TakenBack.make({
        takeBack,
        confirm: row.id,
        by,
        at,
        counts: O.map(O.all({ removed: row.removed, restored: row.restored, kept: row.kept }), (counts) =>
          TakeBackCounts.make(counts)
        ),
        finishedAt: row.finishedAt
      })
  )
})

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

    // The import's last confirm stored under the organization, whether or not its items are written.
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
            .orderBy(...lastConfirmFirst(importBatchRow))
            .limit(1)
        )
    })
    const findRows = SqlSchema.findAll({
      Request: Asked,
      Result: S.Unknown,
      execute: (asked) => query(outcomeRowsOf(asked))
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

    // Every confirm of the import with its own Activity line and its take-back's, in one statement, so the counts and
    // the times are of one moment. A press can hold more than one line, so each join names the actions it reads: a
    // second line of one press never tells its confirm twice. The rows come in the order they were recorded.
    const findConfirms = SqlSchema.findAll({
      Request: Asked,
      Result: ConfirmRow,
      execute: ({ organizationId, importId }) =>
        query((db) =>
          db
            .select({
              id: importBatchRow.id,
              confirmedByName: importBatchRow.confirmedByName,
              confirmedAt: importBatchRow.confirmedAt,
              created: importBatchRow.created,
              updated: importBatchRow.updated,
              already: importBatchRow.already,
              notImported: importBatchRow.notImported,
              writtenAt: sql<string | null>`${writtenLine.createdAt}`.as("writtenAt"),
              takeBackId: importBatchRow.takeBackId,
              takenBackByName: importBatchRow.takenBackByName,
              takenBackAt: importBatchRow.takenBackAt,
              removed: importBatchRow.removed,
              restored: importBatchRow.restored,
              kept: importBatchRow.kept,
              finishedAt: sql<string | null>`${walkedLine.createdAt}`.as("finishedAt")
            })
            .from(importBatchRow)
            .leftJoin(
              writtenLine,
              and(
                eq(writtenLine.organizationId, importBatchRow.organizationId),
                eq(writtenLine.pressId, importBatchRow.id),
                inArray(writtenLine.action, confirmActions)
              )
            )
            .leftJoin(
              walkedLine,
              and(
                eq(walkedLine.organizationId, importBatchRow.organizationId),
                eq(walkedLine.pressId, importBatchRow.takeBackId),
                inArray(walkedLine.action, takeBackActions)
              )
            )
            .where(and(eq(importBatchRow.organizationId, organizationId), eq(importBatchRow.importId, importId)))
            .orderBy(sql`${importBatchRow}.rowid`)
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
        const { created, id, importedBy, importedAt } = newest.value
        const stamp = { confirm: id, importedBy, importedAt }
        if (O.isNone(created)) return WritingResult.make(stamp)
        const outcomes = yield* rowsOf(at)
        const counts = yield* findFixed(InForce.make(Struct.assign(at, { batch: id })))
        return WrittenResult.make({ ...stamp, outcomes, fixed: counts })
      },
      storageRefused({ step: "ImportResultStore.latest", during: "Read" })
    )

    const fixed: ImportResultStoreShape["fixed"] = Effect.fn("ImportResultStore.fixed")(
      function* (asked): Effect.fn.Return<O.Option<FixedCounts>, S.SchemaError | D1Error | Cause.NoSuchElementError> {
        const at = Asked.make({ organizationId: asked.organizationId, importId: asked.importId })
        const newest = yield* findNewest(at)
        const written = O.exists(newest, ({ id, created }) => id === asked.confirm && O.isSome(created))
        if (!written) return O.none()
        const counts = yield* findFixed(InForce.make(Struct.assign(at, { batch: asked.confirm })))
        return O.some(counts)
      },
      storageRefused({ step: "ImportResultStore.fixed", during: "Read" })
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

    const history: ImportResultStoreShape["history"] = Effect.fn("ImportResultStore.history")(
      function* (asked): Effect.fn.Return<ReadonlyArray<StoredEvent>, S.SchemaError | D1Error> {
        const rows = yield* findConfirms(Asked.make({ organizationId: asked.organizationId, importId: asked.importId }))
        return storedHistoryOf(A.map(rows, confirmReadOf))
      },
      storageRefused({ step: "ImportResultStore.history", during: "Read" })
    )

    return ImportResultStore.of({ latest, fixed, outcomes, history })
  })
).pipe(Layer.provide(Drizzle.layer))
