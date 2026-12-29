/**
 * What a copy does with a change, from where its build stands.
 *
 * @packageDocumentation
 */

import type { ComparisonChange } from "@inventory/catalog-contract/Comparison/values/ComparisonChange.value"

import type { ApplyOutcome } from "./values/ApplyOutcome.value.ts"
import type { CopyProgress } from "./values/CopyProgress.value.ts"

/**
 * What becomes of the change on this build, before anything is written
 *
 * **Details**
 *
 * A change is for the build it was read for, so one read for another generation, or while the build is still being
 * filled, is superseded. Positions are compared next: a change at or before the build's own is already held, and one
 * that does not follow it directly is a gap. `generation` is the build the change was read for.
 *
 * @category getters
 */
export const outcomeOn = ({
  progress,
  generation,
  change
}: {
  readonly progress: CopyProgress
  readonly generation: CopyProgress["generation"]
  readonly change: ComparisonChange
}): ApplyOutcome => {
  if (progress.generation !== generation || progress.standing === "Filling") {
    return "Superseded"
  }
  if (change.position <= progress.position) {
    return "AlreadyHeld"
  }
  return change.previousPosition === progress.position ? "Applied" : "Gap"
}
