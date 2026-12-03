/**
 * One tab sends one review act at a time, using the original id when an answer is lost.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import { acknowledgeAct, resumeActs, sendNextAct } from "@inventory/catalog-web/Draft/ReviewActQueue.rules"
import { QueuedReviewAct } from "@inventory/catalog-web/Draft/values/QueuedReviewAct.value"
import { ActHeld, ActNotSaved, ActSent, ActWaiting } from "@inventory/catalog-web/Draft/values/ReviewActEntry.value"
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
