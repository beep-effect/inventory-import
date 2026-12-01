/**
 * A review press ready to send to the model, with the command id that survives a reload.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
import { RequestId } from "@inventory/kernel/Ids"

import { QueuedActRefused } from "./sendQueuedReviewAct.ts"

/** The model command a queued press carries, closed so its users branch with its own guards. */
export const QueuedCommand = S.Union([
  DecideRow.Command,
  UndoRowStep.Command,
  DecideGroup.Command,
  UndoGroup.Command
]).pipe(S.toTaggedUnion("_tag"))
/** The decoded value of `QueuedCommand`. */
export type QueuedCommand = typeof QueuedCommand.Type
export declare namespace QueuedCommand {
  export type Encoded =
    | DecideRow.Command.Encoded
    | UndoRowStep.Command.Encoded
    | DecideGroup.Command.Encoded
    | UndoGroup.Command.Encoded
}

/** The command and request id a tab keeps together for a single review press. */
export class QueuedReviewAct extends S.Opaque<QueuedReviewAct, { readonly brand: unique symbol }>()(
  S.Struct({
    commandId: RequestId,
    command: QueuedCommand.annotateKey({
      description: "The model command as it was made at the press, including its step and view"
    })
  }).annotate({ description: "A review act with its original command id and model input" })
) {}

export declare namespace QueuedReviewAct {
  export interface Encoded {
    readonly commandId: RequestId.Encoded
    readonly command: QueuedCommand.Encoded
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

const refusalKey = QueuedActRefused.pipe(
  S.annotateKey({ description: "Why the model is holding this act" }),
  S.OptionFromOptionalKey,
  S.withConstructorDefault(Effect.succeedNone)
)

/** An act waiting its turn to be sent. */
export class ActWaiting extends S.Opaque<ActWaiting, { readonly brand: unique symbol }>()(
  S.Struct({ act: QueuedReviewAct, state: S.tag(ReviewActState.Enum.waiting) }).annotate({
    description: "A review act waiting its turn to be sent"
  })
) {}
export declare namespace ActWaiting {
  export interface Encoded {
    readonly act: QueuedReviewAct.Encoded
    readonly state: "waiting"
  }
}

/** An act sent, its answer not yet back. */
export class ActSent extends S.Opaque<ActSent, { readonly brand: unique symbol }>()(
  S.Struct({ act: QueuedReviewAct, state: S.tag(ReviewActState.Enum.sent) }).annotate({
    description: "A review act sent to the model, its answer not yet back"
  })
) {}
export declare namespace ActSent {
  export interface Encoded {
    readonly act: QueuedReviewAct.Encoded
    readonly state: "sent"
  }
}

/** An act the model holds for the person's choice. An entry kept before refusals were kept may lack its refusal. */
export class ActHeld extends S.Opaque<ActHeld, { readonly brand: unique symbol }>()(
  S.Struct({ act: QueuedReviewAct, refusal: refusalKey, state: S.tag(ReviewActState.Enum.held) }).annotate({
    description: "A review act the model holds for a choice"
  })
) {}
export declare namespace ActHeld {
  export interface Encoded {
    readonly act: QueuedReviewAct.Encoded
    readonly refusal?: QueuedActRefused.Encoded
    readonly state: "held"
  }
}

/** An act the model could not save. An entry kept before refusals were kept may lack its refusal. */
export class ActNotSaved extends S.Opaque<ActNotSaved, { readonly brand: unique symbol }>()(
  S.Struct({ act: QueuedReviewAct, refusal: refusalKey, state: S.tag(ReviewActState.Enum.notSaved) }).annotate({
    description: "A review act the model could not save"
  })
) {}
export declare namespace ActNotSaved {
  export interface Encoded {
    readonly act: QueuedReviewAct.Encoded
    readonly refusal?: QueuedActRefused.Encoded
    readonly state: "notSaved"
  }
}

/** An act and its place in the tab's sending and settlement. */
export const ReviewActEntry = ReviewActState.mapMembers(() =>
  Tuple.make(ActWaiting, ActSent, ActHeld, ActNotSaved)
).pipe(S.annotate({ description: "One entry of the tab's review queue" }), S.toTaggedUnion("state"))
/** The decoded value of `ReviewActEntry`. */
export type ReviewActEntry = typeof ReviewActEntry.Type
export declare namespace ReviewActEntry {
  export type Encoded = ActWaiting.Encoded | ActSent.Encoded | ActHeld.Encoded | ActNotSaved.Encoded
}
