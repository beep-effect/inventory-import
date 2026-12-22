/**
 * The Match table's bindings: its rows projected from one import's column mapping, and the held-table binding keyed by
 * the import.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import type { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { matchedColumn } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { MatchRow } from "@inventory/catalog-contract/Import/values/MatchRow.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { readerLanguage } from "@inventory/client/Reader.atoms"
import { heldTableOf } from "@inventory/data-table/HeldTable.atoms"

import { matchTable, matchWords } from "./MatchTable.data.ts"

/**
 * One `ColumnMatch` projected to the row the Match table reads.
 *
 * @category converting
 */
export const matchRowOf = (input: { readonly entry: ColumnMatch; readonly table: StagedTable }): MatchRow => {
  const picked = matchedColumn(input.entry)
  const fileColumn = picked.pipe(
    O.flatMap((column) => A.findFirst(input.table.columns, (candidate) => candidate.index === column.index)),
    O.match({
      onNone: () =>
        O.match(picked, {
          onNone: () => "None",
          onSome: (column) => column.header
        }),
      onSome: (column) => `${column.letter}: ${column.label}`
    })
  )
  const examples = picked.pipe(
    O.map((column) => column.examples),
    O.filter(A.isReadonlyArrayNonEmpty),
    O.map((values) => A.join(values, " · "))
  )
  return MatchRow.make({
    field: input.entry.field,
    columnIndex: O.map(picked, (column) => column.index),
    fileColumn,
    how: input.entry.how,
    examples
  })
}

/**
 * The rows of one import's Match table, written by `MatchStep` whenever its mapping changes.
 *
 * @category constructors
 */
export const matchRowsOf = perKey((_id: ImportId | "offline") => Atom.make<ReadonlyArray<MatchRow>>([]))

// The match rows are already held when the step draws.
const notWorking = Atom.make(false)

// The page's gutters and the table's frame: what the table cannot use of the page beside its columns, as on Result.
const aroundTable = 74

/**
 * The Match table's binding for one import, made once per import so its query and view stay as the person set them.
 *
 * @category constructors
 */
export const matchBindingOf = perKey((id: ImportId | "offline") =>
  Result.map(matchTable, (table) =>
    heldTableOf({
      id: `match-${id}`,
      label: "Fields of an item and the file columns",
      table,
      rows: matchRowsOf(id),
      locale: readerLanguage,
      around: aroundTable,
      words: matchWords,
      display: [],
      pageKeys: [],
      working: notWorking
    })
  )
)
