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
import type * as R from "effect/Record"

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

import type { SortDirection } from "@beep/table-schema/Ordering"

import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuItem,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger
} from "@inventory/ui/components/menu"

import { columnWords } from "./ColumnWords.data.ts"
import { hasFormats, headingFactsOf } from "./DataTableColumnHeader.rules.ts"
import { formatWords } from "./FormatWords.data.ts"
import { groupWords } from "./GroupWords.data.ts"
import { headingEntries } from "./HeadingMenu.rules.ts"
import type { HeadingEntry } from "./values/HeadingEntry.value.ts"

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
  <MenuSub>
    <MenuSubTrigger>
      <Type />
      {formatWords.menu}
    </MenuSubTrigger>
    <MenuSubContent className="max-h-(--available-height) w-max max-w-submenu min-w-56 overflow-y-auto">
      <MenuCheckboxItem
        value="default"
        closeOnSelect
        checked={O.isNone(props.formats.chosen)}
        onCheckedChange={() => props.formats.onChoose(O.none())}
      >
        <OptionText words={formatWords.default} preview={props.formats.defaultPreview} />
      </MenuCheckboxItem>
      {A.map(props.formats.options, (option) => (
        <MenuCheckboxItem
          key={option.id}
          value={option.id}
          closeOnSelect
          checked={O.contains(props.formats.chosen, option.id)}
          onCheckedChange={() => props.formats.onChoose(O.some(option.id))}
        >
          <OptionText words={option.words} preview={option.preview} />
        </MenuCheckboxItem>
      ))}
    </MenuSubContent>
  </MenuSub>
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
      <MenuItem onSelect={act}>
        {props.icon}
        {props.words}
      </MenuItem>
    )
  })

// The mark beside a heading's label: the column's direction in the sort, else both arrows.
const marks: R.ReadonlyRecord<SortDirection | "None", LucideIcon> = {
  Asc: ChevronUp,
  Desc: ChevronDown,
  None: ChevronsUpDown
}

// A heading with no menu: its label alone, with its type icon before it while the View list's "Type icons" is on. The
// type icon says what the label names; the label is still the heading's name, so the icon is hidden from a screen
// reader.
const DataTableColumnHeaderPlain = (props: {
  readonly heading: DataTableColumnHeaderProps
  readonly className: string | undefined
}) =>
  O.match(O.fromUndefinedOr(props.heading.typeIcon), {
    onNone: () => <div className={cn("truncate", props.className)}>{props.heading.label}</div>,
    onSome: (Icon) => (
      <div className={cn("flex min-w-0 items-center gap-1.5", props.className)}>
        <Icon aria-hidden="true" data-type-icon="" className="size-4 shrink-0 text-muted-foreground" />
        <span className="truncate">{props.heading.label}</span>
      </div>
    )
  })

// The button that opens a heading's menu: the label, its type icon before it while on, and the sort's mark.
const DataTableColumnHeaderTrigger = (props: {
  readonly heading: DataTableColumnHeaderProps
  readonly className: string | undefined
  readonly sorts: boolean
}) => {
  const Mark = marks[props.heading.sorted]
  return (
    <MenuTrigger
      // The grid's keys reach it (the table is one tab stop): never a Tab stop of its own.
      tabIndex={-1}
      data-grid-target=""
      variant="heading"
      className={cn(
        "flex h-full min-h-9 w-full min-w-0 items-center justify-between rtl:flex-row-reverse [&_svg]:size-4 [&_svg]:shrink-0",
        props.className
      )}
    >
      {O.match(O.fromUndefinedOr(props.heading.typeIcon), {
        onNone: () => <bdi className="truncate">{props.heading.label}</bdi>,
        onSome: (Icon) => (
          <span className="flex min-w-0 items-center gap-1.5">
            <Icon aria-hidden="true" data-type-icon="" />
            <bdi className="truncate">{props.heading.label}</bdi>
          </span>
        )
      })}
      {/* A plain heading with a menu carries the same mark as the others: the direction when the Sort menu sorts by
        its column, else both arrows. */}
      {props.sorts || props.heading.plain === true ? <Mark /> : null}
    </MenuTrigger>
  )
}

// Asc and Desc, each ticked while the column is sorted that way.
const DataTableColumnHeaderSort = (props: {
  readonly heading: DataTableColumnHeaderProps
  readonly labels: { readonly ascending: string; readonly descending: string }
}) => (
  <>
    <MenuCheckboxItem
      value="asc"
      closeOnSelect
      icons="muted"
      checked={props.heading.sorted === "Asc"}
      onCheckedChange={() => props.heading.onSort("Asc")}
    >
      <ChevronUp />
      {props.labels.ascending}
    </MenuCheckboxItem>
    <MenuCheckboxItem
      value="desc"
      closeOnSelect
      icons="muted"
      checked={props.heading.sorted === "Desc"}
      onCheckedChange={() => props.heading.onSort("Desc")}
    >
      <ChevronDown />
      {props.labels.descending}
    </MenuCheckboxItem>
  </>
)

// The Format submenu, where the rule lists it and the column has choices.
const DataTableColumnHeaderFormat = (props: {
  readonly heading: DataTableColumnHeaderProps
  readonly entries: ReadonlyArray<HeadingEntry>
}) =>
  A.contains(props.entries, "Format") && hasFormats(props.heading.formats) ? (
    <FormatMenu formats={props.heading.formats} />
  ) : null

// "Group by", ticked while the rows are grouped by the column, where the rule lists it and the column may group them.
const DataTableColumnHeaderGroupBy = (props: {
  readonly heading: DataTableColumnHeaderProps
  readonly entries: ReadonlyArray<HeadingEntry>
}) =>
  O.fromUndefinedOr(props.heading.grouping).pipe(
    O.filter(() => A.contains(props.entries, "GroupBy")),
    O.match({
      onNone: () => null,
      onSome: (grouping) => (
        <MenuCheckboxItem
          value="group-by"
          closeOnSelect
          icons="muted"
          checked={grouping.grouped}
          onCheckedChange={() => grouping.onToggle()}
        >
          <ListTree />
          {groupWords.groupBy}
        </MenuCheckboxItem>
      )
    })
  )

// Move left, Move right, Pin to start and Unpin, each where the rule lists it and the column can take it.
const DataTableColumnHeaderMoves = (props: {
  readonly heading: DataTableColumnHeaderProps
  readonly entries: ReadonlyArray<HeadingEntry>
}) => {
  const moves = O.fromUndefinedOr(props.heading.moves)
  return (
    <>
      <ActionItem
        action={moves.pipe(
          O.flatMap((found) => found.left),
          O.filter(() => A.contains(props.entries, "MoveLeft"))
        )}
        icon={<ArrowLeft />}
        words={columnWords.moveLeft}
      />
      <ActionItem
        action={moves.pipe(
          O.flatMap((found) => found.right),
          O.filter(() => A.contains(props.entries, "MoveRight"))
        )}
        icon={<ArrowRight />}
        words={columnWords.moveRight}
      />
      <ActionItem
        action={moves.pipe(
          O.flatMap((found) => found.pin),
          O.filter(() => A.contains(props.entries, "Pin"))
        )}
        icon={<Pin />}
        words={columnWords.pin}
      />
      <ActionItem
        action={moves.pipe(
          O.flatMap((found) => found.unpin),
          O.filter(() => A.contains(props.entries, "Unpin"))
        )}
        icon={<PinOff />}
        words={columnWords.unpin}
      />
    </>
  )
}

// A heading's menu: the entries the rule lists, in today's order.
const DataTableColumnHeaderEntries = (props: {
  readonly heading: DataTableColumnHeaderProps
  readonly entries: ReadonlyArray<HeadingEntry>
  readonly labels: { readonly ascending: string; readonly descending: string; readonly hide: string }
}) => (
  <MenuContent align="start" sideOffset={0} className="w-36 min-w-(--anchor-width)">
    {A.contains(props.entries, "Sort") && <DataTableColumnHeaderSort heading={props.heading} labels={props.labels} />}
    {A.contains(props.entries, "Hide") && (
      <MenuCheckboxItem
        value="hide"
        closeOnSelect
        icons="muted"
        checked={false}
        onCheckedChange={() => props.heading.onHide()}
      >
        <EyeOff />
        {props.labels.hide}
      </MenuCheckboxItem>
    )}
    <DataTableColumnHeaderFormat heading={props.heading} entries={props.entries} />
    <DataTableColumnHeaderGroupBy heading={props.heading} entries={props.entries} />
    <DataTableColumnHeaderMoves heading={props.heading} entries={props.entries} />
  </MenuContent>
)

/**
 * A column's heading: its label alone when its menu would hold nothing (`headingEntries`), else today's menu with the
 * entries the rule lists.
 *
 * @category constructors
 */
export const DataTableColumnHeader = ({ className, ...props }: DataTableColumnHeaderProps) => {
  // The class a caller passes (`justify-end`) is taken apart from the rest, so the design lint reads it where it is set.
  const { labels = english } = props
  const entries = headingEntries(headingFactsOf(props))
  return A.isReadonlyArrayNonEmpty(entries) ? (
    <Menu>
      <DataTableColumnHeaderTrigger heading={props} className={className} sorts={A.contains(entries, "Sort")} />
      <DataTableColumnHeaderEntries heading={props} entries={entries} labels={labels} />
    </Menu>
  ) : (
    <DataTableColumnHeaderPlain heading={props} className={className} />
  )
}
