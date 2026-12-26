/**
 * The columns people chose and what a review reads of stored items: a part of `ImportStore.adapter.ts`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import type * as S from "effect/Schema"
import type * as SqlError from "effect/sql/SqlError"

import type { D1Error } from "@beep/d1/D1Error"

import type { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import { ownValue } from "@inventory/kernel/Invariant"

import type { ImportStoreKit } from "./importKit.ts"
import { Scope } from "./importKit.ts"
import type { ImportReads } from "./importReads.ts"
import { itemOfRow } from "./itemRowReads.ts"
import { storageRefused } from "./storage.ts"

/**
 * What `columnsOf` gives: the member that reads the chosen columns, and the reads of stored items.
 *
 * @category models
 */
export interface ImportColumns extends Pick<ImportStoreShape, "choices" | "createdRows" | "storedAmong"> {}

/**
 * The member that reads the chosen columns, and the reads of stored items.
 *
 * @category constructors
 */
export const columnsOf = (
  deps: ImportStoreKit & Pick<ImportReads, "findCreatedRows" | "findStored">
): ImportColumns => {
  const { ChoicesJson, textPieces, findCreatedRows, findStored } = deps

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
        return A.map(A.flatten(found), itemOfRow)
      },
      storageRefused({ step: "Imports.storedAmong", during: "Read" })
    )
  )

  return { choices, createdRows, storedAmong }
}
