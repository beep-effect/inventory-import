/**
 * The phone review shows one decision at a time or a list of rows. Use the region's actions for each decision
 * so the queue and table see the same result.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSubscribe, useAtomValue } from "@effect/atom-react"
import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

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
  askFor,
  choiceText,
  choicesOf,
  columnFor,
  reasonOf,
  rowName,
  rowsWord,
  shownWith,
  valueText
} from "../Draft/DraftWords.rules.ts"
import { queue } from "../Draft/Lines.rules.ts"
import { decided } from "../Draft/Lines.rules.ts"
import { Entry } from "../Draft/values/Entry.value.ts"
import type { FixGroup } from "../Draft/values/FixGroup.value.ts"
import { GroupHeading } from "../Draft/values/GroupHeading.value.ts"
import type { QueueEntry } from "../Draft/values/QueueEntry.value.ts"
import { RowView, firstCellName, leftOutReasonOf, openProblem, proposedMark } from "../Draft/values/RowView.value.ts"
import { TotalCells } from "../Draft/values/TotalCells.value.ts"
import { defaultReviewWords } from "../Region/ReviewWords.data.ts"
import { FilterId } from "../Region/values/FilterId.value.ts"
import type { Fix } from "../Region/values/Fix.value.ts"
import { Problem } from "../Region/values/Problem.value.ts"
import type { ProblemKind } from "../Region/values/ProblemKind.value.ts"
import type { ReviewColumn } from "../Region/values/ReviewColumn.value.ts"
import { ReviewRow } from "../Region/values/ReviewRow.value.ts"
import type { Region } from "../ReviewRegion.atoms.ts"
import type { RowActionFor } from "../ReviewRegion.atoms.ts"
import { RegionScope, TableScope } from "../ReviewRegion.atoms.ts"
import type { ReviewRegionProps } from "../ReviewRegion.component.tsx"
import { CellValue } from "../Row/CellValue.component.tsx"
import { ColumnText } from "../Row/ColumnText.component.tsx"
import { DecisionTag } from "../Row/DecisionTag.component.tsx"
import { EditForm } from "../Row/EditForm.component.tsx"
import { GroupChange } from "../Row/GroupChange.component.tsx"
import { Overlay } from "../Row/Overlay.component.tsx"
import { Reason } from "../Row/Reason.component.tsx"
import { ReasonTag } from "../Row/ReasonTag.component.tsx"
import type { GroupActions, RowActions } from "./ReviewGrid.tsx"
import { $ReviewId } from "./identity.ts"

// Each enum's own guard, made once: these run for every row and every cell.

const page = 30

/** Where one queue is: the card shown, and how many rows of a plain list are drawn. */
class Place extends S.Opaque<Place, { readonly brand: unique symbol }>()(
  S.Struct({
    at: S.Int.pipe(S.withConstructorDefault(Effect.succeed(0))),
    shown: S.Int.pipe(S.withConstructorDefault(Effect.succeed(page)))
  }).pipe(
    $ReviewId.create("ReviewQueue").annoteSchema("Place", { description: "The current decision and visible row limit" })
  )
) {}

/** The card on screen: what names its decision, and whether it has just taken another card's place. */
class Card extends S.Opaque<Card, { readonly brand: unique symbol }>()(
  S.Struct({
    key: S.String.pipe(S.withConstructorDefault(Effect.succeed("")), S.withDecodingDefaultTypeKey(Effect.succeed(""))),
    moved: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    )
  }).pipe(
    $ReviewId
      .create("ReviewQueue")
      .annoteSchema("Card", { description: "The queue card currently shown, or its empty starting state" })
  )
) {}

/** What one queue holds and works out from the region it is in. */
interface Queue {
  readonly place: Atom.Writable<Place>
  /** The decisions the queue goes through: every one, or the rows that cannot be imported as written. */
  readonly decisions: Atom.Atom<ReturnType<typeof queue>>
  /** The column labels by id. */
  readonly labels: Atom.Atom<HashMap.HashMap<string, string>>
  /** The card on screen. `moved` is true when it took another card's place: after a decision, or a step along. */
  readonly card: Atom.Atom<Card>
  /**
   * For `card`: once a card that took another's place is drawn, focus goes to its first button. Not for the first
   * card the queue shows, nor for a card that is still the one on screen.
   */
  readonly focusCard: (now: Card) => void
}

const makeQueue = (region: Region): Queue => {
  const place = Atom.make(Place.make({}))
  const split = Atom.map(region.ui, (now) => now.split)
  const decisions = Atom.readable((get) =>
    queue({ views: get(region.views), split: get(split), blocked: FilterId.is.cannot(get(region.filter)) })
  )
  return {
    place,
    decisions,
    labels: Atom.map(region.input.columns, (columns) =>
      HashMap.fromIterable(A.map(columns, (column) => [column.id, column.label] as const))
    ),
    card: Atom.readable((get): Card => {
      const list = get(decisions)
      const shown = A.get(list, Math.min(get(place).at, Math.max(0, list.length - 1)))
      const before = get.self<Card>()
      return O.match(shown, {
        onNone: () => Card.make({}),
        onSome: (entry) => {
          const now = cardKey(entry)
          return Card.make({
            key: now,
            moved: Str.isNonEmpty(now) && O.exists(before, (was) => Str.isNonEmpty(was.key) && was.key !== now)
          })
        }
      })
    }),
    // The atoms change before the card is drawn: the focus is put there a frame later, when it is on screen.
    focusCard: (now) => {
      if (!now.moved) return
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>(`[data-review-region="${CSS.escape(region.id)}"] [data-card] [data-first-action]`)
          ?.focus()
      )
    }
  }
}

/** One queue's atoms, made when it is first drawn from the region it is in. */
const QueueScope = ScopedAtom.make((region: Region) => Atom.make(makeQueue(region)))

// Decide how an absent cell is drawn only where the screen needs text.
const cellText: {
  (column: string): (cells: TotalCells) => string
  (cells: TotalCells, column: string): string
} = dual(2, (cells: TotalCells, column: string): string => TotalCells.textOrEmpty(cells, column))

const nameOf: {
  (first: O.Option<ReviewColumn>): (view: RowView) => string
  (view: RowView, first: O.Option<ReviewColumn>): string
} = dual(2, (view: RowView, first: O.Option<ReviewColumn>): string =>
  O.match(firstCellName(view, first), { onNone: () => `Row ${ReviewRow.nameOf(view.row)}`, onSome: (name) => name })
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
  return (
    <span>
      <Overlay
        title={props.title}
        about={props.about}
        trigger={
          <Button variant="hint" size="touch">
            Why?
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
    group: ({ group }) => <GroupCard {...card} group={group} />,
    row: ({ view }) => <RowCard {...card} view={view} />,
    // A heading is never a decision.
    kind: () => null,
    rest: () => null
  })
}

/** What names one decision's card: its group, or its row. */
const cardKey = Entry.match({
  group: ({ group }) => `g:${group.id}`,
  row: ({ view }) => view.row.id,
  kind: () => "",
  rest: () => ""
})

function GroupCard(props: CardProps & { readonly group: FixGroup }) {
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
        <span className="text-muted-foreground">{rowsWord(n)}</span>
      </ItemHeader>
      <ItemContent className="min-w-0">
        <ItemTitle>
          <GroupChange group={group} display={column?.display} />
        </ItemTitle>
        <WhySheet title="Why this change?" about="What the proposal is based on">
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
                  mixed: () => `Accept for ${n}`,
                  labelled: ({ label }) => `Use ${label} for ${n}`,
                  value: () => `Use ${group.to} for ${n}`
                })}
              </Button>
            ),
            onSome: (present) => (
              <ButtonGroup aria-label={`Choose for ${n === 1 ? "the row" : `all ${n} rows`}`} className="w-full">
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
              Review {n} one by one
            </Button>
            <Button variant="outline" size="touch" disabled={n === 0} onClick={() => groupActions.leaveOut(ticked)}>
              Leave out {n}
            </Button>
          </div>
          <ul className="flex min-w-0 flex-col border-t pt-1">
            {A.map(group.rowIds, (rowId) =>
              O.match(actions.peek(rowId), {
                onNone: () => null,
                onSome: (view) => {
                  const name = nameOf(view, A.head(props.columns))
                  return (
                    <li key={rowId} className="min-w-0 text-sm">
                      {/* The whole line is the tick box's label: a 20px box alone is too small to tap. */}
                      <Label className="min-h-11 min-w-0 overflow-hidden">
                        <Checkbox
                          checked={!HashSet.has(props.excluded, rowId)}
                          aria-label={`In this fix: ${name}`}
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
                              O.match(O.flatMap(openProblem(view), Problem.fixOf), {
                                onNone: () => group.to,
                                onSome: (fix) => fix.to
                              }),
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

function RowCard(props: CardProps & { readonly view: RowView }) {
  const { view, actions, labels } = props
  const nameColumn = props.columns[0]
  const name = nameOf(view, A.head(props.columns))
  const problem = openProblem(view)
  const subject = O.flatMap(problem, Problem.columnOf)
  const column = O.match(
    O.flatMap(subject, (id) => A.findFirst(props.columns, (column) => column.id === id)),
    {
      onNone: () => undefined,
      onSome: (column) => column
    }
  )
  const mark = O.flatMap(subject, (column) => R.get(view.marks, column))
  const fix = O.map(proposedMark(view, subject), (mark) => mark.fix)
  const rival = O.flatMap(
    O.flatMap(
      O.flatMap(problem, (problem) => problem.rivals),
      A.head
    ),
    actions.peek
  )
  const label = O.match(subject, {
    onNone: () => "",
    onSome: (subject) => O.match(HashMap.get(labels, subject), { onNone: () => subject, onSome: (label) => label })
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
      <Overlay
        title={O.match(own, { onNone: () => `${label} for ${name}`, onSome: (own) => own.title })}
        about={`Type the ${label} so ${name} can be imported`}
        trigger={
          <Button size="touch" {...first}>
            {O.match(own, {
              onNone: () =>
                O.match(
                  O.flatMap(problem, (problem) => problem.ask),
                  { onNone: () => askFor(label), onSome: (ask) => ask }
                ),
              onSome: (own) => own.label
            })}
          </Button>
        }
      >
        {(close) =>
          O.match(own, {
            onNone: () => (
              <span className="flex flex-col gap-3">
                {/* A weak guess is offered beside the box with its evidence, never as the row's own answer. */}
                {O.match(guess, {
                  onNone: () => null,
                  onSome: (present) => (
                    <span className="flex flex-col gap-1.5">
                      <span className="text-sm text-muted-foreground">{present.why.basis}</span>
                      <Button
                        variant="outline"
                        size="touch"
                        className="h-auto min-h-11"
                        onClick={() => {
                          close()
                          actions.accept(view.row.id)
                        }}
                      >
                        <span className="py-2.5 whitespace-normal">
                          Use {valueText(present, present.to)} (suggested)
                        </span>
                      </Button>
                    </span>
                  )
                })}
                <EditForm
                  label={label}
                  size="touch"
                  value={cellText(view.cells, column)}
                  onSave={(next) => {
                    close()
                    actions.edit(view.row.id, column, next)
                  }}
                />
              </span>
            ),
            onSome: (present) =>
              present.render((next) => {
                close()
                actions.edit(view.row.id, column, next)
              })
          })
        }
      </Overlay>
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
            <ButtonGroup aria-label={`${label} for ${name}`} className="w-full">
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
                  Use {valueText(fix, choice)}
                </Button>
              ))}
            </ButtonGroup>
          ),
        Accept: ({ fix }) =>
          O.some(
            <Button size="touch" {...first} onClick={() => actions.accept(view.row.id)}>
              Use {valueText(fix, fix.to)}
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
        <span className="text-muted-foreground">row {rowName(view.row)}</span>
      </ItemHeader>
      <ItemContent className="min-w-0">
        <ItemTitle>{name}</ItemTitle>
        {O.match(view.row.decidedBy, {
          onNone: () => null,
          onSome: (name) => <span className="text-xs text-muted-foreground">Changed by {name}</span>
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
                empty={<span className="text-destructive">Empty</span>}
              />
            </ColumnText>
            {O.match(rival, {
              onNone: () => null,
              onSome: (present) => (
                <span className="text-muted-foreground">
                  also row {rowName(present.row)}, {nameOf(present, A.head(props.columns))}
                </span>
              )
            })}
          </p>
        )}
        {/* Why the row needs the person, with a fix or none; then who proposes the fix and on what evidence. */}
        <p className="text-sm">{reasonOf({ words: defaultReviewWords, view, kinds: props.kinds })}</p>
        {O.match(fix, {
          onNone: () => null,
          onSome: (present) => (
            <WhySheet title={`Why ${valueText(present, present.to)}?`} about={`Why it is proposed for ${name}`}>
              <p>
                <Reason fix={present} />
              </p>
            </WhySheet>
          )
        })}
      </ItemContent>
      <ItemFooter className="min-w-0">
        <div className="flex w-full min-w-0 flex-col gap-2">
          {O.match(main, { onNone: () => null, onSome: (main) => main })}
          {O.isNone(fix) || O.isNone(actions.reject) ? null : (
            <Button
              variant="outline"
              size="touch"
              onClick={() => O.map(actions.reject, (reject) => reject(view.row.id, fix.value.column))}
            >
              Reject this proposal
            </Button>
          )}
          {O.isNone(others) || O.isNone(extra) ? (
            <Button
              variant="outline"
              size="touch"
              {...(O.isNone(main) ? first : {})}
              onClick={() => actions.leaveOut(view.row.id)}
            >
              Leave out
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
                        title={`${label} for ${name}`}
                        about={`Type the ${label} for ${name}`}
                        trigger={
                          <Button variant="outline" size="touch">
                            {askFor(label)}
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
      </ItemFooter>
    </Item>
  )
}

type QueueProps = {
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
 */
export function ReviewQueue(props: QueueProps) {
  const region = useAtomValue(RegionScope.use())
  return (
    <QueueScope.Provider value={region}>
      <QueueBody {...props} region={region} />
    </QueueScope.Provider>
  )
}

function QueueBody(props: QueueProps & { readonly region: Region }) {
  const { region } = props
  const table = useAtomValue(TableScope.use())
  const queueOf = useAtomValue(QueueScope.use())
  const [{ at, shown }, setPlace] = useAtom(queueOf.place)
  const setAt = (next: number) => setPlace((before) => Place.make({ ...before, at: next }))
  const setShown = (next: number) => setPlace((before) => Place.make({ ...before, shown: next }))
  const decisions = useAtomValue(queueOf.decisions)
  const labels = useAtomValue(queueOf.labels)
  const list = useAtomValue(region.list)
  const columns = useAtomValue(region.input.columns)
  const excluded = useAtomValue(region.excluded)
  const kinds = useAtomValue(region.kinds)
  const words = useAtomValue(region.words)
  const readOnly = useAtomValue(region.input.readOnly)
  const ownAnswer = useAtomValue(region.input.rowAction)
  const rowAction = ownAnswer
  const actions = useAtomValue(region.rejects) ? table.actions : table.plainActions
  const groupActions = table.groupActions
  const index = Math.min(at, Math.max(0, decisions.length - 1))
  const entry = A.get(decisions, index)
  const key = useAtomValue(queueOf.card).key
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

  if (!props.deciding || readOnly) {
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
              <Item key={view.row.id} size="sm" data-row-id={view.row.id}>
                <ItemContent className="min-w-0">
                  <ItemTitle>{nameOf(view, A.head(columns))}</ItemTitle>
                  <ItemDescription>
                    {RowView.isAnyOf(["needs", "cannot"])(view) || O.isSome(leftOutReasonOf(view))
                      ? reasonOf({ view, kinds: kinds, words: words })
                      : contextOf(view, columns, undefined)}
                  </ItemDescription>
                </ItemContent>
                {O.match(RowView.isAnyOf(["needs", "cannot"])(view) ? openProblem(view) : O.none(), {
                  onNone: () => <DecisionTag view={view} words={words} />,
                  onSome: (problem) => (
                    <ReasonTag kind={HashMap.get(kinds, problem.kind)} tone={problem.tone} fallback={problem.kind} />
                  )
                })}
                {readOnly ||
                RowView.isAnyOf(["needs", "stored", "cannot"])(view) ||
                O.isSome(leftOutReasonOf(view)) ? null : (
                  <Button
                    variant="quiet"
                    size="touch"
                    data-first-action=""
                    onClick={() =>
                      RowView.guards.out(view) ? actions.putBack(view.row.id) : actions.leaveOut(view.row.id)
                    }
                  >
                    {RowView.guards.out(view) ? "Put back" : "Leave out"}
                    <span className="sr-only"> {nameOf(view, A.head(columns))}</span>
                  </Button>
                )}
              </Item>
            ))}
          </ItemGroup>
        )}
        {list.length > shown ? (
          <Button variant="outline" size="touch" className="my-3 w-full" onClick={() => setShown(shown + page)}>
            Show {Math.min(page, list.length - shown)} more
          </Button>
        ) : null}
      </div>
    )
  }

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
                Decision {decided(props.progress).done + index + 1} of {decided(props.progress).done + decisions.length}
              </p>
              {props.undo}
              <Button
                variant="ghost"
                size="icon-touch"
                aria-label="Previous decision"
                disabled={index === 0}
                onClick={() => setAt(index - 1)}
              >
                <ChevronLeftIcon aria-hidden />
              </Button>
              <Button
                variant="ghost"
                size="icon-touch"
                aria-label="Skip to the next decision"
                disabled={index >= decisions.length - 1}
                onClick={() => setAt(index + 1)}
              >
                <ChevronRightIcon aria-hidden />
              </Button>
            </div>
            <Progress
              aria-label="Decisions made"
              value={
                decided(props.progress).all === 0
                  ? 100
                  : (decided(props.progress).done / decided(props.progress).all) * 100
              }
              className="h-1"
            />
            {/* Keyed by the decision, so the card that takes a decided one's place is a new node. */}
            <div key={key} data-card={key} className="contents">
              <Decision
                entry={entry}
                columns={columns}
                labels={labels}
                kinds={kinds}
                actions={actions}
                groupActions={groupActions}
                excluded={excluded}
                rowAction={rowAction}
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
