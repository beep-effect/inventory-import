/**
 * One row of the grid: its name, its cells with what was proposed or fixed in them, its Why?, and its answers.
 * Moved whole from `ReviewGrid.tsx`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { cn } from "cn"
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react"
import * as React from "react"

import { Button } from "@inventory/ui/components/button"
import { ButtonGroup } from "@inventory/ui/components/button-group"
import { Checkbox } from "@inventory/ui/components/checkbox"
import { ScrollArea } from "@inventory/ui/components/scroll-area"
import { StickyTableCell, StickyTableRow, StickyTableRowHeader } from "@inventory/ui/components/sticky-table"
import { Tooltip, TooltipContent, TooltipTrigger } from "@inventory/ui/components/tooltip"

import { OtherAnswer, RowAnswer } from "../Draft/Answers.rules.ts"
import { answerOf, otherAnswers } from "../Draft/Answers.rules.ts"
import {
  askFor,
  choicesOf,
  columnFor,
  reasonOf,
  rowName,
  shownWith,
  valueText,
  whyShown
} from "../Draft/DraftWords.rules.ts"
import { leftOutByPerson } from "../Draft/Standing.data.ts"
import { appliedFix } from "../Draft/values/AppliedHow.value.ts"
import { CellMark } from "../Draft/values/CellMark.value.ts"
import type { FixGroup } from "../Draft/values/FixGroup.value.ts"
import {
  RowView,
  decidedOf,
  firstCellName,
  leftOutReasonOf,
  proposedMark,
  rivalOf
} from "../Draft/values/RowView.value.ts"
import type { GroupActions, RowActions } from "../Region/RegionTable.runtime.ts"
import type { ReviewRegionProps } from "../Region/ReviewRegion.component.tsx"
import { WhyActions } from "../Region/ReviewRegion.rules.ts"
import type { RowActionFor } from "../Region/ReviewRegion.runtime.ts"
import { Choice } from "../Region/values/Choice.value.ts"
import type { Fix } from "../Region/values/Fix.value.ts"
import { Problem } from "../Region/values/Problem.value.ts"
import type { ProblemKind } from "../Region/values/ProblemKind.value.ts"
import { ReviewColumn } from "../Region/values/ReviewColumn.value.ts"
import { ReviewRow } from "../Region/values/ReviewRow.value.ts"
import type { ReviewWords } from "../Region/values/ReviewWords.value.ts"
import { CellValue } from "../Row/CellValue.component.tsx"
import { codeFace } from "../Row/CellValue.rules.ts"
import { CutText } from "../Row/CutText.component.tsx"
import { DecisionTag } from "../Row/DecisionTag.component.tsx"
import { EditForm } from "../Row/EditForm.component.tsx"
import { Overlay } from "../Row/Overlay.component.tsx"
import { ReasonTag } from "../Row/ReasonTag.component.tsx"
import { WhyBody } from "../Row/WhyBody.component.tsx"
import { GridBandDefault } from "./GridBand.component.tsx"
import { cellText } from "./GridWidths.rules.ts"
import { reasonColumn } from "./ReviewGrid.data.ts"

// Each enum's own guard, made once: these run for every row and every cell.
const isCellMarkApplied = CellMark.guards.Applied

const nameOf: {
  (first: O.Option<ReviewColumn>): (view: RowView) => string
  (view: RowView, first: O.Option<ReviewColumn>): string
} = dual(2, (view: RowView, first: O.Option<ReviewColumn>): string =>
  O.match(firstCellName(view, first), {
    onNone: () => `row ${ReviewRow.nameOf(view.row)}`,
    onSome: (name) => name
  })
)

/** Two rows that cannot both be imported, side by side: the cells where they differ, and which one to keep. */
function Compare(props: {
  readonly view: RowView
  readonly other: RowView
  readonly columns: ReadonlyArray<ReviewColumn>
  /** Left out for someone who may only look. */
  readonly onKeep: ((rowId: string) => void) | undefined
}) {
  const { view, other } = props
  const differing = A.filter(
    props.columns,
    (column, index) => index === 0 || cellText(view.cells, column.id) !== cellText(other.cells, column.id)
  )
  return (
    <>
      <div className="grid grid-cols-3 gap-x-4 gap-y-1">
        <span />
        <span className="text-muted-foreground">Row {rowName(view.row)}</span>
        <span className="text-muted-foreground">Row {rowName(other.row)}</span>
        {A.map(A.take(differing, 6), (column) => (
          <React.Fragment key={column.id}>
            <span className="text-muted-foreground">{column.label}</span>
            <CutText text={cellText(view.cells, column.id)} className={cn("font-medium", codeFace(column))} />
            <CutText text={cellText(other.cells, column.id)} className={cn("font-medium", codeFace(column))} />
          </React.Fragment>
        ))}
      </div>
      {props.onKeep === undefined ? null : (
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => props.onKeep?.(view.row.id)}>
            Keep row {rowName(view.row)}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => props.onKeep?.(other.row.id)}>
            Keep row {rowName(other.row)}
          </Button>
        </div>
      )}
    </>
  )
}

/** What `GridRow` draws: one row, its columns and its answers. */
export type GridRowProps = {
  readonly view: RowView
  readonly index: number
  /** Measures the drawn row: a reason in full can take more than one line. */
  readonly measure: (element: Element | null) => void
  readonly columns: ReadonlyArray<ReviewColumn>
  readonly allColumns: ReadonlyArray<ReviewColumn>
  /** Columns whose value sits under the name at this width. */
  readonly under: ReadonlyArray<ReviewColumn>
  /** The value under the name shares a 36px row with it (a desk short of room), not a 44px one (a tablet). */
  readonly dense: boolean
  readonly showStatus: boolean
  /** Columns with no room in the table at this width: they are in the row's detail, opened by the row's button. */
  readonly folded: ReadonlyArray<ReviewColumn>
  readonly expanded: boolean
  readonly onExpand: (rowId: string) => void
  readonly words: ReviewWords
  /** The group heading this row sits under. Its own accept is then the quieter one. */
  readonly group: O.Option<FixGroup>
  /** The row sits under its group's heading: the heading is the decision, the row only opts out. */
  readonly banded: boolean
  readonly included: boolean
  /** The row sits under its problem kind's heading, so it does not repeat the kind as a tag. */
  readonly sectioned: boolean
  readonly labels: HashMap.HashMap<string, string>
  readonly kinds: HashMap.HashMap<string, ProblemKind>
  readonly actions: RowActions
  readonly groupActions: GroupActions
  readonly readOnly: boolean
  /** The caller's own answer on a row that needs the person (`rowAction` on the region). */
  readonly rowAction: O.Option<RowActionFor>
  /** The caller's own form for a value the person has to give (`cellEditor` on the region). */
  readonly cellEditor: O.Option<NonNullable<ReviewRegionProps["cellEditor"]>>
}

export const GridRow = React.memo(function GridRow(props: GridRowProps) {
  const { view, columns, actions } = props
  const first = A.head(columns)
  const name = nameOf(view, A.head(columns))
  // The problem the person can answer here, and the one the row shows: a row nothing here can fix shows its problem
  // (its tag, its reason, the cell it is in) and offers no answer.
  const problem = RowView.guards.Needs(view) ? O.some(view.problem) : O.none()
  const shownProblem = RowView.guards.Cannot(view) ? O.some(view.problem) : problem
  const kind = O.flatMap(shownProblem, (problem) => HashMap.get(props.kinds, problem.kind))
  const out = RowView.guards.Out(view)
  const decided = decidedOf(view)
  const subject = O.flatMap(shownProblem, Problem.columnOf)
  const fix = O.map(proposedMark(view, subject), (mark) => mark.fix)
  const choices = O.flatMap(fix, choicesOf)
  // One status mark per row: the tag. Only a required cell with nothing in it is also tinted, because an empty cell
  // has no ink to point at; a bad value is red text, a proposal is its own mark.
  const subjectEmpty = O.isSome(subject) && Str.isEmpty(cellText(view.cells, subject.value))
  const hiddenSubject =
    out ||
    O.isNone(subject) ||
    (O.isNone(R.get(view.marks, subject.value)) && subjectEmpty) ||
    A.some(columns, (column) => O.contains(subject, column.id)) ||
    A.some(props.under, (column) => O.contains(subject, column.id))
      ? O.none<ReviewColumn>()
      : A.findFirst(props.allColumns, (column) => O.contains(subject, column.id))
  const bad =
    O.contains(
      O.orElse(
        O.flatMap(shownProblem, (problem) => problem.tone),
        () => O.map(kind, (kind) => kind.tone)
      ),
      "Blocker"
    ) && !subjectEmpty
  // A row left out for a kept row still offers that row side by side, and a new value for what the two share.
  const offered = props.readOnly ? O.none() : rivalOf(view)
  const rival = O.flatMap(
    O.flatMap(
      O.flatMap(
        O.orElse(problem, () => offered),
        (problem) => problem.rivals
      ),
      A.head
    ),
    actions.peek
  )
  const firstAction = { "data-first-action": "" }
  // With the caller's own answer for this row, "Leave out" becomes "Other answers": typing, leaving out, the caller's.
  const extra =
    props.readOnly || props.banded || O.isNone(problem)
      ? O.none()
      : O.flatMap(props.rowAction, (action) => action(view.row))
  const others = otherAnswers({ view, extra })
  // The reason behind a proposal, one click away, in the proposed cell.
  const why: React.ReactNode =
    O.isSome(fix) && !props.readOnly && !props.banded ? (
      <Overlay
        title={O.match(choices, {
          onNone: () => `Why ${valueText(fix.value, fix.value.to)}?`,
          onSome: (present) =>
            `${A.join(
              A.map(present, (choice) => valueText(fix.value, choice)),
              " or "
            )}?`
        })}
        about={`Why ${valueText(fix.value, fix.value.to)} is proposed for ${name}`}
        className="w-80"
        hover
        card
        trigger={
          <Button variant="hint" size="xs">
            Why?
            <span className="sr-only">
              {" "}
              {valueText(fix.value, fix.value.to)} for {name}
            </span>
          </Button>
        }
      >
        {(close) => (
          <WhyBody
            fix={fix.value}
            size="sm"
            actions={WhyActions.Proposed({
              onAccept: () => {
                close()
                actions.accept(view.row.id)
              },
              all: O.map(
                O.filter(props.group, (group) => group.rowIds.length >= 2),
                (group) => ({
                  count: group.rowIds.length,
                  onAccept: () => {
                    close()
                    props.groupActions.accept(group.id)
                  }
                })
              ),
              onPick: (picked) => {
                close()
                if (picked === fix.value.to) actions.accept(view.row.id)
                else actions.edit(view.row.id, columnFor(fix.value, picked), picked)
              },
              onReject: O.map(actions.reject, (reject) => () => {
                close()
                reject(view.row.id, fix.value.column)
              })
            })}
          />
        )}
      </Overlay>
    ) : null

  // A fix already in force on a cell says why too, and can be taken out again from there.
  const whyApplied = (column: ReviewColumn): React.ReactNode => {
    const foundMark = O.fromUndefinedOr(view.marks[column.id])
    if (props.readOnly || out || O.isNone(foundMark)) return null
    const mark = foundMark.value
    if (!isCellMarkApplied(mark)) return null
    // A value the person typed has no fix behind it, and nothing to say why.
    const fromFix = appliedFix(mark.how)
    if (O.isNone(fromFix) || mark.from === mark.to) return null
    const made = fromFix.value
    return (
      <Overlay
        title={`Why ${valueText(made, made.to)}?`}
        about={`Why ${column.label} was fixed for ${name}`}
        className="w-80"
        hover
        card
        trigger={
          <Button variant="hint" size="xs">
            Why?
            <span className="sr-only">
              {" "}
              {column.label} was fixed for {name}
            </span>
          </Button>
        }
      >
        {(close) => (
          <WhyBody
            fix={made}
            size="sm"
            actions={WhyActions.Applied({
              onUndo: () => {
                close()
                actions.undoFix(view.row.id, column.id)
              }
            })}
          />
        )}
      </Overlay>
    )
  }

  const value = (column: ReviewColumn): React.ReactNode => {
    if (column.id === reasonColumn.id) {
      const reason = reasonOf({ view, kinds: props.kinds, words: props.words })
      // The whole reason, on as many lines as it takes: it is the sentence the person acts on. A row left out
      // because another row was kept says which row; one the person left out says that they did.
      const said = RowView.guards.Out(view) && O.isNone(view.leftOut) ? leftOutByPerson : reason
      return Str.isEmpty(said) || RowView.guards.Stored(view) ? null : (
        <span className="block py-1.5 leading-snug whitespace-normal">{said}</span>
      )
    }
    const isSubject = O.contains(subject, column.id)
    const text = cellText(view.cells, column.id)
    return (
      <span
        className={cn(
          "inline-flex max-w-full items-center gap-1.5",
          codeFace(column),
          out && "text-muted-foreground",
          isSubject && bad && O.isNone(fix) && "font-medium text-destructive"
        )}
      >
        {(out || O.isNone(R.get(view.marks, column.id))) && Str.isNonEmpty(text) ? (
          // A plain value that does not fit ends in an ellipsis; its whole text is one hover, focus or tap away.
          <CutText text={shownWith(column, text, view.cells)} className="min-w-0" />
        ) : (
          <span className="min-w-0 truncate">
            <CellValue
              value={text}
              display={(text) => shownWith(column, text, view.cells)}
              mark={out ? O.none() : R.get(view.marks, column.id)}
              accepted={O.contains(decided, "Accepted")}
              stated={props.banded}
              empty={
                isSubject ? (
                  <span className="text-destructive">Empty</span>
                ) : (
                  O.match(column.byDefault, {
                    onNone: () => <span className="sr-only">Not set</span>,
                    onSome: (present) => <GridBandDefault column={column} value={present} cells={view.cells} />
                  })
                )
              }
            />
          </span>
        )}
        {isSubject && !props.showStatus ? compare : null}
        {isSubject ? why : null}
        {whyApplied(column)}
      </span>
    )
  }

  // The other row with the same key, one click away: side by side, where they differ.
  const compare: React.ReactNode = O.match(rival, {
    onNone: () => null,
    onSome: (present) => (
      <Overlay
        title={`Rows ${rowName(view.row)} and ${rowName(present.row)}`}
        about="The two rows side by side, where they differ"
        className="w-96"
        trigger={
          <Button variant="hint" size="xs">
            {/* Beside a problem's tag the two words are enough; beside "Left out" they would name the wrong row. */}
            {props.showStatus && !out ? "row" : "see row"} {rowName(present.row)}
            <span className="sr-only">: compare with {name}</span>
          </Button>
        }
      >
        {(close) => (
          <Compare
            view={view}
            other={present}
            columns={props.allColumns}
            // A viewer compares and cannot keep: the server would refuse, after the screen had already moved on.
            // Nor does a row left out for a kept row: the keep is made, and this row holds no question to keep over.
            onKeep={
              props.readOnly || out
                ? undefined
                : (rowId) => {
                    close()
                    actions.keep(rowId)
                  }
            }
          />
        )}
      </Overlay>
    )
  })

  // The person types the value: the panel that asks for it. A weak guess (`weakGuess`) is offered inside it, as one
  // outline button with its evidence, never as the row's own answer.
  const typeIt: {
    (subject: string, guess: O.Option<Fix>): (asked: O.Option<Problem>) => React.ReactNode
    (asked: O.Option<Problem>, subject: string, guess: O.Option<Fix>): React.ReactNode
  } = dual(3, (asked: O.Option<Problem>, subject: string, guess: O.Option<Fix>): React.ReactNode => {
    if (O.isNone(asked)) return null
    const label = O.match(HashMap.get(props.labels, subject), {
      onNone: () => subject,
      onSome: (label) => label
    })
    const own = O.flatMap(props.cellEditor, (editor) =>
      editor({
        row: view.row,
        column: subject,
        value: cellText(view.cells, subject)
      })
    )
    return (
      <Overlay
        title={O.match(own, {
          onNone: () => `${label} for ${name}`,
          onSome: (own) => own.title
        })}
        about={`Type the ${label} so ${name} can be imported`}
        align="end"
        {...O.match(own, {
          onNone: () => ({}),
          onSome: () => ({ className: "w-96" })
        })}
        trigger={
          <Button variant="secondary" size="xs" className="min-w-32 shrink" {...firstAction}>
            <span className="truncate">
              {O.match(own, {
                onNone: () =>
                  O.match(asked.value.ask, {
                    onNone: () => askFor(label),
                    onSome: (ask) => ask
                  }),
                onSome: (own) => own.label
              })}
            </span>
            <span className="sr-only"> for {name}</span>
          </Button>
        }
      >
        {(close) =>
          O.match(own, {
            onNone: () => (
              <span className="flex flex-col gap-3">
                {O.match(guess, {
                  onNone: () => null,
                  onSome: (present) => (
                    <span className="flex flex-col gap-1.5">
                      <span className="text-xs text-muted-foreground">{whyShown(present.why).basis}</span>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-auto min-h-8"
                        onClick={() => {
                          close()
                          actions.accept(view.row.id)
                        }}
                      >
                        <span className="py-1.5 whitespace-normal">
                          Use {valueText(present, present.to)} (suggested)
                        </span>
                      </Button>
                    </span>
                  )
                })}
                <EditForm
                  label={label}
                  size="sm"
                  value={cellText(view.cells, subject)}
                  onSave={(next) => {
                    close()
                    actions.edit(view.row.id, subject, next)
                  }}
                />
              </span>
            ),
            onSome: (present) => (
              // A form of several fields can be taller than the room under the row: it scrolls inside its panel.
              <ScrollArea className="max-h-96">
                <div className="p-0.5 pr-3">
                  {present.render((next) => {
                    close()
                    actions.edit(view.row.id, subject, next)
                  })}
                </div>
              </ScrollArea>
            )
          })
        }
      </Overlay>
    )
  })

  // A row's own answer takes at least 128 px and what its words need beyond that, as the actions column was sized
  // for (`actionsFit`). Short of room it cuts its words, never running under the button after it.
  // A row's own answer takes at least 128 px and what its words need beyond that, as the actions column was sized
  // for (`actionsFit`). Short of room it cuts its words, never running under the button after it.
  const main: O.Option<React.ReactNode> =
    O.isNone(problem) || props.readOnly || props.banded
      ? O.none()
      : RowAnswer.$match(answerOf(problem.value, view), {
          Pick: ({ column, choices }) => {
            // A pick with no default: every choice is the same outline button, in the caller's order; a suggestion says so
            // in words and is not chosen for the person.
            const only = Problem.singleChoice(problem.value)
            return O.some(
              O.match(only, {
                onSome: (only) => (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="outline"
                        size="xs"
                        className="min-w-32 shrink"
                        {...firstAction}
                        onClick={() => actions.edit(view.row.id, column, only.value)}
                      >
                        <span className="truncate">{Choice.buttonText(only)}</span>
                        <span className="sr-only"> for {name}</span>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{Choice.buttonText(only)}</TooltipContent>
                  </Tooltip>
                ),
                onNone: () => (
                  <Overlay
                    title={Problem.pickPrompt(problem.value)}
                    about={`The choices for ${name}; none is chosen for you`}
                    align="end"
                    className="w-80"
                    trigger={
                      <Button variant="outline" size="xs" className="min-w-32 shrink" {...firstAction}>
                        <span className="truncate">{Problem.pickPrompt(problem.value)}</span>
                        <span className="sr-only"> for {name}</span>
                      </Button>
                    }
                  >
                    {(close) => (
                      // Fifteen units are taller than a laptop's screen below the row: the list scrolls inside the panel, on a
                      // thin bar of its own that takes no room from the choices.
                      <ScrollArea className={choices.length > 7 ? "h-80" : undefined}>
                        <span className="flex flex-col gap-2 pr-3">
                          {A.map(choices, (pick) => (
                            <Button
                              key={pick.value}
                              variant="outline"
                              size="sm"
                              className="h-auto min-h-8"
                              onClick={() => {
                                close()
                                actions.edit(view.row.id, column, pick.value)
                              }}
                            >
                              {/* A suggestion's reason can be long: it wraps inside its button, never past the panel. */}
                              <span className="py-1.5 whitespace-normal">{Choice.buttonText(pick)}</span>
                            </Button>
                          ))}
                        </span>
                      </ScrollArea>
                    )}
                  </Overlay>
                )
              })
            )
          },
          Guess: ({ column, fix }) => O.fromNullOr(typeIt(problem, column, O.some(fix))),
          Choose: ({ fix, choices }) =>
            O.some(
              <ButtonGroup aria-label={`Choose for ${name}`} className="min-w-32 shrink">
                {A.map(choices, (choice, at) => (
                  <Tooltip key={choice}>
                    <TooltipTrigger asChild>
                      <Button
                        variant="secondary"
                        size="xs"
                        className="min-w-0 flex-1 shrink"
                        {...(at === 0 ? firstAction : {})}
                        onClick={() =>
                          choice === fix.to
                            ? actions.accept(view.row.id)
                            : actions.edit(view.row.id, columnFor(fix, choice), choice)
                        }
                      >
                        <span className="truncate">Use {valueText(fix, choice)}</span>
                        <span className="sr-only"> for {name}</span>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Use {valueText(fix, choice)}</TooltipContent>
                  </Tooltip>
                ))}
              </ButtonGroup>
            ),
          Accept: ({ fix }) =>
            O.some(
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="secondary"
                    size="xs"
                    className="w-32"
                    {...firstAction}
                    onClick={() => actions.accept(view.row.id)}
                  >
                    <span className="truncate">Use {valueText(fix, fix.to)}</span>
                    <span className="sr-only"> for {name}</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Use {valueText(fix, fix.to)}</TooltipContent>
              </Tooltip>
            ),
          Type: ({ column }) => O.fromNullOr(typeIt(problem, column, O.none())),
          None: () => O.none()
        })

  return (
    <StickyTableRow
      ref={props.measure}
      data-index={props.index}
      data-row-id={view.row.id}
      // Under a group's heading the decision is the heading's: focus moving to this row goes to its accept.
      {...R.getSomes({
        "data-group": props.banded ? O.map(props.group, (group) => group.id) : O.none()
      })}
      aria-rowindex={props.index + 2}
    >
      {O.match(first, {
        onNone: () => null,
        onSome: (first) => (
          <StickyTableRowHeader
            grouped={O.isSome(props.group)}
            tone={O.contains(subject, first.id) && subjectEmpty ? "danger" : undefined}
          >
            <span className="flex items-center gap-2.5">
              {A.isReadonlyArrayEmpty(props.folded) ? null : (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="-mr-1.5 flex-none"
                  aria-expanded={props.expanded}
                  aria-label={`${props.expanded ? "Hide" : "Show"} ${A.join(
                    A.map(props.folded, (column) => column.label),
                    ", "
                  )} for row ${rowName(view.row)}`}
                  onClick={() => props.onExpand(view.row.id)}
                >
                  {props.expanded ? <ChevronDownIcon aria-hidden /> : <ChevronRightIcon aria-hidden />}
                </Button>
              )}
              <span className="w-7 flex-none text-right text-xs font-normal text-muted-foreground tabular-nums">
                {view.row.line}
              </span>
              <span className="min-w-0 flex-1">
                {out ? (
                  <del className="block font-normal text-muted-foreground">
                    <CutText text={name} />
                  </del>
                ) : Str.isEmpty(cellText(view.cells, first.id)) && O.isNone(R.get(view.marks, first.id)) ? (
                  // An empty name with a suggestion for it shows the suggestion (who made it, Why?, Reject) instead.
                  <span className="font-normal text-destructive">Empty</span>
                ) : (
                  <span className="flex min-w-0">{value(first)}</span>
                )}
                {O.match(view.row.decidedBy, {
                  onNone: () => null,
                  onSome: (name) => (
                    <span className="block text-xs font-normal text-muted-foreground">Changed by {name}</span>
                  )
                })}
                {A.isReadonlyArrayEmpty(props.under) && O.isNone(hiddenSubject) ? null : (
                  <span
                    className={cn(
                      "flex gap-2 truncate font-normal text-muted-foreground",
                      // In a 36px row the line is tighter than in a 44px one.
                      props.dense ? "text-xs leading-3.5" : "items-center text-xs leading-4"
                    )}
                  >
                    {A.map(props.under, (column) => (
                      <span key={column.id} className="min-w-0">
                        <span className="sr-only">{column.label} </span>
                        {value(column)}
                      </span>
                    ))}
                    {/* The row's problem is in a column this width has no room for: its change is shown here, so
                      every row under a heading still says what it was and what it becomes. */}
                    {O.match(hiddenSubject, {
                      onNone: () => null,
                      onSome: (hidden) => (
                        <span className="min-w-0 flex-none">
                          {hidden.label} {value(hidden)}
                        </span>
                      )
                    })}
                  </span>
                )}
              </span>
            </span>
          </StickyTableRowHeader>
        )
      })}
      {props.showStatus ? (
        <StickyTableCell>
          {O.match(shownProblem, {
            onNone: () => <DecisionTag view={view} words={props.words} />,
            onSome: (present) => (
              <span className="inline-flex max-w-full items-center gap-1.5">
                {props.sectioned ? null : <ReasonTag kind={kind} tone={present.tone} fallback={present.kind} />}
                {compare}
              </span>
            )
          })}
        </StickyTableCell>
      ) : null}
      {A.map(A.drop(columns, 1), (column) => (
        <StickyTableCell
          key={column.id}
          {...R.getSomes({ align: column.align })}
          tone={O.contains(subject, column.id) && subjectEmpty ? "danger" : undefined}
          className={column.id === reasonColumn.id ? "whitespace-normal" : undefined}
        >
          {value(column)}
        </StickyTableCell>
      ))}
      <StickyTableCell pin="end">
        {/* A row left out because another was kept holds no decision of its own: there is nothing to put back. It
          offers the kept row side by side, and a new value for what the two share, which makes it its own row. */}
        {props.readOnly || RowView.isAnyOf(["Stored", "Cannot"])(view) ? null : O.isSome(leftOutReasonOf(view)) ? (
          <span className="flex items-center justify-end gap-1">
            {compare}
            {O.match(O.flatMap(offered, Problem.columnOf), {
              onNone: () => null,
              onSome: (column) => typeIt(offered, column, O.none())
            })}
          </span>
        ) : (
          <span className="flex items-center justify-end gap-1">
            {out ? (
              <Button variant="ghost" size="xs" {...firstAction} onClick={() => actions.putBack(view.row.id)}>
                Put back<span className="sr-only"> {name}</span>
              </Button>
            ) : O.isSome(problem) && props.banded ? (
              // The table drops a cell's end padding when it holds a checkbox, so this wrapper carries the gutter.
              <span className="flex items-center gap-2 pr-4 sm:pr-8">
                <Checkbox
                  checked={props.included}
                  aria-label={`In this fix: ${name}`}
                  {...firstAction}
                  onCheckedChange={() => props.groupActions.toggle(view.row.id)}
                />
              </span>
            ) : O.isSome(problem) && O.isSome(others) && O.isSome(extra) ? (
              <>
                {O.match(main, { onNone: () => null, onSome: (main) => main })}
                <Overlay
                  title={`Other answers for row ${rowName(view.row)}`}
                  about={`Type a value, leave row ${rowName(view.row)} out, or the page's own answer for ${name}`}
                  align="end"
                  className="w-80"
                  trigger={
                    <Button variant="quiet" size="xs" {...(O.isNone(main) ? firstAction : {})}>
                      Other answers<span className="sr-only"> for {name}</span>
                    </Button>
                  }
                >
                  {(close) => (
                    <span className="flex flex-col gap-3">
                      {A.map(others.value, (answer) =>
                        OtherAnswer.$match(answer, {
                          Type: () =>
                            O.match(subject, {
                              onNone: () => null,
                              onSome: (present) => (
                                <EditForm
                                  key="type"
                                  label={O.match(HashMap.get(props.labels, present), {
                                    onNone: () => present,
                                    onSome: (label) => label
                                  })}
                                  size="sm"
                                  value=""
                                  onSave={(next) => {
                                    close()
                                    actions.edit(view.row.id, present, next)
                                  }}
                                />
                              )
                            }),
                          LeaveOut: ({ label }) => (
                            <Button
                              key="leave-out"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                close()
                                actions.leaveOut(view.row.id)
                              }}
                            >
                              {label}
                            </Button>
                          ),
                          Extra: ({ label }) => (
                            <Button
                              key="extra"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                close()
                                extra.value.onSelect()
                              }}
                            >
                              {label}
                            </Button>
                          )
                        })
                      )}
                    </span>
                  )}
                </Overlay>
              </>
            ) : (
              O.match(problem, {
                onNone: () => (
                  <span
                    className={
                      O.isNone(decided) || O.contains(decided, "Auto")
                        ? "opacity-0 group-hover/row:opacity-100 focus-within:opacity-100"
                        : undefined
                    }
                  >
                    <Button variant="quiet" size="xs" {...firstAction} onClick={() => actions.leaveOut(view.row.id)}>
                      Leave out<span className="sr-only"> {name}</span>
                    </Button>
                  </span>
                ),
                onSome: () => (
                  <>
                    {O.match(main, {
                      onNone: () => null,
                      onSome: (main) => main
                    })}
                    <Button
                      variant="quiet"
                      size="xs"
                      {...(O.isNone(main) ? firstAction : {})}
                      onClick={() => actions.leaveOut(view.row.id)}
                    >
                      Leave out<span className="sr-only"> {name}</span>
                    </Button>
                  </>
                )
              })
            )}
          </span>
        )}
      </StickyTableCell>
    </StickyTableRow>
  )
})
