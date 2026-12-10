/**
 * The Result table's definition, read from the annotation on its row (`ResultRow`), checked against the row and the
 * Result kit: the floor's cells and offers, with the name, status pill, SKU code and split row number drawn by
 * Result's own cells.
 *
 * @packageDocumentation
 */

import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { TableKeep } from "@beep/table-schema/TableAddress"

import { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import { ResultRow } from "@inventory/catalog-contract/Import/values/ResultRow.value"
import { RowNumber } from "@inventory/catalog-contract/values/RowNumber.value"
import { checkDefinition } from "@inventory/data-table/Definition.rules"
import { floorKit } from "@inventory/data-table/FloorKit.data"
import type { HeldTableWords } from "@inventory/data-table/HeldTable.rules"
import { Kit } from "@inventory/data-table/Kit.rules"
import { Metadata } from "@inventory/data-table/Metadata.rules"
import { NamedCell } from "@inventory/data-table/NamedCell.rules"
import { withDefinition } from "@inventory/data-table/Table.rules"
import { definitionFromAnnotations } from "@inventory/data-table/TableAnnotations.rules"

import { importWords } from "../Import/ImportWords.data.ts"
import { ResultTableName, ResultTableRowNumber, ResultTableSku, ResultTableStatus } from "./ResultTable.component.tsx"

/**
 * The floor, with the cells Result's row names: the item's name, its outcome status read in its words wherever a
 * value is said (the quick filter, the filter menu, the search), its SKU as code, and its row number with its split
 * part when it has one.
 *
 * @category constants
 */
export const resultKit = Kit.withCells(floorKit, {
  ResultName: NamedCell.of(S.String, ResultTableName),
  ResultStatus: NamedCell.of(OutcomeKind, ResultTableStatus, (outcome) => importWords[outcome]),
  ResultSku: NamedCell.of(S.String, ResultTableSku),
  ResultRowNumber: NamedCell.reading({ part: S.Option(S.Int) }, RowNumber, ResultTableRowNumber)
})

/**
 * Where Result keeps its search, order and filters: local to the step, never in the page's address.
 *
 * @category constants
 */
export const resultKeep = TableKeep.cases.Local.make({})

/**
 * The row as the table reads it: the row's id its key, the name its title.
 *
 * @category constants
 */
export const resultMetadata = Metadata.fromSchema(ResultRow, resultKit.valueTypes, {
  primaryKey: "id",
  titleProperty: "name"
})

/**
 * The table Result opens with, as its row declares it.
 *
 * @category constants
 */
export const resultDefinition = definitionFromAnnotations(ResultRow, resultKeep)

/**
 * The checked table: the annotation read, then checked against the row and the kit.
 *
 * @category constants
 */
export const resultTable = Result.flatMap(resultDefinition, (definition) =>
  withDefinition(resultMetadata, resultKit, (metadata) => checkDefinition(definition, metadata, resultKit))
)

/**
 * The words the Result table shows in its search box, count line and empty states.
 *
 * @category constants
 */
export const resultWords: HeldTableWords = {
  noun: { one: "row", many: "rows" },
  search: "Search rows",
  noneMatch: "No rows match these filters.",
  noneMatchSearch: { before: "No rows match “", after: "”", withFilters: " with these filters", end: "." },
  clearSearch: "Clear the search",
  showAll: "Show all",
  none: "No rows here."
}
