/**
 * The DataGrid's cell editors, carried over (`data-grid-cell-variants.tsx`) and corrected, as the decision
 * the-editors-are-the-datagrids-carried-over asks: a box over the cell for a text, a number and a day (the DataGrid's
 * `ShortTextCell` and `NumberCell`, with the installed `InputGroupInput` in place of the raw input and of the editable
 * text, so a number is read from its digits by the column's box and a wrong one is refused in words), a list in a
 * popover anchored to the cell for a code or a yes or no (`SelectCell`, its `Command` list), and the calendar beside a
 * day's box (`DateCell`'s `Calendar`). TanStack's `cell` is the resolved column and the cell's machine; the DataGrid's
 * outside-click dismissal (`getCellEditorDismiss`) keeps a click on the cell from closing its list. The yes or no
 * toggle and the several-values list are not carried. Every part an editor draws, portaled or not, is marked
 * `data-cell-editor`, so the grid and the menus leave its keys alone and focus moving among its parts is not a leave.
 *
 * Beside the editors: the cell while it saves, a refusal's and a conflict's words in a popover on the focused cell,
 * and the line under the toolbar.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { CalendarIcon } from "lucide-react"
import type * as React from "react"

import { Button } from "@inventory/ui/components/button"
import { Calendar } from "@inventory/ui/components/calendar"
import { Command, CommandGroup, CommandItem, CommandList } from "@inventory/ui/components/command"
import { formatFilterDate } from "@inventory/ui/components/data-table/data-table-utils"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@inventory/ui/components/input-group"
import { Popover, PopoverAnchor, PopoverContent } from "@inventory/ui/components/popover"
import { Spinner } from "@inventory/ui/components/spinner"

import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { EditorKind } from "../table/Edit.policy.ts"
import { CellAt, EditValue, RecordKey } from "../table/Edit.ts"
import { conflictSentence } from "../table/EditLog.rules.ts"
import type { ResolvedColumn } from "../table/Resolve.ts"
import type { CellEditKit } from "./CellEdit.atoms.ts"
import type { Intent, State } from "./CellEdit.state.ts"
import { Intent as IntentOf, Message, State as StateOf } from "./CellEdit.state.ts"
import { calendarOpenOf, highlightedOf } from "./CellEditor.atoms.ts"
import { editorKeyOf, tabTarget } from "./EditKeys.rules.ts"
import { EditAccess, EditorKey } from "./EditKeys.ts"
import { conflictWords, editorWords, logWords } from "./EditWords.data.ts"
import { GridScope } from "./GridFocus.atoms.ts"
import { itemLine } from "./GridMove.rules.ts"
import { gridMarks } from "./GridRegion.runtime.ts"
import { dateOfDay } from "./RangeFilter.rules.ts"

const editorMark = { "data-cell-editor": "" } as const

// Whether focus went to a part of an open editor (its box, its list, its calendar, its popovers).
const inEditor = (element: EventTarget | null): boolean =>
  element instanceof Element && O.isSome(O.fromNullishOr(element.closest("[data-cell-editor]")))

// The drawn cell of `cell`: its row's line, its column.
const cellElement = (cell: CellAt): O.Option<HTMLElement> =>
  O.fromNullishOr(
    document.querySelector<HTMLElement>(
      `tr[${gridMarks.line}="${CSS.escape(itemLine(cell.row))}"] > [${gridMarks.column}="${CSS.escape(cell.property)}"]`
    )
  )

const focusCell = (cell: CellAt): void => {
  O.map(cellElement(cell), (element) => element.focus({ preventScroll: true }))
}

// Where focus goes after an editor's step: Enter keeps it on the cell, Tab and Shift+Tab take it to the next column
// that edits in the row, or keep it on the cell at the row's last (decided); focus leaving moves nothing.
const moveAfter: {
  (intents: ReadonlyArray<Intent>, edits: ReadonlyArray<string>): (cell: CellAt) => void
  (cell: CellAt, intents: ReadonlyArray<Intent>, edits: ReadonlyArray<string>): void
} = dual(3, (cell: CellAt, intents: ReadonlyArray<Intent>, edits: ReadonlyArray<string>): void =>
  A.forEach(A.filter(intents, IntentOf.guards.Move), ({ leave }) => {
    if (leave === "Away") return
    const columns = cellElement(cell).pipe(
      O.flatMap((element) => O.fromNullishOr(element.parentElement)),
      O.match({
        onNone: () => [],
        onSome: (row) =>
          A.getSomes(
            A.map(A.fromIterable(row.children), (child) => O.fromNullishOr(child.getAttribute(gridMarks.column)))
          )
      })
    )
    tabTarget(columns, cell.property, leave, edits).pipe(
      O.match({
        onNone: () => cell,
        onSome: (to) => CellAt.make({ row: cell.row, property: PropertyApiName.make(to) })
      }),
      focusCell
    )
  })
)

const sameValue = S.toEquivalence(EditValue)

const keyOf = (cell: CellAt): string => `${cell.row}\u001f${cell.property}`

/**
 * What every editor of a cell takes: the table's editing, the column, and the cell.
 *
 * @category models
 */
interface EditorProps<Row> {
  readonly kit: CellEditKit<Row>
  readonly column: ResolvedColumn<Row>
  readonly cell: CellAt
  readonly edits: ReadonlyArray<string>
}

// Whether the grid's focus is on this cell (or in a popover opened from it).
const useFocusedHere = (cell: CellAt): boolean => {
  const focused = useAtomValue(useAtomValue(GridScope.use()).focused)
  return O.exists(focused, (at) => at.line === itemLine(cell.row) && at.column === cell.property)
}

// A box takes focus as it opens only from its own cell (Enter, F2, a double-click, a refusal answered there).
const takeFocus = (input: HTMLInputElement | null): void => {
  O.map(O.fromNullishOr(input), (box) => {
    const own = box.closest(`[${gridMarks.column}]`)
    const onItsCell = O.match(O.fromNullishOr(document.activeElement), {
      onNone: () => true,
      onSome: (active) => active === own || active === document.body
    })
    if (onItsCell) {
      box.focus({ preventScroll: true })
      box.select()
    }
  })
}

// The words a refusal's or a box's popover says, tied to what it is about.
const WordsPopover = (props: { readonly id: string; readonly children: React.ReactNode }) => (
  <PopoverContent
    {...editorMark}
    id={props.id}
    role="status"
    side="bottom"
    align="start"
    sideOffset={2}
    className="w-auto max-w-80 p-2 text-sm text-destructive"
    onOpenAutoFocus={(event) => event.preventDefault()}
    onCloseAutoFocus={(event) => event.preventDefault()}
  >
    {props.children}
  </PopoverContent>
)

// A text, a number or a day typed in a box over the cell, with its unit or currency beside it, and a day's calendar.
const BoxEditor = <Row,>(
  props: EditorProps<Row> & {
    readonly draft: string
    readonly problem: O.Option<string>
    readonly kind: EditorKind
  }
) => {
  const { kit, cell, column } = props
  const focusedHere = useFocusedHere(cell)
  const key = keyOf(cell)
  const calendar = useAtomValue(calendarOpenOf(key))
  const setCalendar = useAtomSet(calendarOpenOf(key))
  const addons = kit.addonsOf(cell)
  const wordsId = `cell-words-${cell.row}-${cell.property}`
  const after = (intents: ReadonlyArray<Intent>) => moveAfter(cell, intents, props.edits)
  const day = EditorKind.is.Day(props.kind)
  return (
    <Popover open={O.isSome(props.problem) && focusedHere && !calendar}>
      <PopoverAnchor asChild>
        <div {...editorMark} className="absolute inset-0 z-10">
          <InputGroup className="h-full rounded-none bg-background">
            {O.match(addons.start, {
              onNone: () => null,
              onSome: (start) => <InputGroupAddon>{start}</InputGroupAddon>
            })}
            <InputGroupInput
              ref={takeFocus}
              aria-label={column.label}
              aria-invalid={O.isSome(props.problem)}
              {...(O.isSome(props.problem) ? { "aria-describedby": wordsId } : {})}
              {...(EditorKind.is.Whole(props.kind)
                ? { inputMode: "numeric" as const }
                : EditorKind.is.Exact(props.kind) || EditorKind.is.Fraction(props.kind)
                  ? { inputMode: "decimal" as const }
                  : {})}
              autoComplete="off"
              spellCheck={false}
              value={props.draft}
              className={
                EditorKind.is.Whole(props.kind) || EditorKind.is.Exact(props.kind) ? "text-end tabular-nums" : undefined
              }
              onChange={(event) => kit.step(cell, Message.cases.Typed.make({ text: event.currentTarget.value }))}
              onKeyDown={(event) =>
                O.map(editorKeyOf(props.kind, event), (pressed) => {
                  event.preventDefault()
                  event.stopPropagation()
                  const draft = event.currentTarget.value
                  EditorKey.match(pressed, {
                    Confirm: ({ leave }) => after(kit.confirm(cell, draft, leave)),
                    Keep: ({ leave }) => after(kit.pick(cell, O.none(), leave)),
                    Abandon: () => {
                      kit.step(cell, Message.cases.Abandoned.make({}))
                      focusCell(cell)
                    }
                  })
                })
              }
              onBlur={(event) => {
                if (!inEditor(event.relatedTarget)) kit.confirm(cell, event.currentTarget.value, "Away")
              }}
            />
            {O.match(addons.end, {
              onNone: () => null,
              onSome: (end) => <InputGroupAddon align="inline-end">{end}</InputGroupAddon>
            })}
            {day ? (
              <InputGroupAddon align="inline-end">
                <Popover open={calendar} onOpenChange={setCalendar}>
                  <PopoverAnchor asChild>
                    <InputGroupButton
                      size="icon-xs"
                      aria-label={editorWords.pickDay}
                      aria-expanded={calendar}
                      onClick={() => setCalendar(!calendar)}
                    >
                      <CalendarIcon />
                    </InputGroupButton>
                  </PopoverAnchor>
                  <PopoverContent
                    {...editorMark}
                    aria-label={column.label}
                    align="end"
                    className="w-auto p-0"
                    onEscapeKeyDown={(event) => {
                      event.preventDefault()
                      setCalendar(false)
                      O.map(cellElement(cell), (element) => element.querySelector("input")?.focus())
                    }}
                    onCloseAutoFocus={(event) => event.preventDefault()}
                  >
                    <Calendar
                      autoFocus
                      captionLayout="dropdown"
                      mode="single"
                      {...O.match(dateOfDay(props.draft), {
                        onNone: () => ({}),
                        onSome: (date) => ({ selected: date, defaultMonth: date })
                      })}
                      onSelect={(date: Date | undefined) => {
                        O.map(O.fromUndefinedOr(date), (picked) => {
                          setCalendar(false)
                          after(kit.confirm(cell, formatFilterDate(picked), "Stay"))
                        })
                      }}
                    />
                  </PopoverContent>
                </Popover>
              </InputGroupAddon>
            ) : null}
          </InputGroup>
        </div>
      </PopoverAnchor>
      <WordsPopover id={wordsId}>
        {O.match(props.problem, { onNone: () => null, onSome: (words) => <>{words}</> })}
      </WordsPopover>
    </Popover>
  )
}

// A value picked from a list in a popover anchored to the cell, the cell's value drawn under it; a pick saves at once,
// Tab leaves with nothing picked, Escape abandons, and the notice under the list says what the highlighted value does
// to the row's other cells.
const ChoiceEditor = <Row,>(
  props: EditorProps<Row> & { readonly before: EditValue; readonly children: React.ReactNode }
) => {
  const { kit, cell, column } = props
  const key = keyOf(cell)
  const choices = kit.choicesOf(column)
  const opened = A.findFirst(choices, (choice) => sameValue(choice.value, props.before))
  const highlight = useAtomValue(highlightedOf(key))
  const setHighlight = useAtomSet(highlightedOf(key))
  const shown = O.orElse(highlight, () => O.map(opened, (choice) => choice.key))
  const notice = shown.pipe(
    O.flatMap((found) => A.findFirst(choices, (choice) => choice.key === found)),
    O.flatMap((choice) => kit.noticeOf(cell, choice.value))
  )
  const after = (intents: ReadonlyArray<Intent>) => {
    setHighlight(O.none())
    moveAfter(cell, intents, props.edits)
  }
  return (
    <>
      {props.children}
      <Popover
        open
        onOpenChange={(open) => {
          if (!open) after(kit.pick(cell, O.none(), "Away"))
        }}
      >
        <PopoverAnchor asChild>
          <div className="absolute inset-0" />
        </PopoverAnchor>
        <PopoverContent
          {...editorMark}
          aria-label={column.label}
          align="start"
          sideOffset={0}
          className="w-auto max-w-80 min-w-(--radix-popover-trigger-width) rounded-none p-0"
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            if (event.currentTarget instanceof HTMLElement)
              event.currentTarget.querySelector<HTMLElement>("[data-slot=command]")?.focus()
          }}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => {
            event.preventDefault()
            setHighlight(O.none())
            kit.step(cell, Message.cases.Abandoned.make({}))
            focusCell(cell)
          }}
          onPointerDownOutside={(event) => {
            const target = event.target
            if (target instanceof Node && O.exists(cellElement(cell), (element) => element.contains(target)))
              event.preventDefault()
          }}
        >
          <Command
            tabIndex={-1}
            className="bg-transparent p-px outline-none"
            loop
            {...O.match(shown, { onNone: () => ({}), onSome: (key) => ({ value: key }) })}
            onValueChange={(value: string) => setHighlight(O.some(value))}
            onKeyDown={(event: React.KeyboardEvent<HTMLDivElement>) =>
              editorKeyOf("Choice", event).pipe(
                O.filter(EditorKey.guards.Keep),
                O.map(({ leave }) => {
                  event.preventDefault()
                  event.stopPropagation()
                  after(kit.pick(cell, O.none(), leave))
                })
              )
            }
          >
            <CommandList>
              <CommandGroup className="p-1.5">
                {A.map(choices, (choice) => (
                  <CommandItem
                    key={choice.key}
                    value={choice.key}
                    keywords={[choice.words]}
                    data-checked={O.exists(opened, (found) => found.key === choice.key)}
                    onSelect={() => after(kit.pick(cell, O.some(choice.value), "Stay"))}
                  >
                    {choice.words}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
            {O.match(notice, {
              onNone: () => null,
              onSome: (words) => <p className="border-t px-2 py-1.5 text-xs text-muted-foreground">{words}</p>
            })}
          </Command>
        </PopoverContent>
      </Popover>
    </>
  )
}

// A cell whose save the source refused for good (no longer allowed, gone), or met by someone else's save: its value as
// stored, and while focus is on it the words, with the conflict's two choices. Escape closes it.
const AnsweredCell = <Row,>(
  props: EditorProps<Row> & {
    readonly state: State.Refused | State.Conflicted
    readonly children: React.ReactNode
  }
) => {
  const { kit, cell, column } = props
  const focusedHere = useFocusedHere(cell)
  const close = (message: Message) => {
    kit.step(cell, message)
    focusCell(cell)
  }
  return (
    <Popover open={focusedHere}>
      <PopoverAnchor asChild>
        <div className="min-w-0">
          {StateOf.guards.Conflicted(props.state) ? (
            <span className="text-muted-foreground">
              {kit.spoken(column, props.state.edit.after, props.state.edit.row)}
            </span>
          ) : (
            props.children
          )}
        </div>
      </PopoverAnchor>
      <PopoverContent
        {...editorMark}
        role="status"
        tabIndex={-1}
        side="bottom"
        align="start"
        sideOffset={2}
        className="flex w-auto max-w-80 flex-col gap-2 p-2 text-sm"
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          if (StateOf.guards.Conflicted(props.state) && event.currentTarget instanceof HTMLElement)
            event.currentTarget.focus()
        }}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => {
          event.preventDefault()
          close(Message.cases.Abandoned.make({}))
        }}
      >
        {StateOf.guards.Conflicted(props.state) ? (
          <ConflictChoices kit={kit} column={column} state={props.state} close={close} />
        ) : (
          <span className="text-destructive">{props.state.problem.words}</span>
        )}
      </PopoverContent>
    </Popover>
  )
}

// The conflict's sentence and its two choices, neither filled: which value is right has no default.
// What the conflict's choices take: the table's editing, the column, the conflict, and how a choice closes it.
interface ConflictChoicesProps<Row> {
  readonly kit: CellEditKit<Row>
  readonly column: ResolvedColumn<Row>
  readonly state: State.Conflicted
  readonly close: (message: Message) => void
}

const ConflictChoices = <Row,>(props: ConflictChoicesProps<Row>) => {
  const stored = props.kit.spoken(props.column, props.state.stored, props.state.edit.row)
  const mine = props.kit.spoken(props.column, props.state.edit.after, props.state.edit.row)
  return (
    <>
      <span>
        {conflictSentence({
          label: props.column.label,
          stored,
          unchanged: sameValue(props.state.stored, props.state.edit.before)
        })}
      </span>
      <span className="flex gap-2">
        <Button variant="outline" size="sm" onClick={() => props.close(Message.cases.TookStored.make({}))}>
          {conflictWords.take} {stored}
        </Button>
        <Button variant="outline" size="sm" onClick={() => props.close(Message.cases.KeptMine.make({}))}>
          {conflictWords.save} {mine}
        </Button>
      </span>
    </>
  )
}

/**
 * What {@link CellEditorCell} takes.
 *
 * @category models
 */
export interface CellEditorCellProps<Row> {
  readonly kit: CellEditKit<Row>
  readonly column: ResolvedColumn<Row>
  /** The row's key. */
  readonly row: string
  /** The cell as it reads: drawn as it is while no editor is open, and for a viewer. */
  readonly children: React.ReactNode
}

/**
 * A body cell of a column that edits: as it reads, until its editor opens; then its editor, the value saving, a
 * refusal or a conflict, by its machine's state. A viewer's cell is only ever as it reads.
 *
 * @category components
 */
export const CellEditorCell = <Row,>(props: CellEditorCellProps<Row>) => {
  const { kit, column } = props
  const access = useAtomValue(kit.access)
  const cell = CellAt.make({ row: RecordKey.make(props.row), property: PropertyApiName.make(column.property.name) })
  const state = useAtomValue(kit.stateOf(cell))
  if (EditAccess.guards.Viewer(access)) return props.children
  const editor = { kit, column, cell, edits: access.edits }
  const kind = kit.editorOf(column)
  return StateOf.match(state, {
    Reading: () => props.children,
    Editing: (editing) =>
      EditorKind.is.Choice(kind) ? (
        <ChoiceEditor {...editor} before={editing.before}>
          {props.children}
        </ChoiceEditor>
      ) : (
        <BoxEditor
          {...editor}
          kind={kind}
          draft={editing.draft}
          problem={O.map(editing.problem, (problem) => problem.words)}
        />
      ),
    Saving: (saving) => (
      <span
        aria-busy
        className={`flex min-w-0 items-center gap-1.5 text-muted-foreground ${EditorKind.is.Whole(kind) || EditorKind.is.Exact(kind) ? "justify-end tabular-nums" : ""}`}
      >
        <Spinner className="size-3 shrink-0" aria-label={logWords.saving} />
        <span className="truncate">{kit.spoken(column, saving.edit.after, saving.edit.row)}</span>
      </span>
    ),
    Refused: (refused) =>
      refused.refusal === "Invalid" || refused.refusal === "Unavailable" ? (
        EditorKind.is.Choice(kind) ? (
          <AnsweredCell {...editor} state={refused}>
            {props.children}
          </AnsweredCell>
        ) : (
          <BoxEditor {...editor} kind={kind} draft={refused.draft} problem={O.some(refused.problem.words)} />
        )
      ) : (
        <AnsweredCell {...editor} state={refused}>
          {props.children}
        </AnsweredCell>
      ),
    Conflicted: (conflicted) => (
      <AnsweredCell {...editor} state={conflicted}>
        {props.children}
      </AnsweredCell>
    )
  })
}

/**
 * What {@link CellEditorLineBar} takes: the table's editing, whose line it draws.
 *
 * @category models
 */
export interface CellEditorLineBarProps<Row> {
  readonly kit: CellEditKit<Row>
}

/**
 * The line under the toolbar: what this visit's last save, undo or explanation did, naming the record, with Undo where
 * the newest saved edit may be undone. Not drawn, and taking no height, until the first.
 *
 * @category components
 */
export const CellEditorLineBar = <Row,>(props: CellEditorLineBarProps<Row>) =>
  O.match(useAtomValue(props.kit.line), {
    onNone: () => null,
    onSome: (line) => (
      <p role="status" className="flex min-h-6 flex-wrap items-center gap-x-1 px-1 text-sm">
        <span>{line.lead}</span>
        {line.undo ? (
          <>
            <span aria-hidden>·</span>
            <Button variant="ghost" size="xs" onClick={props.kit.undo}>
              {logWords.undo}
            </Button>
          </>
        ) : null}
        {A.map(line.after, (sentence) => (
          <span key={sentence} className="text-muted-foreground">
            {sentence}
          </span>
        ))}
      </p>
    )
  })
