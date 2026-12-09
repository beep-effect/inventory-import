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

/** What the field list is given: its id, the fields, and the words of its search box and of no match. */
type FieldListProps = {
  readonly id: string
  readonly columns: ReadonlyArray<{ readonly id: string; readonly label: string }>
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
  <FacetedContent dir={useDirection()} id={props.id} className="w-auto max-w-80 min-w-(--radix-popover-trigger-width)">
    <FacetedInput placeholder={props.searchWords} />
    <FacetedList>
      <FacetedEmpty>{props.noneWords}</FacetedEmpty>
      <FacetedGroup>
        {A.map(props.columns, (column) => (
          <FacetedItem key={column.id} value={column.id} keywords={[column.label]}>
            <bdi className="truncate">{column.label}</bdi>
            <FacetedItemIndicator />
          </FacetedItem>
        ))}
      </FacetedGroup>
    </FacetedList>
  </FacetedContent>
)
