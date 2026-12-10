/**
 * Where a review starts, and its decisions as plain data: what is kept, and what comes back after a refresh. The
 * history behind them is never plain data here: after a refresh it comes from the caller's recorded steps.
 * Read by its key, `@inventory/review/Draft/DraftStart.rules`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import type { ReviewRow } from "../Region/values/ReviewRow.value.ts"
import { ReviewDecision } from "./values/ReviewDecision.value.ts"
import { ReviewState } from "./values/ReviewState.value.ts"
import type { SavedDecisions } from "./values/SavedDecisions.value.ts"

/**
 * The review state before a row has been changed.
 *
 * @category constructors
 */
export const emptyState: ReviewState = ReviewState.empty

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
