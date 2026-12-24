/**
 * The failures of the intrinsic membership capability: a query that failed after its work was reserved, and an
 * activation refused because the pinned engine is not the one expected.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { WinkIntrinsicSourceWork } from "./WinkIntrinsicNounModels.rules.ts"
import { $I } from "./internal/identity.ts"

/**
 * Why an intrinsic membership query failed.
 *
 * **Example** (Checking a query failure reason)
 *
 * ```ts
 * import { WinkIntrinsicNounErrorReason } from "@beep/wink/WinkIntrinsicNoun"
 *
 * WinkIntrinsicNounErrorReason.is.Released("Released") // => true
 * ```
 *
 * @see {@link WinkIntrinsicNounErrorReason.Encoded} for the input alternatives including `"InvalidRequest"` and `"Released"`
 * @category models
 */
export const WinkIntrinsicNounErrorReason = LiteralKit([
  "InvalidRequest",
  "Released",
  "EngineReplaced",
  "QueryFailed"
]).pipe($I.annotate("WinkIntrinsicNounErrorReason", { description: "Why an intrinsic membership query failed." }))

export type WinkIntrinsicNounErrorReason = typeof WinkIntrinsicNounErrorReason.Type

export declare namespace WinkIntrinsicNounErrorReason {
  /**
   * Encoded representation of {@link WinkIntrinsicNounErrorReason}.
   *
   * @see {@link WinkIntrinsicNounErrorReason} for the schema that distinguishes the cases including `"InvalidRequest"` and `"Released"`
   * @category models
   */
  export type Encoded = "InvalidRequest" | "Released" | "EngineReplaced" | "QueryFailed"
}

/**
 * Why the intrinsic membership capability refused to activate.
 *
 * **Example** (Checking an activation refusal reason)
 *
 * ```ts
 * import { WinkIntrinsicNounActivationReason } from "@beep/wink/WinkIntrinsicNoun"
 *
 * WinkIntrinsicNounActivationReason.is.CoreOwner("CoreOwner") // => true
 * ```
 *
 * @see {@link WinkIntrinsicNounActivationReason.Encoded} for the input alternatives including `"PrivateApi"` and `"Version"`
 * @category models
 */
export const WinkIntrinsicNounActivationReason = LiteralKit(["PrivateApi", "Version", "CoreOwner"]).pipe(
  $I.annotate("WinkIntrinsicNounActivationReason", {
    description: "Why the intrinsic membership capability refused to activate."
  })
)

export type WinkIntrinsicNounActivationReason = typeof WinkIntrinsicNounActivationReason.Type

export declare namespace WinkIntrinsicNounActivationReason {
  /**
   * Encoded representation of {@link WinkIntrinsicNounActivationReason}.
   *
   * @see {@link WinkIntrinsicNounActivationReason} for the schema that distinguishes the cases including `"PrivateApi"` and `"Version"`
   * @category models
   */
  export type Encoded = "PrivateApi" | "Version" | "CoreOwner"
}

/**
 * Expected local query failure without hiding defects/interruption or restoring source credit.
 *
 * **Details**
 *
 * The failure keeps the work the query reserved and the work left, so the caller carries the debit forward exactly
 * once.
 *
 * **Example** (Retaining the debit after a query failure)
 *
 * ```ts
 * import { WinkIntrinsicNounError } from "@beep/wink/WinkIntrinsicNoun"
 *
 * const error = WinkIntrinsicNounError.make({
 *   cause: "membership unavailable",
 *   reason: "QueryFailed",
 *   remainingWork: 1_684,
 *   workDebit: 316
 * })
 * error.workDebit // => 316
 * ```
 *
 * @see {@link WinkIntrinsicNounError.Encoded} for fields such as `_tag` and `reason`
 * @see {@link WinkIntrinsicSourceWork} for the bounds on the debit and remaining work
 * @category errors
 */
export class WinkIntrinsicNounError extends S.TaggedError<WinkIntrinsicNounError, { readonly brand: unique symbol }>(
  $I.id("WinkIntrinsicNounError")
)(
  "WinkIntrinsicNounError",
  {
    reason: WinkIntrinsicNounErrorReason.pipe(S.annotateKey({ description: "Why the query failed." })),
    cause: S.Defect({ includeStack: true }).pipe(S.annotateKey({ description: "The failure the query raised." })),
    workDebit: WinkIntrinsicSourceWork.pipe(S.annotateKey({ description: "The work the query reserved." })),
    remainingWork: WinkIntrinsicSourceWork.pipe(S.annotateKey({ description: "The work the caller still holds." }))
  },
  { description: "Expected local query failure without hiding defects/interruption or restoring source credit." }
) {}

export declare namespace WinkIntrinsicNounError {
  /**
   * Encoded representation of {@link WinkIntrinsicNounError}.
   *
   * @see {@link WinkIntrinsicNounError} for the schema that checks fields such as `_tag` and `reason`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "WinkIntrinsicNounError"
    readonly reason: WinkIntrinsicNounErrorReason.Encoded
    readonly cause: S.Json
    readonly workDebit: number
    readonly remainingWork: number
  }
}

/**
 * A fixed-asset or owner mismatch cannot masquerade as negative lexical membership.
 *
 * **Example** (Representing a version refusal)
 *
 * ```ts
 * import { WinkIntrinsicNounActivationError } from "@beep/wink/WinkIntrinsicNoun"
 *
 * WinkIntrinsicNounActivationError.make({ cause: "unsupported engine version", reason: "Version" }).reason
 * // => "Version"
 * ```
 *
 * @see {@link WinkIntrinsicNounActivationError.Encoded} for fields such as `_tag` and `cause`
 * @category errors
 */
export class WinkIntrinsicNounActivationError extends S.TaggedError<
  WinkIntrinsicNounActivationError,
  { readonly brand: unique symbol }
>($I.id("WinkIntrinsicNounActivationError"))(
  "WinkIntrinsicNounActivationError",
  {
    cause: S.Defect({ includeStack: true }).pipe(S.annotateKey({ description: "What the activation found." })),
    reason: WinkIntrinsicNounActivationReason.pipe(S.annotateKey({ description: "Why the activation was refused." }))
  },
  { description: "A fixed-asset or owner mismatch cannot masquerade as negative lexical membership." }
) {
  /** Whether a value is a refused intrinsic membership activation. */
  static readonly is = S.is(WinkIntrinsicNounActivationError)
}

export declare namespace WinkIntrinsicNounActivationError {
  /**
   * Encoded representation of {@link WinkIntrinsicNounActivationError}.
   *
   * @see {@link WinkIntrinsicNounActivationError} for the schema that checks fields such as `_tag` and `cause`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "WinkIntrinsicNounActivationError"
    readonly cause: S.Json
    readonly reason: WinkIntrinsicNounActivationReason.Encoded
  }
}
