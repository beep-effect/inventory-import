/**
 * The Group menu, made from the sort menu's parts (`DataTableSortMenu.component.tsx`): a Group button with how many
 * columns group the rows (its icon alone while nothing is grouped), and a popover of those columns, outermost first, each changed from a field list, removed with
 * the bin or Backspace and dragged by the grip, then "Add grouping" and "Reset grouping". A grouping has no direction:
 * the groups come in the column's own order. The columns are the view's own (`groupBy`); the screen writes them back.
 *
 * @packageDocumentation
 */
import { useAtom } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import { cn } from "cn"
import { ChevronsUpDown, GripVertical, ListTree, Trash2 } from "lucide-react"
import * as React from "react"

import { Badge } from "@inventory/ui/components/badge"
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
  FacetedTrigger
} from "@inventory/ui/components/faceted"
import { Popover, PopoverContent, PopoverTrigger } from "@inventory/ui/components/popover"
import { Tooltip, TooltipContent, TooltipTrigger } from "@inventory/ui/components/tooltip"
import {
  Sortable,
  SortableContent,
  SortableItem,
  SortableItemHandle,
  SortableOverlay
} from "@inventory/ui/components/sortable"

import { focusAfterDraw } from "./FocusAfterDraw.runtime.ts"
import { groupWords } from "./GroupWords.data.ts"
import { getIsEditableTarget, getIsRemoveKey } from "./MenuKeys.rules.ts"

/** Whether one group menu on screen is open, made for each menu (its `useId`). */
const menuOpen = Atom.family((_instance: string) => Atom.make(false))

/** One grouping row's field list, open or not, made for each row (its menu's `useId` and its column). */
const fieldOpen = Atom.family((_instance: string) => Atom.make(false))

/**
 * What {@link DataTableGroupMenu} takes.
 *
 * @category models
 */
export interface DataTableGroupMenuProps {
  /** Every column the rows may be grouped by, with its name, in the table's order. */
  readonly columns: ReadonlyArray<{ readonly id: string; readonly label: string }>
  /** The columns grouping the rows, outermost first. */
  readonly keys: ReadonlyArray<string>
  readonly align?: "start" | "center" | "end"
  /** The columns as the menu lists them next (added, changed, dragged or removed). */
  readonly onChange: (keys: ReadonlyArray<string>) => void
}

/**
 * The table's group menu.
 *
 * @category components
 */
export const DataTableGroupMenu = (props: DataTableGroupMenuProps) => {
  const dir = useDirection()
  const id = React.useId()
  const labelId = React.useId()
  const descriptionId = React.useId()
  const [open, setOpen] = useAtom(menuOpen(id))
  const grouped = A.isReadonlyArrayNonEmpty(props.keys)

  // Worked out in each draw: the columns not grouping the rows yet, as the sort menu offers its own.
  const columns = A.filter(props.columns, (column) => !A.contains(props.keys, column.id))
  const labelOf = (key: string) =>
    O.getOrElse(
      O.map(
        A.findFirst(props.columns, (column) => column.id === key),
        (column) => column.label
      ),
      () => key
    )
  const removeLabel = (key: string) => `${groupWords.remove.before} ${labelOf(key)} ${groupWords.remove.after}`

  const contentId = `${id}-content`
  const content = () => document.getElementById(contentId)

  function onAdd() {
    O.match(A.head(columns), { onNone: () => undefined, onSome: (column) => props.onChange(A.append(props.keys, column.id)) })
  }

  function onRemove(key: string) {
    const left = A.filter(props.keys, (item) => item !== key)
    // The next grouping's Remove (the one before when the last went), else "Add grouping".
    const next = O.orElse(
      O.flatMap(A.findFirstIndex(props.keys, (item) => item === key), (at) => A.get(left, at)),
      () => A.last(left)
    )
    props.onChange(left)
    focusAfterDraw(
      content(),
      A.appendAll(
        O.match(next, { onNone: () => [], onSome: (found) => [`[aria-label="${removeLabel(found)}"]`] }),
        ["[data-group-add]"]
      )
    )
  }

  function onReset() {
    props.onChange([])
    focusAfterDraw(content(), ["[data-group-add]"])
  }

  return (
    <Sortable<string> value={A.fromIterable(props.keys)} onValueChange={props.onChange} getItemValue={(item: string) => item}>
      <Popover open={open} onOpenChange={setOpen}>
        {grouped ? (
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              onKeyDown={(event) => {
                if (getIsRemoveKey(event)) {
                  event.preventDefault()
                  props.onChange([])
                }
              }}
            >
              <ListTree className="text-muted-foreground" />
              {groupWords.group}
              <Badge variant="secondary" className="h-[18.24px] px-[5.12px] font-mono text-[10.4px]">
                {props.keys.length}
              </Badge>
            </Button>
          </PopoverTrigger>
        ) : (
          // PROVISIONAL PC1: until the rows are grouped, Group is its icon alone, named to a screen reader and on
          // hover, so today's toolbar keeps its one line and nothing below it moves (build 2's bar); grouped, it
          // widens to its name and count. Where Group belongs when the row is full is Benjamin's to say.
          <Tooltip>
            <TooltipTrigger asChild>
              <PopoverTrigger asChild>
                <Button variant="outline" size="icon" aria-label={groupWords.group}>
                  <ListTree className="text-muted-foreground" />
                </Button>
              </PopoverTrigger>
            </TooltipTrigger>
            <TooltipContent>{groupWords.group}</TooltipContent>
          </Tooltip>
        )}
        <PopoverContent
          dir={dir}
          aria-labelledby={labelId}
          aria-describedby={descriptionId}
          className="flex w-full max-w-(--radix-popover-content-available-width) flex-col gap-3.5 p-4 sm:min-w-80"
          align={props.align}
          collisionPadding={16}
          id={contentId}
        >
          <div className="flex flex-col gap-1">
            <h4 id={labelId} className="leading-none font-medium">
              {grouped ? groupWords.groupBy : groupWords.noGrouping}
            </h4>
            <p id={descriptionId} className={cn("text-sm text-muted-foreground", grouped && "sr-only")}>
              {grouped ? groupWords.changeGrouping : groupWords.addToGroup}
            </p>
          </div>
          {grouped && (
            <SortableContent asChild>
              <div role="list" className="flex max-h-75 flex-col gap-2 overflow-y-auto p-1">
                {A.map(props.keys, (key) => (
                  <GroupItem
                    key={key}
                    id={key}
                    label={labelOf(key)}
                    itemId={`${id}-group-${key}`}
                    removeLabel={removeLabel(key)}
                    columns={columns}
                    onChange={(next) => props.onChange(A.map(props.keys, (item) => (item === key ? next : item)))}
                    onRemove={() => onRemove(key)}
                  />
                ))}
              </div>
            </SortableContent>
          )}
          <div className="flex w-full items-center gap-2">
            <Button data-group-add="" onClick={onAdd} disabled={A.isReadonlyArrayEmpty(columns)}>
              {groupWords.add}
            </Button>
            {grouped && (
              <Button variant="outline" onClick={onReset}>
                {groupWords.reset}
              </Button>
            )}
          </div>
        </PopoverContent>
      </Popover>
      <SortableOverlay>
        <div dir={dir} className="flex items-center gap-2">
          <div className="h-8 w-45 rounded-lg bg-primary/10" />
          <div className="size-8 shrink-0 rounded-lg bg-primary/10" />
          <div className="size-8 shrink-0 rounded-lg bg-primary/10" />
        </div>
      </SortableOverlay>
    </Sortable>
  )
}

interface GroupItemProps {
  readonly id: string
  readonly label: string
  readonly itemId: string
  readonly removeLabel: string
  readonly columns: ReadonlyArray<{ readonly id: string; readonly label: string }>
  readonly onChange: (next: string) => void
  readonly onRemove: () => void
}

// One column of the grouping: its field list, its Remove and its grip.
const GroupItem = (props: GroupItemProps) => {
  const dir = useDirection()
  const listboxId = `${props.itemId}-field-listbox`
  const [open, setOpen] = useAtom(fieldOpen(props.itemId))
  return (
    <SortableItem id={props.itemId} value={props.id} asChild>
      <div
        role="listitem"
        tabIndex={-1}
        className="flex items-center gap-2"
        onKeyDown={(event) => {
          if (getIsEditableTarget(event.target) || open) return
          if (getIsRemoveKey(event)) {
            event.preventDefault()
            props.onRemove()
          }
        }}
      >
        <Faceted
          open={open}
          onOpenChange={setOpen}
          onValueChange={(columnId) => {
            if (columnId === undefined || Str.isEmpty(columnId)) return
            setOpen(false)
            props.onChange(columnId)
          }}
        >
          <FacetedTrigger asChild>
            <Button aria-controls={listboxId} variant="outline" title={props.label} className="w-56 min-w-0 shrink">
              <bdi className="truncate">{props.label}</bdi>
              <ChevronsUpDown className="opacity-50" />
            </Button>
          </FacetedTrigger>
          <FacetedContent dir={dir} id={listboxId} className="w-auto max-w-80 min-w-(--radix-popover-trigger-width)">
            <FacetedInput placeholder={groupWords.searchFields} />
            <FacetedList>
              <FacetedEmpty>{groupWords.noFields}</FacetedEmpty>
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
        </Faceted>
        <Button
          aria-controls={props.itemId}
          aria-label={props.removeLabel}
          variant="outline"
          size="icon"
          className="shrink-0"
          onClick={props.onRemove}
        >
          <Trash2 />
        </Button>
        <SortableItemHandle aria-label={`${groupWords.reorder.before} ${props.label} ${groupWords.reorder.after}`} asChild>
          <Button variant="outline" size="icon" className="shrink-0">
            <GripVertical />
          </Button>
        </SortableItemHandle>
      </div>
    </SortableItem>
  )
}
