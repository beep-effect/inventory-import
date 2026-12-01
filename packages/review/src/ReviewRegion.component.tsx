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
  Redo2Icon,
  Rows2Icon,
  Rows3Icon,
  SearchIcon,
  Undo2Icon
} from "lucide-react"
import * as React from "react"

import { byId } from "@beep/browser/Dom.browser"
import { platform } from "@beep/browser/Window.browser"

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

import { Primary, confirmLine, heldLine, primary, result } from "./Draft/Confirm.rules.ts"
import { importSummary } from "./Draft/DraftWords.rules.ts"
import { ReviewText } from "./Draft/ReviewText.rules.ts"
import type { Act } from "./Draft/values/Act.value.ts"
import { Action } from "./Draft/values/Action.value.ts"
import { notImported } from "./Draft/values/Counts.value.ts"
import type { HistoryBinding } from "./Draft/values/ReviewHistory.value.ts"
import { ReviewHistory } from "./Draft/values/ReviewHistory.value.ts"
import type { ReviewState } from "./Draft/values/ReviewState.value.ts"
import type { RowView } from "./Draft/values/RowView.value.ts"
import { density as keptDensity } from "./Grid/Density.atoms.ts"
import { GridScope } from "./Grid/ReviewGrid.atoms.ts"
import { ReviewGrid } from "./Grid/ReviewGrid.component.tsx"
import { Density } from "./Grid/values/Density.value.ts"
import { ReviewQueue } from "./Queue/ReviewQueue.component.tsx"
import { PhoneDrawerLazy } from "./Region/PhoneDrawerLazy.component.tsx"
import { regionLayout } from "./Region/RegionLayout.atoms.ts"
import type { CellEditor, RowAction } from "./Region/ReviewRegion.rules.ts"
import { LoadState, RegionMode } from "./Region/ReviewRegion.rules.ts"
import type { Activity } from "./Region/values/Activity.value.ts"
import { ColumnMatch } from "./Region/values/ColumnMatch.value.ts"
import { FilterId } from "./Region/values/FilterId.value.ts"
import type { ImportResult } from "./Region/values/ImportResult.value.ts"
import { Layout } from "./Region/values/Layout.value.ts"
import type { Problem } from "./Region/values/Problem.value.ts"
import type { ProblemKind } from "./Region/values/ProblemKind.value.ts"
import type { ReviewColumn } from "./Region/values/ReviewColumn.value.ts"
import type { ReviewRow } from "./Region/values/ReviewRow.value.ts"
import type { ReviewWords } from "./Region/values/ReviewWords.value.ts"
import type { RuleFixMode } from "./Region/values/RuleFixMode.value.ts"
import { ruleFixModes } from "./Region/values/RuleFixMode.value.ts"
import type { Region, RegionInput, RegionTable } from "./ReviewRegion.atoms.ts"
import { RegionScope, TableScope } from "./ReviewRegion.atoms.ts"
import type { UntickedRows } from "./SavedProgress/values/UntickedRows.value.ts"
import { WorkList } from "./internal/WorkList.tsx"
import { facetColumn } from "./internal/facetColumn.ts"
import { ActivityPanel } from "./internal/region/ActivityPanel.tsx"
import { ToolButton } from "./internal/region/ToolButton.tsx"

// Each union's own guard, made once: these run for every row and every cell.
const isColumnMatchUnmatched = ColumnMatch.guards.unmatched
const isPrimaryImport = Primary.$is("Import")
const isPrimaryIdle = Primary.$is("Idle")
const isPrimaryDone = Primary.$is("Done")

const whole = new Intl.NumberFormat("en-US")
/** The keys for undo and redo as the person's keyboard says them: Command on a Mac, Ctrl elsewhere. */
// An Apple platform names its keys with symbols. A schema of the platform's name, read with its guard.
const ApplePlatform = S.String.check(S.isPattern(/Mac|iPhone|iPad/))
const onMac = O.exists(platform(), S.is(ApplePlatform))
const undoKeys = onMac ? "\u2318Z" : "Ctrl+Z"
const redoKeys = onMac ? "\u21e7\u2318Z" : "Ctrl+Shift+Z"
/** No keys while the region is only looking. */
const noKeys: Atom.Atom<void> = Atom.readable(() => undefined)
const noHistory = Atom.make(ReviewHistory.make({ undo: [], redo: [] }))

// What a caller that says nothing is taken to say, each an atom as the caller's own would be.
/** No rule to check a typed value with. */
const noRecheck: RegionInput["recheck"] = Atom.make(O.none())
/** No answer of the caller's own on a row. */
const noRowAction: RegionInput["rowAction"] = Atom.make(O.none())
/** The person may decide. */
const deciding: RegionInput["readOnly"] = Atom.make(false)
/** Nobody takes the acts: a caller that keeps the decisions itself needs only the state. */
const noActs: RegionInput["onAct"] = Atom.writable(
  () => undefined,
  () => undefined
)
/** The rules' fixes are proposals. */
const proposes: RegionInput["ruleFixes"] = Atom.make<RuleFixMode>(ruleFixModes.propose)
/** The region's own words. */
const ownWords: RegionInput["words"] = Atom.make({})

/** What the region is given: the rows and columns, the decisions and where it hands them, and the caller's words and forms. */
export type ReviewRegionProps = {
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
  readonly onState: Atom.Writable<unknown, ReviewState>
  /** Where the caller keeps the rows unticked in each fix group. */
  readonly unticked?: Atom.Writable<UntickedRows>
  /**
   * Where the region hands each press that changed something as one act: its step, made once at the press, and its
   * rows (`Act`). Undo and redo hand on no act. Without it the acts go nowhere.
   */
  readonly onAct?: Atom.Writable<unknown, Act>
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
  /**
   * What happens to the rules' own lossless fixes (`row.applied`). "propose" (the default) asks first: they are
   * proposals the person takes in one click, counted under Needs you until then. "apply" puts them in force on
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
 * (`onState`) and as one act with its step and its rows (`onAct`), and whoever keeps the decisions takes it from there.
 */
export function ReviewRegion(props: ReviewRegionProps) {
  const {
    recheck = noRecheck,
    ruleFixes = proposes,
    words = ownWords,
    rowAction = noRowAction,
    readOnly = deciding,
    onAct = noActs
  } = props
  const id = React.useId()
  return (
    <RegionScope.Provider
      value={{
        rows: props.rows,
        columns: props.columns,
        recheck,
        decisions: props.decisions,
        onState: props.onState,
        ...(props.unticked === undefined ? {} : { unticked: props.unticked }),
        onAct,
        history: O.fromUndefinedOr(props.history),
        problemKinds: props.problemKinds,
        ruleFixes,
        words,
        rowAction,
        readOnly,
        id
      }}
    >
      <RegionWithTable {...props} />
    </RegionScope.Provider>
  )
}

/** One table instance: sorting, hidden columns, faceted filters and search come from the data-table parts. */
function RegionWithTable(props: ReviewRegionProps) {
  const region = useAtomValue(RegionScope.use())
  const { table } = useDataTable({
    data: useAtomValue(region.tableData),
    columns: useAtomValue(region.columnDefs),
    mode: "client",
    initialState: useAtomValue(region.hiddenAtFirst),
    getRowId: (view) => view.row.id
  })
  return (
    <TableScope.Provider value={{ region, table }}>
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
  const narrow = Layout.is.narrow(layout)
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
    ? FilterId.is.needs(filter) && counts.needs > 0
    : !readOnly && (FilterId.is.needs(filter) ? leadInView : counts.needs > 0)
  // Compact (36 px rows) or comfortable (44 px), remembered in this browser: a preference, not progress.
  const density = useAtomValue(keptDensity)
  const chooseDensity = useAtomSet(keptDensity)
  const main = primary({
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
    setPicked(O.some("needs"))
    setKind(O.some(kindId))
  }
  const pressMain = () =>
    Primary.$match(main, {
      Import: () => {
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
    onImport(result({ views, problemKinds, words }))
  }

  const noun = props.noun[1]
  // The tabs say the caller's words (`words`), and the table's caption follows them.
  const activeLabel = O.map(
    A.findFirst(work, (item) => O.contains(activeKind, item.kind.id)),
    (item) => item.kind.label
  )
  const statusCaption = `${props.title}: ${ReviewText.word(FilterId.is.auto(filter) ? words.auto : words[filter])}`
  const countCaption = `${whole.format(ordered.length)} ${ordered.length === 1 ? props.noun[0] : noun}`
  const caption = O.match(activeLabel, {
    onNone: () => `${statusCaption}, ${countCaption}`,
    onSome: (label) => `${statusCaption}, ${label}, ${countCaption}`
  })
  const filters: ReadonlyArray<{ readonly id: FilterId; readonly label: string; readonly n: number }> = [
    { id: "needs", label: words.needs, n: counts.needs },
    // Rows nothing here can fix are not decisions: they have their own tab, shown while there are any.
    ...(counts.cannot > 0 || FilterId.is.cannot(filter)
      ? [{ id: "cannot" as const, label: words.cannot, n: counts.cannot }]
      : []),
    { id: "ready", label: words.ready, n: counts.ready },
    ...(counts.out > 0 || FilterId.is.out(filter) ? [{ id: "out" as const, label: words.out, n: counts.out }] : []),
    // Rows already in the system have their own tab while there are any, so the tabs add up to All.
    ...(counts.stored > 0 || FilterId.is.stored(filter)
      ? [{ id: "stored" as const, label: words.stored, n: counts.stored }]
      : []),
    { id: "all", label: words.all, n: counts.total }
  ]
  const lastStep = O.isNone(region.input.history)
    ? O.map(A.last(state.undo), (step) => step.label)
    : O.map(A.head(stacks.undo), (step) => step.label)
  const nextRedo = O.isNone(region.input.history)
    ? O.map(A.last(state.redo), (step) => step.label)
    : O.map(A.head(stacks.redo), (step) => step.label)
  const held = notImported(counts)

  const showAll = (
    <Button variant="link" size="sm" onClick={() => chooseFilter("all")}>
      Show all {whole.format(counts.total)}
    </Button>
  )
  const empty: React.ReactNode = A.isReadonlyArrayEmpty(rows) ? (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>No rows in this file</EmptyTitle>
        <EmptyDescription>The file has a header and nothing under it.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>{props.emptyAction}</EmptyContent>
    </Empty>
  ) : (
    <span className="inline-flex items-center gap-1">
      {FilterId.is.needs(filter) && Str.isEmpty(search)
        ? counts.needs > 0 && O.isSome(activeLabel)
          ? `Nothing left under ${activeLabel.value}.`
          : "Nothing left to decide."
        : `No ${noun} here.`}
      {FilterId.is.needs(filter) && counts.needs > 0 && Str.isEmpty(search) ? (
        <Button variant="link" size="sm" onClick={() => step(false)}>
          Next problem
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
        label={O.match(lastStep, { onNone: () => "Undo", onSome: (step) => `Undo: ${step}` })}
        tip={O.match(lastStep, {
          onNone: () => "Nothing to undo",
          onSome: (step) => `Undo: ${ReviewText.word(step)} (${undoKeys})`
        })}
        narrow={narrow}
        disabled={O.isNone(lastStep)}
        onClick={() => run(Action.cases.undo.make({}), O.none())}
      >
        <Undo2Icon aria-hidden />
      </ToolButton>
      <ToolButton
        label={O.match(nextRedo, { onNone: () => "Redo", onSome: (step) => `Redo: ${step}` })}
        tip={O.match(nextRedo, {
          onNone: () => "Nothing to redo",
          onSome: (step) => `Redo: ${ReviewText.word(step)} (${redoKeys})`
        })}
        narrow={narrow}
        disabled={O.isNone(nextRedo)}
        onClick={() => run(Action.cases.redo.make({}), O.none())}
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
      aria-label="Show"
      value={FilterId.is.auto(filter) ? "" : filter}
      onValueChange={(next) => {
        if (S.is(FilterId)(next)) chooseFilter(next)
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
              <span className="text-xs leading-4 text-muted-foreground tabular-nums">{whole.format(entry.n)}</span>
            </span>
          </ToggleGroupItem>
        ) : (
          <ToggleGroupItem key={entry.id} value={entry.id}>
            {entry.label}
            <span className="text-muted-foreground tabular-nums">{whole.format(entry.n)}</span>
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
        label={
          unmatched > 0
            ? `Matched columns: ${unmatched} ${unmatched === 1 ? "column" : "columns"} to match`
            : "Matched columns"
        }
        tip={unmatched > 0 ? `${unmatched} to match: open the matched columns` : "Which file column fills each field"}
        variant={unmatched > 0 ? "attention" : "ghost"}
        narrow={narrow}
        onClick={props.onShowMatching}
      >
        <Columns3Icon aria-hidden />
      </ToolButton>
    )
  const columnsMenu = (
    <>
      {narrow ? null : <DataTableViewOptions table={table} align="end" />}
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
            <Button variant="ghost" size="icon-sm" aria-label={`Row height: ${density}`}>
              {density === "compact" ? <Rows3Icon aria-hidden /> : <Rows2Icon aria-hidden />}
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>Row height</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          value={density}
          onValueChange={(next) => {
            if (S.is(Density)(next)) chooseDensity(next)
          }}
        >
          <DropdownMenuRadioItem value="compact">Compact</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="comfortable">Comfortable</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  // The rows that will not be imported, as a file with a reason on each line: written out when the person asks for
  // it, never while they decide. Nothing to download while none is held.
  const saveHeld = () => region.saveNotImported(heldFileName)
  const heldWords = `Download the ${whole.format(held)} ${held === 1 ? "row" : "rows"} not imported (CSV)`
  const download =
    held === 0 ? (
      <ToolButton label="Download the rows not imported" tip="Every row will be imported" narrow={narrow} disabled>
        <DownloadIcon aria-hidden />
      </ToolButton>
    ) : (
      <ToolButton label={heldWords} narrow={narrow} onClick={saveHeld}>
        <DownloadIcon aria-hidden />
      </ToolButton>
    )

  // "Why flagged?": every reason of every flagged row on screen, in the caller's words, in a side panel.
  const flaggedOnScreen = useAtomValue(regionTable.flagged)
  const whyButton =
    props.explain === undefined || loading ? null : (
      <ToolButton
        label="Why flagged?"
        tip={`Why flagged: every reason for the ${flaggedOnScreen.length} flagged ${flaggedOnScreen.length === 1 ? "row" : "rows"} on screen`}
        narrow={narrow}
        onClick={() => setWhyOpen(true)}
      >
        <CircleHelpIcon aria-hidden />
      </ToolButton>
    )
  const whyPanel =
    props.explain === undefined ? null : (
      <Sheet open={whyOpen} onOpenChange={setWhyOpen}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Why flagged?</SheetTitle>
            <SheetDescription>
              {A.isReadonlyArrayEmpty(flaggedOnScreen)
                ? "No row on screen is flagged. Choose another view, or clear the search."
                : `The ${flaggedOnScreen.length} flagged ${flaggedOnScreen.length === 1 ? "row" : "rows"} on screen, each with every reason. Narrow the view or search to ask about fewer.`}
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
        label="Activity"
        tip="Activity: what the review did before you saw it"
        narrow={narrow}
        onClick={() => setActivityOpen(true)}
      >
        <HistoryIcon aria-hidden />
      </ToolButton>
    )

  // Every row that is not imported, the ones already there too: the same number the confirm and the download say.
  const skipped = held
  const importLabel = importing
    ? `Importing ${whole.format(counts.ready)}`
    : counts.ready > 0 && skipped > 0 && isPrimaryImport(main)
      ? `Import ${whole.format(counts.ready)}, skip ${whole.format(skipped)}`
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
  const facts = A.isReadonlyArrayNonEmpty(props.summary) ? props.summary : [`${whole.format(counts.total)} rows`]
  const titleLine = (
    <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
      <span className="min-w-0">{A.join(facts, " · ")}</span>
      {counts.applied === 0 ? null : (
        <Button
          variant="quiet"
          size={narrow ? "touch" : "xs"}
          aria-pressed={FilterId.is.auto(filter)}
          onClick={() =>
            chooseFilter(
              FilterId.is.auto(filter)
                ? O.match(opened, { onNone: () => "needs", onSome: (opened) => opened.filter })
                : "auto"
            )
          }
        >
          <CheckIcon aria-hidden />
          {whole.format(counts.applied)} auto-fixed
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
                heldLine(counts, words),
                // The caller's sums are of the rows it will import, so they are said as that.
                // With nothing to import there is nothing to add up.
                ...A.fromOption(
                  O.map(
                    O.filter(totals, () => counts.ready > 0),
                    (totals) =>
                      `${whole.format(counts.ready)} to import: ${A.join(
                        A.map(totals, (total) => `${total.label} ${total.value}`),
                        ", "
                      )}`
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
            ["needs", counts.needs],
            ["cannot", counts.cannot],
            ["out", counts.out],
            ["stored", counts.stored],
            ["ready", counts.ready]
          ] as const,
          ([id, n]) =>
            n === 0 ? null : (
              <Button key={id} variant="outline" size={narrow ? "touch" : "sm"} onClick={() => lookAt(id)}>
                Show {words[id]} {whole.format(n)}
              </Button>
            )
        )}
      </div>
      <ul className="flex flex-col gap-1">
        {A.map(importSummary(views), (line) => (
          <li key={line.label} className="flex justify-between gap-6">
            <span className="text-muted-foreground">{line.label}</span>
            <span className="tabular-nums">{whole.format(line.count)}</span>
          </li>
        ))}
      </ul>
      <Button variant="outline" size={narrow ? "touch" : "sm"} onClick={saveHeld}>
        <DownloadIcon aria-hidden />
        {heldWords}
      </Button>
    </div>
  ) : null

  const searchField = (
    <InputGroup className={Layout.is.wide(layout) ? "h-8 w-56" : "h-8 max-w-72 min-w-0 flex-1"}>
      <InputGroupAddon>
        <SearchIcon aria-hidden />
      </InputGroupAddon>
      <InputGroupInput
        type="search"
        aria-label={`Search ${noun}`}
        placeholder="Search"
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
          <AlertTitle>The review could not be prepared</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
        {O.match(onRetry, {
          onNone: () => null,
          onSome: (onRetry) => (
            <Button variant="outline" size={narrow ? "touch" : "sm"} className="mt-3" onClick={onRetry}>
              Try again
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
    onNone: () => confirmLine({ counts, noun: props.noun, words }),
    onSome: (note) => `${confirmLine({ counts, noun: props.noun, words })} ${note}`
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
              Keep reviewing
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
          <AlertDialogCancel>Keep reviewing</AlertDialogCancel>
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
                deciding={FilterId.is.needs(filter) || (FilterId.is.cannot(filter) && counts.blocked > 0)}
                blocked={FilterId.is.cannot(filter)}
                progress={
                  FilterId.is.cannot(filter)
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
                {Layout.is.wide(layout) ? (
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
              {O.contains(listMode, "chips") ? (
                <WorkList items={work} active={activeKind} onPick={pickKind} mode="chips" />
              ) : null}
              <div className="flex min-h-0 flex-1">
                {O.contains(listMode, "rail") ? (
                  <WorkList items={work} active={activeKind} onPick={pickKind} mode="rail" />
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
                      {whole.format(counts.needs)} {counts.needs === 1 ? "row" : "rows"} to decide
                    </span>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="xs"
                          className="flex-none"
                          onClick={() => {
                            if (!FilterId.is.needs(filter)) chooseFilter("needs")
                            requestAnimationFrame(() => step(false))
                          }}
                        >
                          Next problem
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>J goes to the next row that needs a decision, K to the one before</TooltipContent>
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
