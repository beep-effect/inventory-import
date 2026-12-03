/**
 * This step shows the rows that need a decision and what the import rules propose. Keep its review on the
 * same pure function the server runs at confirmation so the same file and decisions produce the same outcomes.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomMount, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { TriangleAlertIcon } from "lucide-react"
import * as React from "react"
import { toast } from "sonner"

import { refCallback } from "@beep/browser/Dom.browser"
import { focusReturned } from "@beep/browser/Focus.browser"
import { perKey } from "@beep/browser/PerKey.runtime"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { matchedColumn } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import { Field, fieldLabels } from "@inventory/catalog-contract/values/Field.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { recheckRow, review, ruleFixes, shownDifferences } from "@inventory/catalog-domain/Review/Review.rules"
import { totalText } from "@inventory/catalog-domain/Review/ValueText.rules"
import { ProblemKindId } from "@inventory/catalog-domain/Review/values/ProblemKindId.value"
import { readerWarnings } from "@inventory/catalog-domain/Staging/Staging.rules"
import { offersSuggestions } from "@inventory/catalog-domain/Suggestion/Suggest.rules"
import { registryOf } from "@inventory/client/Api.atoms"
import { press } from "@inventory/client/Api.runtime"
import { member } from "@inventory/client/Member.atoms"
import { toastCause } from "@inventory/client/Toast.browser"
import { hasRole } from "@inventory/kernel/Role"
import { rowName } from "@inventory/review/Draft/DraftWords.rules"
import { ReviewRegion } from "@inventory/review/Region/ReviewRegion.component"
import { RegionMode } from "@inventory/review/Region/ReviewRegion.rules"
import { Activity } from "@inventory/review/Region/values/Activity.value"
import type { Problem } from "@inventory/review/Region/values/Problem.value"
import type { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { RuleFixMode as RegionRuleFixMode } from "@inventory/review/Region/values/RuleFixMode.value"
import { isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { navigate } from "@inventory/ui/Route.browser"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"
import { Spinner } from "@inventory/ui/components/spinner"

import { catalogRuntime } from "./Catalog.runtime.ts"
import { DraftEvent } from "./Draft/Draft.state.ts"
import { linesAtOnce } from "./Draft/LeftOver.data.ts"
import { lineGroups, linesAsk, linesDrawn, linesTitle } from "./Draft/LeftOver.rules.ts"
import type { HeldBack } from "./Draft/values/HeldBack.value.ts"
import type { LineGroup } from "./Draft/values/LineGroup.value.ts"
import { LinePick } from "./Draft/values/LinePick.value.ts"
import { importAddress } from "./Import/ImportAddress.rules.ts"
import { importViewOf } from "./Import/ImportView.atoms.ts"
import { reviewStepWords } from "./Import/ImportWords.data.ts"
import { heldBackSentence, notImportedColumn } from "./Import/ImportWords.rules.ts"
import { followMatchReviewOf, suggestFixes } from "./Import/Imports.atoms.ts"
import {
  isStoredAnswer,
  regionColumns,
  regionKinds,
  storedChoice,
  toRegionProblem,
  toRegionRows
} from "./ImportReview.rules.ts"
import {
  dismissLiveReviewRefusal,
  followLiveReview,
  liveReview,
  liveReviewDecisions,
  liveReviewHistory,
  liveReviewLines,
  liveReviewPress,
  liveReviewReady,
  liveReviewRefusals,
  liveReviewState,
  liveReviewWaiting,
  retryLiveReview,
  settleLiveReview
} from "./LiveReview.atoms.ts"
import { useColumnMatch } from "./Match/ColumnMatch.hook.ts"
import { dismissModelMatchNoticeOf, modelMatchNoticesOf } from "./MatchNotices.atoms.ts"
import { replacingSentence } from "./Review/ReplacedItems.rules.ts"
import { ReviewStepSkeleton } from "./Review/ReviewStepSkeleton.component.tsx"
import {
  ReviewLocal,
  confirmHeldBack,
  confirmingImport,
  dismissTakeBack,
  draftEvents,
  followDraft,
  followModelDraft,
  importStopped,
  regionEpoch,
  reviewInput,
  reviewLines,
  reviewLocal,
  reviewStateAt,
  reviewUntickedAt,
  rowsNotSaved,
  shownDecisions,
  takeBackLines,
  whileCurrent
} from "./ReviewDraft.atoms.ts"
import { acceptsWords } from "./ReviewDraft.atoms.ts"
import { DimensionsForm, VendorsForm } from "./internal/CellForms.tsx"
import { WhyFlagged } from "./internal/WhyFlagged.tsx"

const whole = new Intl.NumberFormat("en-US")

/** The two cells that hold JSON are fixed in a form of their own, not as raw text in one box. */
const fieldOf = S.decodeUnknownOption(Field)

const cellEditor = (input: { readonly row: ReviewRow; readonly column: string; readonly value: string }) =>
  O.flatMap(fieldOf(input.column), (field) =>
    Field.matchOrElse(
      field,
      {
        dimensions: () =>
          O.some({
            label: "Fix dimensions",
            title: `Dimensions, row ${rowName(input.row)}`,
            render: (save: (value: string) => void) => <DimensionsForm value={input.value} onSave={save} />
          }),
        vendors: () =>
          O.some({
            label: "Fix vendors",
            title: `Vendors, row ${rowName(input.row)}`,
            render: (save: (value: string) => void) => <VendorsForm value={input.value} onSave={save} />
          })
      },
      () => O.none()
    )
  )

/** The review of every row with the decisions shown: the same pure review the server runs at the confirm. */
const reviewFor = ({ id, modeled }: { readonly id: ImportId; readonly modeled: boolean }) =>
  Atom.readable((get) => {
    const source = get(reviewInput(id))
    const saved = modeled ? AsyncResult.value(get(liveReview(id))) : O.none()
    const input = modeled
      ? O.map(O.all({ input: source, at: saved }), ({ input, at }) => ({
          ...input,
          choices: at.choices,
          storedItems: at.storedItems,
          createdIds: at.createdIds,
          suggestions: at.suggestions
        }))
      : source
    const decisions = get(modeled ? liveReviewDecisions(id) : shownDecisions(id))
    if (O.isNone(input) || O.isNone(decisions)) return O.none()
    const current = review({ ...input.value, decisions: decisions.value })
    const rows = toRegionRows(current, decisions.value)
    return O.some({
      current,
      rows: O.match(saved, {
        onNone: () => rows,
        onSome: ({ decisions, namesByChange }) => {
          const names: Readonly<Record<string, string>> = R.fromEntries(
            A.getSomes(
              A.map(decisions, ({ row, holds }) =>
                O.map(R.get(namesByChange, String(holds)), (name) => [row, name] as const)
              )
            )
          )
          return A.map(rows, (row) => ReviewRow.make({ ...row, decidedBy: R.get(names, row.id) }))
        }
      }),
      columns: regionColumns(current.mapping, current.unusedColumns, input.value.table)
    })
  })

const currentReview = perKey((id: ImportId) => reviewFor({ id, modeled: false }))
const currentLiveReview = perKey((id: ImportId) => reviewFor({ id, modeled: true }))

// What the region is given that never changes, each as the atom it takes.
const kindsAtom = Atom.make(regionKinds)
const wordsAtom = Atom.make(reviewStepWords)
// The catalog's own word for how rule fixes come in, in the review region's word: the catalog keeps its word until its
// own kit is renamed.
const ruleFixesAtom = Atom.make(ruleFixes === "apply" ? RegionRuleFixMode.Enum.Apply : RegionRuleFixMode.Enum.Propose)
/** True while the person signed in may look at an import but not decide on it: the page's own rule, as an atom. */
const lookingOnly = Atom.map(member, (signedIn) => !O.exists(signedIn, (actor) => hasRole(actor.role, "editor")))

const noRows: ReadonlyArray<ReviewRow> = []
const noColumns: ReadonlyArray<ReviewColumn> = []

/** The review's rows and columns as a region takes them: atoms it follows, empty until the review is worked out. */
const rowsOf = perKey((id: ImportId) =>
  Atom.map(currentReview(id), (worked) => O.match(worked, { onNone: () => noRows, onSome: (now) => now.rows }))
)
const columnsOf = perKey((id: ImportId) =>
  Atom.map(currentReview(id), (worked) => O.match(worked, { onNone: () => noColumns, onSome: (now) => now.columns }))
)

const liveRowsOf = perKey((id: ImportId) =>
  Atom.map(currentLiveReview(id), (worked) => O.match(worked, { onNone: () => noRows, onSome: (now) => now.rows }))
)
const liveColumnsOf = perKey((id: ImportId) =>
  Atom.map(currentLiveReview(id), (worked) =>
    O.match(worked, { onNone: () => noColumns, onSome: (now) => now.columns })
  )
)
const modelBacked = perKey((id: ImportId) =>
  Atom.readable((get) => {
    const view = AsyncResult.value(get(importViewOf(id)))
    return O.exists(get.self<boolean>(), (wasModeled) => wasModeled) || O.exists(view, (read) => O.isSome(read.press))
  })
)

const noLiveReview = Atom.make(undefined)
const noWaiting = Atom.make(0)

/** The check the region runs on a row as the person types: the review's own, for one row. */
const modelLookingOnly = perKey((id: ImportId) => Atom.readable((get) => get(lookingOnly) || !get(liveReviewReady(id))))

const recheckOf = perKey((id: ImportId) =>
  Atom.readable((get) =>
    O.map(get(reviewInput(id)), (input) => {
      const check = recheckRow(input)
      return (asked: {
        readonly row: ReviewRow
        readonly cells: Readonly<Record<string, string>>
      }): O.Option<Problem> => {
        const problem = check({ id: asked.row.id, values: asked.cells })
        // The check knows the typed values and not the keep-or-replace answer: once that is given, what is still open
        // is what the review of every decision says (the row's own problem).
        const answered = O.exists(R.get(asked.cells, storedChoice), isStoredAnswer)
        if (O.exists(problem, (open) => ProblemKindId.is.changed(open.kind)) && answered)
          return ReviewRow.problemOf(asked.row)
        // The check never asks keep-or-replace (`recheckRow`), so no stored values are named here.
        return O.map(problem, (problem) => toRegionProblem(problem, { withoutRivals: false, stored: [] }))
      }
    })
  )
)

/**
 * What the region drawn at one epoch of the draft is given. Each follows the review while that epoch is the draft's
 * and keeps its last value after, so a region about to be drawn again is not first handed the newer draft.
 */
const regionGiven = perKey((id: ImportId) =>
  perKey((epoch: number) => ({
    rows: whileCurrent({ id, epoch, source: rowsOf(id) }),
    columns: whileCurrent({ id, epoch, source: columnsOf(id) }),
    recheck: whileCurrent({ id, epoch, source: recheckOf(id) }),
    decisions: reviewStateAt(id)(epoch),
    unticked: reviewUntickedAt(id)(epoch)
  }))
)

/**
 * The review: every row that needs the person, what the rules propose for it, and one button that says what it
 * will import. The rows and proposals come from the same pure review the server runs at the confirm. Working out a
 * review of 50,000 rows takes the browser most of a second in one go: the skeleton is drawn first (a deferred value),
 * so the person sees what is coming instead of the last screen standing still.
 */
export function ReviewStep(props: {
  readonly view: ImportView
  readonly table: StagedTable
  readonly canImport: boolean
}) {
  const painted = React.useDeferredValue(true, false)
  return painted ? <ReviewBody {...props} /> : <ReviewStepSkeleton title={`Review ${props.view.fileName}`} />
}

function ReviewBody(props: { readonly view: ImportView; readonly table: StagedTable; readonly canImport: boolean }) {
  const { view, table } = props
  const modeled = useAtomValue(modelBacked(view.id)) || O.isSome(view.press)
  const [local, setLocal] = useAtom(reviewLocal(view.id))
  const happened = useAtomSet(draftEvents(view.id))
  const epoch = useAtomValue(regionEpoch(view.id))
  const worked = useAtomValue(modeled ? currentLiveReview(view.id) : currentReview(view.id))
  const recheckRead = useAtomValue(recheckOf(view.id))
  const given = regionGiven(view.id)(epoch)

  // Follows the import's draft while this screen is open (`followDraft`): where it starts, and a newer draft.
  useAtomMount(modeled ? followModelDraft(view.id) : followDraft(view.id))
  useAtomMount(modeled ? followLiveReview(view.id) : noLiveReview)
  useAtomMount(modeled ? followMatchReviewOf(view.id) : noLiveReview)
  const modelWaiting = useAtomValue(modeled ? liveReviewWaiting(view.id) : noWaiting)
  const modelReady = useAtomValue(liveReviewReady(view.id))
  const retryModel = useAtomSet(retryLiveReview(view.id))
  const settleModel = useAtomSet(settleLiveReview(view.id))

  const registry = useAtomValue(registryOf)
  const { open, matching, match } = useColumnMatch({ id: view.id, table })
  const reviewMatching = O.flatMap(AsyncResult.value(useAtomValue(liveReview(view.id))), (read) =>
    A.last(read.columnsAt)
  )
  const canMatch =
    props.canImport &&
    modeled &&
    modelReady &&
    !matching &&
    modelWaiting === 0 &&
    O.exists(open, (state) => O.exists(reviewMatching, ({ matching }) => state.matching === matching))
  // Asks for suggestions where the rules have none. Nothing it returns changes a row: each waits for the person.
  const suggesting = useAtomValue(suggestFixes).waiting
  const suggest = () =>
    press({
      registry,
      write: suggestFixes,
      value: view.id,
      ended: (exit) =>
        Exit.match(exit, {
          onSuccess: (suggested) => setLocal((now) => ReviewLocal.make({ ...now, suggested: O.some(suggested) })),
          onFailure: (cause) => toastCause(cause, { lead: O.some("No suggestions were made.") })
        })
    })
  const suggested = local.suggested

  // The confirm is the draft's to send (`ReviewDraft.atoms.ts`): it names the picture this screen holds and carries
  // the person's rows not saved yet. Made on a picture somebody has changed since, it is refused and nothing is
  // written; the screen then takes the newer picture and says so above the review, until the person confirms again.
  const committing = useAtomValue(confirmingImport(view.id))
  const heldBack = useAtomValue(confirmHeldBack(view.id))
  const legacyNotSaved = useAtomValue(rowsNotSaved(view.id))
  const notSaved = modeled ? modelWaiting : legacyNotSaved
  const takenBack = useAtomValue(takeBackLines(view.id))
  const dismiss = useAtomSet(dismissTakeBack(view.id))
  const notices = useAtomValue(modelMatchNoticesOf(view.id))
  const dismissNotice = useAtomSet(dismissModelMatchNoticeOf(view.id))
  const matchNotices = modeled
    ? A.map(notices, ({ key, text }) => ({ key, text, dismiss: () => dismissNotice(key) }))
    : A.map(takenBack, ({ taken, text }) => ({
        key: `${taken.revision}:${taken.field}:${taken.kind}`,
        text,
        dismiss: () => dismiss(taken)
      }))
  const commit = () => {
    if (modeled) {
      if (!registry.get(liveReviewReady(view.id)) || registry.get(liveReviewWaiting(view.id)) > 0) return
      const aligned = O.all({
        read: liveReview(view.id).peek(registry),
        press: O.flatMap(importViewOf(view.id).peek(registry), (view) => view.press)
      })
      if (!O.exists(aligned, ({ read, press }) => read.place.change === press.seen)) {
        importViewOf(view.id).askAgain(registry, O.none())
        return
      }
    }
    happened(DraftEvent.cases.ConfirmPressed.make({}))
  }

  if (O.isNone(worked) || O.isNone(recheckRead)) return <ReviewStepSkeleton title={`Review ${view.fileName}`} />
  const { current } = worked.value
  const { sums, counts, fixed } = current
  // What a confirm would write over stored items, as Items holds them now: said beside a refusal for a changed item.
  const replacing = A.getSomes(
    A.map(
      A.filter(current.rows, (row) => row.update && A.isReadonlyArrayNonEmpty(row.stored)),
      (row) =>
        O.map(row.item, (item) =>
          replacingSentence({ sku: item.sku, stored: shownDifferences(row.stored, row.values.uom) })
        )
    )
  )
  // How many are already there is the region's to say (its tag and its count, in `importWords`), once.
  // Rows are what the person finds in the file, items what they decide on: two counts when a row holds several.
  const read =
    counts.rows === counts.fileRows
      ? `${counts.rows} rows read`
      : `${counts.fileRows} rows in the file, ${counts.rows} items`
  // What the form-only rules changed without the person, each listed on its row and undoable there.
  // A column of the file no field reads is said here, with how many rows hold a value: it is left out, never stored.
  const summary = [
    read,
    ...(fixed.cells === 0 ? [] : [`${fixed.cells} values fixed for you`]),
    ...A.map(current.unusedColumns, notImportedColumn)
  ]
  // A file column suggested for a field that still has none: offered, matched only when the person presses it.
  const columnSuggestions = A.filter(A.filter(view.suggestions, Suggestion.guards.Column), (suggestion) =>
    A.some(current.mapping, (matched) => matched.field === suggestion.field && O.isNone(matchedColumn(matched)))
  )
  // Offered for a row that cannot be imported, and for a heading no field reads while a field has no column.
  const canSuggest = offersSuggestions({
    cannot: counts.cannot,
    mapping: current.mapping,
    unusedColumns: current.unusedColumns
  })
  const summaryAction =
    !props.canImport || (!canSuggest && A.isReadonlyArrayEmpty(columnSuggestions) && O.isNone(suggested)) ? null : (
      <>
        {!canSuggest ? null : (
          <Button variant="outline" size="xs" disabled={suggesting} onClick={suggest}>
            {suggesting ? <Spinner aria-hidden /> : null}
            {suggesting ? "Suggesting fixes" : "Suggest fixes"}
          </Button>
        )}
        {A.map(columnSuggestions, (suggestion) => (
          <Button
            key={suggestion.id}
            variant="outline"
            size="xs"
            disabled={!canMatch}
            onClick={() => match({ field: suggestion.field, column: O.some(suggestion.Column) })}
          >
            Use column “{suggestion.heading}” for {fieldLabels[suggestion.field]}
          </Button>
        ))}
        {O.match(
          O.filter(suggested, () => !suggesting),
          {
            onNone: () => null,
            onSome: (suggested) => (
              <span role="status" className="min-w-0 text-foreground">
                {A.join(
                  [
                    ...(A.isReadonlyArrayEmpty(suggested.lines) ? ["Suggested nothing new"] : suggested.lines),
                    AnsweredBy.match(suggested.answeredBy, {
                      Model: (by) => `Answered by the model ${by.model}.`,
                      Rules: (by) => `Answered by the fixed rules, not a model: ${by.reason}`
                    })
                  ],
                  ". "
                )}
              </span>
            )
          }
        )}
      </>
    )
  const activity: Activity = Activity.make({
    steps: [
      ...A.map(table.notes, (note, index) => ({ id: `note-${index}`, by: "Read" as const, label: note.message })),
      // A column of the file no field of an item reads: said here, never stored.
      ...A.map(current.unusedColumns, (column) => ({
        id: `unused-${column.index}`,
        by: "Read" as const,
        label: notImportedColumn(column)
      }))
    ],
    allowed: [
      "Read the file: its headings, rows and notes",
      "Fix a value written another way: spaces, capitals, a $ sign, yes for true, a date written out",
      "Propose a reading of a value that has more than one",
      "Save each decision as you make it",
      "Never import a row you have not settled"
    ],
    facts: [
      { label: "File", value: view.fileName },
      ...O.match(table.sheet, { onNone: () => [], onSome: (sheet) => [{ label: "Sheet", value: sheet }] }),
      { label: "Uploaded by", value: view.startedBy },
      { label: "Prepared by", value: "The fixed rules" },
      { label: "Stock value in the file", value: totalText(sums.fileStockValue) }
    ]
  })

  return (
    <AboveReview
      lines={
        <>
          <LinesAsking
            id={view.id}
            canDecide={props.canImport}
            modeled={modeled}
            onSettle={(picks) => (modeled ? settleModel(picks) : happened(DraftEvent.cases.Settled.make({ picks })))}
          />
          {modeled ? <ReviewRefusals id={view.id} /> : null}
          <NotImportedYet why={heldBack} replacing={replacing} />
          <NotSavedYet
            rows={notSaved}
            onSaveAgain={() => (modeled ? retryModel() : happened(DraftEvent.cases.SaveAgain.make({})))}
          />
          <MatchTakeBacks taken={matchNotices} />
          <ReaderWarnings table={table} />
        </>
      }
    >
      <ReviewRegion
        key={`${view.id}:${epoch}`}
        title={`Review ${view.fileName}`}
        noun={["item", "items"]}
        columns={modeled ? liveColumnsOf(view.id) : given.columns}
        rows={modeled ? liveRowsOf(view.id) : given.rows}
        // The decisions with their undo are this import's own atom: the region hands it the state after every press,
        // and the write saves them.
        decisions={modeled ? liveReviewState(view.id) : given.decisions}
        keepState={modeled ? liveReviewState(view.id) : given.decisions}
        {...(modeled ? { keepAct: liveReviewPress(view.id), history: liveReviewHistory(view.id) } : {})}
        unticked={given.unticked}
        problemKinds={kindsAtom}
        words={wordsAtom}
        summary={summary}
        summaryAction={summaryAction}
        mode={RegionMode.Standalone({
          onImport: commit,
          // The sums of the rows that will be imported, as the domain reads them from the digits: unit cost times
          // quantity on hand, and each unit of measure's quantity on its own (quantities in different units are never
          // added). The same value over every row of the file is in the activity.
          totals: [
            { label: "Stock value", value: totalText(sums.readyStockValue) },
            ...A.map(sums.readyQuantities, (total) => ({ label: total.unit, value: whole.format(total.quantity) }))
          ],
          importNote:
            "Each row becomes a new item. A SKU already there is skipped; if its values differ, you choose to keep or replace it.",
          // Reopened after it created its items: with nothing more to add, the person can still close it again.
          ...(A.isReadonlyArrayNonEmpty(view.createdRows) ? { closingLabel: "Close this import" } : {}),
          importing: committing
        })}
        activity={activity}
        recheck={given.recheck}
        cellEditor={cellEditor}
        explain={(flagged) => <WhyFlagged rows={flagged} current={current} />}
        ruleFixes={ruleFixesAtom}
        readOnly={modeled ? modelLookingOnly(view.id) : lookingOnly}
        readOnlyNote="View only. An editor can import."
        {...(canMatch
          ? {
              onMatchColumn: dual(2, (columnId: string, source: string): void => {
                O.map(
                  O.all({
                    column: A.findFirst(table.columns, (candidate) => candidate.label === source),
                    field: fieldOf(columnId)
                  }),
                  ({ column, field }) => {
                    const working = toast.loading(`Matching ${column.label}`)
                    match({ field, column: O.some(column.index), done: () => toast.dismiss(working) })
                  }
                )
              })
            }
          : {})}
        onShowMatching={() => navigate(importAddress(view.id, "match"), { replace: false })}
        emptyAction={
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate(importAddress(view.id, "upload"), { replace: false })}
          >
            Choose another file
          </Button>
        }
      />
    </AboveReview>
  )
}

/**
 * The review with the lines that stand above it, in the step's fixed height: however many lines there are, they scroll
 * in their own part of it and the review takes the rest, so Import never leaves the screen.
 */
export function AboveReview(props: { readonly lines: React.ReactNode; readonly children: React.ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="max-h-2/5 flex-none overflow-y-auto">{props.lines}</div>
      <div className="min-h-0 flex-1">{props.children}</div>
    </div>
  )
}

/**
 * Said above the review while decisions wait after a save that failed: they are on the screen and kept in this
 * browser, not on the server yet. It stays until they are saved; the button sends them now.
 */
function NotSavedYet(props: { readonly rows: number; readonly onSaveAgain: () => void }) {
  const narrow = useAtomValue(isNarrow)
  if (props.rows === 0) return null
  const one = props.rows === 1
  return (
    <Alert role="status" className={narrow ? "mx-4 mt-3 w-auto" : "mx-6 mt-4 w-auto"}>
      <TriangleAlertIcon aria-hidden />
      <AlertTitle>{one ? "1 decision is not saved yet" : `${props.rows} decisions are not saved yet`}</AlertTitle>
      <AlertDescription>
        <p>
          The server did not take {one ? "it" : "them"}. {one ? "It is" : "They are"} kept in this browser and sent with
          your next decision, or now. Where someone decided {one ? "that row" : "one of those rows"} otherwise
          meanwhile, you are asked which stands.
        </p>
        <Button variant="outline" size="xs" onClick={props.onSaveAgain}>
          Save again
        </Button>
      </AlertDescription>
    </Alert>
  )
}

/** A group or history press that is waiting on a refusal leaves its sentence at the review. */
function ReviewRefusals(props: { readonly id: ImportId }) {
  const narrow = useAtomValue(isNarrow)
  const refusals = useAtomValue(liveReviewRefusals(props.id))
  const dismiss = useAtomSet(dismissLiveReviewRefusal(props.id))
  if (A.isReadonlyArrayEmpty(refusals)) return null
  return (
    <Alert role="status" className={narrow ? "mx-4 mt-3 w-auto" : "mx-6 mt-4 w-auto"}>
      <TriangleAlertIcon aria-hidden />
      <AlertDescription>
        <ul className="flex flex-col gap-2">
          {A.map(refusals, ({ commandId, sentence, dismiss: dismissible }) => (
            <li key={commandId} className="flex flex-wrap items-center gap-2">
              <span>{sentence}</span>
              {dismissible ? (
                <Button variant="outline" size="xs" onClick={() => dismiss(commandId)}>
                  Dismiss
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  )
}

/** How many lines of one kind are shown on one import's review, until it is left. */
const linesShownOf = Atom.family((_key: string) => Atom.make(linesAtOnce))

/** Takes the person to a line: where a press of Import stopped, or the next one once that is settled. */
const goThere = (found: O.Option<HTMLElement>): void => {
  if (O.isNone(found)) return
  const line = found.value
  const go = () => {
    line.focus({ preventScroll: true })
    line.scrollIntoView({ block: "nearest" })
  }
  go()
  // Pressed in the import's own confirm step, which gives the Import button its focus back once it has closed (after
  // this is drawn): that one move is taken back, so the person lands on the line.
  catalogRuntime().runFork(focusReturned({ marked: "data-import-button", move: go, within: Duration.seconds(1) }))
}

const goToLine = refCallback(goThere)

/**
 * The rows that wait for the person, above the review, by what they ask (decided since by someone else or another tab,
 * otherwise in a closed tab of theirs, or not saved): every answer of a row said, and the person picks, row by row or
 * many at once. Nothing is sent, and nothing is imported, until they do; a press of Import says so and goes to the first
 * line. Only how many there are is read out as it changes.
 */
function LinesAsking(props: {
  readonly id: ImportId
  readonly canDecide: boolean
  readonly modeled: boolean
  readonly onSettle: (picks: ReadonlyArray<LinePick>) => void
}) {
  const narrow = useAtomValue(isNarrow)
  const lines = useAtomValue(props.modeled ? liveReviewLines(props.id) : reviewLines(props.id))
  const stopped = useAtomValue(importStopped(props.id))
  const groups = lineGroups({ lines, canDecide: props.canDecide })
  if (!A.isReadonlyArrayNonEmpty(groups)) return null
  return (
    <Alert
      role="group"
      aria-label="Rows that wait for you"
      className={narrow ? "mx-4 mt-3 w-auto" : "mx-6 mt-4 w-auto"}
    >
      <TriangleAlertIcon aria-hidden />
      <AlertTitle role="status">{linesTitle(groups)}</AlertTitle>
      <AlertDescription>
        {stopped === 0 ? null : (
          <p key={stopped} className="text-foreground">
            Nothing was imported: {linesTitle(groups)} first.
          </p>
        )}
        <p>{linesAsk(groups)}</p>
        {A.map(groups, (group, at) => (
          <LinesOf
            key={group.asked}
            id={props.id}
            group={group}
            stopped={at === 0 ? stopped : 0}
            onSettle={props.onSettle}
          />
        ))}
      </AlertDescription>
    </Alert>
  )
}

/** The lines of one kind, the first few of them, with the presses that settle many. */
function LinesOf(props: {
  readonly id: ImportId
  readonly group: LineGroup
  readonly stopped: number
  readonly onSettle: (picks: ReadonlyArray<LinePick>) => void
}) {
  const { group, stopped } = props
  const [drawn, draw] = useAtom(linesShownOf(`${props.id}:${group.asked}`))
  const { more, shown } = linesDrawn({ lines: group.lines, drawn })
  return (
    <>
      {A.isReadonlyArrayEmpty(group.all) ? null : (
        <div className="flex flex-wrap gap-2 pt-1">
          {A.map(group.all, (all) => (
            <Button key={all.label} variant="outline" size="xs" onClick={() => props.onSettle(all.picks)}>
              {all.label}
            </Button>
          ))}
        </div>
      )}
      <ul className="flex flex-col gap-2 pt-1">
        {A.map(shown, (line, at) => (
          <li
            // Stopped here: the first line takes the focus at each press of Import, and the next one once it is settled.
            key={at === 0 && stopped > 0 ? `${line.rowId}:${stopped}` : line.rowId}
            {...(at === 0 && stopped > 0 ? { ref: goToLine } : {})}
            tabIndex={-1}
            className="flex flex-wrap items-center gap-x-3 gap-y-1"
          >
            <span className="min-w-0">{line.text}</span>
            <span className="flex flex-wrap gap-2">
              {A.map(line.actions, (action) => (
                <Button
                  key={action.label}
                  variant="outline"
                  size="xs"
                  onClick={() => props.onSettle([LinePick.make({ rowId: line.rowId, keep: action.keep })])}
                >
                  {action.label}
                </Button>
              ))}
            </span>
          </li>
        ))}
      </ul>
      {O.match(more, {
        onNone: () => null,
        onSome: (press) => (
          <Button variant="outline" size="xs" onClick={() => draw(press.drawn)}>
            {press.label}
          </Button>
        )
      })}
    </>
  )
}

/**
 * What matches took back from decisions already saved, one line each, above the review: who did what to which field's
 * column, how many decisions of which kind, on which rows. The review below already shows each row as it reads now; the
 * line stays until the person dismisses it, or every row of it was decided again.
 */
function MatchTakeBacks(props: {
  readonly taken: ReadonlyArray<{ readonly key: string; readonly text: string; readonly dismiss: () => void }>
}) {
  const narrow = useAtomValue(isNarrow)
  if (!A.isReadonlyArrayNonEmpty(props.taken)) return null
  return (
    // Not read out as it changes: it stands until dismissed, and the review below already shows each row as it reads.
    <Alert
      role="group"
      aria-label="Decisions a match took back"
      className={narrow ? "mx-4 mt-3 w-auto" : "mx-6 mt-4 w-auto"}
    >
      <TriangleAlertIcon aria-hidden />
      <AlertTitle>
        {A.length(props.taken) === 1 ? "A match took decisions back" : "Matches took decisions back"}
      </AlertTitle>
      <AlertDescription>
        <ul className="flex flex-col gap-2">
          {A.map(props.taken, ({ key, text, dismiss }) => (
            <li key={key} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="min-w-0">{text}</span>
              <Button variant="outline" size="xs" onClick={dismiss}>
                Dismiss
              </Button>
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  )
}

/**
 * Said above the review when a confirm was not made because the import had changed on another screen: nothing was
 * imported, the review below already shows the import as it is now, and the person confirms again.
 */
function NotImportedYet(props: { readonly why: O.Option<HeldBack>; readonly replacing: ReadonlyArray<string> }) {
  const narrow = useAtomValue(isNarrow)
  if (O.isNone(props.why)) return null
  // Refused for a changed item: what the confirm would replace, as Items holds it now beside the file's value.
  const replacing = O.isSome(props.why.value.said) ? props.replacing : []
  return (
    <Alert role="alert" className={narrow ? "mx-4 mt-3 w-auto" : "mx-6 mt-4 w-auto"}>
      <TriangleAlertIcon aria-hidden />
      <AlertTitle>Nothing was imported</AlertTitle>
      <AlertDescription>
        <p>{heldBackSentence({ why: props.why.value, accepts: acceptsWords(props.why.value.accepts) })}</p>
        {A.isReadonlyArrayNonEmpty(replacing) ? (
          <>
            <p>Importing would replace:</p>
            <ul className="list-disc pl-5">
              {A.map(replacing, (line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </>
        ) : null}
      </AlertDescription>
    </Alert>
  )
}

/**
 * What the reader could not take at the file's word, said above the table before the person imports: each warning
 * in the sentence the reader wrote, with the cells or rows it names. Nothing here changes a row's outcome.
 */
function ReaderWarnings(props: { readonly table: Pick<StagedTable, "notes"> }) {
  const warnings = readerWarnings(props.table)
  // The same side room the review below takes, from the room the page has (the sidebar is already taken off).
  const narrow = useAtomValue(isNarrow)
  if (A.isReadonlyArrayEmpty(warnings)) return null
  return (
    <Alert className={narrow ? "mx-4 mt-3 w-auto" : "mx-6 mt-4 w-auto"}>
      <TriangleAlertIcon aria-hidden />
      <AlertTitle>
        {warnings.length === 1
          ? "Check this before you import"
          : `Check these ${warnings.length} things before you import`}
      </AlertTitle>
      <AlertDescription>
        {warnings.length === 1 ? (
          <p>{warnings[0]?.message}</p>
        ) : (
          <ul className="list-disc pl-4">
            {A.map(warnings, (warning) => (
              <li key={warning.message}>{warning.message}</li>
            ))}
          </ul>
        )}
      </AlertDescription>
    </Alert>
  )
}
