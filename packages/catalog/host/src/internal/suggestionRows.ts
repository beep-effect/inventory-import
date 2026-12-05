/**
 * Which rows of `importSuggestion` read as a whole suggestion, said once in SQL for the two places that must agree: the
 * list a review reads and the count a confirm checks it against. The one thing not to break: a row the list leaves out
 * is never counted, or the import would read as busy for good.
 *
 * @packageDocumentation
 */

import type * as SqlClient from "effect/sql/SqlClient"
import type * as Statement from "effect/sql/Statement"

import type { SQL } from "drizzle-orm"
import { sql as drizzleSql } from "drizzle-orm"

import { maxModelLength } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"

import { importSuggestion } from "../ImportSuggestion.table.ts"

/**
 * The rows that read as a whole suggestion (`suggestionFromStored`): a column one with its column, at a place from the
 * first on; any other with its row; and a model's name no longer than a suggestion keeps. A row stored before one of
 * these was checked is left out, and the others still read (Benjamin, 2026-12-01: "a single bad stored suggestion is
 * dropped instead of hiding all of them").
 *
 * @category converting
 */
export const wholeSuggestion = (sql: SqlClient.SqlClient): Statement.Fragment =>
  // The cap is written into the SQL, not bound: the confirm's and the save's checks are near the values a statement may
  // bind, and a fixed number needs no binding.
  sql`(CASE WHEN kind = 'column' THEN columnIndex IS NOT NULL AND columnIndex >= 0
        ELSE rowId <> '' AND rowNumber IS NOT NULL END)
      AND (madeBy <> 'Model' OR model IS NULL OR length(model) <= ${sql.literal(String(maxModelLength))})`

/**
 * `wholeSuggestion` as a Drizzle condition over `importSuggestion`, for a select built with Drizzle.
 *
 * @category constants
 */
export const wholeSuggestionWhere: SQL = drizzleSql`(CASE WHEN ${importSuggestion.kind} = 'column'
      THEN ${importSuggestion.columnIndex} IS NOT NULL AND ${importSuggestion.columnIndex} >= 0
      ELSE ${importSuggestion.rowId} <> '' AND ${importSuggestion.rowNumber} IS NOT NULL END)
    AND (${importSuggestion.madeBy} <> 'Model' OR ${importSuggestion.model} IS NULL
      OR length(${importSuggestion.model}) <= ${drizzleSql.raw(String(maxModelLength))})`
