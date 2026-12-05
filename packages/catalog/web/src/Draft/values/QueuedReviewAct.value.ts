/**
 * A review press ready to send to the model, with the command id that survives a reload.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { RequestId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"
import { QueuedCommand } from "./QueuedCommand.value.ts"

/**
 * A review act with its original command id and model input
 *
 * **Details**
 *
 * The command and request id a tab keeps together for a single review press.
 *
 * @category models
 */
export class QueuedReviewAct extends S.Opaque<QueuedReviewAct, { readonly brand: unique symbol }>()(
  S.Struct({
    commandId: RequestId,
    command: QueuedCommand.annotateKey({
      description: "The model command as it was made at the press, including its step and view"
    })
  }).pipe($I.annotate("QueuedReviewAct", { description: "A review act with its original command id and model input" }))
) {}

export declare namespace QueuedReviewAct {
  /**
   * The encoded form accepted by the `QueuedReviewAct` schema, with `commandId`, `command`.
   *
   * @category models
   */
  export interface Encoded {
    readonly commandId: RequestId.Encoded
    readonly command: QueuedCommand.Encoded
  }
}
