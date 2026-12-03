/**
 * One person on a live screen, on the messy sample: the seeded property of ReviewModelFold.fold.test.ts's part 3, in a
 * file of its own so that Vitest runs it beside the other two long properties (goals/ci-speed, step 16).
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import type { StoryFailure } from "@alchemy.run/domain/Story"

import { sample, stage } from "../support/files.ts"
import { Picks, Presses, RUNS, SEED, addUp, nothingYet, walk, walkStart } from "../support/reviewModelFold.ts"

// The run is the same on every machine: a fixed seed and a fixed run count give the same sequences, and nothing in a
// walk reads the clock or races. So each tally below is the number the seed gives, asserted exactly.

let runs = 0
let tally = nothingYet
let shortest = 90
let longest = 60

it.effect.prop(
  "one person on a live screen: after every press the fold of the model's instances is what `act` holds",
  { picks: Picks, presses: Presses },
  Effect.fnUntraced(function* ({ picks, presses }): Effect.fn.Return<void, StoryFailure> {
    const table = yield* stage(sample("items_messy.csv"))
    const walked = yield* walk(table, { picks: A.take(picks, presses), ...walkStart })
    runs += 1
    shortest = Math.min(shortest, presses)
    longest = Math.max(longest, presses)
    tally = addUp(tally, walked)
    // The translation matches `act` at every press, and the model took every command (the story fails on a
    // rejection and on an event no step names).
    expect(walked.apart).toEqual([])
  }),
  { arbitrary: { runs: RUNS, seed: SEED }, timeout: 600_000 }
)

it("the sequences sent many group acts, took many of them back, and stacked groups and decisions deep", () => {
  expect(runs).toBe(RUNS)
  // The runs pressed from 60 to 89 numbers each: the lengths vary, as the generator says.
  expect([shortest, longest]).toEqual([60, 89])
  // 482 group acts sent (a redo of one is a new one) and 365 taken back by UndoGroup.Command; 515 row acts and 377 row
  // undos. A keep is a row act: it writes the kept row alone.
  expect(tally.groupActs).toBe(482)
  expect(tally.groupUndos).toBe(365)
  expect(tally.rowActs).toBe(515)
  expect(tally.rowUndos).toBe(377)
  // 93 redos pressed: 46 sent a DecideGroup.Command and 47 a DecideRow.Command, so a redo of each kind was a new act of its kind.
  expect(tally.redos).toBe(93)
  expect(tally.groupRedos).toBe(46)
  expect(tally.rowRedos).toBe(47)
  // 19 group acts whose rows got different patches, the case the file's sentence rests on; fifteen groups in force at
  // once, and 67 rows two or more of them named at the same moment.
  expect(tally.splitGroups).toBe(19)
  expect(tally.mostInForce).toBe(15)
  expect(tally.stackedRows).toBe(67)
  // Four decisions deep on one row, and 13 row undos that brought a sealed level back.
  expect(tally.deepest).toBe(4)
  expect(tally.sealedUndos).toBe(13)
  expect(tally.compared).toBe(1808)
  // 3 row acts sent with every row `act` wrote that left their row as it was: the model answered "no change" and
  // recorded nothing. None was on a row a group covers.
  expect(tally.noChange).toBe(3)
  expect(tally.noChangeCovered).toBe(0)
  // Not reached by one person: a group undone behind a later row act on its rows (N1). One history is walked back in
  // order, so the row act is taken back before the group is. Nor any refusal, nor a screen that is behind.
  expect(tally.behindRowActs).toBe(0)
  expect(tally.groupedAfter + tally.notYourStep + tally.noAnswer).toBe(0)
})
