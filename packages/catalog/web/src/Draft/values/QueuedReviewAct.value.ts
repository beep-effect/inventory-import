/**
 * A review press ready to send to the model, with the command id that survives a reload.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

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
    originTab: S.String.check(S.isUUID()).pipe(
      S.annotateKey({ description: "The originating tab when a closed tab’s queue is adopted" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    settles: RequestId.pipe(
      S.Array,
      S.annotateKey({ description: "The held command ids this choice settles once the model accepts it" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    command: QueuedCommand.annotateKey({
      description: "The model command as it was made at the press, including its step and view"
    })
  }).pipe($I.annotate("QueuedReviewAct", { description: "A review act with its original command id and model input" }))
) {
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
  )
}

export declare namespace QueuedReviewAct {
  /**
   * The encoded form accepted by the `QueuedReviewAct` schema, with `commandId`, `command`.
   *
   * @category models
   */
  export interface Encoded {
    readonly commandId: RequestId.Encoded
    readonly originTab?: string
    readonly settles?: ReadonlyArray<RequestId.Encoded>
    readonly command: QueuedCommand.Encoded
  }
}
