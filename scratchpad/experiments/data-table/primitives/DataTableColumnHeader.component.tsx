/**
 * Today's column heading (`data-table-column-header.tsx`), carried over the table's own query and view: a menu with
 * Asc, Desc and Hide, the sort mark beside the label, and after them a Format submenu listing Default and the column's
 * format choices, each beside the column's first value drawn in it, then "Group by", ticked while the rows are grouped by
 * the column (never on a column that may not group them). Which of these a heading lists is `headingEntries`'s to say:
 * a heading today's table shows as a plain label lists Format and Group by alone, behind the same arrow, or is still its
 * label alone when neither applies. After them, on a heading that has a menu, Move left, Move right and Pin to start or
 * Unpin, each where its column can take it. While the View list's "Type icons" is on, the label has its column's type
 * icon before it (`typeIcon`). The heading only says what was chosen; the screen
 * sorts with today's rule (`sortFirst`: the column first, the other keys kept, its own direction again clears it) and
 * draws with the chosen format. No row reaches the heading: the screen hands it each preview as drawn.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as O from "effect/Option"

import { cn } from "cn"
import type { LucideIcon } from "lucide-react"
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  EyeOff,
  ListTree,
  Pin,
  PinOff,
  Type
} from "lucide-react"
import type * as React from "react"

import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from "@inventory/ui/components/dropdown-menu"

import type { SortDirection } from "../core/Ordering/Ordering.model.ts"
import { columnWords } from "./ColumnWords.data.ts"
import { returnFocusInPlace } from "./FocusAfterDraw.runtime.ts"
import { formatWords } from "./FormatWords.data.ts"
import { groupWords } from "./GroupWords.data.ts"
import { HeadingFacts, headingEntries } from "./HeadingMenu.rules.ts"

/**
 * One choice of the Format submenu: its id, its words, and the column's first value drawn in it (none when that value
 * could not be drawn in it).
 *
 * @category models
 */
export interface FormatOption {
  readonly id: string
  readonly words: string
  readonly preview: O.Option<string>
}

/**
 * The Format submenu of a heading: the column's choices, the one chosen (none: Default), the column's first value
 * drawn as it opened, and what choosing does.
 *
 * @category models
 */
export interface HeadingFormats {
  readonly options: ReadonlyArray<FormatOption>
  readonly chosen: O.Option<string>
  readonly defaultPreview: O.Option<React.ReactNode>
  readonly onChoose: (id: O.Option<string>) => void
}

/**
 * What moving and pinning the column does from its heading, each none where the column cannot take it (the menu then
 * lists no entry for it).
 *
 * @category models
 */
export interface HeadingMoves {
  readonly left: O.Option<() => void>
  readonly right: O.Option<() => void>
  readonly pin: O.Option<() => void>
  readonly unpin: O.Option<() => void>
}

/**
 * What {@link DataTableColumnHeader} takes.
 *
 * @category models
 */
export interface DataTableColumnHeaderProps {
  readonly label: string
  /** Today's table shows the heading as its label alone: no Asc, Desc or Hide here, whatever the column can do. */
  readonly plain?: boolean
  /** The column's direction in the sort, wherever its key stands; none when it is not sorted. */
  readonly sorted: SortDirection | "None"
  readonly canSort: boolean
  readonly canHide: boolean
  readonly onSort: (direction: SortDirection) => void
  readonly onHide: () => void
  /** The Format submenu; none (or no choices) gives the menu no Format entry. */
  readonly formats?: HeadingFormats
  /** "Group by": whether the rows are grouped by the column, and what ticking it does; none where it may not group. */
  readonly grouping?: { readonly grouped: boolean; readonly onToggle: () => void }
  /** Move left, Move right, Pin to start and Unpin; none moves or pins nothing from here. */
  readonly moves?: HeadingMoves
  /** The icon of the column's data type, drawn before the label; none at rest, so the heading reads as today's. */
  readonly typeIcon?: LucideIcon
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

// A choice's words, and beside them the column's first value drawn in it, in figures that line up.
const OptionText = (props: { readonly words: string; readonly preview: O.Option<React.ReactNode> }) => (
  <span className="flex min-w-0 flex-1 items-baseline justify-between gap-4">
    <span className="whitespace-nowrap">{props.words}</span>
    {O.match(props.preview, {
      onNone: () => null,
      onSome: (preview) => <span className="truncate text-muted-foreground tabular-nums">{preview}</span>
    })}
  </span>
)

// The Format submenu: Default first, ticked when nothing is chosen, then each choice, ticked when chosen.
const FormatMenu = (props: { readonly formats: HeadingFormats }) => (
  <DropdownMenuSub>
    <DropdownMenuSubTrigger className={menuItem}>
      <Type />
      {formatWords.menu}
    </DropdownMenuSubTrigger>
    <DropdownMenuSubContent className="max-h-(--radix-dropdown-menu-content-available-height) w-max max-w-[min(36rem,calc(100vw-2rem))] min-w-56 overflow-y-auto">
      <DropdownMenuCheckboxItem
        checked={O.isNone(props.formats.chosen)}
        onClick={() => props.formats.onChoose(O.none())}
      >
        <OptionText words={formatWords.default} preview={props.formats.defaultPreview} />
      </DropdownMenuCheckboxItem>
      {A.map(props.formats.options, (option) => (
        <DropdownMenuCheckboxItem
          key={option.id}
          checked={O.contains(props.formats.chosen, option.id)}
          onClick={() => props.formats.onChoose(O.some(option.id))}
        >
          <OptionText words={option.words} preview={option.preview} />
        </DropdownMenuCheckboxItem>
      ))}
    </DropdownMenuSubContent>
  </DropdownMenuSub>
)

// An entry that does something once, as a heading's Move or Pin: an item, not a tick, with its icon and words.
const ActionItem = (props: {
  readonly action: O.Option<() => void>
  readonly icon: React.ReactNode
  readonly words: string
}) =>
  O.match(props.action, {
    onNone: () => null,
    onSome: (act) => (
      <DropdownMenuItem onSelect={act}>
        {props.icon}
        {props.words}
      </DropdownMenuItem>
    )
  })

const hasFormats = (formats: HeadingFormats | undefined): formats is HeadingFormats =>
  formats !== undefined && A.isReadonlyArrayNonEmpty(formats.options)

/**
 * What a heading offers, read from what it is given: the one place a heading's facts are made, for its menu
 * (`headingEntries`) and for whether it is sized (`resizable`).
 *
 * @category constructors
 */
export const headingFactsOf = (props: DataTableColumnHeaderProps): HeadingFacts =>
  HeadingFacts.make({
    plain: props.plain === true,
    sortable: props.canSort,
    hideable: props.canHide,
    formats: hasFormats(props.formats),
    groups: props.grouping !== undefined,
    moveLeft: O.isSome(props.moves?.left ?? O.none()),
    moveRight: O.isSome(props.moves?.right ?? O.none()),
    pinnable: O.isSome(props.moves?.pin ?? O.none()),
    unpinnable: O.isSome(props.moves?.unpin ?? O.none())
  })

/**
 * A column's heading: its label alone when its menu would hold nothing (`headingEntries`), else today's menu with the
 * entries the rule lists.
 *
 * @category components
 */
export const DataTableColumnHeader = (props: DataTableColumnHeaderProps) => {
  const entries = headingEntries(headingFactsOf(props))
  const sorts = A.contains(entries, "Sort")
  // A plain heading with a menu carries the same mark as the others: the direction when the Sort menu sorts by its
  // column, else both arrows.
  const arrow = sorts || props.plain === true
  // The type icon says what the label names; the label is still the heading's name, so the icon is hidden from a
  // screen reader.
  const Icon = props.typeIcon
  return !A.isReadonlyArrayNonEmpty(entries) ? (
    Icon === undefined ? (
      <div className={cn("truncate", props.className)}>{props.label}</div>
    ) : (
      <div className={cn("flex min-w-0 items-center gap-1.5", props.className)}>
        <Icon aria-hidden="true" data-type-icon="" className="size-4 shrink-0 text-muted-foreground" />
        <span className="truncate">{props.label}</span>
      </div>
    )
  ) : (
    <DropdownMenu>
      <DropdownMenuTrigger
        // The grid's keys reach it (the table is one tab stop): never a Tab stop of its own.
        tabIndex={-1}
        data-grid-target=""
        className={cn(
          "flex h-full min-h-9 w-full min-w-0 items-center justify-between gap-1.5 px-2 hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset data-[state=open]:bg-accent rtl:flex-row-reverse [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground",
          props.className
        )}
      >
        {Icon === undefined ? (
          <bdi className="truncate">{props.label}</bdi>
        ) : (
          <span className="flex min-w-0 items-center gap-1.5">
            <Icon aria-hidden="true" data-type-icon="" />
            <bdi className="truncate">{props.label}</bdi>
          </span>
        )}
        {arrow &&
          (props.sorted === "Desc" ? <ChevronDown /> : props.sorted === "Asc" ? <ChevronUp /> : <ChevronsUpDown />)}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={0}
        className="w-36 min-w-(--radix-dropdown-menu-trigger-width) data-closed:fill-mode-forwards"
        onCloseAutoFocus={returnFocusInPlace}
      >
        {sorts && (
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
        {A.contains(entries, "Hide") && (
          <DropdownMenuCheckboxItem className={menuItem} checked={false} onClick={props.onHide}>
            <EyeOff />
            {(props.labels ?? english).hide}
          </DropdownMenuCheckboxItem>
        )}
        {A.contains(entries, "Format") && hasFormats(props.formats) && <FormatMenu formats={props.formats} />}
        {A.contains(entries, "GroupBy") && props.grouping !== undefined && (
          <DropdownMenuCheckboxItem
            className={menuItem}
            checked={props.grouping.grouped}
            onClick={props.grouping.onToggle}
          >
            <ListTree />
            {groupWords.groupBy}
          </DropdownMenuCheckboxItem>
        )}
        {A.contains(entries, "MoveLeft") && (
          <ActionItem action={props.moves?.left ?? O.none()} icon={<ArrowLeft />} words={columnWords.moveLeft} />
        )}
        {A.contains(entries, "MoveRight") && (
          <ActionItem action={props.moves?.right ?? O.none()} icon={<ArrowRight />} words={columnWords.moveRight} />
        )}
        {A.contains(entries, "Pin") && (
          <ActionItem action={props.moves?.pin ?? O.none()} icon={<Pin />} words={columnWords.pin} />
        )}
        {A.contains(entries, "Unpin") && (
          <ActionItem action={props.moves?.unpin ?? O.none()} icon={<PinOff />} words={columnWords.unpin} />
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
