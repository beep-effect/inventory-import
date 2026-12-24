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
 * @see {@link RetryKind.Encoded} for the input alternatives including `"Hold"` and `"Drop"`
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
   * `RetryKind` encodes as `"Hold"`, `"Drop"`, or `"Send"`.
   *
   * @see {@link RetryKind} for the schema that distinguishes the cases including `"Hold"` and `"Drop"`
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
 * @see {@link RetryHold.Encoded} for the `kind` field
 * @category models
 */
export class RetryHold extends S.Opaque<RetryHold, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag(RetryKind.Enum.Hold) }).pipe($I.annotate("RetryHold", { description: "The act stays held" }))
) {}
export declare namespace RetryHold {
  /**
   * The encoded form accepted by the `RetryHold` schema.
   *
   * @see {@link RetryHold} for the schema that checks the `kind` field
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
 * @see {@link RetryDrop.Encoded} for the `kind` field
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
   * @see {@link RetryDrop} for the schema that checks the `kind` field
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
 * @see {@link RetrySend.Encoded} for the `kind` and `act` fields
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
   * @see {@link RetrySend} for the schema that checks the `kind` and `act` fields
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
 * @see {@link Retry.Encoded} for the input alternatives including `RetryHold.Encoded` and `RetryDrop.Encoded`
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
   * @see {@link Retry} for the schema that distinguishes the cases including `RetryHold.Encoded` and `RetryDrop.Encoded`
   * @category models
   */
  export type Encoded = RetryHold.Encoded | RetryDrop.Encoded | RetrySend.Encoded
}
