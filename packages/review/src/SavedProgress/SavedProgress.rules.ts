/**
 * Whose the saved progress is and where it is kept: the rules this file protects are that progress belongs to one person
 * in one organization (another member, or the same person in another organization, never sees it), that two scopes
 * never share a key, and that the review's decisions are stored and read back with their history. The stored shapes
 * are in `values/`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { fromDraft, toDraft } from "../Draft/DraftStart.rules.ts"
import { DraftStep } from "../Draft/values/DraftStep.value.ts"
import { ReviewDraft } from "../Draft/values/ReviewDraft.value.ts"
import type { ReviewState } from "../Draft/values/ReviewState.value.ts"
import { FileKeeping } from "./values/FileKeeping.value.ts"
import { SavedProgress } from "./values/SavedProgress.value.ts"
import { StoredReview } from "./values/StoredReview.value.ts"
import { StoredStep } from "./values/StoredStep.value.ts"

/**
 * Who the progress belongs to, and which screen. Every part comes from the session, never from the page's address.
 *
 * @category models
 */
export type ProgressScope = {
  readonly organizationId: string
  readonly memberId: string
  readonly screen: string
}

/**
 * The storage key for one scope. Each part is escaped, so two different scopes can never share a key, whatever
 * their ids contain ("a:b" in one part and "c" in the next is not "a" and "b:c").
 *
 * **Example** (Separating IDs that contain the key delimiter)
 *
 * ```ts
 * import { progressKey } from "@inventory/review/SavedProgress/SavedProgress.rules"
 *
 * progressKey({ organizationId: "org:prairie", memberId: "dana", screen: "import" })
 * // => "progress:v1:org%3Aprairie:dana:import"
 * ```
 *
 * @category converting
 */
export const progressKey = (scope: ProgressScope): string =>
  A.join(A.map(["progress", "v1", scope.organizationId, scope.memberId, scope.screen], escapePart), ":")

// Only the separator and the escape character are escaped: injective, and unlike encodeURIComponent it never throws
// (a lone surrogate in an id made it throw; the property test found it).
const escapePart = (part: string): string => Str.replaceAll(":", "%3A")(Str.replaceAll("%", "%25")(part))

/**
 * The progress to keep after a change: what was kept (or a first record), the change over it, and `now`, the time it
 * is saved at, read by the caller from its runtime's clock (the wall clock on the page).
 *
 * @category combinators
 */
export const progressWith = (input: {
  readonly before: O.Option<SavedProgress>
  readonly change: Partial<Omit<SavedProgress, "version" | "savedAt">>
  readonly now: DateTime.Utc
}): O.Option<SavedProgress> => {
  const { now } = input
  return O.match(input.before, {
    onNone: () => O.some(SavedProgress.make({ ...input.change, savedAt: now })),
    onSome: (before) => O.some(SavedProgress.make(Struct.assign(before, { ...input.change, savedAt: now })))
  })
}

/**
 * The time now, as a screen's registry keeps it: the caller's runtime's clock (the catalog's `apiNow`). This package
 * has no runtime of its own that a clock is given to, so the time a write is saved at comes from the caller.
 *
 * @category models
 */
export type NowIn = (registry: AtomRegistry.AtomRegistry) => DateTime.Utc

const toStoredStep = (step: DraftStep): StoredStep =>
  StoredStep.make({
    label: step.label,
    notice: step.notice,
    before: step.before,
    focus: step.focus
  })

const fromStoredStep = (step: StoredStep): DraftStep =>
  DraftStep.make({
    label: step.label,
    notice: step.notice,
    before: step.before,
    focus: step.focus
  })

/**
 * The review region's decisions with their undo and redo history, as stored.
 *
 * @category converting
 */
export const storedReview = (state: ReviewState): StoredReview => {
  const draft = toDraft(state)
  return StoredReview.make({
    decisions: draft.decisions,
    undo: A.map(draft.undo, toStoredStep),
    redo: A.map(draft.redo, toStoredStep)
  })
}

/**
 * A stored review as the region's decisions hold it: where the region starts again, its history with it.
 *
 * @category converting
 */
export const restoredReview = (review: StoredReview): ReviewState =>
  fromDraft(
    ReviewDraft.make({
      decisions: review.decisions,
      undo: A.map(review.undo, fromStoredStep),
      redo: A.map(review.redo, fromStoredStep)
    })
  )

/**
 * No save of a chosen file current, and nothing to say: at first, and once the file is let go.
 *
 * @category constructors
 */
export const notKeeping: FileKeeping = FileKeeping.make({ save: O.none(), notKept: false })

/**
 * A save of a chosen file begun under `ticket`: it is the current one, and nothing is said until it fails.
 *
 * @category constructors
 */
export const keeping = (ticket: symbol): FileKeeping => FileKeeping.make({ save: O.some(ticket), notKept: false })

/**
 * The save begun under `ticket` failed: said only while it is still the current save.
 *
 * @category combinators
 */
export const keepFailed =
  (ticket: symbol) =>
  (now: FileKeeping): FileKeeping =>
    O.contains(now.save, ticket) ? FileKeeping.make({ save: now.save, notKept: true }) : now
