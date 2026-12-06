/**
 * The columns people chose and what a review reads of stored items: a part of `ImportStore.adapter.ts`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, desc, eq, sql } from "drizzle-orm"

import type { D1Error } from "@beep/d1/D1Error"

import type { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import { ownValue } from "@inventory/kernel/Invariant"

import { importBatch } from "../ImportBatch.table.ts"
import { importChange } from "../ImportChange.table.ts"
import { importOutcome } from "../ImportOutcome.table.ts"
import type { ImportStoreKit } from "./importKit.ts"
import { Scope } from "./importKit.ts"
import type { ImportReads } from "./importReads.ts"
import { storageRefused } from "./storage.ts"

/**
 * What `columnsOf` gives: the member that reads the chosen columns, the reads of stored items, and the count of
 * what rules fixed.
 *
 * @category models
 */
export interface ImportColumns extends Pick<ImportStoreShape, "choices" | "createdRows" | "storedAmong"> {
  readonly findFixed: (
    request: Scope
  ) => Effect.Effect<
    { readonly rows: number; readonly cells: number },
    S.SchemaError | D1Error | Cause.NoSuchElementError
  >
}

/**
 * The member that reads the chosen columns, and the reads of stored items.
 *
 * @category constructors
 */
export const columnsOf = (
  deps: ImportStoreKit & Pick<ImportReads, "findCreatedRows" | "findStored">
): ImportColumns => {
  const { query, ChoicesJson, textPieces, findCreatedRows, findStored } = deps

  // -- Columns ---------------------------------------------------------------------------------------------------

  const choices = Effect.fn("Imports.choices")(function* (
    draft: Draft
  ): Effect.fn.Return<ReadonlyArray<MappingChoice>, S.SchemaError> {
    return yield* ChoicesJson.decodeEffect(draft.choicesJson)
  }, ownValue("Imports.choices: the import's stored choices did not read as ChoicesJson"))

  const createdRows: ImportStoreShape["createdRows"] = dual(
    2,
    Effect.fn("Imports.createdRows")(
      function* (
        importId: string,
        organizationId: OrganizationId
      ): Effect.fn.Return<
        ReadonlyArray<{ readonly rowNumber: number; readonly part: number }>,
        S.SchemaError | SqlError.SqlError | D1Error
      > {
        return yield* findCreatedRows(Scope.make({ org: organizationId, id: importId }))
      },
      storageRefused({ step: "Imports.createdRows", during: "Read" })
    )
  )

  const storedAmong: ImportStoreShape["storedAmong"] = dual(
    2,
    Effect.fn("Imports.storedAmong")(
      function* (
        keys: ReadonlyArray<string>,
        organizationId: OrganizationId
      ): Effect.fn.Return<ReadonlyArray<StoredItem>, S.SchemaError | SqlError.SqlError | D1Error> {
        // The keys travel as one JSON value per piece, each piece its own statement of two bound values.
        const pieces = yield* textPieces(keys)
        const found = yield* Effect.forEach(pieces, (some) => findStored({ org: organizationId, keys: some }), {
          concurrency: 1
        })
        return A.flatten(found)
      },
      storageRefused({ step: "Imports.storedAmong", during: "Read" })
    )
  )

  // Only the changes of the confirm in force, the newest (the outcome rows are its): a confirm taken back and made
  // again wrote its own, and the result never adds the two up.
  const findFixed = SqlSchema.findOne({
    Request: Scope,
    Result: S.Struct({ rows: S.Int, cells: S.Int }),
    execute: ({ org, id }) =>
      query((db) =>
        db
          .select({
            rows: sql`COUNT(DISTINCT ${importChange.rowNumber} || '.' || ${importChange.part})`,
            cells: sql`COUNT(*)`
          })
          .from(importChange)
          .innerJoin(
            importOutcome,
            and(
              eq(importOutcome.organizationId, importChange.organizationId),
              eq(importOutcome.importId, importChange.importId),
              eq(importOutcome.rowNumber, importChange.rowNumber),
              eq(importOutcome.part, importChange.part)
            )
          )
          .where(
            and(
              eq(importChange.organizationId, org),
              eq(importChange.importId, id),
              sql`${importChange.how} IN ('AppliedByRule', 'appliedByRule')`,
              sql`${importOutcome.outcome} IN ('Created', 'Updated')`,
              eq(
                importChange.batchId,
                sql`${db
                  .select({ id: importBatch.id })
                  .from(importBatch)
                  .where(and(eq(importBatch.organizationId, org), eq(importBatch.importId, id)))
                  .orderBy(desc(importBatch.confirmedAt), desc(importBatch.id))
                  .limit(1)}`
              )
            )
          )
      )
  })

  return { choices, createdRows, storedAmong, findFixed }
}
