/**
 * The review region draws the table or phone queue, counts, and import controls.
 * The caller owns the decisions. The region hands back each action and the resulting state.
 *
 * @packageDocumentation
 */

import { useAtomMount, useAtomSubscribe, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { CircleHelpIcon, HistoryIcon, SearchIcon } from "lucide-react"
import * as React from "react"

import { byId } from "@beep/browser/Dom"

import { InputGroup, InputGroupAddon, InputGroupInput } from "@inventory/ui/components/input-group"
import { Skeleton } from "@inventory/ui/components/skeleton"
import { useDataTable } from "@inventory/ui/hooks/use-data-table"

import { Primary, primary, result } from "../Draft/Confirm.rules.ts"
import { filterWord } from "../Draft/DraftWords.rules.ts"
import { ReviewText } from "../Draft/ReviewText.rules.ts"
import type { Act } from "../Draft/values/Act.value.ts"
import { notImported } from "../Draft/values/Counts.value.ts"
import type { HistoryBinding } from "../Draft/values/ReviewHistory.value.ts"
import type { ReviewState } from "../Draft/values/ReviewState.value.ts"
import type { RowView } from "../Draft/values/RowView.value.ts"
import { GridScope } from "../Grid/ReviewGrid.atoms.ts"
import { ReviewGrid } from "../Grid/ReviewGrid.component.tsx"
import type { ReviewQueueProps } from "../Queue/ReviewQueue.component.tsx"
import { ReviewQueue } from "../Queue/ReviewQueue.component.tsx"
import type { UntickedRows } from "../SavedProgress/values/UntickedRows.value.ts"
import { ActivityPanel } from "./ActivityPanel.component.tsx"
import type { DeliverHeldCsv } from "./HeldDownload.browser.ts"
import { RegionControl, regionControls } from "./RegionControls.catalog.ts"
import { regionLayout } from "./RegionLayout.atoms.ts"
import type { RegionReader } from "./RegionReader.atoms.ts"
import { ReaderScope } from "./RegionReader.atoms.ts"
import { useControls } from "./RegionReader.hook.ts"
import { TableScope } from "./RegionTable.atoms.ts"
import type { RegionTable } from "./RegionTable.runtime.ts"
import { ReviewFiltersEmpty, ReviewFiltersNextDecision, ReviewFiltersTabs } from "./ReviewFilters.component.tsx"
import { ReviewFlagExplanation } from "./ReviewFlagExplanation.component.tsx"
import { ReviewHeading, ReviewHeadingFailure, ReviewHeadingSummary } from "./ReviewHeading.component.tsx"
import { ReviewHistoryButtons } from "./ReviewHistoryButtons.component.tsx"
import {
  ReviewImportAction,
  ReviewImportConfirmation,
  ReviewImportDownload,
  ReviewImportTally
} from "./ReviewImport.component.tsx"
import {
  RegionScope,
  deciding,
  noActs,
  noHistory,
  noKeys,
  noRecheck,
  noRowAction,
  noWordsGiven,
  proposes
} from "./ReviewRegion.atoms.ts"
import type { CellEditor, RowAction } from "./ReviewRegion.rules.ts"
import { LoadState, RegionMode } from "./ReviewRegion.rules.ts"
import type { Region } from "./ReviewRegion.runtime.ts"
import {
  ReviewTableOptionsColumns,
  ReviewTableOptionsDensity,
  ReviewTableOptionsFacets
} from "./ReviewTableOptions.component.tsx"
import { ReviewToolbar } from "./ReviewToolbar.component.tsx"
import { ToolButton } from "./ToolButton.component.tsx"
import type { WorkListProps } from "./WorkList.component.tsx"
import { WorkList } from "./WorkList.component.tsx"
import type { Activity } from "./values/Activity.value.ts"
import { FilterId } from "./values/FilterId.value.ts"
import type { ImportResult } from "./values/ImportResult.value.ts"
import { Layout } from "./values/Layout.value.ts"
import type { ListMode } from "./values/ListMode.value.ts"
import type { Problem } from "./values/Problem.value.ts"
import type { ProblemKind } from "./values/ProblemKind.value.ts"
import type { ReviewColumn } from "./values/ReviewColumn.value.ts"
import type { ReviewRow } from "./values/ReviewRow.value.ts"
import type { ReviewWords } from "./values/ReviewWords.value.ts"
import type { RuleFixMode } from "./values/RuleFixMode.value.ts"

const isPrimaryDone = Primary.$is("Done")

/**
 * What the region is given: the rows and columns, the decisions and where it hands them, and the caller's words and forms.
 *
 * @category models
 */
export type ReviewRegionProps = {
  readonly reader?: Atom.Atom<RegionReader>
  /** The page's `h1`: the job and the file ("Review items.csv"). */
  readonly title: string
  /** What a row is called, singular and plural. */
  readonly noun: readonly [string, string]
  /**
   * The columns and the rows, as atoms: the region and everything it works out from them (the counts, the list on
   * screen, the facets, the widths) follow them, and a caller whose rows change hands over no new props.
   */
  readonly columns: Atom.Atom<ReadonlyArray<ReviewColumn>>
  readonly rows: Atom.Atom<ReadonlyArray<ReviewRow>>
  /**
   * The person's decisions with their undo history, as the caller holds them: the region reads this atom and never
   * writes it. Start it with `restored(saved)` for kept decisions (handed back as the very object `saved` gave, or as
   * `fromDraft` rebuilt it after a refresh, they bring "Undo last step" back with them), with `proposing(rows)` where
   * the rules' fixes are proposals, or with `emptyState`. A new atom, with a new `key` on the region, starts the
   * review again.
   */
  readonly decisions: Atom.Atom<ReviewState>
  /**
   * Where the region hands the decisions as they stand after every press, an undo and a redo too: a caller that keeps
   * them itself (the browser, or a draft that saves what changed) writes them where `decisions` reads, and
   * `saved(state)` is the plain data to keep. A caller's own writable `decisions` atom serves as both.
   */
  readonly keepState: Atom.Writable<unknown, ReviewState>
  /** Where the caller keeps the rows unticked in each fix group. */
  readonly unticked?: Atom.Writable<UntickedRows>
  /**
   * Where the region hands each press that changed something as one act: its step, made once at the press, and its
   * rows (`Act`). Undo and redo hand on no act. Without it the acts go nowhere.
   */
  readonly keepAct?: Atom.Writable<unknown, Act>
  /** The caller owns Undo and Redo when it supplies the recorded history. */
  readonly history?: HistoryBinding
  /** The kinds of problem the rows can have, in the order the work list shows them, as an atom the region follows. */
  readonly problemKinds: Atom.Atom<ReadonlyArray<ProblemKind>>
  /** Past-tense facts about the run, a few words each ("178 rows read"). Columns and fixes are added for you. */
  readonly summary: ReadonlyArray<string>
  readonly activity?: Activity
  /**
   * The caller's own check, run on a row after the person typed a value, as an atom (none while there is no rule).
   * Without it an edit to the problem's cell settles the problem.
   */
  readonly recheck?: Atom.Atom<
    O.Option<
      (input: { readonly row: ReviewRow; readonly cells: Readonly<Record<string, string>> }) => O.Option<Problem>
    >
  >
  /** How the region stands on its page: on its own, with its import button, or inside a page that has one. */
  readonly mode: RegionMode
  /** The person picked a file column for a field. Re-run the review and pass new `columns` and `rows`. */
  readonly onMatchColumn?: {
    (source: string): (columnId: string) => void
    (columnId: string, source: string): void
  }
  /**
   * Opens the caller's own screen that says which file column fills each field (and takes a new match). With it the
   * toolbar has a button there, amber while a field has no column.
   */
  readonly onShowMatching?: () => void
  /** Where the caller's rows stand: here (the default), on their way, or failed with a sentence and a retry. */
  readonly load?: LoadState
  /**
   * True while the person may look but not decide, as an atom: the region's widths, its keys and its buttons follow
   * it. `readOnlyNote` says who can decide, in the caller's words.
   */
  readonly readOnly?: Atom.Atom<boolean>
  readonly readOnlyNote?: string
  /**
   * The one action when the file has no rows, or when nothing in it can be imported (every row already there, left
   * out or not fixable here): it then stands where the import button was, after the words that say so ("Choose another
   * file").
   */
  readonly emptyAction?: React.ReactNode
  /**
   * The caller's own quiet actions beside the grey line under the title ("Suggest fixes"): outline buttons and a
   * line of what they did. Never the filled button.
   */
  readonly summaryAction?: React.ReactNode
  /** Delivers the prepared CSV for a caller that records its own receipt before saving it. */
  readonly deliverHeldCsv?: DeliverHeldCsv
  /** The first two headings of the held-row CSV in the reader's language. */
  readonly heldCsvHeadings?: readonly [row: string, reason: string]
  /**
   * What happens to the rules' own lossless fixes (`row.applied`). "Propose" (the default) asks first: they are
   * proposals the person takes in one click, counted under Needs you until then. "Apply" puts them in force on
   * arrival, shown with a tick and an Undo per group. An atom, as everything the region works from is.
   */
  readonly ruleFixes?: Atom.Atom<RuleFixMode>
  /**
   * The caller's words for the tabs and the statuses, when the task has its own ("Waiting on you" for Needs you,
   * "Will be created" for Ready). Each word is set once here and used on every tab, tag, count and file that says it;
   * what is not given keeps its default (`defaultReviewWords`). An atom the region follows.
   */
  readonly words?: Atom.Atom<Partial<ReviewWords.Encoded>>
  /**
   * One more answer on a row that needs the person, for rows that belong to a parent record ("Leave job J-2044
   * out"). With it each such row keeps its own answers, under a group heading too: its fix or its choices, then
   * "Other answers" with typing a value, leaving the row out and this action, each named in full. Return
   * `undefined` for a row it does not fit. An atom (none while there is no such answer): the widths of the table's
   * answers are worked out from it.
   */
  readonly rowAction?: Atom.Atom<O.Option<(row: ReviewRow) => O.Option<RowAction>>>
  /**
   * "Why flagged?": the caller's own account of the flagged rows on screen (what the view, the problem kind, the
   * search and the filters narrow it to), each row named with every reason it has. Shown in a side panel from the
   * toolbar. Left out, there is no such button.
   */
  readonly explain?: (rows: ReadonlyArray<ReviewRow>) => React.ReactNode
  /**
   * The caller's own form for a value the person has to give, where one box of text would not do (a cell that holds
   * several values). It stands where the region's one field would, behind the same button, and what it saves is the
   * cell's text: one undo step, checked again by `recheck`, as a typed value is. `undefined` for a cell it does not
   * fit. Read when a row is drawn, and kept nowhere.
   */
  readonly cellEditor?: (input: {
    readonly row: ReviewRow
    readonly column: string
    readonly value: string
  }) => O.Option<CellEditor>
}

/** Where the rows that will not be imported are saved. */
const heldFileName = "not-imported.csv"

/**
 * The review step of an import as one region that fills its frame: counts that filter, the rows with each problem
 * and what each button would do about it, and one button that says what it will import. A table on a desk, a
 * shorter table on a tablet, one decision at a time on a phone. It decides nothing about the data: rows, columns,
 * problem words, proposals and the re-check all come from the caller, as atoms, and the decisions are the caller's
 * atom too: the region reads it and writes nothing there. Every press is handed on, as the decisions after it
 * (`keepState`) and as one act with its step and its rows (`keepAct`), and whoever keeps the decisions takes it from there.
 *
 * @category constructors
 */
export function ReviewRegion(props: ReviewRegionProps) {
  const {
    recheck = noRecheck,
    ruleFixes = proposes,
    words = noWordsGiven,
    rowAction = noRowAction,
    readOnly = deciding,
    keepAct = noActs
  } = props
  const id = React.useId()
  return (
    <RegionScope.Provider
      value={{
        rows: props.rows,
        columns: props.columns,
        recheck,
        decisions: props.decisions,
        keepState: props.keepState,
        ...(props.unticked === undefined ? {} : { unticked: props.unticked }),
        keepAct,
        history: O.fromUndefinedOr(props.history),
        problemKinds: props.problemKinds,
        ruleFixes,
        words,
        rowAction,
        readOnly,
        id
      }}
    >
      {props.reader === undefined ? (
        <ReaderScope.Provider>
          <RegionWithTable {...props} />
        </ReaderScope.Provider>
      ) : (
        <ReaderScope.Context.Provider value={props.reader}>
          <RegionWithTable {...props} />
        </ReaderScope.Context.Provider>
      )}
    </RegionScope.Provider>
  )
}

/** One table instance: sorting, hidden columns, faceted filters and search come from the data table's parts. */
function RegionWithTable(props: ReviewRegionProps) {
  const region = useAtomValue(RegionScope.use())
  const reader = ReaderScope.use()
  const { table } = useDataTable({
    data: useAtomValue(region.tableData),
    columns: useAtomValue(region.columnDefs),
    mode: "client",
    initialState: useAtomValue(region.hiddenAtFirst),
    getRowId: (view) => view.row.id
  })
  return (
    <TableScope.Provider value={{ region, table, reader }}>
      <RegionWithGrid {...props} region={region} table={table} />
    </TableScope.Provider>
  )
}

type WithTable = ReviewRegionProps & {
  readonly region: Region
  readonly table: ReturnType<typeof useDataTable<RowView>>["table"]
}

/** The grid's atoms are made here, above the region's body: its footer reads from them which group's accept leads. */
function RegionWithGrid(props: WithTable) {
  const regionTable = useAtomValue(TableScope.use())
  return (
    <GridScope.Provider value={{ region: props.region, table: regionTable }}>
      <RegionBody {...props} regionTable={regionTable} />
    </GridScope.Provider>
  )
}

/** The phone uses the blocked-row count on the Cannot tab and the opening decision count on the other tabs. */
function PhoneQueue(props: Pick<ReviewQueueProps, "loading" | "undo" | "caption" | "empty" | "cellEditor">) {
  const region = useAtomValue(RegionScope.use())
  const filter = useAtomValue(region.filter)
  const counts = useAtomValue(region.counts)
  const left = useAtomValue(region.left)
  const opened = useAtomValue(region.opened)
  const blocked = FilterId.is.Cannot(filter)
  return (
    <ReviewQueue
      {...props}
      blocked={blocked}
      deciding={FilterId.is.Needs(filter) || (blocked && counts.blocked > 0)}
      progress={
        blocked
          ? { total: counts.blocked, left: counts.blocked }
          : {
              total: O.match(opened, { onNone: () => left, onSome: (opening) => opening.decisions }),
              left
            }
      }
      onSplit={(groupId) => region.change((before) => ({ split: HashSet.add(before.split, groupId) }))}
    />
  )
}

function PhoneFooter(props: {
  readonly waits: boolean
  readonly finished: boolean
  readonly tally: React.ReactNode
  readonly said: string
  readonly action: React.ReactNode
}) {
  return (
    <div className="flex h-16 flex-none items-center gap-2 px-4">
      <p
        role="status"
        className={
          props.waits || props.finished
            ? "sr-only"
            : "line-clamp-2 min-w-0 flex-1 text-sm leading-tight text-muted-foreground tabular-nums"
        }
      >
        {props.tally}
      </p>
      {props.finished ? null : <span className="flex-1" />}
      <span role="status" className="sr-only">
        {props.said}
      </span>
      {props.action}
    </div>
  )
}

type RegionFrameProps = {
  readonly heading: React.ReactNode
  readonly loading: boolean
  readonly failure: O.Option<React.ReactElement>
  readonly children: React.ReactNode
}

function PhoneFrame(
  props: RegionFrameProps & {
    readonly columns: React.ReactNode
    readonly actions: React.ReactNode
    readonly filters: React.ReactNode
  }
) {
  return (
    <>
      <div className="flex flex-none items-center gap-1 px-4 pt-2 pb-1">
        <div className="min-w-0 flex-1">{props.heading}</div>
        {props.loading || O.isSome(props.failure) ? null : props.columns}
        {props.actions}
      </div>
      {O.getOrElse(props.failure, () => (
        <>
          <div className="flex-none px-4 pb-2">
            {props.loading ? <Skeleton className="h-11 w-full" /> : props.filters}
          </div>
          {props.children}
        </>
      ))}
    </>
  )
}

function TableFrame(props: RegionFrameProps & { readonly summary: React.ReactNode }) {
  return (
    <>
      <div className="flex flex-none flex-col px-4 pt-3 pb-2 sm:px-6">
        {props.heading}
        {props.loading ? <Skeleton className="mt-1 h-4 w-48" /> : props.summary}
      </div>
      <div className="mx-4 mb-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border sm:mx-6">
        {O.getOrElse(props.failure, () => props.children)}
      </div>
    </>
  )
}

/** A wide table puts its work list beside the rows. A shorter table puts it above them. */
function TableWithWorkList({
  mode,
  children,
  ...list
}: Omit<WorkListProps, "mode"> & {
  readonly mode: O.Option<ListMode>
  readonly children: React.ReactNode
}) {
  return (
    <>
      {O.contains(mode, "Chips") ? <WorkList {...list} mode="Chips" /> : null}
      <div className="flex min-h-0 flex-1">
        {O.contains(mode, "Rail") ? <WorkList {...list} mode="Rail" /> : null}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
      </div>
    </>
  )
}

function useHistoryButtons({
  region,
  narrow,
  readOnly,
  run
}: {
  readonly region: Region
  readonly narrow: boolean
  readonly readOnly: boolean
  readonly run: RegionTable["run"]
}) {
  const state = useAtomValue(region.input.decisions)
  const stacks = useAtomValue(
    O.match(region.input.history, { onNone: () => noHistory, onSome: ({ stacks }) => stacks })
  )
  const history = O.isNone(region.input.history)
    ? { undo: A.last(state.undo), redo: A.last(state.redo) }
    : { undo: A.head(stacks.undo), redo: A.head(stacks.redo) }
  return readOnly ? null : <ReviewHistoryButtons {...history} narrow={narrow} run={run} />
}

/** Each side panel shares its open state with its toolbar button, including the activity button's focus return. */
function useReviewPanels(props: {
  readonly activity: ReviewRegionProps["activity"]
  readonly explain: ReviewRegionProps["explain"]
  readonly region: Region
  readonly regionTable: RegionTable
  readonly ui: { readonly activityOpen: boolean; readonly whyOpen: boolean }
  readonly narrow: boolean
  readonly loading: boolean
}) {
  const { regionTable, loading, narrow } = props
  const { activityOpen, whyOpen } = props.ui
  const change = props.region.change
  const say = useControls()
  const c = RegionControl.cases
  const activityReturn = React.useRef<HTMLButtonElement>(null)
  const setActivityOpen = (next: boolean) => change(() => ({ activityOpen: next }))
  const setWhyOpen = (next: boolean) => change(() => ({ whyOpen: next }))
  // "Why flagged?": every reason of every flagged row on screen, in the caller's words, in a side panel.
  const flaggedOnScreen = useAtomValue(regionTable.flagged)
  const explain = O.fromUndefinedOr(props.explain)
  const activity = O.fromUndefinedOr(props.activity)
  const whyButton =
    O.isNone(explain) || loading ? null : (
      <ToolButton
        label={say(c.Why.make({}))}
        tip={say(c.FlagHint.make({ count: flaggedOnScreen.length }))}
        narrow={narrow}
        onClick={() => setWhyOpen(true)}
      >
        <CircleHelpIcon aria-hidden />
      </ToolButton>
    )
  const whyPanel = O.isNone(explain) ? null : (
    <ReviewFlagExplanation rows={flaggedOnScreen} explain={explain.value} open={whyOpen} onOpenChange={setWhyOpen} />
  )

  const activityButton = O.isNone(activity) ? null : (
    <ToolButton
      ref={activityReturn}
      label={say(c.Activity.make({}))}
      tip={say(c.ActivityHint.make({}))}
      narrow={narrow}
      onClick={() => setActivityOpen(true)}
    >
      <HistoryIcon aria-hidden />
    </ToolButton>
  )

  const activityPanel = O.isNone(activity) ? null : (
    <ActivityPanel
      activity={activity.value}
      returnFocus={activityReturn}
      open={activityOpen}
      onOpenChange={setActivityOpen}
      narrow={narrow}
    />
  )

  return {
    buttons: (
      <>
        {whyButton}
        {activityButton}
      </>
    ),
    sheets: (
      <>
        {activityPanel}
        {whyPanel}
      </>
    )
  }
}

function RegionSearch({
  wide,
  noun,
  search,
  onSearch
}: {
  readonly wide: boolean
  readonly noun: string
  readonly search: string
  readonly onSearch: (value: string) => void
}) {
  const say = useControls()
  const c = RegionControl.cases
  return (
    <InputGroup className={wide ? "h-8 w-56" : "h-8 max-w-72 min-w-0 flex-1"}>
      <InputGroupAddon>
        <SearchIcon aria-hidden />
      </InputGroupAddon>
      <InputGroupInput
        type="search"
        aria-label={say(c.SearchFor.make({ noun }))}
        placeholder={say(c.Search.make({}))}
        value={search}
        onChange={(event) => onSearch(event.target.value)}
      />
    </InputGroup>
  )
}

/** On a phone the primary action waits on the Needs tab. The table also waits for decisions on other tabs. */
const importWaits = ({
  narrow,
  readOnly,
  filter,
  leadInView,
  needs
}: {
  readonly narrow: boolean
  readonly readOnly: boolean
  readonly filter: FilterId
  readonly leadInView: boolean
  readonly needs: number
}): boolean => {
  if (narrow) return FilterId.is.Needs(filter) && needs > 0
  return !readOnly && (FilterId.is.Needs(filter) ? leadInView : needs > 0)
}

/** The import button and confirmation share the caller's preflight and the current result. */
function importConfirmation({
  mode,
  main,
  needsConfirmation,
  readResult,
  chooseFilter,
  setConfirmOpen,
  onShowMatching
}: {
  readonly mode: RegionMode
  readonly main: Primary
  readonly needsConfirmation: boolean
  readonly readResult: () => ImportResult
  readonly chooseFilter: (filter: FilterId) => void
  readonly setConfirmOpen: (open: boolean) => void
  readonly onShowMatching: ReviewRegionProps["onShowMatching"]
}) {
  // Only a region on its own page imports: inside another page the page's own button does.
  const onImport = (done: ImportResult): void =>
    RegionMode.$match(mode, {
      Standalone: (standalone) => standalone.onImport(done),
      Embedded: () => undefined
    })
  const importBlocked = () =>
    RegionMode.$match(mode, { Standalone: (page) => page.onImportBlocked?.() === true, Embedded: () => false })
  const pressMain = () =>
    Primary.$match(main, {
      Import: () => {
        if (importBlocked()) return
        if (needsConfirmation) setConfirmOpen(true)
        else onImport(readResult())
      },
      // Never offered as a press: an idle button is disabled, and a finished review shows words instead.
      Idle: () => undefined,
      Done: () => undefined,
      Blocked: ({ columnId }) => {
        // On a desk the choice is in the column's own header; on a phone it is in the columns sheet.
        O.match(byId(`review-match-${columnId}`), {
          onSome: (select) => select.focus(),
          onNone: () => onShowMatching?.()
        })
      }
    })
  // From the confirm step, straight to the rows an outcome is made of.
  const lookAt = (next: FilterId) => {
    setConfirmOpen(false)
    chooseFilter(next)
  }
  const confirm = () => {
    setConfirmOpen(false)
    if (!importBlocked()) onImport(readResult())
  }

  return { pressMain, lookAt, confirm }
}

/** The summary and import buttons change the review. A read-only grid also omits its column-matching callback. */
const availableActions = (input: {
  readonly readOnly: boolean
  readonly loading: boolean
  readonly embedded: boolean
  readonly hasRows: boolean
  readonly summaryAction: React.ReactNode
  readonly onMatchColumn: ReviewRegionProps["onMatchColumn"]
}) => {
  const editable = !input.readOnly && !input.loading
  return {
    canImport: editable && !input.embedded && input.hasRows,
    summaryAction: editable ? input.summaryAction : null,
    onMatchColumn: input.readOnly ? undefined : input.onMatchColumn
  }
}

/** The page that owns the import supplies its progress and closing label. */
const importPage = (mode: RegionMode) =>
  RegionMode.$match(mode, {
    Standalone: (page) => ({
      embedded: false,
      importing: page.importing === true,
      closing: O.fromUndefinedOr(page.closingLabel)
    }),
    Embedded: () => ({ embedded: true, importing: false, closing: O.none<string>() })
  })

/** The tabs, work list and search all change which rows the table shows. */
function filterActions({ region, table }: Pick<WithTable, "region" | "table">) {
  const change = region.change
  const setPicked = (next: O.Option<FilterId>) => change(() => ({ picked: next }))
  const setKind = (next: O.Option<string>) => change(() => ({ kind: next }))
  const searchRows = (next: string) => {
    change(() => ({ search: next }))
    table.setGlobalFilter(next)
  }

  const chooseFilter = (next: FilterId) => {
    setPicked(O.some(next))
    setKind(O.none())
  }
  // A kind picked on the work list: the table shows it; focus stays on the list, where the arrow keys go on.
  const pickKind = (kindId: string) => {
    setPicked(O.some("Needs"))
    setKind(O.some(kindId))
  }
  return { searchRows, chooseFilter, pickKind }
}

function NarrowReview(props: {
  readonly heading: React.ReactNode
  readonly loading: boolean
  readonly failure: RegionFrameProps["failure"]
  readonly columns: React.ReactNode
  readonly actions: React.ReactNode
  readonly filters: React.ReactNode
  readonly undo: React.ReactNode
  readonly caption: string
  readonly empty: React.ReactNode
  readonly cellEditor: ReviewQueueProps["cellEditor"]
  readonly waits: boolean
  readonly finished: boolean
  readonly tally: React.ReactNode
  readonly said: string
  readonly action: React.ReactNode
}) {
  return (
    <PhoneFrame
      heading={props.heading}
      loading={props.loading}
      failure={props.failure}
      columns={props.columns}
      actions={props.actions}
      filters={props.filters}
    >
      <PhoneQueue
        undo={props.undo}
        loading={props.loading}
        caption={props.caption}
        empty={props.empty}
        cellEditor={props.cellEditor}
      />
      <PhoneFooter
        waits={props.waits}
        finished={props.finished}
        tally={props.tally}
        said={props.said}
        action={props.action}
      />
    </PhoneFrame>
  )
}

function WideReview(props: {
  readonly heading: React.ReactNode
  readonly loading: boolean
  readonly failure: RegionFrameProps["failure"]
  readonly summary: React.ReactNode
  readonly wide: boolean
  readonly readOnly: boolean
  readonly noun: string
  readonly search: string
  readonly onSearch: (next: string) => void
  readonly views: React.ReactNode
  readonly history: React.ReactNode
  readonly columns: React.ReactNode
  readonly region: Region
  readonly table: WithTable["table"]
  readonly download: React.ReactNode
  readonly panels: React.ReactNode
  readonly importAction: React.ReactNode
  readonly items: WorkListProps["items"]
  readonly active: WorkListProps["active"]
  readonly onPick: WorkListProps["onPick"]
  readonly mode: O.Option<ListMode>
  readonly tableNode: React.ReactNode
  readonly tally: React.ReactNode
  readonly said: string
  readonly needs: number
  readonly filter: FilterId
  readonly chooseFilter: (next: FilterId) => void
  readonly next: () => void
}) {
  return (
    <TableFrame heading={props.heading} loading={props.loading} failure={props.failure} summary={props.summary}>
      <ReviewToolbar
        wide={props.wide}
        loading={props.loading}
        readOnly={props.readOnly}
        search={<RegionSearch wide={props.wide} noun={props.noun} search={props.search} onSearch={props.onSearch} />}
        views={props.views}
        history={props.history}
        tableOptions={
          <>
            {props.columns}
            <ReviewTableOptionsFacets region={props.region} table={props.table} />
          </>
        }
        density={<ReviewTableOptionsDensity />}
        download={props.download}
        panels={props.panels}
        importAction={props.importAction}
      />
      <TableWithWorkList items={props.items} active={props.active} onPick={props.onPick} mode={props.mode}>
        {props.tableNode}
      </TableWithWorkList>
      <div className="flex min-h-8 flex-none items-center gap-3 border-t px-3 py-1 text-sm">
        <p role="status" className="min-w-0 flex-1 text-muted-foreground tabular-nums">
          {props.tally}
        </p>
        <span role="status" className="sr-only">
          {props.said}
        </span>
        <ReviewFiltersNextDecision
          readOnly={props.readOnly}
          loading={props.loading}
          remaining={props.needs}
          filter={props.filter}
          chooseFilter={props.chooseFilter}
          next={props.next}
        />
      </div>
    </TableFrame>
  )
}

function RegionBody(props: WithTable & { readonly regionTable: RegionTable }) {
  const reader = useAtomValue(ReaderScope.use())
  const say = reader.words.say(regionControls)
  const c = RegionControl.cases
  const { region, table, regionTable } = props
  const { embedded, importing, closing } = importPage(props.mode)
  const load = O.fromUndefinedOr(props.load)
  const failure = O.filter(load, LoadState.$is("Failed"))
  const cellEditor = O.fromNullishOr(props.cellEditor)
  const grid = useAtomValue(GridScope.use())
  const layout = useAtomValue(regionLayout)
  const narrow = Layout.is.Narrow(layout)
  const titleId = React.useId()
  const loading = O.exists(load, LoadState.$is("Loading"))
  const readOnly = useAtomValue(region.input.readOnly)
  useAtomMount(readOnly ? noKeys : regionTable.keys)
  // After a decision focus goes to the next row that needs one; after an undo, back to the row.
  useAtomSubscribe(regionTable.moves, regionTable.settleSoon)

  const own = useAtomValue(region.ui)
  const setConfirmOpen = (next: boolean) => region.change(() => ({ confirmOpen: next }))
  const { searchRows, chooseFilter, pickKind } = filterActions({ region, table })
  const { confirmOpen, search, said } = own

  const problemKinds = useAtomValue(region.input.problemKinds)
  const rows = useAtomValue(region.input.rows)
  const columns = useAtomValue(region.input.columns)
  const words = useAtomValue(region.words)
  const views = useAtomValue(region.views)
  const counts = useAtomValue(region.counts)
  const opened = useAtomValue(region.opened)
  const filter = useAtomValue(region.filter)
  const work = useAtomValue(region.work)
  const activeKind = useAtomValue(region.activeKind)
  const ordered = useAtomValue(regionTable.ordered)
  const leadInView = useAtomValue(grid.leadInView)
  const listMode = useAtomValue(region.listMode)
  const waits = importWaits({ narrow, readOnly, filter, leadInView, needs: counts.needs })
  const main = primary({
    reader: reader.words,
    columns,
    counts,
    noun: props.noun,
    closing,
    words
  })

  const { step } = regionTable

  const importButton = React.useRef<HTMLButtonElement>(null)
  // The confirm step is opened by the import button without being its trigger, so it hands focus back itself.
  const backToImport = (event: Event) => {
    event.preventDefault()
    importButton.current?.focus()
  }
  const { pressMain, lookAt, confirm } = importConfirmation({
    mode: props.mode,
    main,
    needsConfirmation: counts.needs + counts.cannot + counts.out > 0,
    readResult: () => result({ views, problemKinds, words }),
    chooseFilter,
    setConfirmOpen,
    onShowMatching: props.onShowMatching
  })
  const actions = availableActions({
    readOnly,
    loading,
    embedded,
    hasRows: A.isReadonlyArrayNonEmpty(rows),
    summaryAction: props.summaryAction,
    onMatchColumn: props.onMatchColumn
  })
  const noun = props.noun[1]
  // The tabs say the caller's words (`words`), and the table's caption follows them.
  const activeLabel = O.map(
    A.findFirst(work, (item) => O.contains(activeKind, item.kind.id)),
    (item) => item.kind.label
  )
  const statusCaption = `${props.title}: ${ReviewText.word(filterWord(words, filter))}`
  const countCaption = say(c.CountNoun.make({ count: ordered.length, one: props.noun[0], many: noun }))
  const caption = O.match(activeLabel, {
    onNone: () => `${statusCaption}, ${countCaption}`,
    onSome: (label) => `${statusCaption}, ${label}, ${countCaption}`
  })
  const held = notImported(counts)

  const empty = (
    <ReviewFiltersEmpty
      hasRows={A.isReadonlyArrayNonEmpty(rows)}
      filter={filter}
      search={search}
      counts={counts}
      activeLabel={activeLabel}
      noun={noun}
      emptyAction={props.emptyAction}
      next={() => step(false)}
      showAll={() => chooseFilter("All")}
    />
  )

  const undoButton = useHistoryButtons({ region, readOnly, narrow, run: regionTable.run })

  const filterGroup = (
    <ReviewFiltersTabs filter={filter} counts={counts} words={words} narrow={narrow} chooseFilter={chooseFilter} />
  )

  const columnsMenu = (
    <ReviewTableOptionsColumns table={table} columns={columns} onShowMatching={props.onShowMatching} narrow={narrow} />
  )

  // The rows that will not be imported, as a file with a reason on each line: written out when the person asks for
  // it, never while they decide. Nothing to download while none is held.
  const saveHeld = () =>
    region.saveNotImported({
      fileName: heldFileName,
      deliver: props.deliverHeldCsv,
      headings: props.heldCsvHeadings,
      reader: reader.words
    })
  const downloading = useAtomValue(region.downloading)
  const heldDownload = { held, downloading, saveHeld }
  const download = <ReviewImportDownload {...heldDownload} narrow={narrow} />

  const panels = useReviewPanels({
    region,
    regionTable,
    activity: props.activity,
    explain: props.explain,
    ui: own,
    loading,
    narrow
  })
  const finished = isPrimaryDone(main)
  const importButtonNode = actions.canImport ? (
    <ReviewImportAction
      main={main}
      ready={counts.ready}
      held={held}
      importing={importing}
      narrow={narrow}
      waits={waits}
      confirmOpen={confirmOpen}
      buttonRef={importButton}
      onPress={pressMain}
      emptyAction={props.emptyAction}
    />
  ) : null

  const titleLine = (
    <ReviewHeadingSummary
      summary={props.summary}
      counts={counts}
      filter={filter}
      narrow={narrow}
      chooseFilter={chooseFilter}
      initialFilter={O.match(opened, { onNone: () => "Needs", onSome: (opened) => opened.filter })}
      action={actions.summaryAction}
    />
  )

  const tally = (
    <ReviewImportTally
      mode={props.mode}
      counts={counts}
      words={words}
      readOnly={readOnly}
      readOnlyNote={props.readOnlyNote}
      loading={loading}
    />
  )
  const heading = <ReviewHeading title={props.title} titleId={titleId} embedded={embedded} />
  const failureNode = O.map(failure, (reason) => <ReviewHeadingFailure {...reason} narrow={narrow} />)

  const tableNode = (
    <ReviewGrid
      table={table}
      framed
      loading={loading}
      caption={caption}
      empty={empty}
      onMatch={actions.onMatchColumn}
      cellEditor={cellEditor}
    />
  )

  const confirmStep = (
    <ReviewImportConfirmation
      mode={props.mode}
      main={main}
      counts={counts}
      views={views}
      words={words}
      noun={props.noun}
      narrow={narrow}
      confirmOpen={confirmOpen}
      setConfirmOpen={setConfirmOpen}
      backToImport={backToImport}
      confirm={confirm}
      lookAt={lookAt}
      download={heldDownload}
    />
  )

  const wide = Layout.is.Wide(layout)
  return (
    <section
      ref={region.attach}
      data-review-region={region.id}
      aria-labelledby={titleId}
      className="flex h-full min-h-0 flex-col"
    >
      {narrow ? (
        <NarrowReview
          heading={heading}
          loading={loading}
          failure={failureNode}
          columns={columnsMenu}
          actions={panels.buttons}
          filters={filterGroup}
          undo={undoButton}
          caption={caption}
          empty={empty}
          cellEditor={cellEditor}
          waits={waits}
          finished={finished}
          tally={tally}
          said={said}
          action={importButtonNode}
        />
      ) : (
        <WideReview
          heading={heading}
          loading={loading}
          failure={failureNode}
          summary={titleLine}
          wide={wide}
          readOnly={readOnly}
          noun={noun}
          search={search}
          onSearch={searchRows}
          views={filterGroup}
          history={undoButton}
          columns={columnsMenu}
          region={region}
          table={table}
          download={download}
          panels={panels.buttons}
          importAction={importButtonNode}
          items={work}
          active={activeKind}
          onPick={pickKind}
          mode={listMode}
          tableNode={tableNode}
          tally={tally}
          said={said}
          needs={counts.needs}
          filter={filter}
          chooseFilter={chooseFilter}
          next={() => step(false)}
        />
      )}
      {panels.sheets}
      {confirmStep}
    </section>
  )
}
