/**
 * Two people on live screens, on the messy sample: part 4 of ReviewModelFold.fold.test.ts, in a file of its own so
 * that Vitest runs it beside the other two long properties (goals/ci-speed, step 16).
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import type { StoryFailure } from "@alchemy.run/domain/Story"

import { sample, stage } from "../support/files.ts"
import {
  Picks,
  Presses,
  RUNS,
  SEED,
  addUp,
  nothingYet,
  twoPeopleTally,
  walk,
  walkStart
} from "../support/reviewModelFold.ts"

// ---------------------------------------------------------------------------------------------------------------
// 4. Two people on live screens
// ---------------------------------------------------------------------------------------------------------------

let twoRuns = 0
let twoTally = nothingYet

it.effect.prop(
  "two people, some presses from a screen that is behind: where `act` has an answer the fold is what it holds, and a refusal is the one the model's checks give",
  { picks: Picks, presses: Presses },
  Effect.fnUntraced(function* ({ picks, presses }): Effect.fn.Return<void, StoryFailure> {
    const table = yield* stage(sample("items_messy.csv"))
    const walked = yield* walk(table, { picks: A.take(picks, presses), ...walkStart, people: "Two" })
    twoRuns += 1
    twoTally = addUp(twoTally, walked)
    // The story names each refusal exactly (GroupedAfter with the group in force, NotYourStep, and for a screen
    // that is behind GroupedSince, DecidedSince or PutBackSince with whose decision is there, NoLongerThere,
    // UndoneSince with whose undo it was, ReviewMovedOn with the last change), asserts nothing new on the row, the
    // group and the import after each, and fails on any other rejection, and on an act it refused that was not
    // foreseen.
    expect(walked.apart).toEqual([])
  }),
  { arbitrary: { runs: RUNS, seed: SEED }, timeout: 600_000 }
)

it("two people met every case: compared presses, no-answer undos, refusals, presses from a screen behind", () => {
  expect(twoRuns).toBe(RUNS)
  // 1,578 presses compared with `act`; 461 group acts sent and 144 taken back; 561 row acts and 327 row undos.
  expect(twoTally.compared).toBe(1578)
  expect(twoTally.groupActs).toBe(461)
  expect(twoTally.groupUndos).toBe(144)
  expect(twoTally.rowActs).toBe(561)
  expect(twoTally.rowUndos).toBe(327)
  // 121 redos pressed: 18 sent a DecideGroup.Command, 95 a DecideRow.Command, and 8 sent nothing (the rows already held what the
  // undone unit gives them, after the other person's presses).
  expect(twoTally.redos).toBe(121)
  expect(twoTally.groupRedos).toBe(18)
  expect(twoTally.rowRedos).toBe(95)
  // 26 group acts of several parts; 23 groups in force at once, and 100 rows named by two or more at one moment.
  expect(twoTally.splitGroups).toBe(26)
  expect(twoTally.mostInForce).toBe(23)
  expect(twoTally.stackedRows).toBe(100)
  // 6 groups undone behind a later row act on their rows (N1): the reference had no answer there, so the model's map
  // was adopted, not compared. Eight decisions deep, and 13 row undos that brought a sealed level back.
  expect(twoTally.behindRowActs).toBe(6)
  expect(twoTally.deepest).toBe(8)
  expect(twoTally.sealedUndos).toBe(13)
  // 21 undos or redos the model took where `act` had no answer (a row named since by someone); 189 undos refused as
  // GroupedAfter, 7 of them a row's undo under a later group in force (Dana's decision, Ana's group over the row,
  // Dana's undo), the rest a group's; and 20 undos refused as NotYourStep.
  expect(twoTally.noAnswer).toBe(21)
  expect(twoTally.groupedAfter).toBe(189)
  expect(twoTally.rowGroupedAfter).toBe(7)
  expect(twoTally.notYourStep).toBe(20)
  // 6 row acts the model answered "no change", recording nothing; 1 of them on a row a group covers (`asItReads`).
  expect(twoTally.noChange).toBe(6)
  expect(twoTally.noChangeCovered).toBe(1)
  // Presses from a screen behind the other person's acts, each answered with nothing recorded before the screen
  // caught up: row acts refused as GroupedSince 65 times, DecidedSince 15, PutBackSince 1, NoLongerThere 6 and
  // UndoneSince 2, and answered "no change" 2 (the same text the row holds, no group since); row undos refused as
  // GroupedSince 58; group acts refused as ReviewMovedOn 27. 26 group undos were sent first from a screen that is
  // behind and refused as ReviewMovedOn, then taken from one that had every change.
  expect(twoTally.behindGroupedSince).toBe(65)
  expect(twoTally.behindDecidedSince).toBe(15)
  expect(twoTally.behindPutBackSince).toBe(1)
  expect(twoTally.behindNoLongerThere).toBe(6)
  expect(twoTally.behindUndoneSince).toBe(2)
  expect(twoTally.behindNoChange).toBe(2)
  expect(twoTally.behindUndoGroupedSince).toBe(58)
  // 7 row undos from a screen that has every group act and not the other person's decision over the sender's on
  // that row, refused as NotYourStep. Of the row acts from a screen behind, 15 said of the row being covered what a
  // screen with every change would not: the word is the stale screen's own.
  expect(twoTally.behindUndoNotYourStep).toBe(7)
  // None from behind an undo on the row: the seed does not reach it (another person decides over the sender's
  // decision and takes that back, both unseen, before the sender's undo). The test "a row's undo from a screen that
  // has not received an undo on the row is held" sends it.
  expect(twoTally.behindUndoUndoneSince).toBe(0)
  expect(twoTally.behindCoveredOtherwise).toBe(15)
  expect(twoTally.behindReviewMovedOn).toBe(27)
  expect(twoTally.behindGroupUndos).toBe(26)
  // Every count above, and no other: the tally the property in ReviewModelFoldChanged.fold.test.ts is compared with.
  expect(twoTally).toEqual(twoPeopleTally)
})
