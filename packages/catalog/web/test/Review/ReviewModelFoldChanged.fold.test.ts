/**
 * Checks the two-person review fold when a step names only the rows it actually changed, over the even half of the cases.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"

import { Picks, Presses, RUNS, SEED } from "../support/reviewModelFold.ts"
import { halfCases, halfWalker, twoPeopleHalves } from "../support/reviewModelFoldHalves.ts"

/*
 * Under the reference's touching "Named", a press that writes a row without changing it still names the row, so a
 * later undo over it has no answer and the reference takes the model's map. Under "Changed" only a step that changed
 * a row names it, and the undo keeps its answer. Both properties send every row `act` wrote for three presses in ten
 * and only the rows a press changed for the rest, and compare every press that has an answer.
 *
 * Before the model answered a covered row's no-change press "no change" through `asItReads`, the two translations differed: at 200 runs with this seed, "every row `act` wrote"
 * failed at run 169, a group's typed value kept past its undo by a covered row's no-change act, as in C2. Now the
 * model records nothing for such a press, and the hand-written C2 test shows both translations agreeing on it. These
 * runs reach it too: two covered rows' no-change presses sent with every row `act` wrote (`noChangeCovered`), each
 * answered with nothing recorded, and the fold agreed with `act` after them.
 */
const cases = halfWalker({ half: "Even", people: "Two", touching: "Changed" })

it.effect.prop(
  "two people, some presses from a screen that is behind, a step naming a row only when it changed it: where `act` has an answer the fold is what it holds (the even cases)",
  { picks: Picks, presses: Presses },
  cases.property,
  { arbitrary: { runs: RUNS, seed: SEED }, timeout: 600_000 }
)

it("two people, a step naming a row only when it changed it: compared presses, no-answer presses and refusals (the even cases)", () => {
  // Offered every case and walked its own, so with the other half every case is walked.
  expect(cases.report()).toEqual({ offered: RUNS, ...halfCases.Even, tally: twoPeopleHalves.Even })
})
