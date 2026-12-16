/**
 * One entry of a tab's queue of review acts: the act, and where it is in sending and settlement.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { RequestId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"
import { QueuedActRefused } from "../SendQueuedReviewAct.rules.ts"
import { QueuedReviewAct } from "./QueuedReviewAct.value.ts"

/**
 * The progress of a review act through its tab's queue
 *
 * **Details**
 *
 * A queued act's progress through sending and settlement.
 *
 * @category models
 */
export const ReviewActState = LiteralKit(["Waiting", "Sent", "Held", "NotSaved"]).pipe(
  $I.annotate("ReviewActState", {
    description: "The progress of a review act through its tab's queue"
  })
)
export type ReviewActState = typeof ReviewActState.Type
export declare namespace ReviewActState {
  /**
   * `ReviewActState` encodes as `"Waiting"`, `"Sent"`, `"Held"`, or `"NotSaved"`.
   *
   * @category models
   */
  export type Encoded = "Waiting" | "Sent" | "Held" | "NotSaved"
}

const refusalKey = QueuedActRefused.pipe(
  S.annotateKey({ description: "Why the model is holding this act" }),
  S.OptionFromOptionalKey,
  S.withConstructorDefault(Effect.succeedNone)
)

/**
 * A review act waiting its turn to be sent
 *
 * **Details**
 *
 * `follows`, when present, names the queued row press whose receipt supplies this press's next row change.
 *
 * @category models
 */
export class ActWaiting extends S.Opaque<ActWaiting, { readonly brand: unique symbol }>()(
  S.Struct({
    act: QueuedReviewAct,
    follows: RequestId.pipe(
      S.annotateKey({ description: "The queued row press whose receipt supplies this press’s next row change" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    state: S.tag(ReviewActState.Enum.Waiting)
  }).pipe(
    $I.annotate("ActWaiting", {
      description: "A review act waiting its turn to be sent"
    })
  )
) {}
export declare namespace ActWaiting {
  /**
   * The encoded form accepted by the `ActWaiting` schema.
   *
   * @category models
   */
  export interface Encoded {
    readonly act: QueuedReviewAct.Encoded
    readonly follows?: RequestId.Encoded
    readonly state: "Waiting"
  }
}

/**
 * A review act sent to the model, its answer not yet back
 *
 * **Details**
 *
 * An act sent, its answer not yet back.
 *
 * @category models
 */
export class ActSent extends S.Opaque<ActSent, { readonly brand: unique symbol }>()(
  S.Struct({ act: QueuedReviewAct, state: S.tag(ReviewActState.Enum.Sent) }).pipe(
    $I.annotate("ActSent", {
      description: "A review act sent to the model, its answer not yet back"
    })
  )
) {}
export declare namespace ActSent {
  /**
   * The encoded form accepted by the `ActSent` schema, with `act`, `state`.
   *
   * @category models
   */
  export interface Encoded {
    readonly act: QueuedReviewAct.Encoded
    readonly state: "Sent"
  }
}

/**
 * A review act the model holds for a choice
 *
 * **Details**
 *
 * An act the model holds for the person's choice. An entry kept before refusals were kept may lack its refusal.
 *
 * @category models
 */
export class ActHeld extends S.Opaque<ActHeld, { readonly brand: unique symbol }>()(
  S.Struct({ act: QueuedReviewAct, refusal: refusalKey, state: S.tag(ReviewActState.Enum.Held) }).pipe(
    $I.annotate("ActHeld", {
      description: "A review act the model holds for a choice"
    })
  )
) {}
export declare namespace ActHeld {
  /**
   * The encoded form accepted by the `ActHeld` schema, with `act`, `refusal`, `state`.
   *
   * @category models
   */
  export interface Encoded {
    readonly act: QueuedReviewAct.Encoded
    readonly refusal?: QueuedActRefused.Encoded
    readonly state: "Held"
  }
}

/**
 * A review act the model could not save
 *
 * **Details**
 *
 * An act the model could not save. An entry kept before refusals were kept may lack its refusal.
 *
 * @category models
 */
export class ActNotSaved extends S.Opaque<ActNotSaved, { readonly brand: unique symbol }>()(
  S.Struct({ act: QueuedReviewAct, refusal: refusalKey, state: S.tag(ReviewActState.Enum.NotSaved) }).pipe(
    $I.annotate("ActNotSaved", {
      description: "A review act the model could not save"
    })
  )
) {}
export declare namespace ActNotSaved {
  /**
   * The encoded form accepted by the `ActNotSaved` schema, with `act`, `refusal`, `state`.
   *
   * @category models
   */
  export interface Encoded {
    readonly act: QueuedReviewAct.Encoded
    readonly refusal?: QueuedActRefused.Encoded
    readonly state: "NotSaved"
  }
}

/**
 * One entry of the tab's review queue
 *
 * **Details**
 *
 * An act and its place in the tab's sending and settlement.
 *
 * @category models
 */
export const ReviewActEntry = ReviewActState.mapMembers(() =>
  Tuple.make(ActWaiting, ActSent, ActHeld, ActNotSaved)
).pipe(
  $I.annotate("ReviewActEntry", { description: "One entry of the tab's review queue" }),
  S.toTaggedUnion("state"),
  withStatics((schema) => ({
    /** Whether the model refused the act or the tab could not save it. */
    isRefused: schema.isAnyOf([ReviewActState.Enum.Held, ReviewActState.Enum.NotSaved]),
    Collection: schema.pipe(
      S.Array,
      withStatics((entries) => ({ empty: entries.make([]) }))
    )
  }))
)
export type ReviewActEntry = typeof ReviewActEntry.Type
export declare namespace ReviewActEntry {
  /**
   * The encoded form accepted by the `ReviewActEntry` schema.
   *
   * @category models
   */
  export type Encoded = ActWaiting.Encoded | ActSent.Encoded | ActHeld.Encoded | ActNotSaved.Encoded
}
