/**
 * The failure of the N3 Turtle codec: why a Turtle source could not be read or a dataset could not be written, and
 * what N3 said about it.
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
   * @category models
   */
  export type Encoded = "ParseFailed" | "SerializeFailed" | "UnsupportedGraph"
}

/**
 * Typed N3 Turtle codec error.
 *
 * **Details**
 *
 * `message` is N3's own words when it gave any, or a sentence naming the term or graph that could not be carried.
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
   * Wire shape of a {@link N3TurtleCodecError}.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "N3TurtleCodecError"
    readonly reason: N3TurtleCodecErrorReason.Encoded
    readonly message: string
  }
}
