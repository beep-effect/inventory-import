/**
 * A review press ready to send to the model, with the command id that survives a reload.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { RequestId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"
import { QueuedCommand } from "./QueuedCommand.value.ts"

/** The command and request id a tab keeps together for a single review press. */
export class QueuedReviewAct extends S.Opaque<QueuedReviewAct, { readonly brand: unique symbol }>()(
  S.Struct({
    commandId: RequestId,
    originTab: S.optionalKey(S.String.check(S.isUUID())).annotateKey({
      description: "The originating tab when a closed tab’s queue is adopted"
    }),
    settles: S.optionalKey(S.Array(RequestId)).annotateKey({
      description: "The held command ids this choice settles once the model accepts it"
    }),
    command: QueuedCommand.annotateKey({
      description: "The model command as it was made at the press, including its step and view"
    })
  }).pipe($I.annotate("QueuedReviewAct", { description: "A review act with its original command id and model input" }))
) {}

export declare namespace QueuedReviewAct {
  export interface Encoded {
    readonly commandId: RequestId.Encoded
    readonly originTab?: string
    readonly settles?: ReadonlyArray<RequestId.Encoded>
    readonly command: QueuedCommand.Encoded
  }
}
