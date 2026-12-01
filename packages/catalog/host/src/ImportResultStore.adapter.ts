/**
 * `ImportResultStore` on D1: the Result step's numbers and rows read from the tables `ImportBatches` writes,
 * `importBatchRow`, `importOutcomeRow` and `importChangeRow` (decision of 2026-11-30, "Tables of its own"), as its
 * memory twin reads the batches' twin. Today's `importBatch`, `importOutcome` and `importChange`, which the Result step
 * still reads through `ImportView`, are not read here.
 *
 * The one thing not to break: nothing is counted before it is stored (Benjamin, 2026-11-29, "No counts until
 * written"): a confirm whose counts are not written yet reads as being written, with no row, and once they are the
 * numbers are tallied from the stored outcome rows, so they add up to the file's rows. Every read names the
 * organization first, so one organization's rows are never handed to another.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import { D1Instant } from "@beep/d1/D1Instant"

import type { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import type { StoredResult } from "@inventory/catalog-domain/Draft/ImportResult.rules"
import { outcomesPageOf, rowOutcomeOf } from "@inventory/catalog-domain/Draft/ImportResult.rules"
import type { ImportResultStoreShape } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { ImportResultStore } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { BatchOutcome } from "@inventory/catalog-domain/Draft/values/BatchOutcome.value"

import { StoredOutcome } from "./ImportBatchStore.adapter.ts"

class Asked extends S.Opaque<Asked, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: S.String, importId: S.String }).annotate({
    description: "One organization's import, as a read names it"
  })
) {}

class NewestRow extends S.Opaque<NewestRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String,
    confirmedByName: S.String,
    confirmedAt: D1Instant,
    created: S.OptionFromNullOr(S.Int)
  }).annotate({ description: "An import's newest confirm: its id, who and when, and whether its counts are written" })
) {}

class InForce extends S.Opaque<InForce, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: S.String, importId: S.String, batch: S.String }).annotate({
    description: "One organization's import and the confirm the Result step shows"
  })
) {}

class FixedRow extends S.Opaque<FixedRow, { readonly brand: unique symbol }>()(
  S.Struct({ rows: S.Int, cells: S.Int }).annotate({
    description: "The rows and the cells the form-only rules changed in the rows the confirm in force wrote"
  })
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
 * @since 0.0.0
 */
export const ImportResultStoreD1: Layer.Layer<ImportResultStore, never, SqlClient.SqlClient> = Layer.effect(
  ImportResultStore,
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient

    // The newest confirm stored under the organization: by when it was recorded, then by its id, as the twin orders.
    const findNewest = SqlSchema.findOneOption({
      Request: Asked,
      Result: NewestRow,
      execute: ({
        organizationId,
        importId
      }) => sql`SELECT id, confirmedByName, confirmedAt, created FROM importBatchRow
        WHERE organizationId = ${organizationId} AND importId = ${importId}
        ORDER BY confirmedAt DESC, id DESC LIMIT 1`
    })
    const findRows = SqlSchema.findAll({
      Request: Asked,
      Result: StoredOutcome,
      execute: ({ organizationId, importId }) => sql`SELECT importId, rowNumber, part, sku, name, outcome, reason,
          decidedBy
        FROM importOutcomeRow WHERE organizationId = ${organizationId} AND importId = ${importId}
        ORDER BY rowNumber, part`
    })
    // A value a rule wrote counts where its row was created or replaced: each row once, each value once, and only
    // the confirm in force's (the one the outcome rows are of): a confirm taken back and made again wrote its own. A
    // count always reads one row.
    const findFixed = SqlSchema.findOne({
      Request: InForce,
      Result: FixedRow,
      execute: ({ organizationId, importId, batch }) => sql`SELECT COUNT(DISTINCT c.rowNumber || '.' || c.part) AS rows,
          COUNT(*) AS cells
        FROM importChangeRow c JOIN importOutcomeRow o
          ON o.organizationId = c.organizationId AND o.importId = c.importId AND o.rowNumber = c.rowNumber
            AND o.part = c.part
        WHERE c.organizationId = ${organizationId} AND c.importId = ${importId} AND c.batch = ${batch}
          AND c.how = 'appliedByRule' AND o.outcome IN ('created', 'updated')`
    })

    const rowsOf = Effect.fn("ImportResultStore.rowsOf")(function* (
      asked: Asked
    ): Effect.fn.Return<ReadonlyArray<RowOutcome>, S.SchemaError | SqlError.SqlError> {
      const rows = yield* findRows(asked)
      return A.map(rows, (row) => rowOutcomeOf(BatchOutcome.make({ ...row })))
    })

    const latest: ImportResultStoreShape["latest"] = Effect.fn("ImportResultStore.latest")(function* (
      asked
    ): Effect.fn.Return<O.Option<StoredResult>, S.SchemaError | SqlError.SqlError | Cause.NoSuchElementError> {
      const at = Asked.make({ organizationId: asked.organizationId, importId: asked.importId })
      const newest = yield* findNewest(at)
      if (O.isNone(newest)) return O.none()
      const confirm = newest.value
      const asStored = { importedBy: confirm.confirmedByName, importedAt: confirm.confirmedAt }
      if (O.isNone(confirm.created)) return O.some({ ...asStored, stored: O.none() })
      const outcomes = yield* rowsOf(at)
      const fixed = yield* findFixed(InForce.make({ ...at, batch: confirm.id }))
      return O.some({ ...asStored, stored: O.some({ outcomes, fixed: { rows: fixed.rows, cells: fixed.cells } }) })
    }, Effect.orDie)

    const outcomes: ImportResultStoreShape["outcomes"] = Effect.fn("ImportResultStore.outcomes")(function* (
      asked
    ): Effect.fn.Return<ReturnType<typeof outcomesPageOf>, S.SchemaError | SqlError.SqlError> {
      const at = Asked.make({ organizationId: asked.organizationId, importId: asked.importId })
      // Until the newest confirm's items are written there are no rows of it to page.
      const newest = yield* findNewest(at)
      const written = O.exists(newest, (confirm) => O.isSome(confirm.created))
      const rows = written ? yield* rowsOf(at) : A.empty<RowOutcome>()
      return outcomesPageOf({ rows, after: asked.after, take: asked.take })
    }, Effect.orDie)

    return ImportResultStore.of({ latest, outcomes })
  })
)
