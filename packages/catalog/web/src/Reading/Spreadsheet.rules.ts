/**
 * The one door to the spreadsheet reader. Importing this costs the first page load nothing: the reader and the CSV and XLSX parsers
 * are separate chunks fetched when a file is chosen. Import types from the domain, values from here.
 * The upload's worker (Reader.main.ts) does not come through here: it reads SpreadsheetReader.rules.ts itself, since
 * it is a bundle of its own. This door is for the tests and the app's server-side test support.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { SpreadsheetTable } from "@inventory/catalog-domain/values/SpreadsheetTable.value"
import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { loadChunk } from "@inventory/client/Chunk.browser"
import type { FileMoved } from "@inventory/client/File.browser"

import type { ReadSpreadsheetInput } from "./SpreadsheetReader.rules.ts"

/**
 * The progress reported while decoding a spreadsheet.
 *
 * @category models
 */
export type { ReadProgress } from "./SpreadsheetReader.rules.ts"

/**
 * The file and read options passed to the spreadsheet reader.
 *
 * @category models
 */
export type { ReadSpreadsheetInput } from "./SpreadsheetReader.rules.ts"

/**
 * Reads a chosen .csv or .xlsx into one table, or fails with a `FileProblem`: what is wrong with the file and what
 * to do, for the person; `FileMoved` when the file changed on disk after it was chosen; `ChunkNotLoaded` when the
 * reader's code could not be fetched (a newer version is out). Pass `sheet` when the person picks another sheet of the
 * same workbook.
 *
 * @category programs
 */
export const readSpreadsheet = (
  input: ReadSpreadsheetInput
): Effect.Effect<SpreadsheetTable, FileProblem | FileMoved | ChunkNotLoaded> =>
  Effect.flatMap(
    loadChunk(() => import("./SpreadsheetReader.rules.ts")),
    (reader) => reader.readSpreadsheet(input)
  ).pipe(Effect.catchTag("RefusedFile", ({ problem }) => Effect.fail(problem)))
