/**
 * The act a tab sends next, with its queue as it is kept while the act is out.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { QueuedReviewAct } from "./QueuedReviewAct.value.ts"
import { ReviewActEntry } from "./ReviewActEntry.value.ts"

/**
 * A claimed act and the queue with that act marked sent
 *
 * **Details**
 *
 * The act to send and the queue with that act marked sent. Persist the latter before sending the former.
 *
 * @see {@link ReviewActSend.Encoded} for the `act` and `queue` fields
 * @category models
 */
export class ReviewActSend extends S.Opaque<ReviewActSend, { readonly brand: unique symbol }>()(
  S.Struct({ act: QueuedReviewAct, queue: S.Array(ReviewActEntry) }).pipe(
    $I.annotate("ReviewActSend", {
      description: "A claimed act and the queue with that act marked sent"
    })
  )
) {}

export declare namespace ReviewActSend {
  /**
   * The encoded form accepted by the `ReviewActSend` schema, with `act`, `queue`.
   *
   * @see {@link ReviewActSend} for the schema that checks the `act` and `queue` fields
   * @category models
   */
  export interface Encoded {
    readonly act: QueuedReviewAct.Encoded
    readonly queue: ReadonlyArray<ReviewActEntry.Encoded>
  }
}
