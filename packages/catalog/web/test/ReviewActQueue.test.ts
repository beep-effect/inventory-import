/**
 * One tab sends one review act at a time, using the original id when an answer is lost.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import { RequestId } from "@inventory/kernel/Ids"

import { QueuedReviewAct, ReviewActEntry } from "../src/internal/QueuedReviewAct.schema.ts"
import { acknowledgeAct, resumeActs, sendNextAct } from "../src/internal/reviewActQueue.ts"

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")
const first = QueuedReviewAct.make({
  commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61"),
  command: UndoGroup.Command.make({ importId, step: "group-2", undo: 2, opening: 0, seen: 3 })
})
const second = QueuedReviewAct.make({
  commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62"),
  command: UndoGroup.Command.make({ importId, step: "group-1", undo: 1, opening: 0, seen: 3 })
})
const waiting = [
  ReviewActEntry.make({ act: first, state: "waiting" }),
  ReviewActEntry.make({ act: second, state: "waiting" })
] as const
const firstSent = [ReviewActEntry.make({ act: first, state: "sent" }), waiting[1]] as const

it("blocks a later group undo until the older send answers", () => {
  expect(sendNextAct(waiting)).toEqual(O.some({ act: first, queue: firstSent }))
  expect(sendNextAct(firstSent)).toEqual(O.none())
  expect(acknowledgeAct(firstSent, second.commandId)).toEqual(firstSent)
  const after = acknowledgeAct(firstSent, first.commandId)
  expect(sendNextAct(after)).toEqual(
    O.some({
      act: second,
      queue: [ReviewActEntry.make({ act: second, state: "sent" })]
    })
  )
})

it("retries the original id ahead of later acts after the tab reloads", () => {
  expect(sendNextAct(resumeActs(firstSent))).toEqual(O.some({ act: first, queue: firstSent }))
})
