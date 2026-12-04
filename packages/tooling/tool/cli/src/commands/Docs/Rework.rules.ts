/**
 * Identify original lines and the first-parent commits that removed them, without retaining source text.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as Str from "effect/String"

/**
 * Columns one and three of line-porcelain identify the blamed commit and the line in the requested file.
 *
 * @category converting
 */
export const blameLines = (output: string): ReadonlyArray<{ readonly commit: string; readonly line: number }> =>
  A.flatMap(Str.split(output, "\n"), (line) => {
    const match = /^([0-9a-f]{40}) [0-9]+ ([0-9]+)(?: [0-9]+)?$/.exec(line)
    return match?.[1] === undefined || match[2] === undefined ? [] : [{ commit: match[1], line: Number(match[2]) }]
  })

const step = (units: ReadonlyArray<string>) => {
  const steps = A.filterMap(
    units,
    Filter.fromPredicateOption((id) => {
      const match = /^(goals\/[^/#]+)#(0|[1-9]\d*)$/.exec(id)
      return match?.[1] === undefined || match[2] === undefined
        ? O.none()
        : O.some({ goal: match[1], number: BigInt(match[2]) })
    })
  )
  return steps.length === 1 ? A.head(steps) : O.none()
}

/**
 * Exclude only an unambiguous numbered progression in the same goal.
 *
 * @category predicates
 */
export const laterGoalStep = (input: {
  readonly original: ReadonlyArray<string>
  readonly rewrite: ReadonlyArray<string>
}): boolean => {
  const earlier = step(input.original)
  const later = step(input.rewrite)
  return (
    O.isSome(earlier) &&
    O.isSome(later) &&
    earlier.value.goal === later.value.goal &&
    earlier.value.number < later.value.number
  )
}
