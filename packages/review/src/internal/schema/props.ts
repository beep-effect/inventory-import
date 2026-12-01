/**
 * The review region's props and the caller's own forms: they hold functions, atoms and React nodes, so they are types.
 * The review package's own: `ReviewRegion.schema.ts` hands these on under its own path.
 *
 * @packageDocumentation
 */

import * as Data from "effect/Data"
import type * as O from "effect/Option"
import type * as Atom from "effect/reactivity/Atom"

import type * as React from "react"

import type { HistoryBinding } from "../../Draft/values/ReviewHistory.value.ts"
import type {
  Act,
  ImportResult,
  Problem,
  ProblemKind,
  ReviewColumn,
  ReviewRow,
  ReviewState
} from "../../ReviewRegion.schema.ts"
import type { UntickedRows } from "../../SavedProgress/values/UntickedRows.value.ts"
import type { Activity } from "./activity.ts"
import type { RuleFixMode } from "./vocabulary.ts"
import type { ReviewWords } from "./words.ts"

/** A sum the caller worked out, with its unit or currency in the value ("Purchase", "$12,480.20"). */
export type Total = { readonly label: string; readonly value: string }

/**
 * Where the caller's rows stand. `Ready`: the rows are here. `Loading`: they are on their way. `Failed`: they could not
 * be prepared, with one sentence that says so and what to try, and the press that tries again when there is one.
 * Holds a function, so a `Data.TaggedEnum` (SF-6); branch with `LoadState.$match`.
 */
export type LoadState = Data.TaggedEnum<{
  readonly Ready: {}
  readonly Loading: {}
  readonly Failed: { readonly error: string; readonly onRetry: O.Option<() => void> }
}>
/** Builds and tells apart where the caller's rows stand. */
export const LoadState = Data.taggedEnum<LoadState>()

/**
 * How the region stands on its page. `Standalone`: it has its own heading, counts and import button, and hands the
 * result to `onImport`. `Embedded`: inside a page that has its own heading, counts and import button (records with a
 * parent: the page's table of orders, the region for the questions on their lines); the title is an `h2`, and the
 * footer keeps Undo but shows neither the region's tally nor an import button: the page's counts decide.
 * Holds functions, so a `Data.TaggedEnum` (SF-6); branch with `RegionMode.$match`.
 */
export type RegionMode = Data.TaggedEnum<{
  readonly Standalone: {
    readonly onImport: (result: ImportResult) => void
    /** One sentence for the confirm step: what the import does to what is already there ("Each row becomes a new item."). */
    readonly importNote?: string
    /**
     * The button's words when no row is ready and none needs a decision, for a caller that can confirm with nothing
     * to add (an import reopened after it created its items). Without it the button says nothing is ready.
     */
    readonly closingLabel?: string
    /**
     * The sums that matter, worked out by the caller from the rows it will import, each with its unit or currency
     * ("Purchase $12,480.20"). Shown in the table's footer beside the counts. Never add different units in one.
     */
    readonly totals?: ReadonlyArray<Total>
    /** True while the caller is writing the import. */
    readonly importing?: boolean
  }
  readonly Embedded: {}
}>
/** Builds and tells apart how the region stands on its page. */
export const RegionMode = Data.taggedEnum<RegionMode>()

/**
 * What the "Why?" of a fix offers. `Applied`: the fix is in force, and this takes it out again (one undo step).
 * `Proposed`: the fix waits, and is taken on this row, on all the rows that wait on it, or by picking one of its
 * values; `onReject` turns it down, when the caller allows that. Holds functions, so a `Data.TaggedEnum` (SF-6);
 * branch with `WhyActions.$match`.
 */
export type WhyActions = Data.TaggedEnum<{
  readonly Applied: { readonly onUndo: () => void }
  readonly Proposed: {
    readonly onAccept: () => void
    /** Present when other rows wait on the same fix. */
    readonly all: O.Option<{ readonly count: number; readonly onAccept: () => void }>
    readonly onPick: (value: string) => void
    /** The proposal is turned down: the file's value stands and the row waits for the person. One undo step. */
    readonly onReject: O.Option<() => void>
  }
}>
/** Builds and tells apart what the "Why?" of a fix offers. */
export const WhyActions = Data.taggedEnum<WhyActions>()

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

/** The caller's form for one cell (`cellEditor`): the button's words, the panel's title, and the form itself. */
export type CellEditor = {
  readonly label: string
  readonly title: string
  /** `save` takes the cell's new text ("" for none) and closes the panel. */
  readonly render: (save: (value: string) => void) => React.ReactNode
}

/** The caller's own answer on one row (`rowAction`): its words in full, and what it does. */
export type RowAction = { readonly label: string; readonly onSelect: () => void }
