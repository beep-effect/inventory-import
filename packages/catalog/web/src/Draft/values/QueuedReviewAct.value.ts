/**
 * A review press ready to send to the model, with the command id that survives a reload.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"
import { codecStatics } from "@beep/schema/Wire"

import { Step } from "@inventory/catalog-domain/values/Step.value"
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
 * @see {@link QueuedReviewAct.Encoded} for fields such as `commandId` and `originTab`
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
    over: Step.pipe(
      S.Array,
      S.annotateKey({
        description:
          "The steps of the row's unsaved decisions this one was made over and holds. A queue stored without them says of none that it holds it"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    command: QueuedCommand.annotateKey({
      description: "The model command as it was made at the press, including its step and view"
    })
  }).pipe($I.annotate("QueuedReviewAct", { description: "A review act with its original command id and model input" }))
) {
  static readonly FromJson = S.fromJsonString(this).pipe(withStatics(codecStatics))
}

export declare namespace QueuedReviewAct {
  /**
   * The encoded form accepted by the `QueuedReviewAct` schema.
   *
   * @see {@link QueuedReviewAct} for the schema that checks fields such as `commandId` and `originTab`
   * @category models
   */
  export interface Encoded {
    readonly commandId: RequestId.Encoded
    readonly originTab?: string
    readonly settles?: ReadonlyArray<RequestId.Encoded>
    readonly over?: ReadonlyArray<Step.Encoded>
    readonly command: QueuedCommand.Encoded
  }
}
