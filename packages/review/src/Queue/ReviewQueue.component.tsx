/**
 * The phone review shows one decision at a time or a list of rows. Use the region's actions for each decision
 * so the queue and table see the same result.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSubscribe, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import * as React from "react"

import { Button } from "@inventory/ui/components/button"
import { ButtonGroup } from "@inventory/ui/components/button-group"
import { Checkbox } from "@inventory/ui/components/checkbox"
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemGroup,
  ItemHeader,
  ItemTitle
} from "@inventory/ui/components/item"
import { Label } from "@inventory/ui/components/label"
import { Progress } from "@inventory/ui/components/progress"
import { Skeleton } from "@inventory/ui/components/skeleton"

import { OtherAnswer } from "../Draft/Answers.rules.ts"
import { RowAnswer, answerOf, otherAnswers } from "../Draft/Answers.rules.ts"
import {
  choiceText,
  choicesOf,
  columnFor,
  inSentence,
  readerReasonOf,
  reasonOf,
  rowName,
  shownWith,
  valueText
} from "../Draft/DraftWords.rules.ts"
import { decided } from "../Draft/Lines.rules.ts"
import { Entry } from "../Draft/values/Entry.value.ts"
import type { FixGroup } from "../Draft/values/FixGroup.value.ts"
import { GroupHeading } from "../Draft/values/GroupHeading.value.ts"
import type { QueueEntry } from "../Draft/values/QueueEntry.value.ts"
import { RowView, firstCellName, proposedMark } from "../Draft/values/RowView.value.ts"
import { TotalCells } from "../Draft/values/TotalCells.value.ts"
import { RegionControl, regionControls } from "../Region/RegionControls.catalog.ts"
import { useControls, useRegionReader } from "../Region/RegionReader.hook.ts"
import { TableScope } from "../Region/RegionTable.atoms.ts"
import type { GroupActions, RowActions } from "../Region/RegionTable.runtime.ts"
import { RegionScope } from "../Region/ReviewRegion.atoms.ts"
import type { ReviewRegionProps } from "../Region/ReviewRegion.component.tsx"
import type { RowAction } from "../Region/ReviewRegion.rules.ts"
import type { Region } from "../Region/ReviewRegion.runtime.ts"
import type { RowActionFor } from "../Region/ReviewRegion.runtime.ts"
import type { Fix } from "../Region/values/Fix.value.ts"
import { Problem } from "../Region/values/Problem.value.ts"
import type { ProblemKind } from "../Region/values/ProblemKind.value.ts"
import type { ReviewColumn } from "../Region/values/ReviewColumn.value.ts"
import { ReviewRow } from "../Region/values/ReviewRow.value.ts"
import type { ReviewWords } from "../Region/values/ReviewWords.value.ts"
import { CellValue } from "../Row/CellValue.component.tsx"
import { ColumnText } from "../Row/ColumnText.component.tsx"
import { DecisionTag } from "../Row/DecisionTag.component.tsx"
import { EditForm, EditFormPanel } from "../Row/EditForm.component.tsx"
import { GroupChange } from "../Row/GroupChange.component.tsx"
import { Overlay } from "../Row/Overlay.component.tsx"
import { Reason } from "../Row/Reason.component.tsx"
import { ReasonTag } from "../Row/ReasonTag.component.tsx"
import { QueueScope } from "./ReviewQueue.atoms.ts"
import { page } from "./ReviewQueue.data.ts"
import { Place } from "./values/Place.value.ts"

// Decide how an absent cell is drawn only where the screen needs text.
const cellText: {
  (column: string): (cells: TotalCells) => string
  (cells: TotalCells, column: string): string
} = dual(2, (cells: TotalCells, column: string): string => TotalCells.textOrEmpty(cells, column))

const nameOf: {
  (first: O.Option<ReviewColumn>, say: ReturnType<typeof useControls>): (view: RowView) => string
  (view: RowView, first: O.Option<ReviewColumn>, say: ReturnType<typeof useControls>): string
} = dual(3, (view: RowView, first: O.Option<ReviewColumn>, say: ReturnType<typeof useControls>): string =>
  O.getOrElse(firstCellName(view, first), () =>
    say(RegionControl.cases.RowName.make({ name: ReviewRow.nameOf(view.row) }))
  )
)

/** One line of context under the name: the columns the caller marked, with their labels; a code in its own face. */
const contextOf: {
  (columns: ReadonlyArray<ReviewColumn>, skip: string | undefined): (view: RowView) => React.ReactNode
  (view: RowView, columns: ReadonlyArray<ReviewColumn>, skip: string | undefined): React.ReactNode
} = dual(3, (view: RowView, columns: ReadonlyArray<ReviewColumn>, skip: string | undefined): React.ReactNode =>
  A.map(
    A.take(
      A.filter(
        columns,
        (column) => column.context === true && column.id !== skip && Str.isNonEmpty(cellText(view.cells, column.id))
      ),
      3
    ),
    (column, at) => (
      <React.Fragment key={column.id}>
        {at === 0 ? "" : " · "}
        {column.label}{" "}
        <ColumnText column={column}>{shownWith(column, cellText(view.cells, column.id), view.cells)}</ColumnText>
      </React.Fragment>
    )
  )
)

const first = { "data-first-action": "" }

/** "Why?" on a card: who made the proposal, how sure it is and its evidence, in a sheet that rises from the bottom. */
function WhySheet(props: { readonly title: string; readonly about: string; readonly children: React.ReactNode }) {
  const say = useControls()
  return (
    <span>
      <Overlay
        title={props.title}
        about={props.about}
        trigger={
          <Button variant="hint" size="touch">
            {say(RegionControl.cases.WhyQuestion.make({}))}
          </Button>
        }
      >
        {props.children}
      </Overlay>
    </span>
  )
}

type CardProps = {
  readonly columns: ReadonlyArray<ReviewColumn>
  readonly labels: HashMap.HashMap<string, string>
  readonly kinds: HashMap.HashMap<string, ProblemKind>
  readonly actions: RowActions
  readonly groupActions: GroupActions
  readonly onSplit: (groupId: string) => void
  readonly excluded: HashSet.HashSet<string>
  readonly rowAction: O.Option<RowActionFor>
  readonly cellEditor: O.Option<NonNullable<ReviewRegionProps["cellEditor"]>>
}

/** The one decision on screen: a group of identical fixes, or a row. Everything needed to decide is on the card. */
function Decision(props: CardProps & { readonly entry: QueueEntry }) {
  const { entry, ...card } = props
  return Entry.match(entry, {
    Group: ({ group }) => <GroupCard {...card} group={group} />,
    Row: ({ view }) => <RowCard {...card} view={view} />,
    // A heading is never a decision.
    Kind: () => null,
    Rest: () => null
  })
}

function GroupCard(props: CardProps & { readonly group: FixGroup }) {
  const say = useControls()
  const c = RegionControl.cases
  const { group, actions, groupActions } = props
  const column = O.match(
    A.findFirst(props.columns, (column) => column.id === group.column),
    {
      onNone: () => undefined,
      onSome: (column) => column
    }
  )
  // The ticked rows, as the desk's band takes them: an unticked row is left out of every group answer.
  const ticked = A.filter(group.rowIds, (rowId) => !HashSet.has(props.excluded, rowId))
  const n = ticked.length
  const choices = choicesOf(group)
  return (
    <Item variant="outline" className="w-full min-w-0">
      <ItemHeader>
        <ReasonTag kind={HashMap.get(props.kinds, group.kind)} tone={O.none()} fallback={group.kind} />
        <span className="text-muted-foreground">{say(c.Rows.make({ count: n }))}</span>
      </ItemHeader>
      <ItemContent className="min-w-0">
        <ItemTitle>
          <GroupChange group={group} display={column?.display} />
        </ItemTitle>
        {O.isSome(group.why.scoreLabel) ? <Reason fix={group} brief /> : null}
        <WhySheet title={say(c.WhyChange.make({}))} about={say(c.ProposalBasis.make({}))}>
          <p>
            <Reason fix={group} />
          </p>
        </WhySheet>
      </ItemContent>
      <ItemFooter className="min-w-0">
        <div className="flex w-full min-w-0 flex-col gap-2">
          {O.match(choices, {
            onNone: () => (
              <Button size="touch" {...first} disabled={n === 0} onClick={() => groupActions.accept(group.id)}>
                {GroupHeading.match(group.heading, {
                  Mixed: () => say(c.GroupAccept.make({ count: n })),
                  Labelled: ({ label }) => say(c.UseFor.make({ value: label, count: n })),
                  Value: () => say(c.UseFor.make({ value: group.to, count: n }))
                })}
              </Button>
            ),
            onSome: (present) => (
              <ButtonGroup aria-label={say(c.ChooseRows.make({ count: n }))} className="w-full">
                {A.map(present, (choice, at) => (
                  <Button
                    key={choice}
                    variant="outline"
                    size="touch"
                    className="flex-1"
                    {...(at === 0 ? first : {})}
                    disabled={n === 0}
                    onClick={() => groupActions.choose(group.id, choice)}
                  >
                    {valueText(group, choice)} for {n}
                  </Button>
                ))}
              </ButtonGroup>
            )
          })}
          <div className="flex flex-col gap-2">
            <Button variant="outline" size="touch" onClick={() => props.onSplit(group.id)}>
              {say(c.ReviewIndividually.make({ count: n }))}
            </Button>
            <Button variant="outline" size="touch" disabled={n === 0} onClick={() => groupActions.leaveOut(ticked)}>
              {say(c.LeaveRowOut.make({}))} {n}
            </Button>
          </div>
          <ul className="flex min-w-0 flex-col border-t pt-1">
            {A.map(group.rowIds, (rowId) =>
              O.match(actions.peek(rowId), {
                onNone: () => null,
                onSome: (view) => {
                  const name = nameOf(view, A.head(props.columns), say)
                  return (
                    <li key={rowId} className="min-w-0 text-sm">
                      {/* The whole line is the tick box's label: a 20px box alone is too small to tap. */}
                      <Label className="min-h-11 min-w-0 overflow-hidden">
                        <Checkbox
                          checked={!HashSet.has(props.excluded, rowId)}
                          aria-label={say(c.InThisFix.make({ name }))}
                          className="size-5"
                          onCheckedChange={() => groupActions.toggle(rowId)}
                        />
                        <span className="min-w-0 flex-1 leading-5">
                          <span className="block truncate font-medium">{name}</span>
                          <span className="block truncate font-normal text-muted-foreground">
                            {contextOf(view, props.columns, group.column)}
                          </span>
                        </span>
                        <span className="flex-none font-normal text-muted-foreground">
                          <ColumnText column={column}>{cellText(view.original, group.column)}</ColumnText> →{" "}
                          {/* Each row's own new value: under a `label` the rows of one group end in different values. */}
                          {O.match(choices, {
                            onNone: () =>
                              RowView.openProblem(view).pipe(
                                O.flatMap(Problem.fixOf),
                                O.match({
                                  onNone: () => group.to,
                                  onSome: (fix) => fix.to
                                })
                              ),
                            onSome: () => "?"
                          })}
                        </span>
                      </Label>
                    </li>
                  )
                }
              })
            )}
          </ul>
        </div>
      </ItemFooter>
    </Item>
  )
}

/** What `RowCardAnswers` draws from: the card's row, its main answer, its fix, and the caller's other answers. */
type RowCardAnswersProps = {
  readonly view: RowView
  readonly actions: RowActions
  readonly main: O.Option<React.ReactNode>
  readonly fix: O.Option<Fix>
  readonly others: O.Option<ReadonlyArray<OtherAnswer>>
  readonly extra: O.Option<RowAction>
  readonly subject: O.Option<string>
  readonly label: string
  readonly name: string
}

/**
 * A card's answers, under its reason: the main answer, a Reject of the proposed fix, then Leave out, or the caller's
 * own answers for the row in full words, as on a desk.
 */
function RowCardAnswers(props: RowCardAnswersProps) {
  const say = useControls()
  const c = RegionControl.cases
  const { view, actions, main, fix, others, extra, subject, label, name } = props
  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      {O.match(main, { onNone: () => null, onSome: (main) => main })}
      {O.isNone(fix) || O.isNone(actions.reject) ? null : (
        <Button
          variant="outline"
          size="touch"
          onClick={() => O.map(actions.reject, (reject) => reject(view.row.id, fix.value.column))}
        >
          {say(c.Reject.make({}))}
        </Button>
      )}
      {O.isNone(others) || O.isNone(extra) ? (
        <Button
          variant="outline"
          size="touch"
          {...(O.isNone(main) ? first : {})}
          onClick={() => actions.leaveOut(view.row.id)}
        >
          {say(c.LeaveRowOut.make({}))}
        </Button>
      ) : (
        // The caller's own answer for the row: each answer in full words, as on a desk.
        A.map(others.value, (answer) =>
          OtherAnswer.$match(answer, {
            Type: () =>
              O.match(subject, {
                onNone: () => null,
                onSome: (present) => (
                  <Overlay
                    key="type"
                    title={say(c.FieldForName.make({ field: label, name }))}
                    about={say(c.TypeForName.make({ field: label, name }))}
                    trigger={
                      <Button variant="outline" size="touch">
                        {say(c.SetField.make({ field: inSentence(label) }))}
                      </Button>
                    }
                  >
                    {(close) => (
                      <EditForm
                        label={label}
                        size="touch"
                        value=""
                        onSave={(next) => {
                          close()
                          actions.edit(view.row.id, present, next)
                        }}
                      />
                    )}
                  </Overlay>
                )
              }),
            LeaveOut: ({ label: words }) => (
              <Button
                key="leave-out"
                variant="outline"
                size="touch"
                {...(O.isNone(main) ? first : {})}
                onClick={() => actions.leaveOut(view.row.id)}
              >
                {words}
              </Button>
            ),
            Extra: ({ label: words }) => (
              <Button key="extra" variant="outline" size="touch" onClick={extra.value.onSelect}>
                {words}
              </Button>
            )
          })
        )
      )}
    </div>
  )
}

function RowCard(props: CardProps & { readonly view: RowView }) {
  const say = useControls()
  const c = RegionControl.cases
  const region = useAtomValue(RegionScope.use())
  const words = useAtomValue(region.words)
  const { view, actions, labels } = props
  const nameColumn = props.columns[0]
  const name = nameOf(view, A.head(props.columns), say)
  const problem = RowView.openProblem(view)
  const subject = O.flatMap(problem, Problem.columnOf)
  const column = subject.pipe(
    O.flatMap((id) => A.findFirst(props.columns, (column) => column.id === id)),
    O.match({
      onNone: () => undefined,
      onSome: (column) => column
    })
  )
  const mark = O.flatMap(subject, (column) => R.get(view.marks, column))
  const fix = O.map(proposedMark(view, subject), (mark) => mark.fix)
  const rival = problem.pipe(O.flatMap(Problem.firstRivalOf(view.row.id)), O.flatMap(actions.peek))
  const label = O.match(subject, {
    onNone: () => "",
    onSome: (subject) => labels.pipe(HashMap.get(subject), O.match({ onNone: () => subject, onSome: (label) => label }))
  })
  const extra = O.match(problem, {
    onNone: () => O.none(),
    onSome: () => O.flatMap(props.rowAction, (action) => action(view.row))
  })
  const others = otherAnswers({ view, extra })
  // A value to type, in a sheet: a weak guess is offered beside the box with its evidence.
  const typeIt = ({
    column,
    guess
  }: {
    readonly column: string
    readonly guess: O.Option<Fix>
  }): O.Option<React.ReactNode> => {
    const own = O.flatMap(props.cellEditor, (editor) =>
      editor({ row: view.row, column: column, value: cellText(view.cells, column) })
    )
    return O.some(
      <EditFormPanel
        name={name}
        label={label}
        size="touch"
        value={cellText(view.cells, column)}
        own={own}
        ask={O.flatMap(problem, (problem) => problem.ask)}
        guess={guess}
        onSave={(next) => actions.edit(view.row.id, column, next)}
        onAccept={() => actions.accept(view.row.id)}
      />
    )
  }

  const main: O.Option<React.ReactNode> = O.match(problem, {
    onNone: () => O.none(),
    onSome: (problem) =>
      RowAnswer.$match(answerOf(problem, view), {
        // A pick with no default: every choice is the same outline button; a suggestion says so in words.
        Pick: ({ column, choices }) =>
          O.some(
            A.map(choices, (pick, at) => (
              <Button
                key={pick.value}
                variant="outline"
                size="touch"
                className="h-auto min-h-11"
                {...(at === 0 ? first : {})}
                onClick={() => actions.edit(view.row.id, column, pick.value)}
              >
                <span className="py-2.5 whitespace-normal">{choiceText(pick)}</span>
              </Button>
            ))
          ),
        Guess: ({ column, fix }) => typeIt({ column, guess: O.some(fix) }),
        Choose: ({ fix, choices }) =>
          O.some(
            <ButtonGroup aria-label={say(c.FieldForName.make({ field: label, name }))} className="w-full">
              {A.map(choices, (choice, at) => (
                <Button
                  key={choice}
                  variant="outline"
                  size="touch"
                  className="flex-1"
                  {...(at === 0 ? first : {})}
                  onClick={() =>
                    choice === fix.to
                      ? actions.accept(view.row.id)
                      : actions.edit(view.row.id, columnFor(fix, choice), choice)
                  }
                >
                  {say(c.Use.make({ value: valueText(fix, choice) }))}
                </Button>
              ))}
            </ButtonGroup>
          ),
        Accept: ({ fix }) =>
          O.some(
            <Button size="touch" {...first} onClick={() => actions.accept(view.row.id)}>
              {say(c.Use.make({ value: valueText(fix, fix.to) }))}
            </Button>
          ),
        Type: ({ column }) => typeIt({ column, guess: O.none() }),
        None: () => O.none()
      })
  })

  return (
    <Item variant="outline" className="w-full min-w-0">
      <ItemHeader>
        <ReasonTag
          kind={O.flatMap(problem, (problem) => HashMap.get(props.kinds, problem.kind))}
          tone={O.flatMap(problem, (problem) => problem.tone)}
          fallback={O.match(problem, { onNone: () => "", onSome: (problem) => problem.kind })}
        />
        <span className="text-muted-foreground">{say(c.RowReference.make({ name: rowName(view.row) }))}</span>
      </ItemHeader>
      <ItemContent className="min-w-0">
        <ItemTitle>{name}</ItemTitle>
        {O.match(view.row.decidedBy, {
          onNone: () => null,
          onSome: (name) => <span className="text-xs text-muted-foreground">{say(c.ChangedBy.make({ name }))}</span>
        })}
        <ItemDescription>
          {O.match(subject, {
            onNone: () => contextOf(view, props.columns, undefined),
            onSome: (subject) => contextOf(view, props.columns, subject)
          })}
        </ItemDescription>
        {O.isNone(subject) || O.contains(subject, nameColumn?.id) ? null : (
          <p className="flex flex-wrap items-center gap-x-2 text-sm">
            <span className="text-muted-foreground">{label}</span>
            <ColumnText column={column}>
              <CellValue
                value={cellText(view.cells, subject.value)}
                display={column?.display}
                mark={mark}
                empty={<span className="text-destructive">{say(c.EmptyCell.make({}))}</span>}
              />
            </ColumnText>
            {O.match(rival, {
              onNone: () => null,
              onSome: (present) => (
                <span className="text-muted-foreground">
                  {say(
                    c.AlsoRow.make({ row: rowName(present.row), name: nameOf(present, A.head(props.columns), say) })
                  )}
                </span>
              )
            })}
          </p>
        )}
        {/* Why the row needs the person, with a fix or none; then who proposes the fix and on what evidence. */}
        <p className="text-sm">{reasonOf({ words, view, kinds: props.kinds })}</p>
        {O.match(fix, {
          onNone: () => null,
          onSome: (present) => (
            <>
              {O.isSome(present.why.scoreLabel) ? <Reason fix={present} brief /> : null}
              <WhySheet
                title={say(c.WhyValue.make({ value: valueText(present, present.to) }))}
                about={say(c.WhyProposedFor.make({ name }))}
              >
                <p>
                  <Reason fix={present} />
                </p>
              </WhySheet>
            </>
          )
        })}
      </ItemContent>
      <ItemFooter className="min-w-0">
        <RowCardAnswers
          view={view}
          actions={actions}
          main={main}
          fix={fix}
          others={others}
          extra={extra}
          subject={subject}
          label={label}
          name={name}
        />
      </ItemFooter>
    </Item>
  )
}

/**
 * What the phone's review takes from the region that draws it.
 *
 * @category models
 */
export type ReviewQueueProps = {
  readonly deciding: boolean
  /** The cards are the rows that cannot be imported as written, one by one, instead of the decisions. */
  readonly blocked?: boolean
  /** Decisions there were when the review opened, and how many are left (`decisionsLeft`). */
  readonly progress: { readonly total: number; readonly left: number }
  /** A group to go through row by row. Kept by the region, so its count of decisions agrees. */
  readonly onSplit: (groupId: string) => void
  readonly undo: React.ReactNode
  readonly loading: boolean
  readonly caption: string
  readonly empty: React.ReactNode
  readonly cellEditor: O.Option<NonNullable<ReviewRegionProps["cellEditor"]>>
}

/**
 * The phone's review: an approval flow, one decision at a time. A group of identical fixes is one decision; then
 * each row that needs the person, with its reason, the change and what each button will do. The other views are a
 * plain two-line list. Nothing scrolls sideways. It reads the region it is in (`RegionScope`, `TableScope`).
 *
 * @category constructors
 */
export function ReviewQueue(props: ReviewQueueProps) {
  const region = useAtomValue(RegionScope.use())
  return (
    <QueueScope.Provider value={region}>
      <QueueBody {...props} region={region} />
    </QueueScope.Provider>
  )
}

/** What `QueueListItem` draws from: one row and the region it is in. */
type QueueListItemProps = { readonly view: RowView; readonly region: Region }

/** What a row of the plain list reads from its region: columns, kinds, words, whether it is read only, its actions. */
function useListItemReads(region: Region) {
  const table = useAtomValue(TableScope.use())
  const columns = useAtomValue(region.input.columns)
  const kinds = useAtomValue(region.kinds)
  const words = useAtomValue(region.words)
  const readOnly = useAtomValue(region.input.readOnly)
  const actions = useAtomValue(region.rejects) ? table.actions : table.plainActions
  return { columns, kinds, words, readOnly, actions }
}

/** What `QueueListItemTag` draws from: the row, the region's kinds and its words. */
type QueueListItemTagProps = {
  readonly view: RowView
  readonly kinds: HashMap.HashMap<string, ProblemKind>
  readonly words: ReviewWords
}

/**
 * A row's tag in the plain list: the reason of its open problem when it needs the person or cannot be loaded, else
 * its decision.
 */
function QueueListItemTag(props: QueueListItemTagProps) {
  const { view, kinds, words } = props
  return O.match(RowView.isAnyOf(["Needs", "Cannot"])(view) ? RowView.openProblem(view) : O.none(), {
    onNone: () => <DecisionTag view={view} words={words} />,
    onSome: (problem) => (
      <ReasonTag kind={HashMap.get(kinds, problem.kind)} tone={problem.tone} fallback={problem.kind} />
    )
  })
}

/** What `QueueListItemLeave` draws from: the row, whether the region is read only, the row's actions and columns. */
type QueueListItemLeaveProps = {
  readonly view: RowView
  readonly readOnly: boolean
  readonly actions: RowActions
  readonly columns: ReadonlyArray<ReviewColumn>
}

/** Leave out, or Put back for a row left out, where the person may change it; nothing for any other row. */
function QueueListItemLeave(props: QueueListItemLeaveProps) {
  const reader = useRegionReader()
  const say = reader.words.say(regionControls)
  const c = RegionControl.cases
  const { view, actions, columns } = props
  if (props.readOnly || RowView.isAnyOf(["Needs", "Stored", "Cannot"])(view) || O.isSome(RowView.leftOutReasonOf(view)))
    return null
  return (
    <Button
      variant="quiet"
      size="touch"
      data-first-action=""
      onClick={() => (RowView.guards.Out(view) ? actions.putBack(view.row.id) : actions.leaveOut(view.row.id))}
    >
      {say(RowView.guards.Out(view) ? c.PutBack.make({}) : c.LeaveRowOut.make({}))}
      <span className="sr-only"> {nameOf(view, A.head(columns), say)}</span>
    </Button>
  )
}

/** One row of the plain list: its name and reason or context, its tag, and Leave out or Put back where it applies. */
function QueueListItem(props: QueueListItemProps) {
  const reader = useRegionReader()
  const say = reader.words.say(regionControls)
  const { view, region } = props
  const { columns, kinds, words, readOnly, actions } = useListItemReads(region)
  return (
    <Item size="sm" data-row-id={view.row.id}>
      <ItemContent className="min-w-0">
        <ItemTitle>{nameOf(view, A.head(columns), say)}</ItemTitle>
        <ItemDescription>
          {RowView.isAnyOf(["Needs", "Cannot", "Out"])(view)
            ? readerReasonOf(reader.words)({ view, kinds, words })
            : contextOf(view, columns, undefined)}
        </ItemDescription>
      </ItemContent>
      <QueueListItemTag view={view} kinds={kinds} words={words} />
      <QueueListItemLeave view={view} readOnly={readOnly} actions={actions} columns={columns} />
    </Item>
  )
}

/** What `QueueList` draws from: the region, and the review's caption and empty text. */
type QueueListProps = { readonly region: Region; readonly caption: string; readonly empty: React.ReactNode }

/** The other views, read only or not deciding: a plain two-line list, a page at a time. */
function QueueList(props: QueueListProps) {
  const reader = useRegionReader()
  const say = reader.words.say(regionControls)
  const queueOf = useAtomValue(QueueScope.use())
  const [{ shown }, setPlace] = useAtom(queueOf.place)
  const setShown = (next: number) => setPlace((before) => Place.make(Struct.assign(before, { shown: next })))
  const list = useAtomValue(props.region.list)
  const rows = A.take(list, shown)
  return (
    <div
      role="region"
      aria-label={props.caption}
      data-queue=""
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-y"
    >
      {A.isReadonlyArrayEmpty(list) ? (
        <div className="py-10 text-center text-sm text-muted-foreground">{props.empty}</div>
      ) : (
        <ItemGroup>
          {A.map(rows, (view) => (
            <QueueListItem key={view.row.id} view={view} region={props.region} />
          ))}
        </ItemGroup>
      )}
      {list.length > shown ? (
        <Button variant="outline" size="touch" className="my-3 w-full" onClick={() => setShown(shown + page)}>
          {say(RegionControl.cases.ShowMore.make({ count: Math.min(page, list.length - shown) }))}
        </Button>
      ) : null}
    </div>
  )
}

/** How far through the decisions the person is, as a percentage: all of it when there were none to make. */
const progressValue = (progress: ReviewQueueProps["progress"]): number =>
  decided(progress).all === 0 ? 100 : (decided(progress).done / decided(progress).all) * 100

/** What `QueueDecisionCard` draws from: the decision, the region, the queue's labels and the caller's handlers. */
type QueueDecisionCardProps = {
  readonly entry: QueueEntry
  readonly region: Region
  readonly labels: CardProps["labels"]
  readonly cellEditor: CardProps["cellEditor"]
  readonly onSplit: CardProps["onSplit"]
}

/** The decision on screen, given what the region says of its columns, kinds, left-out rows and actions. */
function QueueDecisionCard(props: QueueDecisionCardProps) {
  const { region } = props
  const table = useAtomValue(TableScope.use())
  const columns = useAtomValue(region.input.columns)
  const excluded = useAtomValue(region.excluded)
  const kinds = useAtomValue(region.kinds)
  const ownAnswer = useAtomValue(region.input.rowAction)
  const rowAction = ownAnswer
  const actions = useAtomValue(region.rejects) ? table.actions : table.plainActions
  const groupActions = table.groupActions
  return (
    <Decision
      entry={props.entry}
      columns={columns}
      labels={props.labels}
      kinds={kinds}
      actions={actions}
      groupActions={groupActions}
      excluded={excluded}
      rowAction={rowAction}
      cellEditor={props.cellEditor}
      onSplit={props.onSplit}
    />
  )
}

/** The review while deciding: where the person is in the decisions, the way back and on, and the decision's card. */
function QueueDeciding(props: ReviewQueueProps & { readonly region: Region }) {
  const reader = useRegionReader()
  const say = reader.words.say(regionControls)
  const c = RegionControl.cases
  const { region } = props
  const queueOf = useAtomValue(QueueScope.use())
  const [{ at }, setPlace] = useAtom(queueOf.place)
  const setAt = (next: number) => setPlace((before) => Place.make(Struct.assign(before, { at: next })))
  const decisions = useAtomValue(queueOf.decisions)
  const labels = useAtomValue(queueOf.labels)
  const lastIndex = Math.max(0, decisions.length - 1)
  const index = Math.min(at, lastIndex)
  const entry = A.get(decisions, index)
  const key = useAtomValue(queueOf.card).key
  return (
    <div
      role="region"
      aria-label={props.caption}
      data-queue=""
      className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain border-y p-4"
    >
      {O.match(entry, {
        onNone: () => <div className="py-10 text-center text-sm text-muted-foreground">{props.empty}</div>,
        onSome: (entry) => (
          <>
            <div className="flex items-center gap-1">
              <p className="flex-1 text-sm font-medium tabular-nums">
                {say(
                  c.DecisionsProgress.make({
                    at: decided(props.progress).done + index + 1,
                    total: decided(props.progress).done + decisions.length
                  })
                )}
              </p>
              {props.undo}
              <Button
                variant="ghost"
                size="icon-touch"
                aria-label={say(c.PreviousDecision.make({}))}
                disabled={index === 0}
                onClick={() => setAt(index - 1)}
              >
                <ChevronLeftIcon aria-hidden />
              </Button>
              <Button
                variant="ghost"
                size="icon-touch"
                aria-label={say(c.SkipDecision.make({}))}
                disabled={index >= decisions.length - 1}
                onClick={() => setAt(index + 1)}
              >
                <ChevronRightIcon aria-hidden />
              </Button>
            </div>
            <Progress
              aria-label={say(c.DecisionsMade.make({}))}
              value={progressValue(props.progress)}
              className="h-1"
            />
            {/* Keyed by the decision, so the card that takes a decided one's place is a new node. */}
            <div key={key} data-card={key} className="contents">
              <QueueDecisionCard
                entry={entry}
                region={region}
                labels={labels}
                cellEditor={props.cellEditor}
                onSplit={props.onSplit}
              />
            </div>
          </>
        )
      })}
    </div>
  )
}

function QueueBody(props: ReviewQueueProps & { readonly region: Region }) {
  const { region } = props
  const queueOf = useAtomValue(QueueScope.use())
  const readOnly = useAtomValue(region.input.readOnly)
  // After a decision the next card takes the decided one's place, and focus goes to its first button.
  useAtomSubscribe(queueOf.card, queueOf.focusCard)

  if (props.loading) {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-3 border-y p-4">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  if (!props.deciding || readOnly) return <QueueList region={region} caption={props.caption} empty={props.empty} />

  return <QueueDeciding {...props} />
}
