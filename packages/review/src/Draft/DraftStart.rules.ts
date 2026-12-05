/**
 * Where a review starts, and its decisions as plain data: what is kept, and what comes back after a refresh.
 * Read by its key, `@inventory/review/Draft/DraftStart.rules`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import type { ReviewRow } from "../Region/values/ReviewRow.value.ts"
import { DraftStep } from "./values/DraftStep.value.ts"
import { ReviewDecision } from "./values/ReviewDecision.value.ts"
import { ReviewDraft } from "./values/ReviewDraft.value.ts"
import { ReviewState } from "./values/ReviewState.value.ts"
import type { SavedDecisions } from "./values/SavedDecisions.value.ts"

/**
 * A review with no recorded decisions.
 *
 * @category constructors
 */
export const emptyState: ReviewState = ReviewState.make({ decisions: HashMap.empty() })

/**
 * Where a review starts when the rules' own fixes must be asked first (the default): every `row.applied` fix is
 * held back as a proposal, so nothing from the file is changed until the person takes it.
 *
 * @category constructors
 */
export function proposing(rows: ReadonlyArray<ReviewRow>): ReviewState {
  const decisions = A.filterMap(rows, (row) =>
    A.isReadonlyArrayNonEmpty(row.applied)
      ? Result.succeed([row.id, ReviewDecision.make({ reverted: A.map(row.applied, (fix) => fix.column) })] as const)
      : Result.failVoid
  )
  return ReviewState.make({ decisions: HashMap.fromIterable(decisions) })
}

/**
 * The decisions as plain data, for whoever keeps them: the state's decisions and nothing of its undo history.
 *
 * @category converting
 */
export const saved = (state: ReviewState): SavedDecisions => R.fromEntries(state.decisions)

/**
 * A review started from decisions kept as plain data: the same decisions, and a new undo history.
 *
 * @category converting
 */
export const restored = (decisions: SavedDecisions): ReviewState =>
  ReviewState.make({ decisions: HashMap.fromIterable(R.toEntries(decisions)) })

/**
 * The decisions with their undo and redo history, as plain data that survives JSON: what a page keeps in the browser
 * so a refresh or a closed tab loses neither a decision nor "Undo last step".
 *
 * @category converting
 */
export const toDraft = (state: ReviewState): ReviewDraft =>
  ReviewDraft.make({
    decisions: saved(state),
    undo: A.map(state.undo, DraftStep.fromUndo),
    redo: A.map(state.redo, DraftStep.fromUndo)
  })

/**
 * The review a `toDraft` draft was made from, its undo and redo history with it: undoing after a refresh takes back
 * the last step taken before it.
 *
 * @category converting
 */
export const fromDraft = (draft: ReviewDraft): ReviewState => ({
  decisions: HashMap.fromIterable(R.toEntries(draft.decisions)),
  undo: A.map(draft.undo, DraftStep.toUndo),
  redo: A.map(draft.redo, DraftStep.toUndo)
})
