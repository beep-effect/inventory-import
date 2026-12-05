/**
 * The review region draws the table or phone queue, counts, and import controls.
 * The caller owns the decisions. The region hands back each action and the resulting state.
 *
 * @packageDocumentation
 */

import { useAtomMount, useAtomSet, useAtomSubscribe, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import {
  CheckIcon,
  CircleHelpIcon,
  Columns3Icon,
  DownloadIcon,
  HistoryIcon,
  LoaderCircleIcon,
  Redo2Icon,
  Rows2Icon,
  Rows3Icon,
  SearchIcon,
  Undo2Icon
} from "lucide-react"
import * as React from "react"

import { byId } from "@beep/browser/Dom"
import { platform } from "@beep/browser/Window"
import { withStatics } from "@beep/schema/SchemaUtils"

import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@inventory/ui/components/alert-dialog"
import { Button } from "@inventory/ui/components/button"
import { DataTableFacetedFilter } from "@inventory/ui/components/data-table/data-table-faceted-filter"
import { DataTableViewOptions } from "@inventory/ui/components/data-table/data-table-view-options"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from "@inventory/ui/components/dropdown-menu"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@inventory/ui/components/empty"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@inventory/ui/components/input-group"
import { Separator } from "@inventory/ui/components/separator"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@inventory/ui/components/sheet"
import { Skeleton } from "@inventory/ui/components/skeleton"
import { Spinner } from "@inventory/ui/components/spinner"
import { ToggleGroup, ToggleGroupItem } from "@inventory/ui/components/toggle-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@inventory/ui/components/tooltip"
import { useDataTable } from "@inventory/ui/hooks/use-data-table"

import { Primary, confirmLine, heldLineFor, primary, result } from "../Draft/Confirm.rules.ts"
import { filterWord, importSummaryFor } from "../Draft/DraftWords.rules.ts"
import { ReviewText } from "../Draft/ReviewText.rules.ts"
import type { Act } from "../Draft/values/Act.value.ts"
import { Action } from "../Draft/values/Action.value.ts"
import { notImported } from "../Draft/values/Counts.value.ts"
import type { HistoryBinding } from "../Draft/values/ReviewHistory.value.ts"
import type { ReviewState } from "../Draft/values/ReviewState.value.ts"
import type { RowView } from "../Draft/values/RowView.value.ts"
import { density as keptDensity } from "../Grid/Density.atoms.ts"
import { GridScope } from "../Grid/ReviewGrid.atoms.ts"
import { ReviewGrid } from "../Grid/ReviewGrid.component.tsx"
import { Density } from "../Grid/values/Density.value.ts"
import { ReviewQueue } from "../Queue/ReviewQueue.component.tsx"
import type { UntickedRows } from "../SavedProgress/values/UntickedRows.value.ts"
import { ActivityPanel } from "./ActivityPanel.component.tsx"
import { facetColumn } from "./FacetColumn.rules.ts"
import type { DeliverHeldCsv } from "./HeldDownload.browser.ts"
import { PhoneDrawerLazy } from "./PhoneDrawerLazy.component.tsx"
import { RegionControl, regionControls } from "./RegionControls.catalog.ts"
import { regionLayout } from "./RegionLayout.atoms.ts"
import type { RegionReader } from "./RegionReader.atoms.ts"
import { ReaderScope } from "./RegionReader.atoms.ts"
import { TableScope } from "./RegionTable.atoms.ts"
import type { RegionTable } from "./RegionTable.runtime.ts"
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
import { ToolButton } from "./ToolButton.component.tsx"
import { WorkList } from "./WorkList.component.tsx"
import type { Activity } from "./values/Activity.value.ts"
import { ColumnMatch } from "./values/ColumnMatch.value.ts"
import { FilterId } from "./values/FilterId.value.ts"
import type { ImportResult } from "./values/ImportResult.value.ts"
import { Layout } from "./values/Layout.value.ts"
import type { Problem } from "./values/Problem.value.ts"
import type { ProblemKind } from "./values/ProblemKind.value.ts"
import type { ReviewColumn } from "./values/ReviewColumn.value.ts"
import type { ReviewRow } from "./values/ReviewRow.value.ts"
import type { ReviewWords } from "./values/ReviewWords.value.ts"
import type { RuleFixMode } from "./values/RuleFixMode.value.ts"

// Each union's own guard, made once: these run for every row and every cell.
const isColumnMatchUnmatched = ColumnMatch.guards.Unmatched
const isPrimaryImport = Primary.$is("Import")
const isPrimaryIdle = Primary.$is("Idle")
const isPrimaryDone = Primary.$is("Done")

/** The keys for undo and redo as the person's keyboard says them: Command on a Mac, Ctrl elsewhere. */
// An Apple platform names its keys with symbols. A schema of the platform's name, read with its guard.
const ApplePlatform = S.String.check(S.isPattern(/Mac|iPhone|iPad/)).pipe(
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
const onMac = O.exists(platform(), ApplePlatform.is)
const undoKeys = onMac ? "\u2318Z" : "Ctrl+Z"
const redoKeys = onMac ? "\u21e7\u2318Z" : "Ctrl+Shift+Z"
/** What the region is given: the rows and columns, the decisions and where it hands them, and the caller's words and forms. */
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

/** One table instance: sorting, hidden columns, faceted filters and search come from the data-table parts. */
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

function RegionBody(props: WithTable & { readonly regionTable: RegionTable }) {
  const reader = useAtomValue(ReaderScope.use())
  const say = reader.words.say(regionControls)
  const c = RegionControl.cases
  const { region, table, regionTable } = props
  // On its own page the region has an import button and a confirm step; inside another page it has neither.
  const standalone = RegionMode.$match(props.mode, {
    Standalone: (standalone) => O.some(standalone),
    Embedded: () => O.none()
  })
  const embedded = O.isNone(standalone)
  const importNote = O.flatMap(standalone, (standalone) => O.fromUndefinedOr(standalone.importNote))
  // The caller's sums, when it gave any.
  const totals = O.filter(
    O.flatMap(standalone, (standalone) => O.fromUndefinedOr(standalone.totals)),
    A.isReadonlyArrayNonEmpty
  )
  const importing = O.exists(standalone, (standalone) => standalone.importing === true)
  // Only a region on its own page imports: inside another page the page's own button does.
  const onImport = (done: ImportResult): void =>
    RegionMode.$match(props.mode, {
      Standalone: (standalone) => standalone.onImport(done),
      Embedded: () => undefined
    })
  // Where the caller's rows stand: here when it says nothing.
  const load = O.fromUndefinedOr(props.load)
  const failure = O.flatMap(load, (load) =>
    LoadState.$match(load, {
      Ready: () => O.none(),
      Loading: () => O.none(),
      Failed: (failed) => O.some(failed)
    })
  )
  const cellEditor = O.fromNullishOr(props.cellEditor)
  const grid = useAtomValue(GridScope.use())
  const layout = useAtomValue(regionLayout)
  const narrow = Layout.is.Narrow(layout)
  const titleId = React.useId()
  const loading = O.exists(load, LoadState.$is("Loading"))
  const failed = O.isSome(failure)
  const readOnly = useAtomValue(region.input.readOnly)
  useAtomMount(readOnly ? noKeys : regionTable.keys)
  // After a decision focus goes to the next row that needs one; after an undo, back to the row.
  useAtomSubscribe(regionTable.moves, regionTable.settleSoon)

  const own = useAtomValue(region.ui)
  const change = region.change
  const state = useAtomValue(region.input.decisions)
  const stacks = useAtomValue(
    O.match(region.input.history, { onNone: () => noHistory, onSome: ({ stacks }) => stacks })
  )
  const { activityOpen, whyOpen, confirmOpen, search, said } = own
  const setPicked = (next: O.Option<FilterId>) => change(() => ({ picked: next }))
  const setKind = (next: O.Option<string>) => change(() => ({ kind: next }))
  const setActivityOpen = (next: boolean) => change(() => ({ activityOpen: next }))
  const setWhyOpen = (next: boolean) => change(() => ({ whyOpen: next }))
  const setConfirmOpen = (next: boolean) => change(() => ({ confirmOpen: next }))
  const setSearch = (next: string) => change(() => ({ search: next }))
  const setSplit = (update: (before: HashSet.HashSet<string>) => HashSet.HashSet<string>) =>
    change((before) => ({ split: update(before.split) }))
  const setFacetPicked = (
    update: (before: Atom.Type<Region["ui"]>["facetPicked"]) => Atom.Type<Region["ui"]>["facetPicked"]
  ) => change((before) => ({ facetPicked: update(before.facetPicked) }))

  const problemKinds = useAtomValue(region.input.problemKinds)
  const rows = useAtomValue(region.input.rows)
  const columns = useAtomValue(region.input.columns)
  const words = useAtomValue(region.words)
  const views = useAtomValue(region.views)
  const counts = useAtomValue(region.counts)
  const left = useAtomValue(region.left)
  const opened = useAtomValue(region.opened)
  const filter = useAtomValue(region.filter)
  const work = useAtomValue(region.work)
  const activeKind = useAtomValue(region.activeKind)
  const ordered = useAtomValue(regionTable.ordered)
  const facets = useAtomValue(region.facets)
  const leadInView = useAtomValue(grid.leadInView)
  const listMode = useAtomValue(region.listMode)
  // On the other tabs Import waits too while a decision is open: filled there, it invited skipping every row
  // that still needs the person.
  const waits = narrow
    ? FilterId.is.Needs(filter) && counts.needs > 0
    : !readOnly && (FilterId.is.Needs(filter) ? leadInView : counts.needs > 0)
  // Compact (36 px rows) or comfortable (44 px), remembered in this browser: a preference, not progress.
  const density = useAtomValue(keptDensity)
  const chooseDensity = useAtomSet(keptDensity)
  const main = primary({
    reader: reader.words,
    columns,
    counts,
    noun: props.noun,
    closing: O.flatMap(standalone, (standalone) => O.fromUndefinedOr(standalone.closingLabel)),
    words
  })

  const importButton = React.useRef<HTMLButtonElement>(null)
  const activityReturn = React.useRef<HTMLButtonElement>(null)
  const { run, step } = regionTable

  const chooseFilter = (next: FilterId) => {
    setPicked(O.some(next))
    setKind(O.none())
  }
  // A kind picked on the work list: the table shows it; focus stays on the list, where the arrow keys go on.
  const pickKind = (kindId: string) => {
    setPicked(O.some("Needs"))
    setKind(O.some(kindId))
  }
  const importBlocked = () => O.exists(standalone, (mode) => mode.onImportBlocked?.() === true)
  const pressMain = () =>
    Primary.$match(main, {
      Import: () => {
        if (importBlocked()) return
        if (counts.needs + counts.cannot + counts.out > 0) setConfirmOpen(true)
        else onImport(result({ views, problemKinds, words }))
      },
      // Never offered as a press: an idle button is disabled, and a finished review shows words instead.
      Idle: () => undefined,
      Done: () => undefined,
      Blocked: ({ columnId }) => {
        // On a desk the choice is in the column's own header; on a phone it is in the columns sheet.
        O.match(byId(`review-match-${columnId}`), {
          onSome: (select) => select.focus(),
          onNone: () => props.onShowMatching?.()
        })
      }
    })
  // The confirm step is opened by the import button without being its trigger, so it hands focus back itself.
  const backToImport = (event: Event) => {
    event.preventDefault()
    importButton.current?.focus()
  }
  // From the confirm step, straight to the rows an outcome is made of.
  const lookAt = (next: FilterId) => {
    setConfirmOpen(false)
    chooseFilter(next)
  }
  const confirm = () => {
    setConfirmOpen(false)
    if (!importBlocked()) onImport(result({ views, problemKinds, words }))
  }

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
  const filters: ReadonlyArray<{ readonly id: FilterId; readonly label: string; readonly n: number }> = [
    { id: "Needs", label: words.needs, n: counts.needs },
    // Rows nothing here can fix are not decisions: they have their own tab, shown while there are any.
    ...(counts.cannot > 0 || FilterId.is.Cannot(filter)
      ? [{ id: "Cannot" as const, label: words.cannot, n: counts.cannot }]
      : []),
    { id: "Ready", label: words.ready, n: counts.ready },
    ...(counts.out > 0 || FilterId.is.Out(filter) ? [{ id: "Out" as const, label: words.out, n: counts.out }] : []),
    // Rows already in the system have their own tab while there are any, so the tabs add up to All.
    ...(counts.stored > 0 || FilterId.is.Stored(filter)
      ? [{ id: "Stored" as const, label: words.stored, n: counts.stored }]
      : []),
    { id: "All", label: words.all, n: counts.total }
  ]
  const wordStep = (step: { readonly label: string; readonly notice: O.Option<RegionControl> }): string =>
    O.match(step.notice, { onNone: () => step.label, onSome: say })
  const lastStep = O.isNone(region.input.history)
    ? O.map(A.last(state.undo), wordStep)
    : O.map(A.head(stacks.undo), wordStep)
  const nextRedo = O.isNone(region.input.history)
    ? O.map(A.last(state.redo), wordStep)
    : O.map(A.head(stacks.redo), wordStep)
  const held = notImported(counts)

  const showAll = (
    <Button variant="link" size="sm" onClick={() => chooseFilter("All")}>
      {say(c.All.make({ count: counts.total }))}
    </Button>
  )
  const empty: React.ReactNode = A.isReadonlyArrayEmpty(rows) ? (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>{say(c.Empty.make({}))}</EmptyTitle>
        <EmptyDescription>{say(c.EmptyNote.make({}))}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>{props.emptyAction}</EmptyContent>
    </Empty>
  ) : (
    <span className="inline-flex items-center gap-1">
      {FilterId.is.Needs(filter) && Str.isEmpty(search)
        ? counts.needs > 0 && O.isSome(activeLabel)
          ? say(c.NoneUnder.make({ label: activeLabel.value }))
          : say(c.Decided.make({}))
        : say(c.NoRows.make({ noun }))}
      {FilterId.is.Needs(filter) && counts.needs > 0 && Str.isEmpty(search) ? (
        <Button variant="link" size="sm" onClick={() => step(false)}>
          {say(c.Next.make({}))}
        </Button>
      ) : (
        showAll
      )}
    </span>
  )

  // Undo and redo, each saying the step it would take back or bring back, and its keys. With nothing to do they stay
  // in place, dimmed, and say so.
  const undoButton = readOnly ? null : (
    <>
      <ToolButton
        label={O.match(lastStep, {
          onNone: () => say(c.Undo.make({})),
          onSome: (step) => say(c.UndoStep.make({ step }))
        })}
        tip={O.match(lastStep, {
          onNone: () => say(c.CannotUndo.make({})),
          onSome: (step) => say(c.UndoShortcut.make({ step: ReviewText.word(step), keys: undoKeys }))
        })}
        narrow={narrow}
        disabled={O.isNone(lastStep)}
        onClick={() => run(Action.cases.Undo.make({}), O.none())}
      >
        <Undo2Icon aria-hidden />
      </ToolButton>
      <ToolButton
        label={O.match(nextRedo, {
          onNone: () => say(c.Redo.make({})),
          onSome: (step) => say(c.RedoStep.make({ step }))
        })}
        tip={O.match(nextRedo, {
          onNone: () => say(c.CannotRedo.make({})),
          onSome: (step) => say(c.RedoShortcut.make({ step: ReviewText.word(step), keys: redoKeys }))
        })}
        narrow={narrow}
        disabled={O.isNone(nextRedo)}
        onClick={() => run(Action.cases.Redo.make({}), O.none())}
      >
        <Redo2Icon aria-hidden />
      </ToolButton>
    </>
  )

  const filterGroup = (
    <ToggleGroup
      type="single"
      variant="outline"
      size={narrow ? "lg" : "sm"}
      aria-label={say(c.ShowRows.make({}))}
      value={FilterId.is.Auto(filter) ? "" : filter}
      onValueChange={(next) => {
        if (FilterId.is(next)) chooseFilter(next)
      }}
      // On a phone the tabs stand apart and wrap onto a second line: every one is on screen, none past its edge.
      {...(narrow ? { spacing: 1, className: "w-full flex-wrap" } : {})}
    >
      {A.map(filters, (entry) =>
        narrow ? (
          // On a phone the count goes under its words. A tab is never narrower than its words ("Needs a decision"
          // is read whole); the tabs of a line share its width.
          <ToggleGroupItem key={entry.id} value={entry.id} className="h-11 min-w-fit flex-1">
            <span className="flex flex-col items-center">
              <span className="leading-4 whitespace-nowrap">{entry.label}</span>
              <span className="text-xs leading-4 text-muted-foreground tabular-nums">
                {reader.formatters.count(entry.n)}
              </span>
            </span>
          </ToggleGroupItem>
        ) : (
          <ToggleGroupItem key={entry.id} value={entry.id}>
            {entry.label}
            <span className="text-muted-foreground tabular-nums">{reader.formatters.count(entry.n)}</span>
          </ToggleGroupItem>
        )
      )}
    </ToggleGroup>
  )

  // Which columns show: the data table's own column toggle, on the review's one table instance. Which file column
  // fed each field is the Match step's to say: the button beside it goes there, amber while a field has no column.
  const unmatched = A.filter(columns, (column) => O.exists(column.match, isColumnMatchUnmatched)).length
  const matchButton =
    props.onShowMatching === undefined ? null : (
      <ToolButton
        label={unmatched > 0 ? say(c.MatchCount.make({ count: unmatched })) : say(c.Matched.make({}))}
        tip={unmatched > 0 ? say(c.MatchHint.make({ count: unmatched })) : say(c.MatchedHint.make({}))}
        variant={unmatched > 0 ? "attention" : "ghost"}
        narrow={narrow}
        onClick={props.onShowMatching}
      >
        <Columns3Icon aria-hidden />
      </ToolButton>
    )
  const columnsMenu = (
    <>
      {narrow ? null : (
        <DataTableViewOptions
          table={table}
          align="end"
          labels={{
            view: say(c.View.make({})),
            trigger: say(c.ViewColumns.make({})),
            dialog: say(c.Columns.make({})),
            search: say(c.SearchColumns.make({})),
            empty: say(c.NoColumns.make({}))
          }}
        />
      )}
      {matchButton}
    </>
  )

  // The data table's own filter control, one per facet, with the review's filter state behind it: the component
  // reads and sets a column's filter value, so it is handed those two over `facetPicked`. The rows are filtered by the
  // region's own atom (`shown`), not by the table.
  const filterMenu = A.isReadonlyArrayEmpty(facets) ? null : (
    <>
      {A.map(facets, (facet) =>
        O.match(O.fromUndefinedOr(table.getColumn(facet.column.id)), {
          onNone: () => null,
          onSome: (column) => (
            <DataTableFacetedFilter
              key={facet.column.id}
              column={facetColumn({
                table,
                column,
                picked: facet.picked,
                pick: (next: unknown) =>
                  setFacetPicked((before) => ({
                    ...before,
                    [facet.column.id]: A.isArray(next) ? A.filter(next, P.isString) : []
                  }))
              })}
              title={facet.column.label}
              labels={{
                dialog: say(c.FacetFilter.make({ field: facet.column.label })),
                empty: say(c.NoFilterResults.make({})),
                clear: say(c.ClearFilters.make({})),
                selected: (count) => say(c.FacetSelected.make({ count })),
                count: reader.formatters.count
              }}
              options={A.map(facet.options, (option) => ({
                label: option.label,
                value: option.key,
                count: option.n
              }))}
              multiple
            />
          )
        })
      )}
    </>
  )

  const densityMenu = (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={say(density === "Compact" ? c.HeightCompact.make({}) : c.HeightComfortable.make({}))}
            >
              {density === "Compact" ? <Rows3Icon aria-hidden /> : <Rows2Icon aria-hidden />}
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>{say(c.Height.make({}))}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          value={density}
          onValueChange={(next) => {
            if (Density.is(next)) chooseDensity(next)
          }}
        >
          <DropdownMenuRadioItem value="Compact">{say(c.Compact.make({}))}</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="Comfortable">{say(c.Comfortable.make({}))}</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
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
  const heldWords = say(c.Download.make({ count: held }))
  const downloadingWords = say(c.Downloading.make({}))
  const heldIcon = downloading ? (
    <LoaderCircleIcon aria-hidden className="animate-spin" />
  ) : (
    <DownloadIcon aria-hidden />
  )
  const download =
    held === 0 && !downloading ? (
      <ToolButton
        label={say(c.DownloadEmpty.make({}))}
        tip={say(c.EverythingImported.make({}))}
        narrow={narrow}
        disabled
      >
        <DownloadIcon aria-hidden />
      </ToolButton>
    ) : (
      <ToolButton
        label={downloading ? downloadingWords : heldWords}
        narrow={narrow}
        aria-busy={downloading}
        disabled={downloading}
        onClick={saveHeld}
      >
        {heldIcon}
      </ToolButton>
    )

  // "Why flagged?": every reason of every flagged row on screen, in the caller's words, in a side panel.
  const flaggedOnScreen = useAtomValue(regionTable.flagged)
  const whyButton =
    props.explain === undefined || loading ? null : (
      <ToolButton
        label={say(c.Why.make({}))}
        tip={say(c.FlagHint.make({ count: flaggedOnScreen.length }))}
        narrow={narrow}
        onClick={() => setWhyOpen(true)}
      >
        <CircleHelpIcon aria-hidden />
      </ToolButton>
    )
  const whyPanel =
    props.explain === undefined ? null : (
      <Sheet open={whyOpen} onOpenChange={setWhyOpen}>
        <SheetContent className="overflow-y-auto" closeLabel={say(c.Close.make({}))}>
          <SheetHeader>
            <SheetTitle>{say(c.Why.make({}))}</SheetTitle>
            <SheetDescription>
              {A.isReadonlyArrayEmpty(flaggedOnScreen)
                ? say(c.NoneFlagged.make({}))
                : say(c.FlagExplain.make({ count: flaggedOnScreen.length }))}
            </SheetDescription>
          </SheetHeader>
          {whyOpen && A.isReadonlyArrayNonEmpty(flaggedOnScreen) ? (
            <div className="px-4 pb-6">{props.explain(flaggedOnScreen)}</div>
          ) : null}
        </SheetContent>
      </Sheet>
    )

  const activityButton =
    props.activity === undefined ? null : (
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

  // Every row that is not imported, the ones already there too: the same number the confirm and the download say.
  const skipped = held
  const importLabel = importing
    ? say(c.Importing.make({ count: counts.ready }))
    : counts.ready > 0 && skipped > 0 && isPrimaryImport(main)
      ? say(c.ImportSkip.make({ count: counts.ready, skipped }))
      : main.label
  // With nothing to import and nothing to decide there is no button to press: the words say so, and the caller's
  // next step (`emptyAction`, "Choose another file") stands beside them.
  const finished = isPrimaryDone(main)
  const idle = isPrimaryIdle(main)
  const importButtonNode =
    readOnly || loading || A.isReadonlyArrayEmpty(rows) || embedded
      ? O.none()
      : O.some(
          finished ? (
            // On a phone the words take two lines rather than push the next step past the screen's edge.
            <span className="flex min-w-0 items-center gap-2">
              <span role="status" className="min-w-0 text-sm leading-tight font-medium">
                {main.label}
              </span>
              <span className="flex flex-none">{props.emptyAction}</span>
            </span>
          ) : (
            <Button
              ref={importButton}
              data-import-button=""
              variant={waits || idle ? "outline" : "default"}
              size={narrow ? "touch" : "sm"}
              className={confirmOpen ? "invisible flex-none" : "flex-none"}
              disabled={importing || idle}
              onClick={pressMain}
            >
              {/* The same words on every tab: only the button's weight says whether a decision waits. While the caller
            writes the import, the button says so: what is written is the server's to decide. */}
              {importing ? <Spinner /> : null}
              {importLabel}
            </Button>
          )
        )

  // The one line under the title: what the run found, and the rules' own fixes when they arrived applied.
  const facts = A.isReadonlyArrayNonEmpty(props.summary) ? props.summary : [say(c.Rows.make({ count: counts.total }))]
  const titleLine = (
    <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
      <span className="min-w-0">{A.join(facts, " · ")}</span>
      {counts.applied === 0 ? null : (
        <Button
          variant="quiet"
          size={narrow ? "touch" : "xs"}
          aria-pressed={FilterId.is.Auto(filter)}
          onClick={() =>
            chooseFilter(
              FilterId.is.Auto(filter)
                ? O.match(opened, { onNone: () => "Needs", onSome: (opened) => opened.filter })
                : "Auto"
            )
          }
        >
          <CheckIcon aria-hidden />
          {say(c.AutoFixed.make({ count: counts.applied }))}
        </Button>
      )}
      {readOnly || loading ? null : props.summaryAction}
    </div>
  )

  // The footer's counts: what will not be imported, what is already there, and the caller's sums.
  const tally = loading
    ? ""
    : readOnly && props.readOnlyNote !== undefined
      ? props.readOnlyNote
      : embedded
        ? ""
        : A.join(
            A.filter(
              [
                heldLineFor(reader.words)(counts, words),
                // The caller's sums are of the rows it will import, so they are said as that.
                // With nothing to import there is nothing to add up.
                ...A.fromOption(
                  O.map(
                    O.filter(totals, () => counts.ready > 0),
                    (totals) =>
                      say(
                        c.ReadyTotal.make({
                          count: counts.ready,
                          totals: A.join(
                            A.map(totals, (total) => `${total.label} ${total.value}`),
                            ", "
                          )
                        })
                      )
                  )
                )
              ],
              Str.isNonEmpty
            ),
            " · "
          )

  // The confirm step's body: what the import carries, by how each row got ready, and the rows it leaves behind as a file.
  const summary = confirmOpen ? (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex flex-wrap gap-2">
        {A.map(
          [
            ["Needs", counts.needs],
            ["Cannot", counts.cannot],
            ["Out", counts.out],
            ["Stored", counts.stored],
            ["Ready", counts.ready]
          ] as const,
          ([id, n]) =>
            n === 0 ? null : (
              <Button key={id} variant="outline" size={narrow ? "touch" : "sm"} onClick={() => lookAt(id)}>
                {say(c.ShowFilter.make({ name: filterWord(words, id), count: n }))}
              </Button>
            )
        )}
      </div>
      <ul className="flex flex-col gap-1">
        {A.map(importSummaryFor(reader.words)(views), (line) => (
          <li key={line.label} className="flex justify-between gap-6">
            <span className="text-muted-foreground">{line.label}</span>
            <span className="tabular-nums">{reader.formatters.count(line.count)}</span>
          </li>
        ))}
      </ul>
      <Button
        variant="outline"
        size={narrow ? "touch" : "sm"}
        disabled={downloading}
        aria-busy={downloading}
        onClick={saveHeld}
      >
        {heldIcon}
        {downloading ? downloadingWords : heldWords}
      </Button>
    </div>
  ) : null

  const searchField = (
    <InputGroup className={Layout.is.Wide(layout) ? "h-8 w-56" : "h-8 max-w-72 min-w-0 flex-1"}>
      <InputGroupAddon>
        <SearchIcon aria-hidden />
      </InputGroupAddon>
      <InputGroupInput
        type="search"
        aria-label={say(c.SearchFor.make({ noun }))}
        placeholder={say(c.Search.make({}))}
        value={search}
        onChange={(event) => {
          setSearch(event.target.value)
          table.setGlobalFilter(event.target.value)
        }}
      />
    </InputGroup>
  )

  const heading = embedded ? (
    <h2 id={titleId} className="min-w-0 truncate text-base font-semibold tracking-tight">
      {props.title}
    </h2>
  ) : (
    <h1 id={titleId} className="min-w-0 truncate text-xl font-semibold tracking-tight">
      {props.title}
    </h1>
  )

  const failureNode = O.match(failure, {
    onNone: () => null,
    onSome: ({ error, onRetry }) => (
      <div className="p-4">
        <Alert variant="destructive" className="max-w-xl">
          <AlertTitle>{say(c.ReviewFailed.make({}))}</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
        {O.match(onRetry, {
          onNone: () => null,
          onSome: (onRetry) => (
            <Button variant="outline" size={narrow ? "touch" : "sm"} className="mt-3" onClick={onRetry}>
              {say(c.Retry.make({}))}
            </Button>
          )
        })}
      </div>
    )
  })

  const tableNode = (
    <ReviewGrid
      table={table}
      framed
      loading={loading}
      caption={caption}
      empty={empty}
      onMatch={readOnly ? undefined : props.onMatchColumn}
      cellEditor={cellEditor}
    />
  )

  // The confirm step's one sentence, the same in the phone's drawer and the dialog: the counts, then the caller's note.
  const confirmDescription = O.match(importNote, {
    onNone: () => confirmLine({ reader: reader.words, counts, noun: props.noun, words }),
    onSome: (note) => `${confirmLine({ reader: reader.words, counts, noun: props.noun, words })} ${note}`
  })

  const confirmStep = narrow ? (
    <React.Suspense fallback={null}>
      <PhoneDrawerLazy
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        onCloseAutoFocus={backToImport}
        title={`${main.label}?`}
        description={confirmDescription}
        footer={
          <>
            <Button size="touch" onClick={confirm}>
              {main.label}
            </Button>
            <Button variant="outline" size="touch" onClick={() => setConfirmOpen(false)}>
              {say(c.Keep.make({}))}
            </Button>
          </>
        }
      >
        <div className="px-4">{summary}</div>
      </PhoneDrawerLazy>
    </React.Suspense>
  ) : (
    <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
      <AlertDialogContent onCloseAutoFocus={backToImport}>
        <AlertDialogHeader>
          <AlertDialogTitle>{main.label}?</AlertDialogTitle>
          <AlertDialogDescription>{confirmDescription}</AlertDialogDescription>
        </AlertDialogHeader>
        {summary}
        <AlertDialogFooter>
          <AlertDialogCancel>{say(c.Keep.make({}))}</AlertDialogCancel>
          <AlertDialogAction onClick={confirm}>{main.label}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )

  const activityPanel =
    props.activity === undefined ? null : (
      <ActivityPanel
        activity={props.activity}
        returnFocus={activityReturn}
        open={activityOpen}
        onOpenChange={setActivityOpen}
        narrow={narrow}
      />
    )

  if (narrow) {
    return (
      <>
        <section
          ref={region.attach}
          data-review-region={region.id}
          aria-labelledby={titleId}
          className="flex h-full min-h-0 flex-col"
        >
          <div className="flex flex-none items-center gap-1 px-4 pt-2 pb-1">
            <div className="min-w-0 flex-1">{heading}</div>
            {loading || failed ? null : columnsMenu}
            {whyButton}
            {activityButton}
          </div>
          {failed ? (
            failureNode
          ) : (
            <>
              <div className="flex-none px-4 pb-2">{loading ? <Skeleton className="h-11 w-full" /> : filterGroup}</div>
              <ReviewQueue
                deciding={FilterId.is.Needs(filter) || (FilterId.is.Cannot(filter) && counts.blocked > 0)}
                blocked={FilterId.is.Cannot(filter)}
                progress={
                  FilterId.is.Cannot(filter)
                    ? { total: counts.blocked, left: counts.blocked }
                    : { total: O.match(opened, { onNone: () => left, onSome: (opened) => opened.decisions }), left }
                }
                onSplit={(groupId) => setSplit((before) => HashSet.add(before, groupId))}
                undo={undoButton}
                loading={loading}
                caption={caption}
                empty={empty}
                cellEditor={cellEditor}
              />
              <div className="flex h-16 flex-none items-center gap-2 px-4">
                <p
                  role="status"
                  // A finished review's words need the line: the counts are then read out only.
                  className={
                    waits || finished
                      ? "sr-only"
                      : "line-clamp-2 min-w-0 flex-1 text-sm leading-tight text-muted-foreground tabular-nums"
                  }
                >
                  {tally}
                </p>
                {finished ? null : <span className="flex-1" />}
                <span role="status" className="sr-only">
                  {said}
                </span>
                {O.match(importButtonNode, { onNone: () => null, onSome: (button) => button })}
              </div>
            </>
          )}
          {activityPanel}
          {whyPanel}
          {confirmStep}
        </section>
      </>
    )
  }

  return (
    <>
      <section
        ref={region.attach}
        data-review-region={region.id}
        aria-labelledby={titleId}
        className="flex h-full min-h-0 flex-col"
      >
        <div className="flex flex-none flex-col px-4 pt-3 pb-2 sm:px-6">
          {heading}
          {loading ? <Skeleton className="mt-1 h-4 w-48" /> : titleLine}
        </div>
        <div className="mx-4 mb-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border sm:mx-6">
          {failed ? (
            failureNode
          ) : (
            <>
              {/* One toolbar. On a desk: the search, then the history and the table's tools at fixed places from the
                  left edge, then the views and the import at the right. A tab that comes or goes ("Left out") or an
                  import button whose count changes moves only what is right of the gap, never Undo, Redo or Columns
                  under the pointer. Short of room (a tablet) it takes two lines: the search and the import, then the
                  views and the tools, the tools at the line's right end. */}
              <div className="flex flex-none flex-wrap items-center gap-2 border-b px-3 py-1">
                {loading ? <Skeleton className="h-8 w-56" /> : searchField}
                {Layout.is.Wide(layout) ? (
                  <>
                    <div className="flex flex-none items-center gap-1">
                      {readOnly ? null : <Separator orientation="vertical" className="mx-1 h-6" />}
                      {undoButton}
                      <Separator orientation="vertical" className="mx-1 h-6" />
                      {loading ? null : columnsMenu}
                      {loading ? null : filterMenu}
                      {densityMenu}
                      {loading ? null : download}
                      {whyButton}
                      {activityButton}
                    </div>
                    <div className="ml-auto flex min-w-0 items-center gap-2">
                      {loading ? <Skeleton className="h-8 w-72" /> : filterGroup}
                      {O.match(importButtonNode, {
                        onNone: () => null,
                        onSome: (button) => <span className="flex">{button}</span>
                      })}
                    </div>
                  </>
                ) : (
                  <>
                    <span className="ml-auto flex flex-none">
                      {O.match(importButtonNode, { onNone: () => null, onSome: (button) => button })}
                    </span>
                    <div className="flex w-full items-center gap-1">
                      {loading ? <Skeleton className="h-8 w-72" /> : filterGroup}
                      <span className="flex-1" />
                      <Separator orientation="vertical" className="mx-1 h-6" />
                      {undoButton}
                      {readOnly ? null : <Separator orientation="vertical" className="mx-1 h-6" />}
                      {loading ? null : columnsMenu}
                      {loading ? null : filterMenu}
                      {densityMenu}
                      {loading ? null : download}
                      {whyButton}
                      {activityButton}
                    </div>
                  </>
                )}
              </div>
              {O.contains(listMode, "Chips") ? (
                <WorkList items={work} active={activeKind} onPick={pickKind} mode="Chips" />
              ) : null}
              <div className="flex min-h-0 flex-1">
                {O.contains(listMode, "Rail") ? (
                  <WorkList items={work} active={activeKind} onPick={pickKind} mode="Rail" />
                ) : null}
                <div className="flex min-h-0 min-w-0 flex-1 flex-col">{tableNode}</div>
              </div>
              <div className="flex min-h-8 flex-none items-center gap-3 border-t px-3 py-1 text-sm">
                <p role="status" className="min-w-0 flex-1 text-muted-foreground tabular-nums">
                  {tally}
                </p>
                <span role="status" className="sr-only">
                  {said}
                </span>
                {readOnly || loading || counts.needs === 0 ? null : (
                  <>
                    <span className="flex-none text-muted-foreground tabular-nums">
                      {/* Rows, as the tab counts them: a group of the same fix settles several in one press. */}
                      {say(c.Remaining.make({ count: counts.needs }))}
                    </span>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="xs"
                          className="flex-none"
                          onClick={() => {
                            if (!FilterId.is.Needs(filter)) chooseFilter("Needs")
                            requestAnimationFrame(() => step(false))
                          }}
                        >
                          {say(c.Next.make({}))}
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{say(c.DecisionKeys.make({}))}</TooltipContent>
                    </Tooltip>
                  </>
                )}
              </div>
            </>
          )}
        </div>
        {activityPanel}
        {whyPanel}
        {confirmStep}
      </section>
    </>
  )
}
