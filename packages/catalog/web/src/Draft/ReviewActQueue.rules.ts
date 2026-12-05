/**
 * The order in which a tab sends review acts and retries them after a reload.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Equivalence from "effect/Equivalence"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import type { RequestId } from "@inventory/kernel/Ids"

import { QueuedCommand } from "./values/QueuedCommand.value.ts"
import { QueuedReviewAct } from "./values/QueuedReviewAct.value.ts"
import { ActSent, ActWaiting, ReviewActEntry } from "./values/ReviewActEntry.value.ts"
import { ReviewActSend } from "./values/ReviewActSend.value.ts"

const isRow = QueuedCommand.guards.DecideRow
const targetsRow = QueuedCommand.isAnyOf(["DecideRow", "UndoRowStep"])
const pending = ReviewActEntry.isAnyOf(["Waiting", "Sent"])
const sameRowView = Equivalence.Struct({
  opening: Equivalence.Number,
  madeOn: Equivalence.Number,
  saw: Equivalence.Number,
  sawUndone: Equivalence.Number,
  sawGroup: Equivalence.Number
})

/** Link a new row press to the pending press it follows on the same view of that row. */
export const waitingReviewPress: {
  (act: QueuedReviewAct): (queue: ReadonlyArray<ReviewActEntry>) => ActWaiting
  (queue: ReadonlyArray<ReviewActEntry>, act: QueuedReviewAct): ActWaiting
} = dual(2, (queue: ReadonlyArray<ReviewActEntry>, act: QueuedReviewAct): ActWaiting => {
  const { command } = act
  if (!isRow(command) || O.isSome(command.redoes)) return ActWaiting.make({ act })
  // A group command or an undo on this row breaks the sequence. Other rows can progress independently.
  const prior = A.findLast(queue, ({ act: { command: other } }) =>
    targetsRow(other) ? other.row === command.row : true
  )
  const follows = O.flatMap(prior, (entry) => {
    const previous = entry.act.command
    return pending(entry) && isRow(previous) && sameRowView(previous, command) ? O.some(entry.act.commandId) : O.none()
  })
  return ActWaiting.make({ act, follows })
})

/** Claim the oldest waiting act only when this tab has no send in flight. */
export const sendNextAct = (queue: ReadonlyArray<ReviewActEntry>): O.Option<ReviewActSend> => {
  if (A.some(queue, ReviewActEntry.guards.Sent)) return O.none()
  return O.map(A.findFirst(queue, ReviewActEntry.guards.Waiting), ({ act }) =>
    ReviewActSend.make({
      act,
      queue: A.map(queue, (entry) => (entry.act.commandId === act.commandId ? ActSent.make({ act: entry.act }) : entry))
    })
  )
}

/** Remove the sent act only when its own receipt arrives. Refusals are settled separately. */
export const acknowledgeAct: {
  (commandId: RequestId): (queue: ReadonlyArray<ReviewActEntry>) => ReadonlyArray<ReviewActEntry>
  (queue: ReadonlyArray<ReviewActEntry>, commandId: RequestId): ReadonlyArray<ReviewActEntry>
} = dual(2, (queue: ReadonlyArray<ReviewActEntry>, commandId: RequestId): ReadonlyArray<ReviewActEntry> =>
  A.filter(queue, (entry) => !ReviewActEntry.guards.Sent(entry) || entry.act.commandId !== commandId)
)

/** Persist the row change from this receipt with the next press that explicitly followed it. */
export const applyReviewReceipt: {
  (act: QueuedReviewAct, change: number): (queue: ReadonlyArray<ReviewActEntry>) => ReadonlyArray<ReviewActEntry>
  (queue: ReadonlyArray<ReviewActEntry>, act: QueuedReviewAct, change: number): ReadonlyArray<ReviewActEntry>
} = dual(
  3,
  (queue: ReadonlyArray<ReviewActEntry>, act: QueuedReviewAct, change: number): ReadonlyArray<ReviewActEntry> => {
    const remaining = acknowledgeAct(queue, act.commandId)
    if (!isRow(act.command)) return remaining
    // A no-op records zero. It can still pass on the change an earlier press in this sequence recorded.
    const saw = Math.max(change, act.command.saw)
    return A.map(remaining, (entry) => {
      if (!ReviewActEntry.guards.Waiting(entry) || !O.contains(entry.follows, act.commandId)) return entry
      const { command } = entry.act
      if (!isRow(command) || saw <= command.saw) return ActWaiting.make({ act: entry.act })
      return ActWaiting.make({
        act: QueuedReviewAct.make({
          ...entry.act,
          command: DecideRow.Command.make({ ...command, saw, covered: false, asItReads: false })
        })
      })
    })
  }
)

/** On reload any send can have landed. Requeue it in place with its unchanged command id. */
export const resumeActs = (queue: ReadonlyArray<ReviewActEntry>): ReadonlyArray<ReviewActEntry> =>
  A.map(queue, (entry) => (ReviewActEntry.guards.Sent(entry) ? ActWaiting.make({ act: entry.act }) : entry))
