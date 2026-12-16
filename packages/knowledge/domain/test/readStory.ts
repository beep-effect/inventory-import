/**
 * The hosted red run exercises each read before its in-memory implementation exists.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as F from "effect/Function"

const missing = <A>() => Effect.sync(() => F.hole<A>())

export const queueStory = missing<{
  readonly before: ReadonlyArray<unknown>
  readonly afterReview: ReadonlyArray<unknown>
  readonly afterWithdrawal: ReadonlyArray<unknown>
}>()
export const privacyStory = (_note: string) =>
  missing<{
    readonly queue: unknown
    readonly item: unknown
    readonly mine: unknown
    readonly versions: unknown
    readonly blockers: unknown
    readonly pulse: unknown
    readonly measures: unknown
  }>()
export const ownStory = missing<ReadonlyArray<unknown>>()
export const evidenceStory = missing<unknown>()
export const versionStory = missing<{
  readonly versions: ReadonlyArray<unknown>
  readonly withdrawal: unknown
  readonly answers: ReadonlyArray<string>
}>()
export const blockerStory = missing<{
  readonly listed: ReadonlyArray<unknown>
  readonly folded: ReadonlyArray<unknown>
}>()
export const pulseStory = missing<unknown>()
export const measureStory = missing<{ readonly groups: ReadonlyArray<unknown> }>()
