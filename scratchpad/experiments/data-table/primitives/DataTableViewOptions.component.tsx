/**
 * Today's View list (`data-table-view-options.tsx`), carried over the table's own view: every column that can be
 * hidden, ticked while shown, searched by its name; after them, apart, the coverage line's switch.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"

import { Settings2 } from "lucide-react"

import { Button } from "@inventory/ui/components/button"
import { useDirection } from "@inventory/ui/components/direction"
import {
  Faceted,
  FacetedContent,
  FacetedEmpty,
  FacetedGroup,
  FacetedInput,
  FacetedItem,
  FacetedItemIndicator,
  FacetedList,
  FacetedSeparator,
  FacetedTrigger
} from "@inventory/ui/components/faceted"

/**
 * One column the View list offers.
 *
 * @category models
 */
export interface ViewColumn {
  readonly id: string
  readonly label: string
  readonly shown: boolean
}

/**
 * What {@link DataTableViewOptions} takes.
 *
 * @category models
 */
export interface DataTableViewOptionsProps {
  readonly columns: ReadonlyArray<ViewColumn>
  readonly onToggle: (id: string) => void
  /** The coverage line under the headings: its words, whether it is on, and its switch; none offers no switch. */
  readonly coverage?: {
    readonly label: string
    readonly on: boolean
    readonly onSwitch: () => void
  }
  /** Today's word overrides. */
  readonly labels?: {
    readonly view: string
    readonly trigger: string
    readonly dialog: string
    readonly search: string
    readonly empty: string
  }
}

const english = {
  view: "View",
  trigger: "View columns",
  dialog: "Columns",
  search: "Search columns...",
  empty: "No columns found."
}

/**
 * The View button and its list of columns.
 *
 * @category components
 */
// The switch's value in the list: no column's name is written this way.
const coverageValue = "\u0000coverage"

export const DataTableViewOptions = (props: DataTableViewOptionsProps) => {
  const dir = useDirection()
  const words = props.labels ?? english
  const coverage = props.coverage
  const shown = A.map(
    A.filter(props.columns, (column) => column.shown),
    (column) => column.id
  )
  return (
  <Faceted multiple value={coverage?.on === true ? A.append(shown, coverageValue) : shown}>
    <FacetedTrigger asChild>
      <Button aria-label={words.trigger} variant="outline" className="ms-auto">
        <Settings2 className="text-muted-foreground" />
        {words.view}
      </Button>
    </FacetedTrigger>
    <FacetedContent aria-label={words.dialog} dir={dir} align="end" className="w-44">
      <FacetedInput placeholder={words.search} />
      <FacetedList>
        <FacetedEmpty>{words.empty}</FacetedEmpty>
        <FacetedGroup>
          {A.map(props.columns, (column) => (
            <FacetedItem key={column.id} value={column.id} onSelect={() => props.onToggle(column.id)}>
              <bdi className="truncate">{column.label}</bdi>
              <FacetedItemIndicator />
            </FacetedItem>
          ))}
        </FacetedGroup>
        {coverage === undefined ? null : (
          <>
            <FacetedSeparator />
            <FacetedGroup>
              <FacetedItem value={coverageValue} keywords={[coverage.label]} onSelect={coverage.onSwitch}>
                {coverage.label}
                <FacetedItemIndicator />
              </FacetedItem>
            </FacetedGroup>
          </>
        )}
      </FacetedList>
    </FacetedContent>
  </Faceted>
  )
}
