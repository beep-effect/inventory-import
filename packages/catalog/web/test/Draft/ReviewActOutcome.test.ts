/**
 * A refusal's disposition belongs to the act that was refused.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"

import { MatchedSince, ReviewMovedOn } from "@inventory/catalog-domain/Import/Import.rejection"
import { GroupedAfter, GroupedSince, UndoneSince } from "@inventory/catalog-domain/Review/Review.rejection"
import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
import { outcomeOf } from "@inventory/catalog-web/Draft/ReviewActOutcome.rules"

it("distinguishes a row press from an undo after an undo, a match, or a group", () => {
  const undone = UndoneSince.make({ by: "member-1", change: 2 })
  const matched = MatchedSince.make({ matching: 2 })
  const grouped = GroupedSince.make({})
  expect(outcomeOf("Row", undone)).toBe("Held")
  expect(outcomeOf("RowUndo", undone)).toBe("HeldThenSentAgain")
  expect(outcomeOf("Row", matched)).toBe("SentAgainWithout")
  expect(outcomeOf("RowUndo", matched)).toBe("HeldThenSentAgain")
  expect(outcomeOf("Row", grouped)).toBe("ByTheGroupsRows")
  expect(outcomeOf("RowUndo", grouped)).toBe("ByTheGroupsRows")
})

it("asks for a fresh group press and retains an undo when a later act is still in force", () => {
  const moved = ReviewMovedOn.make({ last: 5 })
  const covered = GroupedAfter.make({ last: 5 })
  expect(outcomeOf("Group", moved)).toBe("PressAgain")
  expect(outcomeOf("GroupUndo", moved)).toBe("HeldThenSentAgain")
  expect(outcomeOf("GroupUndo", covered)).toBe("StaysUntil")
  expect(outcomeOf("RowUndo", covered)).toBe("StaysUntil")
})

const sample = <R extends S.Constraint>(rejections: ReadonlyArray<R>) =>
  Effect.forEach(
    rejections,
    (rejection) => Arbitrary.sampleEffect(Arbitrary.schema(rejection), { count: 1, seed: 17 }),
    { concurrency: 1 }
  ).pipe(Effect.map(A.flatten))

it.effect(
  "has a disposition for every rejection declared by each of the four commands",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Arbitrary.SampleError> {
    const rows = yield* sample(DecideRow.Command.rejects)
    const rowUndos = yield* sample(UndoRowStep.Command.rejects)
    const groups = yield* sample(DecideGroup.Command.rejects)
    const groupUndos = yield* sample(UndoGroup.Command.rejects)
    expect(A.map(rows, (refusal) => outcomeOf("Row", refusal))).toEqual([
      "NotSaved",
      "NotSaved",
      "NamedAndDropped",
      "NamedAndDropped",
      "NamedAndDropped",
      "ByTheGroupsRows",
      "Held",
      "Held",
      "Held",
      "SentAgainWithout",
      "Held"
    ])
    expect(A.map(rowUndos, (refusal) => outcomeOf("RowUndo", refusal))).toEqual([
      "NotSaved",
      "NotSaved",
      "NamedAndDropped",
      "NamedAndDropped",
      "ByTheGroupsRows",
      "NotSaved",
      "HeldThenSentAgain",
      "HeldThenSentAgain",
      "StaysUntil",
      "NotSaved",
      "NotSaved",
      "NotSaved"
    ])
    expect(A.map(groups, (refusal) => outcomeOf("Group", refusal))).toEqual([
      "NotSaved",
      "NotSaved",
      "NamedAndDropped",
      "NotSaved",
      "NamedAndDropped",
      "PressAgain",
      "PressAgain"
    ])
    expect(A.map(groupUndos, (refusal) => outcomeOf("GroupUndo", refusal))).toEqual([
      "NotSaved",
      "NotSaved",
      "NamedAndDropped",
      "NamedAndDropped",
      "NotSaved",
      "NotSaved",
      "StaysUntil",
      "HeldThenSentAgain"
    ])
  })
)
