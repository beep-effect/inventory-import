/**
 * The order in which a tab sends review acts and retries them after a reload.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { RequestId } from "@inventory/kernel/Ids"

import { QueuedReviewAct, ReviewActEntry, ReviewActState } from "./QueuedReviewAct.schema.ts"

/** The act to send and the queue with that act marked sent. Persist the latter before sending the former. */
export class ReviewActSend extends S.Opaque<ReviewActSend, { readonly brand: unique symbol }>()(
  S.Struct({ act: QueuedReviewAct, queue: S.Array(ReviewActEntry) }).annotate({
    identifier: "ReviewActSend",
    description: "A claimed act and the queue with that act marked sent"
  })
) {}

export declare namespace ReviewActSend {
  export interface Encoded {
    readonly act: QueuedReviewAct.Encoded
    readonly queue: ReadonlyArray<ReviewActEntry.Encoded>
  }
}

/** Claim the oldest waiting act only when this tab has no send in flight. */
export const sendNextAct = (queue: ReadonlyArray<ReviewActEntry>): O.Option<ReviewActSend> => {
  if (A.some(queue, (entry) => ReviewActState.is.sent(entry.state))) return O.none()
  return O.map(
    A.findFirst(queue, (entry) => ReviewActState.is.waiting(entry.state)),
    ({ act }) =>
      ReviewActSend.make({
        act,
        queue: A.map(queue, (entry) =>
          entry.act.commandId === act.commandId
            ? ReviewActEntry.make({ ...entry, state: ReviewActState.Enum.sent })
            : entry
        )
      })
  )
}

/** Remove the sent act only when its own receipt arrives. Refusals are settled separately. */
export const acknowledgeAct: {
  (commandId: RequestId): (queue: ReadonlyArray<ReviewActEntry>) => ReadonlyArray<ReviewActEntry>
  (queue: ReadonlyArray<ReviewActEntry>, commandId: RequestId): ReadonlyArray<ReviewActEntry>
} = dual(2, (queue: ReadonlyArray<ReviewActEntry>, commandId: RequestId): ReadonlyArray<ReviewActEntry> =>
  A.filter(queue, (entry) => !ReviewActState.is.sent(entry.state) || entry.act.commandId !== commandId)
)

/** On reload any send can have landed. Requeue it in place with its unchanged command id. */
export const resumeActs = (queue: ReadonlyArray<ReviewActEntry>): ReadonlyArray<ReviewActEntry> =>
  A.map(queue, (entry) =>
    ReviewActState.is.sent(entry.state) ? ReviewActEntry.make({ ...entry, state: ReviewActState.Enum.waiting }) : entry
  )
