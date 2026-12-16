/**
 * Classify origins that predate the separation of a goal's origin, its predecessor and a document's subject.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

/**
 * The history entry recording how the origin command was introduced.
 *
 * @category constants
 */
export const commandHistory = "goals/documents-graph/history/2026-12-03-step-6-origin-command.md"
/**
 * The history entry recording the migration of goal origins.
 *
 * @category constants
 */
export const sweepHistory = "goals/documents-graph/history/2026-12-03-step-6-origin-sweep.md"

/**
 * The only frozen file whose origin migration was ruled.
 *
 * @category constants
 */
export const verdictsOrigin = {
  path: "goals/defaults-at-boundaries/VERDICTS.md",
  before: "1fd163f79a7f6c9f72bc6abd083f0736af87b4727f04bb5225b1495b5da1d133",
  after: "9f7686b16a8a0ead754a93a34f2730bd1b328b38d0d20ba341cdf64d9387c567"
} as const

const carriedGoals: R.ReadonlyRecord<string, string> = {
  "goals/alchemy-off-the-pin/SPEC.md": "goals/reference-grade",
  "goals/ci-cache/SPEC.md": "goals/ci-speed",
  "goals/package-quality-loop/SPEC.md": "goals/quality",
  "goals/quality-shortlist-build/SPEC.md": "goals/package-quality-loop"
}

/**
 * The exploration named in the rulings for these predecessor links.
 *
 * @category constants
 */
export const carriedExploration = "explorations/ideal-architecture"

/** What becomes of the old origin of each type that is not a goal: its subject, or dropped. */
const oldOrigins: R.ReadonlyRecord<string, "drop" | "about"> = {
  Reference: "about",
  Note: "about",
  History: "drop",
  Plan: "drop",
  Research: "drop",
  Capture: "drop"
}

/**
 * What to do with this type's old origin.
 *
 * @category getters
 */
export const originAction = ({
  type,
  value
}: {
  readonly type: unknown
  readonly value: unknown
}): "drop" | "about" | "carry" | undefined => {
  if (type === "Goal") return typeof value === "string" && Str.startsWith("goals/")(value) ? "carry" : undefined
  return typeof type === "string" ? O.getOrUndefined(R.get(oldOrigins, type)) : undefined
}

/**
 * The original value of a ruled carried goal.
 *
 * @category predicates
 */
export const ruledCarry = ({ path, from }: { readonly path: string; readonly from: string }): boolean =>
  O.contains(R.get(carriedGoals, path), from)
