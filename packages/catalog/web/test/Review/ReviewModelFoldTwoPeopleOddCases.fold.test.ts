/**
 * Checks how two people’s review decisions and undos interact, including a press from a screen that has not caught up,
 * over the odd half of the cases.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"

import { Picks, Presses, RUNS, SEED } from "../support/reviewModelFold.ts"
import { halfCases, halfWalker, twoPeopleHalves } from "../support/reviewModelFoldHalves.ts"

const cases = halfWalker({ half: "Odd", people: "Two", touching: "Named" })

it.effect.prop(
  "two people, some presses from a screen that is behind: where `act` has an answer the fold is what it holds, and a refusal is the one the model's checks give (the odd cases)",
  { picks: Picks, presses: Presses },
  cases.property,
  { arbitrary: { runs: RUNS, seed: SEED }, timeout: 600_000 }
)

it("two people met every case: compared presses, no-answer undos, refusals, presses from a screen behind (the odd cases)", () => {
  // Offered every case and walked its own, so with the other half every case is walked.
  expect(cases.report()).toEqual({ offered: RUNS, ...halfCases.Odd, tally: twoPeopleHalves.Odd })
})
