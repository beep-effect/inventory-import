/**
 * Checks that one person’s seeded sequence of review decisions and undos yields the same row values in the model and on
 * the screen, over the odd half of the cases.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"

import { Picks, Presses, RUNS, SEED } from "../support/reviewModelFold.ts"
import { halfCases, halfWalker, onePersonHalves } from "../support/reviewModelFoldHalves.ts"

const cases = halfWalker({ half: "Odd", people: "One", touching: "Named" })

it.effect.prop(
  "one person on a live screen: after every press the fold of the model's instances is what `act` holds (the odd cases)",
  { picks: Picks, presses: Presses },
  cases.property,
  { arbitrary: { runs: RUNS, seed: SEED }, timeout: 600_000 }
)

it("the sequences sent many group acts, took many of them back, and stacked groups and decisions deep (the odd cases)", () => {
  // Offered every case and walked its own, so with the other half every case is walked.
  expect(cases.report()).toEqual({ offered: RUNS, ...halfCases.Odd, tally: onePersonHalves.Odd })
})
