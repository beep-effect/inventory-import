/**
 * The grid's lines across the whole table: a row's detail, a problem kind's heading and a group's heading with
 * its answers. Moved whole from `ReviewGrid.tsx`, then from `GridBands.tsx`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { cn } from "cn"
import { CircleHelpIcon, SparklesIcon } from "lucide-react"
import type * as React from "react"

import { StatusPill } from "@inventory/ui/StatusPill.component"
import { Badge } from "@inventory/ui/components/badge"
import { Button } from "@inventory/ui/components/button"
import { ButtonGroup } from "@inventory/ui/components/button-group"
import { StickyTableBand } from "@inventory/ui/components/sticky-table"

import { choicesOf, inSentence, shownWith, valueText, whyShown } from "../Draft/DraftWords.rules.ts"
import { Entry } from "../Draft/values/Entry.value.ts"
import type { FixGroup } from "../Draft/values/FixGroup.value.ts"
import { GroupHeading } from "../Draft/values/GroupHeading.value.ts"
import { RowView } from "../Draft/values/RowView.value.ts"
import { TotalCells } from "../Draft/values/TotalCells.value.ts"
import { RegionControl } from "../Region/RegionControls.catalog.ts"
import { useControls } from "../Region/RegionReader.hook.ts"
import type { GroupActions } from "../Region/RegionTable.runtime.ts"
import { FixSource } from "../Region/values/FixSource.value.ts"
import { ReviewColumn } from "../Region/values/ReviewColumn.value.ts"
import { CellValue } from "../Row/CellValue.component.tsx"
import { codeFace } from "../Row/CellValue.rules.ts"
import { EditForm } from "../Row/EditForm.component.tsx"
import { GroupChange } from "../Row/GroupChange.component.tsx"
import { Overlay } from "../Row/Overlay.component.tsx"
import { Reason } from "../Row/Reason.component.tsx"
import { actionsChrome } from "./GridWidths.data.ts"
import { cellText, xsButton } from "./GridWidths.rules.ts"

/**
 * What `GridBandDefault` draws: the column and the default it takes.
 *
 * @category models
 */
export type GridBandDefaultProps = {
  readonly column: ReviewColumn
  readonly value: string
  readonly cells: TotalCells
}

/**
 * An empty cell that takes a default when imported: the default, quieter, and said to be one ("0 EA, default").
 *
 * @category constructors
 */
export function GridBandDefault(props: GridBandDefaultProps) {
  return (
    <span className="text-muted-foreground">
      {shownWith(props.column, props.value, props.cells)}
      <span className="text-xs">, default</span>
    </span>
  )
}

/**
 * What `GridBandDetail` draws: the row and the columns folded under it.
 *
 * @category models
 */
export type GridBandDetailProps = { readonly view: RowView; readonly columns: ReadonlyArray<ReviewColumn> }

/**
 * The columns with no room in the table at this width, under their row: each label and its value, change and all.
 *
 * @category constructors
 */
export function GridBandDetail(props: GridBandDetailProps) {
  const say = useControls()
  const { view } = props
  return (
    // Lined up with the row's name: past the expand button and the row number.
    <dl className="flex flex-wrap gap-x-8 gap-y-1.5 py-2 pl-16">
      {A.map(props.columns, (column) => (
        <div key={column.id} className="flex min-w-0 flex-col">
          <dt className="text-xs text-muted-foreground">
            {column.label}
            {O.match(column.unit, { onNone: () => null, onSome: (unit) => ` (${unit})` })}
          </dt>
          <dd className={cn("min-w-0 whitespace-normal", codeFace(column))}>
            <CellValue
              value={cellText(view.cells, column.id)}
              display={(text) => shownWith(column, text, view.cells)}
              mark={RowView.guards.Out(view) ? O.none() : R.get(view.marks, column.id)}
              accepted={O.contains(RowView.decidedOf(view), "Accepted")}
              empty={O.match(column.byDefault, {
                onNone: () => <span className="text-muted-foreground">{say(RegionControl.cases.Unset.make({}))}</span>,
                onSome: (present) => <GridBandDefault column={column} value={present} cells={view.cells} />
              })}
            />
          </dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * What `GridBandKind` draws: a problem kind's heading.
 *
 * @category models
 */
export type GridBandKindProps = {
  readonly entry: Extract<Entry, { readonly type: "Kind" }>
  readonly span: number
  readonly index: number
  readonly actions: GroupActions
  readonly readOnly: boolean
}

/**
 * The heading of the problem kind on screen: its name, how many rows, what they need, and its answers for all of them.
 * The work list beside the table picks the kind, so the heading no longer folds.
 *
 * @category constructors
 */
export function GridBandKind(props: GridBandKindProps) {
  const say = useControls()
  const { kind, rowIds, safe } = props.entry
  return (
    <StickyTableBand span={props.span} data-kind-id={kind.id} aria-rowindex={props.index + 2}>
      <div className="flex items-center gap-3">
        <span className="flex flex-none items-center gap-1.5">
          <span className="text-sm font-semibold">{kind.label}</span>
          <span className="text-muted-foreground tabular-nums">{rowIds.length}</span>
        </span>
        <span className="min-w-0 flex-1 truncate text-muted-foreground">
          {O.match(kind.help, { onNone: () => null, onSome: (help) => help })}
        </span>
        {props.readOnly || A.isReadonlyArrayEmpty(safe) ? null : (
          <Button variant="secondary" size="xs" onClick={() => props.actions.acceptRows(safe)}>
            {say(RegionControl.cases.SafeFixes.make({ count: safe.length }))}
          </Button>
        )}
        {props.readOnly ? null : (
          <Button variant="quiet" size="xs" onClick={() => props.actions.leaveOut(rowIds)}>
            {say(RegionControl.cases.LeaveOut.make({ count: rowIds.length }))}
          </Button>
        )}
      </div>
    </StickyTableBand>
  )
}

/**
 * What `GridBandGroup` draws: a group's heading with its answers.
 *
 * @category models
 */
export type GridBandGroupProps = {
  readonly group: FixGroup
  readonly applied: boolean
  /** This group's accept is the screen's one filled button: the next thing to do. */
  readonly lead: boolean
  readonly span: number
  readonly index: number
  readonly excluded: HashSet.HashSet<string>
  /** Its rows are ticked into it; without ticks (rows keep their own answers) it acts on all of them. */
  readonly ticks: boolean
  readonly labels: HashMap.HashMap<string, string>
  readonly actions: GroupActions
  readonly readOnly: boolean
  /** The rows below have an expand button before their number: the heading's text starts where their names do. */
  readonly indent: boolean
  /** The actions column's width, to tell whether the quiet answers fit beside each other. */
  readonly actionsWidth: number
  readonly measure: (element: Element | null) => void
  /** How the group's column shows a value (`ReviewColumn.display`). */
  readonly display?: ((value: string) => string) | undefined
}

/**
 * A group of identical fixes as one decision, directly above the rows it would change, and the only place it is
 * offered. Two lines lined up with the columns below: the change (the file's spellings, an arrow, the proposed value,
 * how many rows) and under it the reason in full with who proposed it. Its answers sit under the actions column: the
 * accept, then the quieter ones, behind one "More" when the column has no room for them side by side.
 *
 * @category constructors
 */
export function GridBandGroup(props: GridBandGroupProps) {
  const say = useControls()
  const { group } = props
  const rowIds = A.filter(group.rowIds, (rowId) => !HashSet.has(props.excluded, rowId))
  const n = rowIds.length
  const choices = choicesOf(group)
  const column = props.labels.pipe(
    HashMap.get(group.column),
    O.match({
      onNone: () => group.column,
      onSome: (label) => label
    })
  )
  const c = RegionControl.cases
  const other = say(c.OtherField.make({ field: inSentence(column) }))
  const leaveOut = say(RegionControl.cases.LeaveOut.make({ count: n }))
  // The quiet answers side by side when the column has room for both, else behind one button.
  const sideBySide = xsButton(other, false) + 4 + xsButton(leaveOut, false) + actionsChrome <= props.actionsWidth
  const typeOther = (close: () => void) => (
    <EditForm
      label={column}
      size="sm"
      value=""
      onSave={(next) => {
        close()
        props.actions.choose(group.id, next)
      }}
    />
  )
  const answers: React.ReactNode = props.readOnly ? null : props.applied ? (
    <Button variant="outline" size="xs" onClick={() => props.actions.revert(group.id)}>
      {say(RegionControl.cases.UndoFixes.make({ count: n }))}
    </Button>
  ) : (
    <span className="flex flex-col items-end gap-1">
      {O.match(choices, {
        onNone: () => (
          <Button
            variant={props.lead ? "default" : "secondary"}
            size="xs"
            disabled={n === 0}
            data-group-accept=""
            onClick={() => props.actions.accept(group.id)}
          >
            {say(
              (props.ticks ? c.GroupButtonTicked : c.GroupButtonAll).make({
                action: GroupHeading.match(group.heading, {
                  Value: () => say(c.Use.make({ value: valueText(group, group.to) })),
                  Labelled: ({ label }) => say(c.Use.make({ value: label })),
                  Mixed: () => say(c.Accept.make({}))
                }),
                count: n
              })
            )}
          </Button>
        ),
        onSome: (present) => (
          // A guess: the person picks, so no choice is the filled button.
          // Three long answers side by side would run over the question beside them: they stack instead.
          <ButtonGroup
            aria-label={say(c.ChooseTicked.make({ count: n }))}
            orientation={present.length > 2 ? "vertical" : "horizontal"}
          >
            {A.map(present, (choice) => (
              <Button
                key={choice}
                variant="outline"
                size="xs"
                disabled={n === 0}
                onClick={() => props.actions.choose(group.id, choice)}
              >
                {say(RegionControl.cases.UseFor.make({ value: valueText(group, choice), count: n }))}
              </Button>
            ))}
          </ButtonGroup>
        )
      })}
      {sideBySide ? (
        <span className="flex items-center gap-1">
          <Overlay
            title={say(c.GroupFieldTitle.make({ field: other, rows: say(c.Rows.make({ count: n })) }))}
            about={say(c.TypeForGroup.make({ field: column }))}
            align="end"
            trigger={
              <Button variant="quiet" size="xs" disabled={n === 0}>
                {other}
              </Button>
            }
          >
            {typeOther}
          </Overlay>
          <Button variant="quiet" size="xs" disabled={n === 0} onClick={() => props.actions.leaveOut(rowIds)}>
            {leaveOut}
          </Button>
        </span>
      ) : (
        <Overlay
          title={say(c.OtherGroupAnswers.make({ rows: say(c.Rows.make({ count: n })) }))}
          about={say(c.TypeOrLeaveGroup.make({ field: column }))}
          align="end"
          className="w-72"
          trigger={
            <Button variant="quiet" size="xs" disabled={n === 0}>
              {say(c.MoreAnswers.make({}))}
            </Button>
          }
        >
          {(close) => (
            <span className="flex flex-col gap-3">
              {typeOther(close)}
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  close()
                  props.actions.leaveOut(rowIds)
                }}
              >
                {leaveOut}
              </Button>
            </span>
          )}
        </Overlay>
      )}
    </span>
  )
  return (
    <StickyTableBand
      span={props.span}
      data-group-id={group.id}
      data-index={props.index}
      ref={props.measure}
      aria-rowindex={props.index + 2}
      end={answers}
    >
      {/* Lined up with the names of the rows below: past their expand button and their row number. */}
      <div className={cn("flex min-w-0 flex-col gap-0.5", props.indent ? "pl-16" : "pl-10")}>
        <span className="flex min-w-0 items-center gap-2 text-sm font-semibold">
          {O.match(choices, {
            onNone: () => null,
            onSome: () => (
              // A question, marked as the caller says who asks it: the sparkle only for a model.
              <StatusPill
                tone="Outline"
                icon={O.contains(group.by, "Model") ? <SparklesIcon aria-hidden /> : <CircleHelpIcon aria-hidden />}
              >
                {say(RegionControl.cases.Guess.make({}))}
              </StatusPill>
            )
          })}
          <GroupChange group={group} applied={props.applied} oneLine display={props.display} />
          <Badge variant="secondary" className="flex-none">
            {say(RegionControl.cases.Rows.make({ count: group.rowIds.length }))}
          </Badge>
        </span>
        <span className="flex min-w-0 items-start gap-2 text-sm">
          {O.isNone(group.why.scoreLabel) ? (
            <Badge variant="outline" className="mt-0.5 flex-none">
              {O.match(group.by, {
                onNone: () => say(RegionControl.cases.Suggested.make({})),
                onSome: FixSource.match({
                  Rule: () => say(RegionControl.cases.FixedRule.make({})),
                  Model: () => say(RegionControl.cases.LanguageModel.make({}))
                })
              })}
            </Badge>
          ) : null}
          <span className="min-w-0 text-muted-foreground">
            {O.isSome(group.why.scoreLabel) ? (
              <Reason fix={group} />
            ) : (
              <>
                {whyShown(group.why).basis}
                {O.match(whyShown(group.why).detail, { onNone: () => null, onSome: (detail) => ` ${detail}` })}
              </>
            )}
            {
              <>
                {" "}
                <Overlay
                  title={O.match(choices, {
                    onNone: () =>
                      GroupHeading.match(group.heading, {
                        Mixed: () => say(RegionControl.cases.WhyChange.make({})),
                        Labelled: ({ label }) => say(RegionControl.cases.WhyValue.make({ value: label })),
                        Value: () => say(RegionControl.cases.WhyValue.make({ value: valueText(group, group.to) }))
                      }),
                    onSome: (present) =>
                      say(
                        c.WhyValue.make({
                          value: A.reduce(present, "", (joined, choice) => {
                            const value = valueText(group, choice)
                            return Str.isEmpty(joined) ? value : say(c.OrChoice.make({ left: joined, right: value }))
                          })
                        })
                      )
                  })}
                  card
                  about={say(RegionControl.cases.ProposalBasis.make({}))}
                  hover
                  side="top"
                  className="w-80"
                  trigger={
                    <Button variant="hint" size="xs">
                      {say(RegionControl.cases.WhyQuestion.make({}))}
                    </Button>
                  }
                >
                  {/* The proposal's own evidence, whatever its kind; then what pressing nothing means. */}
                  <p>
                    <Reason fix={group} />
                  </p>
                  <p className="text-muted-foreground">
                    {props.applied
                      ? say(c.InForce.make({ rows: say(c.Rows.make({ count: group.rowIds.length })) }))
                      : say(c.GroupWaiting.make({ rows: say(c.Rows.make({ count: group.rowIds.length })) }))}
                  </p>
                </Overlay>
              </>
            }
          </span>
        </span>
      </div>
    </StickyTableBand>
  )
}
