/**
 * The searchable list of a table's fields that a sort or a grouping picks its column from.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import { useDirection } from "@inventory/ui/components/direction"
import {
  FacetedContent,
  FacetedEmpty,
  FacetedGroup,
  FacetedInput,
  FacetedItem,
  FacetedItemIndicator,
  FacetedList
} from "@inventory/ui/components/faceted"

/** A field as the list shows it: its column's id and its label. */
type Field = { readonly id: string; readonly label: string }

/**
 * Each field by its label, the chosen one marked: the group a field list and a view's column list both show.
 *
 * @category components
 */
export const FieldItems = (props: { readonly columns: ReadonlyArray<Field> }) => (
  <FacetedGroup>
    {A.map(props.columns, (column) => (
      <FacetedItem key={column.id} value={column.id} label={column.label}>
        <bdi className="truncate">{column.label}</bdi>
        <FacetedItemIndicator />
      </FacetedItem>
    ))}
  </FacetedGroup>
)

/** What the field list is given: the fields, and the words of its search box and of no match. */
type FieldListProps = {
  readonly columns: ReadonlyArray<Field>
  readonly searchWords: string
  readonly noneWords: string
}

/**
 * The list of fields a menu's row picks from: a search box over them, the words said when none matches, and each
 * field by its label, the chosen one marked.
 *
 * @category components
 */
export const FieldList = (props: FieldListProps) => (
  <FacetedContent dir={useDirection()} className="w-auto max-w-80 min-w-(--anchor-width)">
    <FacetedInput placeholder={props.searchWords} />
    <FacetedList>
      <FacetedEmpty>{props.noneWords}</FacetedEmpty>
      <FieldItems columns={props.columns} />
    </FacetedList>
  </FacetedContent>
)
