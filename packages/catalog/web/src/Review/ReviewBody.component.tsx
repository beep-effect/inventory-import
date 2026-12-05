/**
 * The rows, cell editors and import button share the same review and draft epoch.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomMount, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import * as React from "react"
import { toast } from "sonner"

import { refCallback } from "@beep/browser/Dom"
import { focusReturned } from "@beep/browser/Focus"
import { catalogEditionOf } from "@beep/locale/Catalog"
import type { WordsShape } from "@beep/locale/Words"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ReviewNotice, reviewNotices } from "@inventory/catalog-contract/Import/ReviewNotice.catalog"
import { suggestionAnswer, suggestionLine } from "@inventory/catalog-contract/Import/Suggestion.catalog"
import { CatalogStamp, importCatalogBooks } from "@inventory/catalog-contract/Import/values/CatalogStamp.value"
import { matchedColumn } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { Field } from "@inventory/catalog-contract/values/Field.value"
import { shownDifferences } from "@inventory/catalog-domain/Review/Review.rules"
import { offersSuggestions } from "@inventory/catalog-domain/Suggestion/Suggest.rules"
import { registryOf } from "@inventory/client/Api.atoms"
import { press } from "@inventory/client/Api.runtime"
import { readerFormatters, readerWording } from "@inventory/client/Reader.atoms"
import { toastCause } from "@inventory/client/Toast.browser"
import { rowName } from "@inventory/review/Draft/DraftWords.rules"
import { reviewReasonCatalogs } from "@inventory/review/Draft/DraftWords.rules"
import { ReviewRegion } from "@inventory/review/Region/ReviewRegion.component"
import { RegionMode } from "@inventory/review/Region/ReviewRegion.rules"
import { Activity } from "@inventory/review/Region/values/Activity.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { navigate } from "@inventory/ui/Route.browser"
import { Button } from "@inventory/ui/components/button"
import { Spinner } from "@inventory/ui/components/spinner"

import { catalogRuntime } from "../Catalog.runtime.ts"
import * as DraftState from "../Draft/Draft.state.ts"
import { importAddress } from "../Import/ImportAddress.rules.ts"
import { importViewOf } from "../Import/ImportView.atoms.ts"
import { importRefusalFor } from "../Import/ImportWords.rules.ts"
import { followMatchReviewOf, importReviewOf, suggestFixes } from "../Import/Imports.atoms.ts"
import { useColumnMatch } from "../Match/ColumnMatch.hook.ts"
import { AboveReview } from "./AboveReview.component.tsx"
import { DimensionsForm } from "./DimensionsForm.component.tsx"
import {
  followLiveReviewOf,
  liveReviewHistoryOf,
  liveReviewNotSavedOf,
  liveReviewPressOf,
  liveReviewReadyOf,
  liveReviewStateOf,
  liveReviewWaitingOf,
  retryLiveReviewOf,
  settleLiveReviewOf
} from "./LiveReview.atoms.ts"
import { dismissModelMatchNoticeOf, modelMatchNoticesOf } from "./MatchNotices.atoms.ts"
import { MatchTakeBacks } from "./MatchTakeBacks.component.tsx"
import { NotImportedYet } from "./NotImportedYet.component.tsx"
import { NotSavedYet } from "./NotSavedYet.component.tsx"
import { ReaderWarnings } from "./ReaderWarnings.component.tsx"
import { replacingSentence } from "./ReplacedItems.rules.ts"
import { saveReviewCsv } from "./ReviewDownload.atoms.ts"
import {
  confirmHeldBackOf,
  confirmingImportOf,
  dismissTakeBackOf,
  draftEventsOf,
  followDraftOf,
  followModelDraftOf,
  regionEpochOf,
  reviewLinesOf,
  reviewLocalOf,
  reviewReader,
  reviewUntickedOf,
  rowsNotSavedOf,
  takeBackLinesOf
} from "./ReviewDraft.atoms.ts"
import { ReviewLines } from "./ReviewLines.component.tsx"
import { ReviewRefusals } from "./ReviewRefusals.component.tsx"
import { ReviewScreen, reviewFieldLabel, reviewScreen } from "./ReviewScreen.catalog.ts"
import {
  currentLiveReviewOf,
  currentReviewOf,
  kinds,
  liveColumnsOf,
  liveRowsOf,
  lookingOnly,
  modelBackedOf,
  modelLookingOnlyOf,
  noLiveReview,
  noWaiting,
  recheckOf,
  regionGivenOf,
  ruleFixesShown,
  words
} from "./ReviewStep.atoms.ts"
import { ReviewStepSkeleton } from "./ReviewStepSkeleton.component.tsx"
import { VendorsForm } from "./VendorsForm.component.tsx"
import { WhyFlagged } from "./WhyFlagged.component.tsx"
import { ReviewLocal } from "./values/ReviewLocal.value.ts"

/** The two cells that hold JSON are fixed in a form of their own, not as raw text in one box. */
const fieldOf = S.decodeUnknownOption(Field)

const cellEditor = (words: WordsShape) => {
  const say = words.say(reviewScreen)
  const c = ReviewScreen.cases
  return (input: { readonly row: ReviewRow; readonly column: string; readonly value: string }) =>
    O.flatMap(fieldOf(input.column), (field) =>
      Field.matchOrElse(
        field,
        {
          dimensions: () =>
            O.some({
              label: say(c.FixDimensions.make({})),
              title: say(c.EditorTitle.make({ field: say(c.FieldDimensions.make({})), place: rowName(input.row) })),
              render: (save: (value: string) => void) => <DimensionsForm value={input.value} onSave={save} />
            }),
          vendors: () =>
            O.some({
              label: say(c.FixVendors.make({})),
              title: say(c.EditorTitle.make({ field: say(c.FieldVendors.make({})), place: rowName(input.row) })),
              render: (save: (value: string) => void) => <VendorsForm value={input.value} onSave={save} />
            })
        },
        () => O.none()
      )
    )
}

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

const reviewDownloadCatalogHash = catalogEditionOf({
  ...importCatalogBooks,
  reviewScreen: { reviewScreen },
  reviewReasons: reviewReasonCatalogs
})

/**
 * The import snapshot, staged table and permissions used to render a review.
 *
 * @category models
 */
export type ReviewBodyProps = { readonly view: ImportView; readonly table: StagedTable; readonly canImport: boolean }

/**
 * Render the review for a staged file using the reader’s current permissions.
 *
 * @category constructors
 */
export function ReviewBody(props: ReviewBodyProps) {
  const { view, table } = props
  const reader = useAtomValue(readerWording)
  const formatters = useAtomValue(readerFormatters)
  const totalText = (text: string) =>
    O.match(BigDecimal.fromString(text), {
      onNone: () => text,
      onSome: (total) => formatters.money(BigDecimal.round(total, { scale: 2, mode: "half-from-zero" }), "USD")
    })
  const say = reader.say(reviewScreen)
  const c = ReviewScreen.cases
  const notImportedColumn = (column: { readonly label: string; readonly filled: number }) =>
    say(c.UnusedColumn.make({ label: column.label, count: column.filled }))
  const modeled = useAtomValue(modelBackedOf(view.id)) || !view.legacyReview
  const [local, setLocal] = useAtom(reviewLocalOf(view.id))
  const happened = useAtomSet(draftEventsOf(view.id))
  const saveHeld = useAtomSet(saveReviewCsv, { mode: "promise" })
  const epoch = useAtomValue(regionEpochOf(view.id))
  const worked = useAtomValue(modeled ? currentLiveReviewOf(view.id) : currentReviewOf(view.id))
  const recheckRead = useAtomValue(recheckOf(view.id))
  const given = regionGivenOf(view.id)(epoch)

  // Follows the import's draft while this screen is open (`followDraftOf`): where it starts, and a newer draft.
  useAtomMount(modeled ? followModelDraftOf(view.id) : followDraftOf(view.id))
  useAtomMount(modeled ? followLiveReviewOf(view.id) : noLiveReview)
  useAtomMount(modeled ? followMatchReviewOf(view.id) : noLiveReview)
  const modelWaiting = useAtomValue(modeled ? liveReviewWaitingOf(view.id) : noWaiting)
  const modelReady = useAtomValue(liveReviewReadyOf(view.id))
  const retryModel = useAtomSet(retryLiveReviewOf(view.id))
  const settleModel = useAtomSet(settleLiveReviewOf(view.id))

  const registry = useAtomValue(registryOf)
  const { open, matching, match } = useColumnMatch({ id: view.id, table })
  const reviewMatching = O.flatMap(AsyncResult.value(useAtomValue(importReviewOf(view.id))), (read) =>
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
          onFailure: (cause) =>
            toastCause(cause, {
              lead: O.some(say(c.SuggestionFailed.make({}))),
              reader,
              refusal: importRefusalFor(reader)
            })
        })
    })
  const suggested = local.suggested

  // The confirm is the draft's to send (`draftEventsOf`): it names the picture this screen holds and carries
  // the person's rows not saved yet. Made on a picture somebody has changed since, it is refused and nothing is
  // written; the screen then takes the newer picture and says so above the review, until the person confirms again.
  const committing = useAtomValue(confirmingImportOf(view.id))
  const heldBack = useAtomValue(confirmHeldBackOf(view.id))
  const notSaved = useAtomValue(modeled ? liveReviewNotSavedOf(view.id) : rowsNotSavedOf(view.id))
  const takenBack = useAtomValue(takeBackLinesOf(view.id))
  const dismiss = useAtomSet(dismissTakeBackOf(view.id))
  const notices = useAtomValue(modelMatchNoticesOf(view.id))
  const dismissNotice = useAtomSet(dismissModelMatchNoticeOf(view.id))
  const matchNotices = modeled
    ? A.map(notices, ({ key, text }) => ({ key, text, dismiss: () => dismissNotice(key) }))
    : A.map(takenBack, ({ taken, text }) => ({
        key: `${taken.revision}:${taken.field}:${taken.kind}`,
        text,
        dismiss: () => dismiss(taken)
      }))
  const waitingAlert = React.useRef<HTMLDivElement>(null)
  const importBlocked = () => {
    if (modeled) {
      if (registry.get(liveReviewWaitingOf(view.id)) === 0) return false
      goThere(O.fromNullOr(waitingAlert.current))
      return true
    }
    if (R.isEmptyReadonlyRecord(registry.get(reviewLinesOf(view.id)))) return false
    happened(DraftState.Message.cases.ConfirmPressed.make({}))
    return true
  }
  const commit = () => {
    if (modeled) {
      if (!registry.get(liveReviewReadyOf(view.id)) || registry.get(liveReviewWaitingOf(view.id)) > 0) return
      const aligned = O.all({
        read: importReviewOf(view.id).peek(registry),
        press: O.flatMap(importViewOf(view.id).peek(registry), (view) => view.press)
      })
      if (!O.exists(aligned, ({ read, press }) => read.place.change === press.seen)) {
        importViewOf(view.id).askAgain(registry, O.none())
        return
      }
    }
    happened(DraftState.Message.cases.ConfirmPressed.make({}))
  }

  if (O.isNone(worked) || O.isNone(recheckRead))
    return <ReviewStepSkeleton title={say(c.Title.make({ fileName: view.fileName }))} />
  const { current } = worked.value
  const { sums, counts, fixed } = current
  // What a confirm would write over stored items, as Items holds them now: said beside a refusal for a changed item.
  const replacing = A.filterMap(
    A.filter(current.rows, (row) => row.update && A.isReadonlyArrayNonEmpty(row.stored)),
    Filter.fromPredicateOption((row) =>
      O.map(row.item, (item) =>
        replacingSentence({ sku: item.sku, stored: shownDifferences(row.stored, row.values.uom), words: reader })
      )
    )
  )
  // How many are already there is the region's to say (its tag and its count, in `importWords`), once.
  // Rows are what the person finds in the file, items what they decide on: two counts when a row holds several.
  const read =
    counts.rows === counts.fileRows
      ? say(c.Read.make({ rows: counts.rows }))
      : say(c.FileRows.make({ fileRows: counts.fileRows, rows: counts.rows }))
  // What the form-only rules changed without the person, each listed on its row and undoable there.
  // A column of the file no field reads is said here, with how many rows hold a value: it is left out, never stored.
  const summary = [
    read,
    ...(fixed.cells === 0 ? [] : [say(c.Fixed.make({ count: fixed.cells }))]),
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
            {suggesting ? say(c.Suggesting.make({})) : say(c.Suggest.make({}))}
          </Button>
        )}
        {A.map(columnSuggestions, (suggestion) => (
          <Button
            key={suggestion.id}
            variant="outline"
            size="xs"
            disabled={!canMatch}
            onClick={() => match({ field: suggestion.field, column: O.some(suggestion.column) })}
          >
            {say(c.UseColumn.make({ heading: suggestion.heading, field: reviewFieldLabel(reader)(suggestion.field) }))}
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
                    ...A.map(suggested.lines, reader.say(suggestionLine)),
                    reader.say(suggested.answeredBy, suggestionAnswer)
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
      say(c.ReadFile.make({})),
      say(c.FixValue.make({})),
      say(c.Propose.make({})),
      say(c.Save.make({})),
      say(c.Settled.make({}))
    ],
    facts: [
      { label: say(c.File.make({})), value: view.fileName },
      ...O.match(table.sheet, {
        onNone: () => [],
        onSome: (sheet) => [{ label: say(c.Sheet.make({})), value: sheet }]
      }),
      { label: say(c.UploadedBy.make({})), value: view.startedBy },
      { label: say(c.PreparedBy.make({})), value: say(c.Rules.make({})) },
      { label: say(c.FileStock.make({})), value: totalText(sums.fileStockValue) }
    ]
  })

  return (
    <AboveReview
      lines={
        <>
          <ReviewLines
            waitingRef={waitingAlert}
            onGoToLine={goToLine}
            id={view.id}
            canDecide={props.canImport}
            modeled={modeled}
            onSettle={(picks) =>
              modeled ? settleModel(picks) : happened(DraftState.Message.cases.Settled.make({ picks }))
            }
          />
          {modeled ? <ReviewRefusals id={view.id} /> : null}
          <NotImportedYet why={heldBack} replacing={replacing} />
          <NotSavedYet
            rows={notSaved}
            onSaveAgain={() => (modeled ? retryModel() : happened(DraftState.Message.cases.SaveAgain.make({})))}
          />
          <MatchTakeBacks taken={matchNotices} />
          <ReaderWarnings table={table} />
        </>
      }
    >
      <ReviewRegion
        reader={reviewReader}
        deliverHeldCsv={(file) =>
          Effect.promise(() =>
            saveHeld({
              view,
              file,
              stamp: CatalogStamp.make({ locale: reader.tag, catalogHash: reviewDownloadCatalogHash })
            })
          )
        }
        heldCsvHeadings={[
          reader.say(ReviewNotice.cases.ReviewDownloadRow.make({}), reviewNotices),
          reader.say(ReviewNotice.cases.ReviewDownloadReason.make({}), reviewNotices)
        ]}
        // A live review updates its rows in place. Only the legacy draft replaces the region at a new epoch.
        key={modeled ? view.id : `${view.id}:${epoch}`}
        title={say(c.Title.make({ fileName: view.fileName }))}
        noun={[say(c.Item.make({})), say(c.Items.make({}))]}
        columns={modeled ? liveColumnsOf(view.id) : given.columns}
        rows={modeled ? liveRowsOf(view.id) : given.rows}
        // The decisions with their undo are this import's own atom: the region hands it the state after every press,
        // and the write saves them.
        decisions={modeled ? liveReviewStateOf(view.id) : given.decisions}
        keepState={modeled ? liveReviewStateOf(view.id) : given.decisions}
        {...(modeled ? { keepAct: liveReviewPressOf(view.id), history: liveReviewHistoryOf(view.id) } : {})}
        unticked={modeled ? reviewUntickedOf(view.id)("live") : given.unticked}
        problemKinds={kinds}
        words={words}
        summary={summary}
        summaryAction={summaryAction}
        mode={RegionMode.Standalone({
          onImport: commit,
          onImportBlocked: importBlocked,
          // The sums of the rows that will be imported, as the domain reads them from the digits: unit cost times
          // quantity on hand, and each unit of measure's quantity on its own (quantities in different units are never
          // added). The same value over every row of the file is in the activity.
          totals: [
            { label: say(c.Stock.make({})), value: totalText(sums.readyStockValue) },
            ...A.map(sums.readyQuantities, (total) => ({ label: total.unit, value: formatters.count(total.quantity) }))
          ],
          importNote: say(c.ImportNote.make({})),
          // Reopened after it created its items: with nothing more to add, the person can still close it again.
          ...(A.isReadonlyArrayNonEmpty(view.createdRows) ? { closingLabel: say(c.Close.make({})) } : {}),
          importing: committing
        })}
        activity={activity}
        recheck={modeled ? recheckOf(view.id) : given.recheck}
        cellEditor={cellEditor(reader)}
        explain={(flagged) => <WhyFlagged rows={flagged} current={current} />}
        ruleFixes={ruleFixesShown}
        readOnly={modeled ? modelLookingOnlyOf(view.id) : lookingOnly}
        readOnlyNote={say(c.ViewOnly.make({}))}
        {...(canMatch
          ? {
              onMatchColumn: dual(2, (columnId: string, source: string): void => {
                O.map(
                  O.all({
                    column: A.findFirst(table.columns, (candidate) => candidate.label === source),
                    field: fieldOf(columnId)
                  }),
                  ({ column, field }) => {
                    const working = toast.loading(say(c.Matching.make({ label: column.label })))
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
            {say(c.AnotherFile.make({}))}
          </Button>
        }
      />
    </AboveReview>
  )
}
