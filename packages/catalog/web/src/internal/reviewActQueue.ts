/**
 * The order in which a tab sends review acts and retries them after a reload.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import type { RequestId } from "@inventory/kernel/Ids"

import type { QueuedReviewAct } from "./QueuedReviewAct.schema.ts"
import { ReviewActEntry } from "./QueuedReviewAct.schema.ts"

/** The act to send and the queue with that act marked sent. Persist the latter before sending the former. */
export interface ReviewActSend {
  readonly act: QueuedReviewAct
  readonly queue: ReadonlyArray<ReviewActEntry>
}

/** Claim the oldest waiting act only when this tab has no send in flight. */
export const sendNextAct = (queue: ReadonlyArray<ReviewActEntry>): O.Option<ReviewActSend> => {
  if (A.some(queue, (entry) => entry.state === "sent")) return O.none()
  return O.map(
    A.findFirst(queue, (entry) => entry.state === "waiting"),
    ({ act }) => ({
      act,
      queue: A.map(queue, (entry) =>
        entry.act.commandId === act.commandId ? ReviewActEntry.make({ ...entry, state: "sent" }) : entry
      )
    })
  )
}

/** Remove the sent act only when its own receipt arrives. Refusals are settled separately. */
export const acknowledgeAct: {
  (commandId: RequestId): (queue: ReadonlyArray<ReviewActEntry>) => ReadonlyArray<ReviewActEntry>
  (queue: ReadonlyArray<ReviewActEntry>, commandId: RequestId): ReadonlyArray<ReviewActEntry>
} = dual(2, (queue: ReadonlyArray<ReviewActEntry>, commandId: RequestId): ReadonlyArray<ReviewActEntry> =>
  A.filter(queue, (entry) => entry.state !== "sent" || entry.act.commandId !== commandId)
)

/** On reload any send can have landed. Requeue it in place with its unchanged command id. */
export const resumeActs = (queue: ReadonlyArray<ReviewActEntry>): ReadonlyArray<ReviewActEntry> =>
  A.map(queue, (entry) => (entry.state === "sent" ? ReviewActEntry.make({ ...entry, state: "waiting" }) : entry))
