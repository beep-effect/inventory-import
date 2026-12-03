/**
 * Two people on live screens, a step naming a row only when it changed it: the last of part 4 of
 * ReviewModelFold.fold.test.ts, in a file of its own so that Vitest runs it beside the other two long properties
 * (goals/ci-speed, step 16).
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import type { StoryFailure } from "@alchemy.run/domain/Story"

import { sample, stage } from "../support/files.ts"
import { Picks, Presses, RUNS, SEED, addUp, nothingYet, twoPeopleTally, walk } from "../support/reviewModelFold.ts"

/*
 * Under the reference's touching "Named", a press that writes a row without changing it still names the row, so a
 * later undo over it has no answer and the reference takes the model's map. Under "Changed" only a step that changed
 * a row names it, and the undo keeps its answer. Both properties send every row `act` wrote for three presses in ten
 * and only the rows a press changed for the rest, and compare every press that has an answer.
 *
 * Before the model answered a covered row's no-change press "no change" (`asItReads`, Benjamin, 2026-11-22: "No
 * change, Ana's undo applies"), the two translations differed: at 200 runs with this seed, "every row `act` wrote"
 * failed at run 169, a group's typed value kept past its undo by a covered row's no-change act, as in C2. Now the
 * model records nothing for such a press, and the hand-written C2 test shows both translations agreeing on it. These
 * runs reach it too: two covered rows' no-change presses sent with every row `act` wrote (`noChangeCovered`), each
 * answered with nothing recorded, and the fold agreed with `act` after them. 25 runs.
 */
let changedRuns = 0
let changedTally = nothingYet

it.effect.prop(
  "two people, some presses from a screen that is behind, a step naming a row only when it changed it: where `act` has an answer the fold is what it holds",
  { picks: Picks, presses: Presses },
  Effect.fnUntraced(function* ({ picks, presses }): Effect.fn.Return<void, StoryFailure> {
    const table = yield* stage(sample("items_messy.csv"))
    const walked = yield* walk(table, { picks: A.take(picks, presses), people: "Two", touching: "Changed" })
    changedRuns += 1
    changedTally = addUp(changedTally, walked)
    expect(walked.apart).toEqual([])
  }),
  { arbitrary: { runs: RUNS, seed: SEED }, timeout: 600_000 }
)

it("two people, a step naming a row only when it changed it: compared presses, no-answer presses and refusals", () => {
  expect(changedRuns).toBe(RUNS)
  // The same sequences as the property of two people (ReviewModelFoldTwoPeople.fold.test.ts), so the same presses; at
  // this seed the two references also meet the same presses with an answer (1,578) and without one (21), and every
  // other tally is the same: the one that file holds its own runs to.
  const { compared, noAnswer, ...rest } = changedTally
  const { compared: twoCompared, noAnswer: twoNoAnswer, ...twoRest } = twoPeopleTally
  expect([compared, noAnswer]).toEqual([1578, 21])
  expect([twoCompared, twoNoAnswer]).toEqual([1578, 21])
  expect(rest).toEqual(twoRest)
})
