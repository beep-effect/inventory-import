/**
 * Checks the two-person review fold when a step names only the rows it actually changed, over the odd half of the cases.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"

import { Picks, Presses, RUNS, SEED } from "../support/reviewModelFold.ts"
import { halfCases, halfWalker, twoPeopleHalves } from "../support/reviewModelFoldHalves.ts"

const cases = halfWalker({ half: "Odd", people: "Two", touching: "Changed" })

it.effect.prop(
  "two people, some presses from a screen that is behind, a step naming a row only when it changed it: where `act` has an answer the fold is what it holds (the odd cases)",
  { picks: Picks, presses: Presses },
  cases.property,
  { arbitrary: { runs: RUNS, seed: SEED }, timeout: 600_000 }
)

it("two people, a step naming a row only when it changed it: compared presses, no-answer presses and refusals (the odd cases)", () => {
  // Offered every case and walked its own, so with the other half every case is walked.
  expect(cases.report()).toEqual({ offered: RUNS, ...halfCases.Odd, tally: twoPeopleHalves.Odd })
})
