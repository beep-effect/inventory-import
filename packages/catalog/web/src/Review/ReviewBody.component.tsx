/**
 * The review of one import on the catalog's model: its rows, cell editors and import button read the live review.
 *
 * @packageDocumentation
 */

import { useAtomMount, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import { catalogEditionOf } from "@beep/locale/Catalog"
import type { WordsShape } from "@beep/locale/Words"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ReviewNotice, reviewNotices } from "@inventory/catalog-contract/Import/ReviewNotice.catalog"
import { CatalogStamp, importCatalogBooks } from "@inventory/catalog-contract/Import/values/CatalogStamp.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { Field } from "@inventory/catalog-contract/values/Field.value"
import type { Review } from "@inventory/catalog-domain/Review/Review.rules"
import { offersSuggestions } from "@inventory/catalog-domain/Suggestion/Suggest.rules"
import { registryOf } from "@inventory/client/Api.atoms"
import { readerFormatters, readerWording } from "@inventory/client/Reader.atoms"
import { rowName } from "@inventory/review/Draft/DraftWords.rules"
import { reviewReasonCatalogs } from "@inventory/review/Draft/DraftWords.rules"
import { ReviewRegion } from "@inventory/review/Region/ReviewRegion.component"
import { RegionMode } from "@inventory/review/Region/ReviewRegion.rules"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { navigate } from "@inventory/ui/Route.browser"
import { Button } from "@inventory/ui/components/button"
import { toast } from "@inventory/ui/components/toast"

import { importAddress } from "../Import/ImportAddress.rules.ts"
import { followMatchReviewOf } from "../Import/Imports.atoms.ts"
import { NotImportedColumns } from "../Import/NotImportedColumns.component.tsx"
import type { useColumnMatch } from "../Match/ColumnMatch.hook.ts"
import { AboveReview } from "./AboveReview.component.tsx"
import { followConfirmedOf } from "./ConfirmFollowed.atoms.ts"
import { DimensionsForm } from "./DimensionsForm.component.tsx"
import {
  followLiveReviewOf,
  liveReviewHistoryOf,
  liveReviewNotSavedOf,
  liveReviewPressOf,
  liveReviewStateOf,
  retryLiveReviewOf,
  settleLiveReviewOf
} from "./LiveReview.atoms.ts"
import { dismissModelMatchNoticeOf, modelMatchNoticesOf } from "./MatchNotices.atoms.ts"
import { MatchTakeBacks } from "./MatchTakeBacks.component.tsx"
import { NotImportedYet } from "./NotImportedYet.component.tsx"
import { NotSavedYet } from "./NotSavedYet.component.tsx"
import { ReaderWarnings } from "./ReaderWarnings.component.tsx"
import {
  columnSuggestionsOf,
  moneyText,
  replacingSentences,
  reviewActivity,
  suggestionsShown,
  summarySentences
} from "./ReviewBody.rules.ts"
import { commitReview, importBlocked } from "./ReviewBody.runtime.ts"
import {
  confirmHeldBackOf,
  confirmOnScreenOf,
  confirmOutOf,
  confirmingOf,
  pressConfirmOf
} from "./ReviewConfirm.atoms.ts"
import { reviewDeliveryOf } from "./ReviewDownload.atoms.ts"
import { reviewLocalOf, reviewReader, reviewUntickedOf } from "./ReviewDraft.atoms.ts"
import { ReviewLines } from "./ReviewLines.component.tsx"
import { useReviewMatch } from "./ReviewMatch.hook.ts"
import { ReviewRefusals } from "./ReviewRefusals.component.tsx"
import { ReviewScreen, reviewScreen } from "./ReviewScreen.catalog.ts"
import {
  currentLiveReviewOf,
  kinds,
  liveColumnsOf,
  liveRowsOf,
  modelLookingOnlyOf,
  recheckOf,
  ruleFixesShown,
  words
} from "./ReviewStep.atoms.ts"
import { ReviewStepSkeleton } from "./ReviewStepSkeleton.component.tsx"
import { ReviewSuggestions } from "./ReviewSuggestions.component.tsx"
import { VendorsForm } from "./VendorsForm.component.tsx"
import { WhyFlagged } from "./WhyFlagged.component.tsx"

/** The two cells that hold JSON are fixed in a form of their own, not as raw text in one box. */

const cellEditor = (words: WordsShape) => {
  const say = words.say(reviewScreen)
  const c = ReviewScreen.cases
  return (input: { readonly row: ReviewRow; readonly column: string; readonly value: string }) =>
    O.flatMap(Field.decodeUnknownOption(input.column), (field) =>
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

/**
 * Matches a column the person dragged onto a field in the review, saying so while it is sent.
 */
const columnMatcher = (input: {
  readonly table: StagedTable
  readonly reader: WordsShape
  readonly match: ReturnType<typeof useColumnMatch>["match"]
}) =>
  dual(2, (columnId: string, source: string): void => {
    O.map(
      O.all({
        column: A.findFirst(input.table.columns, (candidate) => candidate.label === source),
        field: Field.decodeUnknownOption(columnId)
      }),
      ({ column, field }) => {
        const working = toast.loading(
          input.reader.say(reviewScreen)(ReviewScreen.cases.Matching.make({ label: column.label }))
        )
        input.match({ field, column: O.some(column.index), done: () => toast.dismiss(working) })
      }
    )
  })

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
 * The loaded review: its import, staged table, permissions, the review worked out from them and the stored suggestions
 * of the model's read it was worked out with.
 *
 * @category models
 */
type LoadedProps = ReviewBodyProps & { readonly current: Review; readonly suggestions: ReadonlyArray<Suggestion> }

/**
 * The lines above the review: what to settle, what was refused or held back, what was not saved, the matches taken
 * back and the reader's warnings.
 */
function Lines(props: LoadedProps) {
  const { view } = props
  const reader = useAtomValue(readerWording)
  const settleModel = useAtomSet(settleLiveReviewOf(view.id))
  const retryModel = useAtomSet(retryLiveReviewOf(view.id))
  const heldBack = useAtomValue(confirmHeldBackOf(view.id))
  const notSaved = useAtomValue(liveReviewNotSavedOf(view.id))
  const notices = useAtomValue(modelMatchNoticesOf(view.id))
  const dismissNotice = useAtomSet(dismissModelMatchNoticeOf(view.id))
  const matchNotices = A.map(notices, ({ key, text }) => ({ key, text, dismiss: () => dismissNotice(key) }))
  return (
    <>
      <ReviewLines id={view.id} canDecide={props.canImport} onSettle={(picks) => settleModel(picks)} />
      <ReviewRefusals id={view.id} />
      <NotImportedYet why={heldBack} replacing={replacingSentences({ current: props.current, reader })} />
      <NotSavedYet id={view.id} rows={notSaved} onSaveAgain={() => retryModel()} />
      <MatchTakeBacks taken={matchNotices} />
      <ReaderWarnings table={props.table} />
    </>
  )
}

/**
 * The buttons beside the summary, when there is something to offer.
 *
 * @category models
 */
type SummaryActionProps = LoadedProps & {
  readonly canMatch: boolean
  readonly match: ReturnType<typeof useReviewMatch>["match"]
}

function SummaryAction(props: SummaryActionProps) {
  const { view, current } = props
  const local = useAtomValue(reviewLocalOf(view.id))
  // A file column suggested for a field that still has none: offered, matched only when the person presses it.
  const columnSuggestions = columnSuggestionsOf({ suggestions: props.suggestions, mapping: current.mapping })
  // Offered for a row that cannot be imported, and for a heading no field reads while a field has no column.
  const canSuggest = offersSuggestions({
    cannot: current.counts.cannot,
    mapping: current.mapping,
    unusedColumns: current.unusedColumns
  })
  const shown = suggestionsShown({
    canImport: props.canImport,
    canSuggest,
    columnSuggestions,
    answered: O.isSome(local.suggested)
  })
  return shown ? (
    <ReviewSuggestions
      importId={view.id}
      canSuggest={canSuggest}
      columnSuggestions={columnSuggestions}
      canMatch={props.canMatch}
      onMatch={props.match}
    />
  ) : null
}

/**
 * The review region of a loaded review, with its summary, totals, activity and Import press.
 */
function Region(props: LoadedProps) {
  const { view, table, current } = props
  const { sums, counts, fixed } = current
  const reader = useAtomValue(readerWording)
  const formatters = useAtomValue(readerFormatters)
  const say = reader.say(reviewScreen)
  const c = ReviewScreen.cases
  const registry = useAtomValue(registryOf)
  const pressConfirm = useAtomSet(pressConfirmOf(view.id))
  // The confirm names the picture this screen holds (`pressConfirmOf`). Made on a picture somebody has changed since,
  // it is refused and nothing is written; the screen then takes the newer picture and says so above the review, until
  // the person confirms again.
  const committing = useAtomValue(confirmOutOf(view.id))
  const waiting = useAtomValue(confirmingOf(view.id))
  const { canMatch, match } = useReviewMatch({ id: view.id, table, canImport: props.canImport })
  // How many are already there is the region's to say (its tag and its count, in `importWords`), once.
  // What the form-only rules changed without the person, each listed on its row and undoable there.
  const summary = summarySentences({ reader, counts, fixedCells: fixed.cells, unusedColumns: current.unusedColumns })
  return (
    <ReviewRegion
      reader={reviewReader}
      heldDelivery={reviewDeliveryOf({
        registry,
        view,
        stamp: CatalogStamp.make({ locale: reader.tag, catalogHash: reviewDownloadCatalogHash })
      })}
      heldCsvHeadings={[
        reader.say(ReviewNotice.cases.ReviewDownloadRow.make({}), reviewNotices),
        reader.say(ReviewNotice.cases.ReviewDownloadReason.make({}), reviewNotices)
      ]}
      // A live review updates its rows in place.
      key={view.id}
      title={say(c.Title.make({ fileName: view.fileName }))}
      noun={[say(c.Item.make({})), say(c.Items.make({}))]}
      columns={liveColumnsOf(view.id)}
      rows={liveRowsOf(view.id)}
      // The decisions with their undo are this import's own atom: the region hands it the state after every press,
      // and the write saves them.
      decisions={liveReviewStateOf(view.id)}
      keepState={liveReviewStateOf(view.id)}
      keepAct={liveReviewPressOf(view.id)}
      history={liveReviewHistoryOf(view.id)}
      unticked={reviewUntickedOf(view.id)}
      problemKinds={kinds}
      words={words}
      summary={summary}
      summaryNote={<NotImportedColumns columns={current.unusedColumns} />}
      summaryAction={<SummaryAction {...props} canMatch={canMatch} match={match} />}
      mode={RegionMode.Standalone({
        onImport: () => commitReview({ registry, id: view.id, pressConfirm: () => pressConfirm() }),
        onImportBlocked: () => importBlocked({ registry, id: view.id }),
        // The sums of the rows that will be imported, as the domain reads them from the digits: unit cost times
        // quantity on hand, and each unit of measure's quantity on its own (quantities in different units are never
        // added). The same value over every row of the file is in the activity.
        totals: [
          { label: say(c.Stock.make({})), value: moneyText({ formatters, text: sums.readyStockValue }) },
          ...A.map(sums.readyQuantities, (total) => ({ label: total.unit, value: formatters.count(total.quantity) }))
        ],
        importNote: say(c.ImportNote.make({})),
        // Reopened after it created its items: with nothing more to add, the person can still close it again.
        ...(A.isReadonlyArrayNonEmpty(view.createdRows) ? { closingLabel: say(c.Close.make({})) } : {}),
        importing: committing,
        // Nothing is on its way, and a press would not be sent: the button waits for the newer picture.
        importHeld: waiting && !committing
      })}
      activity={reviewActivity({ reader, formatters, view, table, current })}
      recheck={recheckOf(view.id)}
      cellEditor={cellEditor(reader)}
      explain={(flagged) => <WhyFlagged rows={flagged} current={current} />}
      ruleFixes={ruleFixesShown}
      readOnly={modelLookingOnlyOf(view.id)}
      readOnlyNote={say(c.ViewOnly.make({}))}
      {...(canMatch
        ? {
            onMatchColumn: columnMatcher({ table, reader, match })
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
  )
}

/**
 * Render the review for a staged file using the reader’s current permissions.
 *
 * @category constructors
 */
export function ReviewBody(props: ReviewBodyProps) {
  const { view } = props
  const reader = useAtomValue(readerWording)
  const worked = useAtomValue(currentLiveReviewOf(view.id))
  const recheckRead = useAtomValue(recheckOf(view.id))
  // While this screen is open, a confirm made takes the person to its result.
  useAtomMount(confirmOnScreenOf(view.id))
  useAtomMount(followLiveReviewOf(view.id))
  useAtomMount(followMatchReviewOf(view.id))
  // A confirm pressed before a reload, or on another screen, takes the person to the result too.
  useAtomMount(followConfirmedOf(view.id))
  if (O.isNone(worked) || O.isNone(recheckRead))
    return (
      <ReviewStepSkeleton
        title={reader.say(reviewScreen)(ReviewScreen.cases.Title.make({ fileName: view.fileName }))}
      />
    )
  const { current, suggestions } = worked.value
  return (
    <AboveReview lines={<Lines {...props} current={current} suggestions={suggestions} />}>
      <Region {...props} current={current} suggestions={suggestions} />
    </AboveReview>
  )
}
