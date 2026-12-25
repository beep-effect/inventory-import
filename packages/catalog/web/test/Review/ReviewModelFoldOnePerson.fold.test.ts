/**
 * Checks that one person’s seeded sequence of review decisions and undos yields the same row values in the model and on
 * the screen, over the even half of the cases.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"

import { Picks, Presses, RUNS, SEED } from "../support/reviewModelFold.ts"
import { halfCases, halfWalker, onePersonHalves } from "../support/reviewModelFoldHalves.ts"

// The run is the same on every machine: a fixed seed and a fixed run count give the same sequences, and nothing in a
// walk reads the clock or races. So each tally is the number the seed gives, asserted exactly.

const cases = halfWalker({ half: "Even", people: "One", touching: "Named" })

it.effect.prop(
  "one person on a live screen: after every press the fold of the model's instances is what `act` holds (the even cases)",
  { picks: Picks, presses: Presses },
  cases.property,
  { arbitrary: { runs: RUNS, seed: SEED }, timeout: 600_000 }
)

it("the sequences sent many group acts, took many of them back, and stacked groups and decisions deep (the even cases)", () => {
  // Offered every case and walked its own, so with the other half every case is walked.
  expect(cases.report()).toEqual({ offered: RUNS, ...halfCases.Even, tally: onePersonHalves.Even })
})
