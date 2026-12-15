// How the server turns a row of a staged file into records. The one thing a reader must not break: the screen
// reviews with the domain's `recordsOfRow` too, so this stays that function in the app. Change the function in
// src/domain/RecordImport.ts, never this default: a different one here would make the server and the screen
// disagree about which records a file holds. A test provides its own to try a file whose rows hold several.
import { Context } from "effect"
import { type RecordsOfRow as RecordsOfRowShape, recordsOfRow } from "../domain/RecordImport.ts"

/**
 * How a row of a staged file becomes records on the server: `recordsOfRow` from the domain unless a test provides
 * another, so the confirm writes exactly the records the review screen showed.
 */
export const RecordsOfRow = Context.Reference<RecordsOfRowShape>("outside-grade/server/ImportShape/RecordsOfRow", {
  defaultValue: () => recordsOfRow
})
