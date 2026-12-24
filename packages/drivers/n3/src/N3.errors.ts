/**
 * A {@link N3TurtleCodecError} reports why reading or writing Turtle failed.
 * Its {@link N3TurtleCodecErrorReason} distinguishes the cases.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * N3 Turtle codec failure reason.
 *
 * **Details**
 *
 * The reason carried by a {@link N3TurtleCodecError}.
 * `ParseFailed` is a Turtle source N3 or the RDF model refused, `SerializeFailed` a dataset N3 could not write, and
 * `UnsupportedGraph` a quad outside the default graph, which Turtle cannot hold.
 *
 * **Example** (Check a reason)
 *
 * ```ts
 * import { N3TurtleCodecErrorReason } from "@beep/n3/N3Error"
 *
 * N3TurtleCodecErrorReason.is.UnsupportedGraph("UnsupportedGraph") // => true
 * ```
 *
 * @see {@link N3TurtleCodecErrorReason.Encoded} for the three strings a caller can receive
 * @category models
 */
export const N3TurtleCodecErrorReason = LiteralKit(["ParseFailed", "SerializeFailed", "UnsupportedGraph"]).pipe(
  $I.annotate("N3TurtleCodecErrorReason", {
    description: "N3 Turtle codec failure reason."
  })
)

export type N3TurtleCodecErrorReason = typeof N3TurtleCodecErrorReason.Type

export declare namespace N3TurtleCodecErrorReason {
  /**
   * Encoded string literal for {@link N3TurtleCodecErrorReason}.
   *
   * @see {@link N3TurtleCodecErrorReason} for the checks for each failure reason
   * @category models
   */
  export type Encoded = "ParseFailed" | "SerializeFailed" | "UnsupportedGraph"
}

/**
 * Typed N3 Turtle codec error.
 *
 * **Details**
 *
 * A Turtle failure with a {@link N3TurtleCodecErrorReason} and a message.
 * Parse and serialization failures use the cause's string message when available. Otherwise the message names
 * the failed operation. Unsupported terms and graphs have their own diagnostics.
 *
 * **Example** (Make a parse failure)
 *
 * ```ts
 * import { N3TurtleCodecError } from "@beep/n3/N3Error"
 *
 * const error = N3TurtleCodecError.make({ reason: "ParseFailed", message: "N3 rejected the Turtle source." })
 * error.reason // => "ParseFailed"
 * ```
 *
 * @see {@link N3TurtleCodecError.Encoded} for the tag, reason and message sent to the caller
 * @category errors
 */
export class N3TurtleCodecError extends S.TaggedError<N3TurtleCodecError, { readonly brand: unique symbol }>(
  $I.id("N3TurtleCodecError")
)(
  "N3TurtleCodecError",
  {
    reason: N3TurtleCodecErrorReason,
    message: S.String
  },
  {
    description: "Typed N3 Turtle codec error."
  }
) {
  static readonly equivalence = S.toEquivalence(N3TurtleCodecError)
}

export declare namespace N3TurtleCodecError {
  /**
   * Wire shape of a {@link N3TurtleCodecError}, including the {@link N3TurtleCodecErrorReason.Encoded} code.
   *
   * @see {@link N3TurtleCodecError} for the error that carries the reason and message
   * @category models
   */
  export interface Encoded {
    readonly _tag: "N3TurtleCodecError"
    readonly reason: N3TurtleCodecErrorReason.Encoded
    readonly message: string
  }
}
