/**
 * What a retry does with an act the model holds: keep it held, drop it, or send a command in its place.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { QueuedReviewAct } from "./QueuedReviewAct.value.ts"

/**
 * Keep the act held, drop it, or send it again
 *
 * **Details**
 *
 * What a retry does with a held act.
 *
 * @category models
 */
export const RetryKind = LiteralKit(["Hold", "Drop", "Send"]).pipe(
  $I.annotate("RetryKind", {
    description: "Keep the act held, drop it, or send it again"
  })
)
export type RetryKind = typeof RetryKind.Type
export declare namespace RetryKind {
  /**
   * The encoded form accepted by the `RetryKind` schema, with `brand`.
   *
   * @category models
   */
  export type Encoded = "Hold" | "Drop" | "Send"
}

/**
 * The act stays held
 *
 * **Details**
 *
 * The newer read does not yet say what happened to the act's targets: it stays held.
 *
 * @category models
 */
export class RetryHold extends S.Opaque<RetryHold, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag(RetryKind.Enum.Hold) }).pipe($I.annotate("RetryHold", { description: "The act stays held" }))
) {}
export declare namespace RetryHold {
  /**
   * The encoded form accepted by the `RetryHold` schema.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Hold"
  }
}

/**
 * The act was superseded and leaves the queue
 *
 * **Details**
 *
 * The act was superseded: it leaves the queue.
 *
 * @category models
 */
export class RetryDrop extends S.Opaque<RetryDrop, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag(RetryKind.Enum.Drop) }).pipe(
    $I.annotate("RetryDrop", {
      description: "The act was superseded and leaves the queue"
    })
  )
) {}
export declare namespace RetryDrop {
  /**
   * The encoded form accepted by the `RetryDrop` schema.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Drop"
  }
}

/**
 * A command to send against the newer read
 *
 * **Details**
 *
 * A command that can be sent against the newer read, in the act's place.
 *
 * @category models
 */
export class RetrySend extends S.Opaque<RetrySend, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(RetryKind.Enum.Send),
    act: QueuedReviewAct
  }).pipe($I.annotate("RetrySend", { description: "A command to send against the newer read" }))
) {}
export declare namespace RetrySend {
  /**
   * The encoded form accepted by the `RetrySend` schema, with `act`.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Send"
    readonly act: QueuedReviewAct.Encoded
  }
}

/**
 * What a retry does with a held act
 *
 * **Details**
 *
 * An unchanged hold, a superseded act, or a command that can be sent against the new read.
 *
 * @category models
 */
export const Retry = RetryKind.mapMembers(() => Tuple.make(RetryHold, RetryDrop, RetrySend)).pipe(
  $I.annotate("Retry", { description: "What a retry does with a held act" }),
  S.toTaggedUnion("kind")
)
export type Retry = typeof Retry.Type
export declare namespace Retry {
  /**
   * The encoded form accepted by the `Retry` schema.
   *
   * @category models
   */
  export type Encoded = RetryHold.Encoded | RetryDrop.Encoded | RetrySend.Encoded
}
