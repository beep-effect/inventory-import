/**
 * Today's column heading (`data-table-column-header.tsx`), carried over the table's own query and view: a menu with
 * Asc, Desc and Hide, the sort mark beside the label. The heading only says what was chosen; the screen sorts with
 * today's rule (`sortFirst`: the column first, the other keys kept, its own direction again clears it).
 *
 * @packageDocumentation
 */
import { cn } from "cn"
import { ChevronDown, ChevronUp, ChevronsUpDown, EyeOff } from "lucide-react"

import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger
} from "@inventory/ui/components/dropdown-menu"

import type { SortDirection } from "../core/Ordering/Ordering.model.ts"

/**
 * What {@link DataTableColumnHeader} takes.
 *
 * @category models
 */
export interface DataTableColumnHeaderProps {
  readonly label: string
  /** The column's direction in the sort, wherever its key stands; none when it is not sorted. */
  readonly sorted: SortDirection | "None"
  readonly canSort: boolean
  readonly canHide: boolean
  readonly onSort: (direction: SortDirection) => void
  readonly onHide: () => void
  /** Today's `justify-end` for a column of numbers. */
  readonly className?: string
  /** Today's word overrides for the menu's three items. */
  readonly labels?: {
    readonly ascending: string
    readonly descending: string
    readonly hide: string
  }
}

// The mark's place (right) comes from the dropdown menu component; here only the icon's colour.
const menuItem = "[&_svg:not([class*='text-'])]:text-muted-foreground"

const english = { ascending: "Asc", descending: "Desc", hide: "Hide" }

/**
 * A column's heading: its label alone when it can neither sort nor hide, else today's menu.
 *
 * @category components
 */
export const DataTableColumnHeader = (props: DataTableColumnHeaderProps) =>
  !props.canSort && !props.canHide ? (
    <div className={cn("truncate", props.className)}>{props.label}</div>
  ) : (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "flex h-full min-h-9 w-full min-w-0 items-center justify-between gap-1.5 px-2 hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset data-[state=open]:bg-accent rtl:flex-row-reverse [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground",
          props.className
        )}
      >
        <bdi className="truncate">{props.label}</bdi>
        {props.canSort &&
          (props.sorted === "Desc" ? <ChevronDown /> : props.sorted === "Asc" ? <ChevronUp /> : <ChevronsUpDown />)}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={0}
        className="w-36 min-w-(--radix-dropdown-menu-trigger-width) data-closed:fill-mode-forwards"
      >
        {props.canSort && (
          <>
            <DropdownMenuCheckboxItem
              className={menuItem}
              checked={props.sorted === "Asc"}
              onClick={() => props.onSort("Asc")}
            >
              <ChevronUp />
              {(props.labels ?? english).ascending}
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              className={menuItem}
              checked={props.sorted === "Desc"}
              onClick={() => props.onSort("Desc")}
            >
              <ChevronDown />
              {(props.labels ?? english).descending}
            </DropdownMenuCheckboxItem>
          </>
        )}
        {props.canHide && (
          <DropdownMenuCheckboxItem className={menuItem} checked={false} onClick={props.onHide}>
            <EyeOff />
            {(props.labels ?? english).hide}
          </DropdownMenuCheckboxItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
