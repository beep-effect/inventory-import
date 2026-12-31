/**
 * One tab sends one review act at a time, using the original id when an answer is lost.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import {
  acknowledgeAct,
  isDecidedSince,
  resumeActs,
  sendNextAct,
  waitingReviewPress
} from "@inventory/catalog-web/Draft/ReviewActQueue.rules"
import { QueuedReviewAct } from "@inventory/catalog-web/Draft/values/QueuedReviewAct.value"
import {
  ActHeld,
  ActNotSaved,
  ActSaved,
  ActSent,
  ActWaiting
} from "@inventory/catalog-web/Draft/values/ReviewActEntry.value"
import { RequestId } from "@inventory/kernel/Ids"

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")
const first = QueuedReviewAct.make({
  commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61"),
  command: UndoGroup.Command.make({ importId, step: "group-2", undo: 2, opening: 0, seen: 3 })
})
const second = QueuedReviewAct.make({
  commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62"),
  command: UndoGroup.Command.make({ importId, step: "group-1", undo: 1, opening: 0, seen: 3 })
})
const waiting = [ActWaiting.make({ act: first }), ActWaiting.make({ act: second })] as const
const firstSent = [ActSent.make({ act: first }), waiting[1]] as const

it("blocks a later group undo until the older send answers", () => {
  expect(sendNextAct(waiting)).toEqual(O.some({ act: first, queue: firstSent }))
  expect(sendNextAct(firstSent)).toEqual(O.none())
  expect(acknowledgeAct(firstSent, second.commandId)).toEqual(firstSent)
  const after = acknowledgeAct(firstSent, first.commandId)
  expect(sendNextAct(after)).toEqual(
    O.some({
      act: second,
      queue: [ActSent.make({ act: second })]
    })
  )
})

it("retries the original id ahead of later acts after the tab reloads", () => {
  expect(sendNextAct(resumeActs(firstSent))).toEqual(O.some({ act: first, queue: firstSent }))
})

// An act the model refused stays where it is, for the person to settle: it is never sent again by itself, nor does it
// hold back the acts after it.
it.each([
  ["held for the person's choice", ActHeld.make({ act: first })],
  ["the model could not save", ActNotSaved.make({ act: first })]
] as const)("an act %s is passed over by the next send and kept as it is", (_, refused) => {
  const queue = [refused, ActWaiting.make({ act: second })] as const
  expect(sendNextAct(queue)).toEqual(O.some({ act: second, queue: [refused, ActSent.make({ act: second })] }))
  expect(resumeActs(queue)).toEqual(queue)
  expect(acknowledgeAct(queue, first.commandId)).toEqual(queue)
})

const group = DecideGroup.Command.make({
  importId,
  step: "group-4",
  label: "2 rows left out",
  opening: 0,
  madeOn: 0,
  seen: 3,
  count: 2,
  patch: '[{"kind":"LeaveOut"}]',
  rows: '[["row-2"],["row-3"]]'
})

it("a group is decided since by a saved undo of another, whose rows its text does not name", () => {
  // Breaks when only acts that name one of the rows count: the group would be saved over the rows the undo put back.
  expect(isDecidedSince({ group, queue: [ActSaved.make({ act: first, change: 4 })] })).toBe(true)
  expect(isDecidedSince({ group, queue: [ActWaiting.make({ act: first })] })).toBe(false)
})

/** The person left rows 2 and 3 out with one press and took it back, and then presses on row 2 as they saw it. */
const pressAfterGroupUndo = ({
  isGroupSaved,
  covered
}: {
  readonly isGroupSaved: boolean
  readonly covered: boolean
}) => {
  const undo = UndoGroup.Command.make({ importId, step: "group-4", undo: 4, opening: 0, seen: 4 })
  const saved = [
    ActSaved.make({ act: QueuedReviewAct.make({ commandId: first.commandId, command: group }), change: 4 }),
    ActSaved.make({ act: QueuedReviewAct.make({ commandId: second.commandId, command: undo }), change: 5 })
  ] as const
  const pressed = QueuedReviewAct.make({
    commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c63"),
    command: DecideRow.Command.make({
      importId,
      row: RowId.make("row-2"),
      step: "row-2",
      sawGroup: covered ? 4 : 0,
      covered,
      asItReads: covered,
      opening: 0,
      saw: 0,
      sawUndone: 0,
      flags: '{"out":true}',
      madeOn: 0,
      label: "Leave out"
    })
  })
  return waitingReviewPress(isGroupSaved ? saved : [saved[1]], pressed).act.command
}

it("a press on a row of a group that was saved and taken back names the undo, and no group over the row", () => {
  // Breaks when a group that was taken back still counts as covering its rows.
  expect(pressAfterGroupUndo({ isGroupSaved: true, covered: false })).toMatchObject({
    sawGroup: 5,
    covered: false,
    asItReads: false
  })
})

it("a press on a row the review still draws under a group is not said to have seen that group's undo", () => {
  // Breaks when every saved group undo counts: the model takes "it reads so already" for a row that no longer does.
  expect(pressAfterGroupUndo({ isGroupSaved: false, covered: true })).toMatchObject({
    sawGroup: 4,
    covered: true,
    asItReads: true
  })
})
