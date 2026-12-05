/**
 * The order in which a tab sends review acts and retries them after a reload.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import type { RequestId } from "@inventory/kernel/Ids"

import { ActSent, ActWaiting, ReviewActEntry } from "./values/ReviewActEntry.value.ts"
import { ReviewActSend } from "./values/ReviewActSend.value.ts"

/**
 * Claim the oldest waiting act only when this tab has no send in flight.
 *
 * @category getters
 */
export const sendNextAct = (queue: ReadonlyArray<ReviewActEntry>): O.Option<ReviewActSend> => {
  if (A.some(queue, ReviewActEntry.guards.Sent)) return O.none()
  return O.map(A.findFirst(queue, ReviewActEntry.guards.Waiting), ({ act }) =>
    ReviewActSend.make({
      act,
      queue: A.map(queue, (entry) => (entry.act.commandId === act.commandId ? ActSent.make({ act: entry.act }) : entry))
    })
  )
}

/**
 * Remove the sent act only when its own receipt arrives. Refusals are settled separately.
 *
 * @category combinators
 */
export const acknowledgeAct: {
  (commandId: RequestId): (queue: ReadonlyArray<ReviewActEntry>) => ReadonlyArray<ReviewActEntry>
  (queue: ReadonlyArray<ReviewActEntry>, commandId: RequestId): ReadonlyArray<ReviewActEntry>
} = dual(2, (queue: ReadonlyArray<ReviewActEntry>, commandId: RequestId): ReadonlyArray<ReviewActEntry> =>
  A.filter(queue, (entry) => !ReviewActEntry.guards.Sent(entry) || entry.act.commandId !== commandId)
)

/**
 * On reload any send can have landed. Requeue it in place with its unchanged command id.
 *
 * @category combinators
 */
export const resumeActs = (queue: ReadonlyArray<ReviewActEntry>): ReadonlyArray<ReviewActEntry> =>
  A.map(queue, (entry) => (ReviewActEntry.guards.Sent(entry) ? ActWaiting.make({ act: entry.act }) : entry))
