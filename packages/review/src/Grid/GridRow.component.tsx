/**
 * One row of the grid: its name, its cells with what was proposed or fixed in them, its Why?, and its answers.
 * Moved whole from `ReviewGrid.tsx`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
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
import { choicesOf, columnFor, readerReasonOf, rowName, shownWith, valueText } from "../Draft/DraftWords.rules.ts"
import { appliedFix } from "../Draft/values/AppliedHow.value.ts"
import { CellMark } from "../Draft/values/CellMark.value.ts"
import type { FixGroup } from "../Draft/values/FixGroup.value.ts"
import { RowView, firstCellName, proposedMark } from "../Draft/values/RowView.value.ts"
import { RegionControl, regionControls } from "../Region/RegionControls.catalog.ts"
import { useControls, useRegionReader } from "../Region/RegionReader.hook.ts"
import type { GroupActions, RowActions } from "../Region/RegionTable.runtime.ts"
import type { ReviewRegionProps } from "../Region/ReviewRegion.component.tsx"
import type { RowAction } from "../Region/ReviewRegion.rules.ts"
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
import { EditForm, EditFormPanel } from "../Row/EditForm.component.tsx"
import { Overlay } from "../Row/Overlay.component.tsx"
import { ReasonTag } from "../Row/ReasonTag.component.tsx"
import { WhyBody } from "../Row/WhyBody.component.tsx"
import { GridBandDefault } from "./GridBand.component.tsx"
import { cellText } from "./GridWidths.rules.ts"
import { reasonColumn } from "./ReviewGrid.data.ts"

// Each enum's own guard, made once: these run for every row and every cell.
const isCellMarkApplied = CellMark.guards.Applied

/** Two rows that cannot both be imported, side by side: the cells where they differ, and which one to keep. */
function Compare(props: {
  readonly view: RowView
  readonly other: RowView
  readonly columns: ReadonlyArray<ReviewColumn>
  /** Left out for someone who may only look. */
  readonly onKeep: ((rowId: string) => void) | undefined
}) {
  const say = useControls()
  const { view, other } = props
  const differing = A.filter(
    props.columns,
    (column, index) => index === 0 || cellText(view.cells, column.id) !== cellText(other.cells, column.id)
  )
  return (
    <>
      <div className="grid grid-cols-3 gap-x-4 gap-y-1">
        <span />
        <span className="text-muted-foreground">
          {say(RegionControl.cases.RowName.make({ name: rowName(view.row) }))}
        </span>
        <span className="text-muted-foreground">
          {say(RegionControl.cases.RowName.make({ name: rowName(other.row) }))}
        </span>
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
            {say(RegionControl.cases.KeepRow.make({ name: rowName(view.row) }))}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => props.onKeep?.(other.row.id)}>
            {say(RegionControl.cases.KeepRow.make({ name: rowName(other.row) }))}
          </Button>
        </div>
      )}
    </>
  )
}

/** One direct answer in a narrow cell, with its full label available on hover. */
function GridRowValueAction(props: {
  readonly label: string
  readonly forName: string
  readonly className: string
  readonly isFirst: boolean
  readonly onSelect: () => void
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="secondary"
            size="xs"
            className={props.className}
            {...(props.isFirst ? { "data-first-action": "" } : {})}
            onClick={props.onSelect}
          />
        }
      >
        <span className="truncate">{props.label}</span>
        <span className="sr-only">{` ${props.forName}`}</span>
      </TooltipTrigger>
      <TooltipContent>{props.label}</TooltipContent>
    </Tooltip>
  )
}

/**
 * What `GridRow` draws: one row, its columns and its answers.
 *
 * @category models
 */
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

type HeaderProps = Pick<GridRowProps, "view" | "folded" | "expanded" | "onExpand" | "dense" | "under" | "group"> & {
  readonly first: ReviewColumn
  readonly name: string
  readonly danger: boolean
  readonly hiddenSubject: O.Option<ReviewColumn>
  readonly value: (column: ReviewColumn) => React.ReactNode
}

function FoldedFields(props: Pick<HeaderProps, "view" | "folded" | "expanded" | "onExpand">) {
  const { view } = props
  const say = useControls()
  const c = RegionControl.cases
  return A.isReadonlyArrayEmpty(props.folded) ? null : (
    <Button
      variant="ghost"
      size="icon-xs"
      className="-mr-1.5 flex-none"
      aria-expanded={props.expanded}
      aria-label={say(
        (props.expanded ? c.HideFields : c.ShowFields).make({
          fields: A.join(
            A.map(props.folded, (column) => column.label),
            ", "
          ),
          row: rowName(view.row)
        })
      )}
      onClick={() => props.onExpand(view.row.id)}
    >
      {props.expanded ? <ChevronDownIcon aria-hidden /> : <ChevronRightIcon aria-hidden />}
    </Button>
  )
}

function RowNameCell(props: Pick<HeaderProps, "view" | "name" | "first" | "value">) {
  const { view, name, first, value } = props
  const say = useControls()
  return RowView.guards.Out(view) ? (
    <del className="block font-normal text-muted-foreground">
      <CutText text={name} />
    </del>
  ) : Str.isEmpty(cellText(view.cells, first.id)) && O.isNone(R.get(view.marks, first.id)) ? (
    // An empty name with a suggestion for it shows the suggestion (who made it, Why?, Reject) instead.
    <span className="font-normal text-destructive">{say(RegionControl.cases.EmptyCell.make({}))}</span>
  ) : (
    <span className="flex min-w-0">{value(first)}</span>
  )
}

function FieldsUnderName(props: Pick<HeaderProps, "dense" | "under" | "hiddenSubject" | "value">) {
  const { hiddenSubject, value } = props
  return A.isReadonlyArrayEmpty(props.under) && O.isNone(hiddenSubject) ? null : (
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
  )
}

function GridRowHeader(props: HeaderProps) {
  const { view } = props
  const say = useControls()
  return (
    <StickyTableRowHeader grouped={O.isSome(props.group)} tone={props.danger ? "danger" : undefined}>
      <span className="flex items-center gap-2.5">
        <FoldedFields view={view} folded={props.folded} expanded={props.expanded} onExpand={props.onExpand} />
        <span className="w-7 flex-none text-right text-xs font-normal text-muted-foreground tabular-nums">
          {view.row.line}
        </span>
        <span className="min-w-0 flex-1">
          <RowNameCell view={view} first={props.first} name={props.name} value={props.value} />
          {O.match(view.row.decidedBy, {
            onNone: () => null,
            onSome: (name) => (
              <span className="block text-xs font-normal text-muted-foreground">
                {say(RegionControl.cases.ChangedBy.make({ name }))}
              </span>
            )
          })}
          <FieldsUnderName
            dense={props.dense}
            under={props.under}
            hiddenSubject={props.hiddenSubject}
            value={props.value}
          />
        </span>
      </span>
    </StickyTableRowHeader>
  )
}

/** The reason may wrap across several lines. Stored rows have no reason in this column. */
function ReasonCell(props: Pick<GridRowProps, "view" | "kinds" | "words">) {
  const reader = useRegionReader()
  const reason = readerReasonOf(reader.words)(props)
  return Str.isEmpty(reason) || RowView.guards.Stored(props.view) ? null : (
    <span className="block py-1.5 leading-snug whitespace-normal">{reason}</span>
  )
}

type DataValueProps = {
  readonly view: RowView
  readonly column: ReviewColumn
  readonly isSubject: boolean
  readonly highlight: boolean
  readonly banded: boolean
  readonly children: React.ReactNode
}

function EmptyCellValue({ view, column, isSubject }: Pick<DataValueProps, "column" | "isSubject" | "view">) {
  const say = useControls()
  return isSubject ? (
    <span className="text-destructive">{say(RegionControl.cases.EmptyCell.make({}))}</span>
  ) : (
    O.match(column.byDefault, {
      onNone: () => <span className="sr-only">{say(RegionControl.cases.Unset.make({}))}</span>,
      onSome: (present) => <GridBandDefault column={column} value={present} cells={view.cells} />
    })
  )
}

function GridDataValue({ view, column, isSubject, highlight, banded, children }: DataValueProps) {
  const text = cellText(view.cells, column.id)
  const out = RowView.guards.Out(view)
  const mark = out ? O.none<CellMark>() : R.get(view.marks, column.id)
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5",
        codeFace(column),
        out && "text-muted-foreground",
        highlight && "font-medium text-destructive"
      )}
    >
      {O.isNone(mark) && Str.isNonEmpty(text) ? (
        // A plain value that does not fit ends in an ellipsis; its whole text is one hover, focus or tap away.
        <CutText text={shownWith(column, text, view.cells)} className="min-w-0" />
      ) : (
        <span className="min-w-0 truncate">
          <CellValue
            value={text}
            display={(text) => shownWith(column, text, view.cells)}
            mark={mark}
            accepted={O.contains(RowView.decidedOf(view), "Accepted")}
            stated={banded}
            empty={<EmptyCellValue view={view} column={column} isSubject={isSubject} />}
          />
        </span>
      )}
      {children}
    </span>
  )
}

/** A problem in a folded column still needs a visible value beneath the row name. */
const foldedProblemColumn = ({
  props,
  subject,
  subjectEmpty
}: {
  readonly props: GridRowProps
  readonly subject: O.Option<string>
  readonly subjectEmpty: boolean
}): O.Option<ReviewColumn> => {
  if (O.isNone(subject) || RowView.guards.Out(props.view)) return O.none()
  const id = subject.value
  if (subjectEmpty && O.isNone(R.get(props.view.marks, id))) return O.none()
  const matches = (column: ReviewColumn) => column.id === id
  if (A.some(props.columns, matches) || A.some(props.under, matches)) return O.none()
  return A.findFirst(props.allColumns, matches)
}

type AnswerContext = { readonly props: GridRowProps; readonly name: string; readonly problem: O.Option<Problem> }
const firstAction = { "data-first-action": "" }

/** Render the caller's editor, or the ordinary text panel, for the requested value. */
function rowTypePanel({
  props,
  name,
  asked,
  subject,
  guess
}: {
  readonly props: GridRowProps
  readonly name: string
  readonly asked: O.Option<Problem>
  readonly subject: string
  readonly guess: O.Option<Fix>
}): React.ReactNode {
  const { view, actions } = props
  if (O.isNone(asked)) return null
  const label = props.labels.pipe(
    HashMap.get(subject),
    O.match({
      onNone: () => subject,
      onSome: (label) => label
    })
  )
  const own = O.flatMap(props.cellEditor, (editor) =>
    editor({
      row: view.row,
      column: subject,
      value: cellText(view.cells, subject)
    })
  )
  return (
    <EditFormPanel
      name={name}
      label={label}
      size="sm"
      value={cellText(view.cells, subject)}
      own={own}
      ask={asked.value.ask}
      guess={guess}
      onSave={(next) => actions.edit(view.row.id, subject, next)}
      onAccept={() => actions.accept(view.row.id)}
    />
  )
}

/** The primary answer supplies the first keyboard target whenever one is available. */
function usePrimaryAnswer({ props, name, problem }: AnswerContext): O.Option<React.ReactNode> {
  const say = useControls()
  const c = RegionControl.cases
  const { view, actions } = props
  if (O.isNone(problem) || props.readOnly || props.banded) return O.none()
  return RowAnswer.$match(answerOf(problem.value, view), {
    Pick: ({ column, choices }) => {
      // A pick with no default: every choice is the same outline button, in the caller's order; a suggestion says so
      // in words and is not chosen for the person.
      const only = Problem.singleChoice(problem.value)
      return only.pipe(
        O.match({
          onSome: (only) => (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    variant="outline"
                    size="xs"
                    className="min-w-32 shrink"
                    {...firstAction}
                    onClick={() => actions.edit(view.row.id, column, only.value)}
                  />
                }
              >
                <span className="truncate">{Choice.buttonText(only)}</span>
                <span className="sr-only">{` ${say(c.ForName.make({ name }))}`}</span>
              </TooltipTrigger>
              <TooltipContent>{Choice.buttonText(only)}</TooltipContent>
            </Tooltip>
          ),
          onNone: () => (
            <Overlay
              title={Problem.pickPrompt(problem.value)}
              about={say(c.ChoicesFor.make({ name }))}
              align="end"
              className="w-80"
              trigger={
                <Button variant="outline" size="xs" className="min-w-32 shrink" {...firstAction}>
                  <span className="truncate">{Problem.pickPrompt(problem.value)}</span>
                  <span className="sr-only">{` ${say(c.ForName.make({ name }))}`}</span>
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
                        /* A suggestion's reason can be long: it wraps inside its button, never past the panel. */
                        <span className="py-1.5 whitespace-normal">{Choice.buttonText(pick)}</span>
                      </Button>
                    ))}
                  </span>
                </ScrollArea>
              )}
            </Overlay>
          )
        }),
        O.some
      )
    },
    Guess: ({ column, fix }) =>
      O.fromNullOr(rowTypePanel({ props, name, asked: problem, subject: column, guess: O.some(fix) })),
    Choose: ({ fix, choices }) =>
      O.some(
        <ButtonGroup aria-label={say(c.ChooseFor.make({ name }))} className="min-w-32 shrink">
          {A.map(choices, (choice, at) => (
            <GridRowValueAction
              key={choice}
              className="min-w-0 flex-1 shrink"
              isFirst={at === 0}
              label={say(c.Use.make({ value: valueText(fix, choice) }))}
              forName={say(c.ForName.make({ name }))}
              onSelect={() =>
                choice === fix.to
                  ? actions.accept(view.row.id)
                  : actions.edit(view.row.id, columnFor(fix, choice), choice)
              }
            />
          ))}
        </ButtonGroup>
      ),
    Accept: ({ fix }) =>
      O.some(
        <GridRowValueAction
          className="w-32"
          isFirst={true}
          label={say(c.Use.make({ value: valueText(fix, fix.to) }))}
          forName={say(c.ForName.make({ name }))}
          onSelect={() => actions.accept(view.row.id)}
        />
      ),
    Type: ({ column }) => O.fromNullOr(rowTypePanel({ props, name, asked: problem, subject: column, guess: O.none() })),
    None: () => O.none()
  })
}

function OtherRowAnswers({
  props,
  name,
  main,
  subject,
  others,
  extra
}: {
  readonly props: GridRowProps
  readonly name: string
  readonly main: O.Option<React.ReactNode>
  readonly subject: O.Option<string>
  readonly others: ReadonlyArray<OtherAnswer>
  readonly extra: RowAction
}) {
  const { view, actions } = props
  const say = useControls()
  const c = RegionControl.cases
  return (
    <>
      {O.match(main, { onNone: () => null, onSome: (main) => main })}
      <Overlay
        title={say(c.OtherAnswersFor.make({ row: rowName(view.row) }))}
        about={say(c.OtherAnswersAbout.make({ row: rowName(view.row), name }))}
        align="end"
        className="w-80"
        trigger={
          <Button variant="quiet" size="xs" {...(O.isNone(main) ? firstAction : {})}>
            {say(RegionControl.cases.OtherAnswers.make({}))}
            <span className="sr-only">{` ${say(c.ForName.make({ name }))}`}</span>
          </Button>
        }
      >
        {(close) => (
          <span className="flex flex-col gap-3">
            {A.map(others, (answer) =>
              OtherAnswer.$match(answer, {
                Type: () =>
                  O.match(subject, {
                    onNone: () => null,
                    onSome: (present) => (
                      <EditForm
                        key="type"
                        label={props.labels.pipe(
                          HashMap.get(present),
                          O.match({
                            onNone: () => present,
                            onSome: (label) => label
                          })
                        )}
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
                      extra.onSelect()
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
  )
}

function EditableRowAnswers({ props, name, problem, subject }: AnswerContext & { readonly subject: O.Option<string> }) {
  const { view, actions } = props
  const say = useControls()
  const c = RegionControl.cases
  const extra = O.flatMap(problem, () => O.flatMap(props.rowAction, (action) => action(view.row)))
  const others = otherAnswers({ view, extra })
  const main = usePrimaryAnswer({ props, name, problem })
  if (O.isSome(others) && O.isSome(extra)) {
    return (
      <OtherRowAnswers
        props={props}
        name={name}
        main={main}
        subject={subject}
        others={others.value}
        extra={extra.value}
      />
    )
  }
  const decided = RowView.decidedOf(view)
  return O.match(problem, {
    onNone: () => (
      <span
        className={
          O.isNone(decided) || O.contains(decided, "Auto")
            ? "opacity-0 group-hover/row:opacity-100 focus-within:opacity-100"
            : undefined
        }
      >
        <Button variant="quiet" size="xs" {...firstAction} onClick={() => actions.leaveOut(view.row.id)}>
          {say(c.LeaveRowOut.make({}))}
          <span className="sr-only"> {name}</span>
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
          {say(c.LeaveRowOut.make({}))}
          <span className="sr-only"> {name}</span>
        </Button>
      </>
    )
  })
}

type RowDecisionProps = AnswerContext & {
  readonly subject: O.Option<string>
  readonly compare: React.ReactNode
  readonly offered: O.Option<Problem>
}

function GridRowActionsCell(input: RowDecisionProps) {
  const { props } = input
  return (
    <StickyTableCell pin="end">
      {props.readOnly || RowView.isAnyOf(["Stored", "Cannot"])(props.view) ? null : (
        <span className="flex items-center justify-end gap-1">
          <RowDecisionButtons {...input} />
        </span>
      )}
    </StickyTableCell>
  )
}

/** Rows kept out for a rival can compare or edit it. Other excluded rows can be put back. */
function RowDecisionButtons({ props, name, problem, subject, compare, offered }: RowDecisionProps) {
  const { view, actions } = props
  const say = useControls()
  const c = RegionControl.cases
  if (O.isSome(RowView.leftOutReasonOf(view))) {
    return (
      <>
        {compare}
        {offered.pipe(
          O.flatMap(Problem.columnOf),
          O.match({
            onNone: () => null,
            onSome: (column) => rowTypePanel({ props, name, asked: offered, subject: column, guess: O.none() })
          })
        )}
      </>
    )
  }
  if (RowView.guards.Out(view))
    return (
      <Button variant="ghost" size="xs" {...firstAction} onClick={() => actions.putBack(view.row.id)}>
        {say(c.PutBack.make({}))}
        <span className="sr-only"> {name}</span>
      </Button>
    )
  if (O.isSome(problem) && props.banded)
    return (
      <span className="flex items-center gap-2 pr-4 sm:pr-8">
        <Checkbox
          checked={props.included}
          aria-label={say(c.InThisFix.make({ name }))}
          {...firstAction}
          onCheckedChange={() => props.groupActions.toggle(view.row.id)}
        />
      </span>
    )
  return <EditableRowAnswers props={props} name={name} problem={problem} subject={subject} />
}

function problemCellsOf(props: GridRowProps) {
  const { view } = props
  // The problem the person can answer here, and the one the row shows: a row nothing here can fix shows its problem
  // (its tag, its reason, the cell it is in) and offers no answer.
  const problem = RowView.guards.Needs(view) ? O.some(view.problem) : O.none()
  const shownProblem = RowView.guards.Cannot(view) ? O.some(view.problem) : problem
  const kind = O.flatMap(shownProblem, (problem) => HashMap.get(props.kinds, problem.kind))
  const subject = O.flatMap(shownProblem, Problem.columnOf)
  const fix = O.map(proposedMark(view, subject), (mark) => mark.fix)
  // One status mark per row: the tag. Only a required cell with nothing in it is also tinted, because an empty cell
  // has no ink to point at; a bad value is red text, a proposal is its own mark.
  const subjectEmpty = O.isSome(subject) && Str.isEmpty(cellText(view.cells, subject.value))
  const hiddenSubject = foldedProblemColumn({ props, subject, subjectEmpty })
  const highlightProblem =
    shownProblem.pipe(
      O.flatMap((problem) => problem.tone),
      O.orElse(() => O.map(kind, (kind) => kind.tone)),
      O.contains("Blocker")
    ) &&
    !subjectEmpty &&
    O.isNone(fix)
  return { problem, shownProblem, kind, subject, fix, subjectEmpty, hiddenSubject, highlightProblem }
}

function useProposalExplanation({
  props,
  name,
  fix
}: {
  readonly props: GridRowProps
  readonly name: string
  readonly fix: O.Option<Fix>
}): React.ReactNode {
  const { actions, view } = props
  const say = useControls()
  const c = RegionControl.cases
  const choices = O.flatMap(fix, choicesOf)
  return O.isSome(fix) && !props.readOnly && !props.banded ? (
    <Overlay
      title={O.match(choices, {
        onNone: () => say(c.WhyValue.make({ value: valueText(fix.value, fix.value.to) })),
        onSome: (present) =>
          `${A.join(
            A.map(present, (choice) => valueText(fix.value, choice)),
            " or "
          )}?`
      })}
      about={say(c.WhyProposed.make({ value: valueText(fix.value, fix.value.to), name }))}
      className="w-80"
      hover
      card
      trigger={
        <Button variant="hint" size="xs">
          {say(RegionControl.cases.WhyQuestion.make({}))}
          <span className="sr-only">
            {" "}
            {say(c.ValueForName.make({ value: valueText(fix.value, fix.value.to), name }))}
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
            all: props.group.pipe(
              O.filter((group) => group.rowIds.length >= 2),
              O.map((group) => ({
                count: group.rowIds.length,
                onAccept: () => {
                  close()
                  props.groupActions.accept(group.id)
                }
              }))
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
}

function GridRowStatus({
  props,
  shownProblem,
  kind,
  compare
}: {
  readonly props: GridRowProps
  readonly shownProblem: O.Option<Problem>
  readonly kind: O.Option<ProblemKind>
  readonly compare: React.ReactNode
}) {
  const { view } = props
  if (!props.showStatus) return null
  return (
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
  )
}

/**
 * Render one measured review row with its cells and row actions.
 *
 * @category constructors
 */
export const GridRow = React.memo(function GridRow(props: GridRowProps) {
  const reader = useRegionReader()
  const say = reader.words.say(regionControls)
  const c = RegionControl.cases
  const { view, columns, actions } = props
  const first = A.head(columns)
  const name = O.getOrElse(firstCellName(view, first), () =>
    say(c.RowReference.make({ name: ReviewRow.nameOf(view.row) }))
  )
  const { problem, shownProblem, kind, subject, fix, subjectEmpty, hiddenSubject, highlightProblem } =
    problemCellsOf(props)
  const out = RowView.guards.Out(view)
  // A row left out for a kept row still offers that row side by side, and a new value for what the two share.
  const offered = props.readOnly ? O.none() : RowView.rivalOf(view)
  const rival = problem.pipe(
    O.orElse(() => offered),
    O.flatMap((problem) => problem.rivals),
    O.flatMap(A.head),
    O.flatMap(actions.peek)
  )
  const why = useProposalExplanation({ props, name, fix })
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
        title={say(c.WhyValue.make({ value: valueText(made, made.to) }))}
        about={say(c.WhyFixed.make({ field: column.label, name }))}
        className="w-80"
        hover
        card
        trigger={
          <Button variant="hint" size="xs">
            {say(RegionControl.cases.WhyQuestion.make({}))}
            <span className="sr-only"> {say(c.FixedForName.make({ field: column.label, name }))}</span>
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
    if (column.id === reasonColumn.id) return <ReasonCell view={view} kinds={props.kinds} words={props.words} />
    const isSubject = O.contains(subject, column.id)
    return (
      <GridDataValue
        view={view}
        column={column}
        isSubject={isSubject}
        highlight={isSubject && highlightProblem}
        banded={props.banded}
      >
        {isSubject && !props.showStatus ? compare : null}
        {isSubject ? why : null}
        {whyApplied(column)}
      </GridDataValue>
    )
  }

  // The other row with the same key, one click away: side by side, where they differ.
  const compare: React.ReactNode = O.match(rival, {
    onNone: () => null,
    onSome: (present) => (
      <Overlay
        title={say(c.CompareRows.make({ first: rowName(view.row), second: rowName(present.row) }))}
        about={say(c.CompareRowsAbout.make({}))}
        className="w-96"
        trigger={
          <Button variant="hint" size="xs">
            {/* Beside a problem's tag the two words are enough; beside "Left out" they would name the wrong row. */}
            {say((props.showStatus && !out ? c.RowReference : c.SeeRow).make({ name: rowName(present.row) }))}
            <span className="sr-only">{`: ${say(c.CompareWith.make({ name }))}`}</span>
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
          <GridRowHeader
            view={view}
            folded={props.folded}
            expanded={props.expanded}
            onExpand={props.onExpand}
            dense={props.dense}
            under={props.under}
            group={props.group}
            first={first}
            name={name}
            danger={O.contains(subject, first.id) && subjectEmpty}
            hiddenSubject={hiddenSubject}
            value={value}
          />
        )
      })}
      <GridRowStatus props={props} shownProblem={shownProblem} kind={kind} compare={compare} />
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
      <GridRowActionsCell
        props={props}
        name={name}
        problem={problem}
        subject={subject}
        compare={compare}
        offered={offered}
      />
    </StickyTableRow>
  )
})
