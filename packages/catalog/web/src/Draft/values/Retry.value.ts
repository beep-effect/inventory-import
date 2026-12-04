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

/** What a retry does with a held act. */
export const RetryKind = LiteralKit(["Hold", "Drop", "Send"]).pipe(
  $I.annotate("RetryKind", {
    description: "Keep the act held, drop it, or send it again"
  })
)
export type RetryKind = typeof RetryKind.Type
export declare namespace RetryKind {
  export type Encoded = "Hold" | "Drop" | "Send"
}

/** The newer read does not yet say what happened to the act's targets: it stays held. */
export class RetryHold extends S.Opaque<RetryHold, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag(RetryKind.Enum.Hold) }).pipe($I.annotate("RetryHold", { description: "The act stays held" }))
) {}
export declare namespace RetryHold {
  export interface Encoded {
    readonly kind: "Hold"
  }
}

/** The act was superseded: it leaves the queue. */
export class RetryDrop extends S.Opaque<RetryDrop, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag(RetryKind.Enum.Drop) }).pipe(
    $I.annotate("RetryDrop", {
      description: "The act was superseded and leaves the queue"
    })
  )
) {}
export declare namespace RetryDrop {
  export interface Encoded {
    readonly kind: "Drop"
  }
}

/** A command that can be sent against the newer read, in the act's place. */
export class RetrySend extends S.Opaque<RetrySend, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(RetryKind.Enum.Send),
    act: QueuedReviewAct
  }).pipe($I.annotate("RetrySend", { description: "A command to send against the newer read" }))
) {}
export declare namespace RetrySend {
  export interface Encoded {
    readonly kind: "Send"
    readonly act: QueuedReviewAct.Encoded
  }
}

/** An unchanged hold, a superseded act, or a command that can be sent against the new read. */
export const Retry = RetryKind.mapMembers(() => Tuple.make(RetryHold, RetryDrop, RetrySend)).pipe(
  $I.annotate("Retry", { description: "What a retry does with a held act" }),
  S.toTaggedUnion("kind")
)
/** The decoded value of `Retry`. */
export type Retry = typeof Retry.Type
export declare namespace Retry {
  export type Encoded = RetryHold.Encoded | RetryDrop.Encoded | RetrySend.Encoded
}
