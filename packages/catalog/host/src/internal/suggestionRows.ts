/**
 * Which rows of `importSuggestion` read as a whole suggestion, said once in SQL for the two places that must agree: the
 * list a review reads and the count a confirm checks it against. The one thing not to break: a row the list leaves out
 * is never counted, or the import would read as busy for good.
 *
 * @packageDocumentation
 */

import type { SQL } from "drizzle-orm"
import { sql } from "drizzle-orm"

import { maxModelLength } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"

import { importSuggestion } from "../ImportSuggestion.table.ts"

/**
 * The rows that read as a whole suggestion (`suggestionFromStored`), as a Drizzle condition over `importSuggestion`: a
 * column one with its column, at a place from the first on; any other with its row; and a model's name no longer than
 * a suggestion keeps. A row stored before one of these was checked is left out, and the others still read (Benjamin,
 * 2026-12-01: "a single bad stored suggestion is dropped instead of hiding all of them"). The cap is written into the
 * SQL, not bound: the confirm's and the save's checks are near the values a statement may bind, and a fixed number
 * needs no binding.
 *
 * @category constants
 */
export const wholeSuggestionWhere: SQL = sql`(CASE WHEN ${importSuggestion.kind} = 'column'
      THEN ${importSuggestion.columnIndex} IS NOT NULL AND ${importSuggestion.columnIndex} >= 0
      ELSE ${importSuggestion.rowId} <> '' AND ${importSuggestion.rowNumber} IS NOT NULL END)
    AND (${importSuggestion.madeBy} <> 'Model' OR ${importSuggestion.model} IS NULL
      OR length(${importSuggestion.model}) <= ${sql.raw(String(maxModelLength))})`
