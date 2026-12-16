/**
 * The confirmed imports' list as a table of constants: the status words, the columns (each cell that draws more than
 * a word is a component of `PastImportsTable.component.tsx`) and the caption. The one thing a reader must not break:
 * the items column counts the server's stored items, so each line says what was actually written.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import type * as R from "effect/Record"

import type { PastImport } from "@inventory/catalog-contract/Import/values/PastImport.value"
import { when } from "@inventory/ui/Dates.rules"
import type { ListColumn } from "@inventory/ui/ListTable.component"
import type { Tone } from "@inventory/ui/StatusPill.component"

import { PastImportsTableFile, PastImportsTableStatus, PastImportsTableWhen } from "./PastImportsTable.component.tsx"

/**
 * The words and the tone of each status a confirmed import can have.
 *
 * @category constants
 */
export const pastImportStatusWords: R.ReadonlyRecord<
  PastImport["status"],
  { readonly words: string; readonly tone: Tone }
> = {
  Imported: { words: "Imported", tone: "Success" },
  TakenBack: { words: "Taken back", tone: "Neutral" },
  // Confirmed once, then opened again to finish the rows it left out.
  Open: { words: "Opened again", tone: "Warning" }
}

const whole = new Intl.NumberFormat("en-US")

/** The file's name, linking to the import's result: what it imported, the rows it left out, the take-back. */
const fileColumn: ListColumn<PastImport> = {
  width: O.none(),
  id: "file",
  label: "File",
  value: O.some((past) => past.fileName),
  cell: O.some(PastImportsTableFile),
  title: O.some((past) => `Open the result of ${past.fileName}`)
}

const statusColumn: ListColumn<PastImport> = {
  title: O.none(),
  id: "status",
  label: "Status",
  width: O.some(128),
  value: O.some((past) => pastImportStatusWords[past.status].words),
  cell: O.some((past) => PastImportsTableStatus(pastImportStatusWords[past.status])),
  facet: true
}

const itemsColumn: ListColumn<PastImport> = {
  id: "items",
  label: "Items",
  width: O.some(88),
  align: "right",
  value: O.some((past) => past.items),
  cell: O.some((past) => whole.format(past.items)),
  title: O.some((past) => `${whole.format(past.items)} items in the system came from this file`),
  searchable: false
}

const notImportedColumn: ListColumn<PastImport> = {
  title: O.none(),
  id: "notImported",
  label: "Not imported",
  width: O.some(116),
  align: "right",
  value: O.some((past) => past.notImported),
  cell: O.some((past) => whole.format(past.notImported)),
  searchable: false
}

const rowsColumn: ListColumn<PastImport> = {
  title: O.none(),
  id: "rows",
  label: "Rows",
  width: O.some(80),
  align: "right",
  value: O.some((past) => past.rowCount),
  cell: O.some((past) => whole.format(past.rowCount)),
  searchable: false
}

const byColumn: ListColumn<PastImport> = {
  title: O.none(),
  cell: O.none(),
  id: "by",
  label: "Confirmed by",
  width: O.some(160),
  value: O.some((past) => past.confirmedByName),
  facet: true
}

const whenColumn: ListColumn<PastImport> = {
  id: "when",
  label: "When",
  width: O.some(132),
  value: O.some((past) => DateTime.formatIso(past.confirmedAt)),
  cell: O.some(PastImportsTableWhen),
  title: O.some((past) => when(past.confirmedAt)),
  searchable: false
}

/**
 * Every column, for Activity's full width.
 *
 * @category constants
 */
export const pastImportColumns: ReadonlyArray<ListColumn<PastImport>> = [
  fileColumn,
  statusColumn,
  itemsColumn,
  notImportedColumn,
  rowsColumn,
  byColumn,
  whenColumn
]

/**
 * The few that fit the first screen's narrow column.
 *
 * @category constants
 */
export const pastImportColumnsShort: ReadonlyArray<ListColumn<PastImport>> = [
  fileColumn,
  statusColumn,
  itemsColumn,
  whenColumn
]

/**
 * What the imports list is, for its caption and its skeleton.
 *
 * @category constants
 */
export const pastImportsCaption = "Imports that were confirmed"
