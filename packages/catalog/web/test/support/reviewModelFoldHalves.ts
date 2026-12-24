/**
 * What the long fold properties share: each is walked in two halves, a file each, so that two workers or two
 * runners share its minutes. Both files of a property generate the same cases from the same seed; one walks the cases
 * at an even index and the other those at an odd one, so between them every case is walked once. The one thing not to
 * break: the two halves' tallies add up to what the whole property did, which is written here beside them.
 *
 * @packageDocumentation
 */

import { expect } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import type { StoryFailure } from "@alchemy.run/domain/Story"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { sample } from "./files.ts"
import type { Picks, Presses, Tally } from "./reviewModelFold.ts"
import { RUNS, addUp, nothingYet, walk } from "./reviewModelFold.ts"
import { stage } from "./stage.ts"

/** Which of the generated cases a file walks, by the index each is generated at, from nought. */
const Half = LiteralKit(["Even", "Odd"])
type Half = typeof Half.Type

/** The cases a half walks: how many, and the fewest and the most presses of one. */
interface HalfCases {
  readonly walked: number
  readonly shortest: number
  readonly longest: number
}

/** What a half did: the cases it was offered, those it walked, and what their walks added up to. */
interface HalfReport extends HalfCases {
  readonly offered: number
  readonly tally: Tally
}

/** One generated case: the numbers that pick the presses, and how many of them are pressed. */
interface Generated {
  readonly picks: Picks
  readonly presses: Presses
}

/**
 * Whether a half walks the case it is offered. Among the generated cases it leaves the other half's alone, until a
 * walk of its own has failed. From then on every call is the shrinker's search for the smallest case that fails, and a
 * call left out would pass unread and end the search at a larger one. A call past the generated cases is the
 * shrinker's as well.
 */
export const walksCase = (input: { readonly half: Half; readonly index: number; readonly failed: boolean }): boolean =>
  input.failed || input.index >= RUNS || (input.index % 2 === 0 ? "Even" : "Odd") === input.half

/**
 * The property one file holds over its half of the cases, and the report of what it walked. `property` is given every
 * generated case and passes at once on the other half's.
 */
export const halfWalker = (input: {
  readonly half: Half
  readonly people: "One" | "Two"
  readonly touching: "Named" | "Changed"
}) => {
  const { half, people, touching } = input
  let offered = 0
  let walked = 0
  let shortest = 90
  let longest = 60
  let failed = false
  let tally = nothingYet
  const walkCase = Effect.fnUntraced(function* ({ picks, presses }: Generated): Effect.fn.Return<void, StoryFailure> {
    const table = yield* stage(sample("items_messy.csv"))
    const done = yield* walk(table, { picks: A.take(picks, presses), people, touching })
    walked += 1
    shortest = Math.min(shortest, presses)
    longest = Math.max(longest, presses)
    tally = addUp(tally, done)
    // The translation matches `act` at every press that has an answer. The story names each refusal exactly
    // (GroupedAfter with the group in force, NotYourStep, and for a screen that is behind GroupedSince, DecidedSince
    // or PutBackSince with whose decision is there, NoLongerThere, UndoneSince with whose undo it was, ReviewMovedOn
    // with the last change), asserts nothing new on the row, the group and the import after each, and fails on any
    // other rejection, on an event no step names, and on an act it refused that was not foreseen.
    expect(done.apart).toEqual([])
  })
  return {
    property: (generated: Generated): Effect.Effect<void, StoryFailure> =>
      Effect.suspend((): Effect.Effect<void, StoryFailure> => {
        const index = offered
        offered += 1
        if (!walksCase({ half, index, failed })) return Effect.void
        return Effect.onError(walkCase(generated), () =>
          Effect.sync(() => {
            failed = true
          })
        )
      }),
    report: (): HalfReport => ({ offered, walked, shortest, longest, tally })
  }
}

/**
 * The cases of each half, the same for every long property, since each generates them from the same seed. The lengths
 * vary from 60 to 89 presses, as the generator says.
 */
export const halfCases: { readonly Even: HalfCases; readonly Odd: HalfCases } = {
  Even: { walked: 13, shortest: 60, longest: 89 },
  Odd: { walked: 12, shortest: 60, longest: 88 }
}

/** What the one-person property did over all its cases: what its two halves add up to. */
export const onePersonTally: Tally = {
  // 482 group acts sent (a redo of one is a new one) and 365 taken back by UndoGroup.Command; 515 row acts and 377 row
  // undos. A keep is a row act: it writes the kept row alone.
  groupActs: 482,
  groupUndos: 365,
  rowActs: 515,
  rowUndos: 377,
  // Fifteen groups in force at once, and four decisions deep on one row.
  mostInForce: 15,
  deepest: 4,
  // 93 redos pressed: 46 sent a DecideGroup.Command and 47 a DecideRow.Command, so a redo of each kind was a new act of
  // its kind.
  redos: 93,
  groupRedos: 46,
  rowRedos: 47,
  // 19 group acts whose rows got different patches, the case the fold's sentence rests on, and 67 rows two or more
  // groups in force named at the same moment.
  splitGroups: 19,
  stackedRows: 67,
  // Not reached by one person: a group undone behind a later row act on its rows (N1). One history is walked back in
  // order, so the row act is taken back before the group is.
  behindRowActs: 0,
  // 13 row undos that brought a sealed level back.
  sealedUndos: 13,
  // Every press is compared, and none is refused: the history is one person's.
  compared: 1808,
  noAnswer: 0,
  groupedAfter: 0,
  notYourStep: 0,
  rowGroupedAfter: 0,
  // 3 row acts sent with every row `act` wrote that left their row as it was: the model answered "no change" and
  // recorded nothing. None was on a row a group covers.
  noChange: 3,
  noChangeCovered: 0,
  // One person's screen is never behind.
  behindGroupedSince: 0,
  behindDecidedSince: 0,
  behindPutBackSince: 0,
  behindNoLongerThere: 0,
  behindNoChange: 0,
  behindUndoGroupedSince: 0,
  behindUndoNotYourStep: 0,
  behindUndoUndoneSince: 0,
  behindCoveredOtherwise: 0,
  behindReviewMovedOn: 0,
  behindUndoneSince: 0,
  behindGroupUndos: 0
}

/**
 * What each two-person property did over all its cases: what its two halves add up to. The two press the same
 * sequences and differ only in which steps the reference counts as naming a row. At this seed the two references meet
 * the same presses with an answer and without one, so one tally holds for both.
 */
export const twoPeopleTally: Tally = {
  // 461 group acts sent and 144 taken back; 561 row acts and 327 row undos.
  groupActs: 461,
  groupUndos: 144,
  rowActs: 561,
  rowUndos: 327,
  // 23 groups in force at once, and eight decisions deep.
  mostInForce: 23,
  deepest: 8,
  // 121 redos pressed: 18 sent a DecideGroup.Command, 95 a DecideRow.Command, and 8 sent nothing (the rows already held
  // what the undone unit gives them, after the other person's presses).
  redos: 121,
  groupRedos: 18,
  rowRedos: 95,
  // 26 group acts of several parts, and 100 rows named by two or more groups at one moment.
  splitGroups: 26,
  stackedRows: 100,
  // 6 groups undone behind a later row act on their rows (N1): the reference had no answer there, so the model's map
  // was adopted, not compared. 13 row undos that brought a sealed level back.
  behindRowActs: 6,
  sealedUndos: 13,
  // 1,578 presses compared with `act`, and 21 undos or redos the model took where `act` had no answer (a row named
  // since by someone).
  compared: 1578,
  noAnswer: 21,
  // 189 undos refused as GroupedAfter, 7 of them a row's undo under a later group in force (Dana's decision, Ana's
  // group over the row, Dana's undo), the rest a group's; and 20 undos refused as NotYourStep.
  groupedAfter: 189,
  notYourStep: 20,
  rowGroupedAfter: 7,
  // 6 row acts the model answered "no change", recording nothing; 1 of them on a row a group covers (`asItReads`).
  noChange: 6,
  noChangeCovered: 1,
  // Presses from a screen behind the other person's acts, each answered with nothing recorded before the screen
  // caught up: row acts refused as GroupedSince 65 times, DecidedSince 15, PutBackSince 1 and NoLongerThere 6, and
  // answered "no change" 2 (the same text the row holds, no group since); row undos refused as GroupedSince 58.
  behindGroupedSince: 65,
  behindDecidedSince: 15,
  behindPutBackSince: 1,
  behindNoLongerThere: 6,
  behindNoChange: 2,
  behindUndoGroupedSince: 58,
  // 7 row undos from a screen that has every group act and not the other person's decision over the sender's on
  // that row, refused as NotYourStep.
  behindUndoNotYourStep: 7,
  // None from behind an undo on the row: the seed does not reach it (another person decides over the sender's
  // decision and takes that back, both unseen, before the sender's undo). The test "a row's undo from a screen that
  // has not received an undo on the row is held" sends it.
  behindUndoUndoneSince: 0,
  // Of the row acts from a screen behind, 15 said of the row being covered what a screen with every change would not:
  // the word is the stale screen's own.
  behindCoveredOtherwise: 15,
  // Group acts refused as ReviewMovedOn 27 times, and row acts refused as UndoneSince 2.
  behindReviewMovedOn: 27,
  behindUndoneSince: 2,
  // 26 group undos were sent first from a screen that is behind and refused as ReviewMovedOn, then taken from one that
  // had every change.
  behindGroupUndos: 26
}

/** What each half of a property did. */
interface Halves {
  readonly Even: Tally
  readonly Odd: Tally
}

/**
 * The one-person property's halves, each as its own run printed it. The test of the sums holds them to
 * {@link onePersonTally}.
 */
export const onePersonHalves: Halves = {
  Even: {
    groupActs: 253,
    groupUndos: 211,
    rowActs: 249,
    rowUndos: 188,
    mostInForce: 9,
    deepest: 4,
    redos: 54,
    groupRedos: 28,
    rowRedos: 26,
    splitGroups: 13,
    stackedRows: 29,
    behindRowActs: 0,
    sealedUndos: 3,
    compared: 939,
    noAnswer: 0,
    groupedAfter: 0,
    notYourStep: 0,
    rowGroupedAfter: 0,
    noChange: 1,
    noChangeCovered: 0,
    behindGroupedSince: 0,
    behindDecidedSince: 0,
    behindPutBackSince: 0,
    behindNoLongerThere: 0,
    behindNoChange: 0,
    behindUndoGroupedSince: 0,
    behindUndoNotYourStep: 0,
    behindUndoUndoneSince: 0,
    behindCoveredOtherwise: 0,
    behindReviewMovedOn: 0,
    behindUndoneSince: 0,
    behindGroupUndos: 0
  },
  Odd: {
    groupActs: 229,
    groupUndos: 154,
    rowActs: 266,
    rowUndos: 189,
    mostInForce: 15,
    deepest: 4,
    redos: 39,
    groupRedos: 18,
    rowRedos: 21,
    splitGroups: 6,
    stackedRows: 38,
    behindRowActs: 0,
    sealedUndos: 10,
    compared: 869,
    noAnswer: 0,
    groupedAfter: 0,
    notYourStep: 0,
    rowGroupedAfter: 0,
    noChange: 2,
    noChangeCovered: 0,
    behindGroupedSince: 0,
    behindDecidedSince: 0,
    behindPutBackSince: 0,
    behindNoLongerThere: 0,
    behindNoChange: 0,
    behindUndoGroupedSince: 0,
    behindUndoNotYourStep: 0,
    behindUndoUndoneSince: 0,
    behindCoveredOtherwise: 0,
    behindReviewMovedOn: 0,
    behindUndoneSince: 0,
    behindGroupUndos: 0
  }
}

/**
 * The two-person properties' halves, each as its own run printed it: one pair for both, as {@link twoPeopleTally} is.
 * The test of the sums holds them to it.
 */
export const twoPeopleHalves: Halves = {
  Even: {
    groupActs: 248,
    groupUndos: 79,
    rowActs: 283,
    rowUndos: 175,
    mostInForce: 20,
    deepest: 4,
    redos: 77,
    groupRedos: 12,
    rowRedos: 62,
    splitGroups: 10,
    stackedRows: 49,
    behindRowActs: 3,
    sealedUndos: 3,
    compared: 823,
    noAnswer: 10,
    groupedAfter: 98,
    notYourStep: 8,
    rowGroupedAfter: 7,
    noChange: 3,
    noChangeCovered: 0,
    behindGroupedSince: 43,
    behindDecidedSince: 6,
    behindPutBackSince: 1,
    behindNoLongerThere: 2,
    behindNoChange: 1,
    behindUndoGroupedSince: 37,
    behindUndoNotYourStep: 1,
    behindUndoUndoneSince: 0,
    behindCoveredOtherwise: 7,
    behindReviewMovedOn: 15,
    behindUndoneSince: 0,
    behindGroupUndos: 17
  },
  Odd: {
    groupActs: 213,
    groupUndos: 65,
    rowActs: 278,
    rowUndos: 152,
    mostInForce: 23,
    deepest: 8,
    redos: 44,
    groupRedos: 6,
    rowRedos: 33,
    splitGroups: 16,
    stackedRows: 51,
    behindRowActs: 3,
    sealedUndos: 10,
    compared: 755,
    noAnswer: 11,
    groupedAfter: 91,
    notYourStep: 12,
    rowGroupedAfter: 0,
    noChange: 3,
    noChangeCovered: 1,
    behindGroupedSince: 22,
    behindDecidedSince: 9,
    behindPutBackSince: 0,
    behindNoLongerThere: 4,
    behindNoChange: 1,
    behindUndoGroupedSince: 21,
    behindUndoNotYourStep: 6,
    behindUndoUndoneSince: 0,
    behindCoveredOtherwise: 8,
    behindReviewMovedOn: 12,
    behindUndoneSince: 2,
    behindGroupUndos: 9
  }
}
