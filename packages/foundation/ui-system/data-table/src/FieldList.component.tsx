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

/**
 * What {@link FieldList} takes: its id, the fields, and the words of its search box and of no match.
 *
 * @category models
 */
export interface FieldListProps {
  readonly id: string
  readonly columns: ReadonlyArray<{ readonly id: string; readonly label: string }>
  /** The search box's placeholder. */
  readonly searchWords: string
  /** What the list says when no field matches the search. */
  readonly noneWords: string
}

type FieldListGroupProps = {
  readonly columns: ReadonlyArray<{ readonly id: string; readonly label: string }>
}

/**
 * One group of selectable field items, each showing its label and a check indicator.
 *
 * @category constructors
 */
export const FieldListGroup = (props: FieldListGroupProps) => (
  <FacetedGroup>
    {A.map(props.columns, (column) => (
      <FacetedItem key={column.id} value={column.id} label={column.label}>
        <bdi className="truncate">{column.label}</bdi>
        <FacetedItemIndicator />
      </FacetedItem>
    ))}
  </FacetedGroup>
)

/**
 * The list of fields a menu's row picks from: a search box over them, the words said when none matches, and each
 * field by its label, the chosen one marked.
 *
 * @category constructors
 */
export const FieldList = (props: FieldListProps) => (
  <FacetedContent dir={useDirection()} id={props.id} className="w-auto max-w-80 min-w-(--anchor-width)">
    <FacetedInput placeholder={props.searchWords} />
    <FacetedList>
      <FacetedEmpty>{props.noneWords}</FacetedEmpty>
      <FieldListGroup columns={props.columns} />
    </FacetedList>
  </FacetedContent>
)
