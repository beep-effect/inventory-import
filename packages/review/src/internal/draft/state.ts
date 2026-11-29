/**
 * Where a review starts, and its decisions as plain data: what is kept, and what comes back after a refresh.
 * The review package's own: `ReviewDraft.rules.ts` hands these on under its own path.
 *
 * @packageDocumentation
 */
import { ReviewDecision } from "@inventory/review/ReviewDecision"
import * as A from "effect/Array"
import * as R from "effect/Record"
import * as HashMap from "effect/HashMap"
import { DraftStep, ReviewDraft } from "@inventory/review/ReviewTypes"
import type { ReviewRow, ReviewState, RowDecision, SavedDecisions, UndoStep } from "@inventory/review/ReviewTypes"

export const emptyState: ReviewState = { decisions: HashMap.empty(), undo: [], redo: [] }

/**
 * Where a review starts when the rules' own fixes must be asked first (the default): every `row.applied` fix is
 * held back as a proposal, so nothing from the file is changed until the person takes it.
 */
export function proposing(rows: ReadonlyArray<ReviewRow>): ReviewState {
  const decisions: Array<readonly [string, RowDecision]> = []
  for (const row of rows) {
    if (A.isReadonlyArrayNonEmpty(row.applied)) {
      decisions.push([row.id, ReviewDecision.make({ reverted: A.map(row.applied, (fix) => fix.column) })])
    }
  }
  return { decisions: HashMap.fromIterable(decisions), undo: [], redo: [] }
}

/** The decisions as plain data, for whoever keeps them: the state's decisions and nothing of its undo history. */
export const saved = (state: ReviewState): SavedDecisions => R.fromEntries(state.decisions)

/** A review started from decisions kept as plain data: the same decisions, and a new undo history. */
export const restored = (decisions: SavedDecisions): ReviewState => ({
  decisions: HashMap.fromIterable(R.toEntries(decisions)),
  undo: [],
  redo: []
})

const toDraftStep = (step: UndoStep): DraftStep =>
  DraftStep.make({
    label: step.label,
    before: A.map(A.fromIterable(step.before), ([rowId, decision]) => [rowId, decision] as const),
    focus: step.focus
  })

const fromDraftStep = (step: DraftStep): UndoStep => ({
  label: step.label,
  before: HashMap.fromIterable(A.map(step.before, ([rowId, decision]) => [rowId, decision] as const)),
  focus: step.focus
})

/**
 * The decisions with their undo and redo history, as plain data that survives JSON: what a page keeps in the browser
 * so a refresh or a closed tab loses neither a decision nor "Undo last step".
 */
export const toDraft = (state: ReviewState): ReviewDraft =>
  ReviewDraft.make({
    decisions: saved(state),
    undo: A.map(state.undo, toDraftStep),
    redo: A.map(state.redo, toDraftStep)
  })

/**
 * The review a `toDraft` draft was made from, its undo and redo history with it: undoing after a refresh takes back
 * the last step taken before it.
 */
export const fromDraft = (draft: ReviewDraft): ReviewState => ({
  decisions: HashMap.fromIterable(R.toEntries(draft.decisions)),
  undo: A.map(draft.undo, fromDraftStep),
  redo: A.map(draft.redo, fromDraftStep)
})
