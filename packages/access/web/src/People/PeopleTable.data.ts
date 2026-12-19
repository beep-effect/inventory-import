/**
 * The People table's definition, read from the annotation on its row ({@link PeopleRow}), checked against the
 * row and the People kit ({@link peopleKit}): the floor's cells and offers, with the name and the role drawn by
 * People's own cells.
 *
 * @packageDocumentation
 */

import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { TableKeep } from "@beep/table-schema/TableAddress"

import { PeopleRow } from "@inventory/access-contract/People/values/PeopleRow.value"
import { checkDefinition } from "@inventory/data-table/Definition.rules"
import { floorKit } from "@inventory/data-table/FloorKit.data"
import type { HeldTableWords } from "@inventory/data-table/HeldTable.rules"
import { Kit } from "@inventory/data-table/Kit.rules"
import { Metadata } from "@inventory/data-table/Metadata.rules"
import { NamedCell } from "@inventory/data-table/NamedCell.rules"
import { withDefinition } from "@inventory/data-table/Table.rules"
import { definitionFromAnnotations } from "@inventory/data-table/TableAnnotations.rules"
import { MemberId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"
import { DisplayName } from "@inventory/kernel/Text"

import { roleWords } from "../Access.data.ts"
import { PeopleTableJoined, PeopleTableName, PeopleTableRole } from "./PeopleTable.component.tsx"

/**
 * {@link floorKit} with the cells named by {@link PeopleRow}. {@link PeopleTableName} marks the signed-in member
 * with "(you)". {@link PeopleTableRole} lets admins choose a role. The quick filter, filter menu and search use
 * {@link roleWords} for role labels. {@link PeopleTableJoined} shows a medium date with the full date and time
 * on hover.
 *
 * @category constants
 */
export const peopleKit = Kit.withCells(floorKit, {
  PersonName: NamedCell.reading({ memberId: MemberId }, DisplayName, PeopleTableName),
  PersonRole: NamedCell.reading({ memberId: MemberId }, Role, PeopleTableRole, (role) => roleWords[role]),
  PersonJoined: NamedCell.reading({}, S.DateTimeUtc, PeopleTableJoined)
})

/**
 * Where People keeps its search, order and filters: in the address through {@link TableKeep}, as the list kept
 * them, under no prefix.
 *
 * @category constants
 */
export const peopleKeep = TableKeep.cases.Address.make({ prefix: "" })

/**
 * {@link Metadata.fromSchema} reads {@link PeopleRow} using the value types from {@link peopleKit}.
 * The member ID is the row key and the name is its title.
 *
 * @category constants
 */
export const peopleMetadata = Metadata.fromSchema(PeopleRow, peopleKit.valueTypes, {
  primaryKey: "memberId",
  titleProperty: "name"
})

/**
 * The table People opens with, read by {@link definitionFromAnnotations} from the annotation on
 * {@link PeopleRow} with the address settings from {@link peopleKeep}.
 *
 * @category constants
 */
export const peopleDefinition = definitionFromAnnotations(PeopleRow, peopleKeep)

/**
 * {@link withDefinition} builds the table after {@link checkDefinition} checks {@link peopleDefinition}
 * against {@link peopleMetadata} and {@link peopleKit}.
 *
 * @category constants
 */
export const peopleTable = Result.flatMap(peopleDefinition, (definition) =>
  withDefinition(peopleMetadata, peopleKit, (metadata) => checkDefinition(definition, metadata, peopleKit))
)

/**
 * The {@link HeldTableWords} the People table shows in its search box, count line and empty states.
 *
 * @category constants
 */
export const peopleWords: HeldTableWords = {
  noun: { one: "person", many: "people" },
  search: "Search people",
  noneMatch: "Nothing matches these filters.",
  noneMatchSearch: { before: "Nothing matches “", after: "”", withFilters: " with these filters", end: "." },
  clearSearch: "Clear the search",
  showAll: "Show all",
  none: "Nobody is here yet."
}
