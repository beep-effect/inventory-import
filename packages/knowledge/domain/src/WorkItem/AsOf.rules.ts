/**
 * Historical answers for one goal step.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"

import { englishWorkItemAnswer } from "@inventory/knowledge-contract/WorkItemAnswer.catalog"
import { WorkItemAnswer } from "@inventory/knowledge-contract/values/WorkItemAnswer.value"

import { latestClaim, unrefuted } from "./Correction.rules.ts"
import type { Published } from "./WorkItem.state.ts"
import { WorkItemState } from "./WorkItem.state.ts"

type PublishedVersion = Published["versions"][number]

const notKnown = WorkItemAnswer.cases.NotKnown.make({ sentence: englishWorkItemAnswer("NotKnown") })
const withdrawn = WorkItemAnswer.cases.Withdrawn.make({ sentence: englishWorkItemAnswer("Withdrawn") })

const answered = (version: PublishedVersion) =>
  WorkItemAnswer.cases.Answered.make({
    state: version.state,
    reason: version.reason,
    validFrom: version.validFrom,
    recordedAt: version.recordedAt,
    correction: version.correction,
    pointers: A.map(version.support, (source) => source.pointer),
    sentence: englishWorkItemAnswer(version.state)
  })

/**
 * Read the claim valid at one instant using history known by the other instant.
 * Withdrawal closes the entire history, including reads before the withdrawal.
 *
 * @category getters
 */
export const answerAt: {
  /**
   * Data-first. Read a step at two inclusive cutoffs.
   *
   * **Example** (Read an unpublished step)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import { answerAt } from "@inventory/knowledge-domain/WorkItem/AsOf.rules"
   * import { Unpublished } from "@inventory/knowledge-domain/WorkItem/WorkItem.state"
   *
   * const noon = DateTime.makeUnsafe("2026-12-02T12:00:00Z")
   * answerAt(Unpublished.make({}), noon, noon).sentence
   * // => "Not known"
   * ```
   */
  (state: WorkItemState, validAt: DateTime.Utc, knownAt: DateTime.Utc): WorkItemAnswer
  /**
   * Data-last. Fix both cutoffs for a series of steps.
   *
   * **Example** (Ask about noon with the following day's knowledge)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import { answerAt } from "@inventory/knowledge-domain/WorkItem/AsOf.rules"
   * import { Unpublished } from "@inventory/knowledge-domain/WorkItem/WorkItem.state"
   *
   * const noon = DateTime.makeUnsafe("2026-12-02T12:00:00Z")
   * const read = answerAt(noon, DateTime.add(noon, { days: 1 }))
   * read(Unpublished.make({})).sentence
   * // => "Not known"
   * ```
   */
  (validAt: DateTime.Utc, knownAt: DateTime.Utc): (state: WorkItemState) => WorkItemAnswer
} = dual(3, (state: WorkItemState, validAt: DateTime.Utc, knownAt: DateTime.Utc): WorkItemAnswer => {
  if (WorkItemState.guards.Withdrawn(state)) return withdrawn
  if (WorkItemState.guards.Unpublished(state)) return notKnown

  const known = A.filter(state.versions, (v) => DateTime.isLessThanOrEqualTo(v.recordedAt, knownAt))
  const applicable = A.filter(unrefuted(known), (v) => DateTime.isLessThanOrEqualTo(v.validFrom, validAt))
  return A.isArrayNonEmpty(applicable) ? answered(latestClaim(applicable)) : notKnown
})
