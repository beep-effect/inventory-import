/**
 * The Match table's definition, read from the annotation on its row (`MatchRow`), checked against the row and the
 * Match kit: the floor's cells and offers, with the field, file-column select and match-method cells drawn by
 * Match's own cells.
 *
 * @packageDocumentation
 */

import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { TableKeep } from "@beep/table-schema/TableAddress"

import { MatchHow } from "@inventory/catalog-contract/Import/values/MatchHow.value"
import { MatchRow } from "@inventory/catalog-contract/Import/values/MatchRow.value"
import { Field, fieldLabels } from "@inventory/catalog-contract/values/Field.value"
import { checkDefinition } from "@inventory/data-table/Definition.rules"
import { floorKit } from "@inventory/data-table/FloorKit.data"
import type { HeldTableWords } from "@inventory/data-table/HeldTable.rules"
import { Kit } from "@inventory/data-table/Kit.rules"
import { Metadata } from "@inventory/data-table/Metadata.rules"
import { NamedCell } from "@inventory/data-table/NamedCell.rules"
import { withDefinition } from "@inventory/data-table/Table.rules"
import { definitionFromAnnotations } from "@inventory/data-table/TableAnnotations.rules"

import { howWords } from "./MatchStep.data.ts"
import { MatchTableField, MatchTableFileColumn, MatchTableHow } from "./MatchTable.component.tsx"

/**
 * The floor, with the cells Match's row names: the field with its Required pill, the file column picker, and how it
 * was matched read in its words wherever a value is said (the quick filter, the filter menu, the search).
 *
 * @category constants
 */
export const matchKit = Kit.withCells(floorKit, {
  MatchField: NamedCell.of(Field, MatchTableField, (field) => fieldLabels[field]),
  MatchFileColumn: NamedCell.reading({ field: Field, columnIndex: S.Option(S.Int) }, S.String, MatchTableFileColumn),
  MatchHow: NamedCell.of(MatchHow, MatchTableHow, (how) => howWords[how])
})

/**
 * Where Match keeps its search, order and filters: local to the step, never in the page's address.
 *
 * @category constants
 */
export const matchKeep = TableKeep.cases.Local.make({})

/**
 * The row as the table reads it: the field its key and its title.
 *
 * @category constants
 */
export const matchMetadata = Metadata.fromSchema(MatchRow, matchKit.valueTypes, {
  primaryKey: "field",
  titleProperty: "field"
})

/**
 * The table Match opens with, as its row declares it.
 *
 * @category constants
 */
export const matchDefinition = definitionFromAnnotations(MatchRow, matchKeep)

/**
 * The checked table: the annotation read, then checked against the row and the kit.
 *
 * @category constants
 */
export const matchTable = Result.flatMap(matchDefinition, (definition) =>
  withDefinition(matchMetadata, matchKit, (metadata) => checkDefinition(definition, metadata, matchKit))
)

/**
 * The words the Match table shows in its search box, count line and empty states.
 *
 * @category constants
 */
export const matchWords: HeldTableWords = {
  noun: { one: "field", many: "fields" },
  search: "Search fields",
  noneMatch: "No fields match these filters.",
  noneMatchSearch: { before: "No fields match “", after: "”", withFilters: " with these filters", end: "." },
  clearSearch: "Clear the search",
  showAll: "Show all",
  none: "This file has no columns."
}
