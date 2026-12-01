/**
 * A review press ready to send to the model, with the command id that survives a reload.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
import { RequestId } from "@inventory/kernel/Ids"

import { QueuedActRefused } from "./sendQueuedReviewAct.ts"

const Command = S.Union([DecideRow.Command, UndoRowStep.Command, DecideGroup.Command, UndoGroup.Command]).pipe(
  S.toTaggedUnion("_tag"),
  S.annotateKey({ description: "The model command as it was made at the press, including its step and view" })
)

/** The command and request id a tab keeps together for a single review press. */
export class QueuedReviewAct extends S.Opaque<QueuedReviewAct, { readonly brand: unique symbol }>()(
  S.Struct({
    commandId: RequestId,
    command: Command
  }).annotate({ description: "A review act with its original command id and model input" })
) {}

export declare namespace QueuedReviewAct {
  export interface Encoded {
    readonly commandId: RequestId.Encoded
    readonly command:
      | DecideRow.Command.Encoded
      | UndoRowStep.Command.Encoded
      | DecideGroup.Command.Encoded
      | UndoGroup.Command.Encoded
  }
}

/** A queued act's progress through sending and settlement. */
export const ReviewActState = LiteralKit(["waiting", "sent", "held", "notSaved"]).annotate({
  description: "The progress of a review act through its tab's queue"
})
export type ReviewActState = typeof ReviewActState.Type
export declare namespace ReviewActState {
  export type Encoded = "waiting" | "sent" | "held" | "notSaved"
}

/** An act and its place in the tab's sending and settlement. */
export class ReviewActEntry extends S.Opaque<ReviewActEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    act: QueuedReviewAct,
    refusal: QueuedActRefused.pipe(
      S.annotateKey({ description: "Why the model is holding this act" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    state: ReviewActState.annotateKey({
      description: "Whether the act waits to send, is sent, is held for a choice, or could not be saved"
    })
  }).annotate({ description: "One entry of the tab's review queue" })
) {}

export declare namespace ReviewActEntry {
  export interface Encoded {
    readonly act: QueuedReviewAct.Encoded
    readonly refusal?: QueuedActRefused.Encoded
    readonly state: ReviewActState.Encoded
  }
}
