/**
 * The nesting cap every recursive walk over a TOML document holds to, and the signal a walk raises when it trips.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import * as N from "@beep/utils/Number"

import { $I } from "./identity.ts"

class TomlCapError extends S.TaggedError<TomlCapError, { readonly brand: unique symbol }>($I.id("TomlCapError"))(
  "TomlCapError",
  {
    message: S.String.pipe(S.annotateKey({ description: "Explanation of the invalid programmer-supplied cap." }))
  },
  { description: "An invalid internal cap indicates a wiring defect." }
) {}

/**
 * Sets the nesting limit for depth guards, the same cap the YAML, JSONC and glob readers hold to.
 *
 * **Example** (Inspect the nesting limit)
 *
 * ```ts
 * import { MAX_NESTING_DEPTH } from "./limits.ts"
 *
 * MAX_NESTING_DEPTH // => 256
 * ```
 *
 * @category constants
 */
export const MAX_NESTING_DEPTH = 256

/**
 * The engine guard reason mirrored by parse and stringify diagnostics.
 *
 * **Details**
 *
 * Identifies why a guard trips; mirrors the `NestingDepthExceeded` parse and stringify codes.
 *
 * **Example** (Recognize the nesting guard reason)
 *
 * ```ts
 * import { GuardReason } from "./limits.ts"
 *
 * GuardReason.is.NestingDepthExceeded("NestingDepthExceeded") // => true
 * ```
 *
 * @category models
 */
export const GuardReason = LiteralKit(["NestingDepthExceeded"]).pipe(
  $I.annotate("GuardReason", {
    description: "The engine guard reason mirrored by parse and stringify diagnostics."
  })
)

export type GuardReason = typeof GuardReason.Type
export declare namespace GuardReason {
  /**
   * `GuardReason` as it is encoded.
   *
   * @category models
   */
  export type Encoded = "NestingDepthExceeded"
}

/**
 * A raw nesting guard trip materialized into a diagnostic by the facade.
 *
 * **Details**
 *
 * Signals a raw guard trip from the engine.
 * The engine throws it; ONLY the public modules catch it and materialize the
 * typed error.
 *
 * **Gotchas**
 *
 * It must never escape a public entry point as a defect.
 *
 * **Example** (Inspect a nesting guard trip)
 *
 * ```ts
 * import { GuardExceeded } from "./limits.ts"
 *
 * const error = GuardExceeded.new("NestingDepthExceeded", 256, 257, 12)
 * error.message // => "NestingDepthExceeded: limit 256, actual 257"
 * ```
 *
 * @category errors
 */
export class GuardExceeded extends S.TaggedError<GuardExceeded, { readonly brand: unique symbol }>(
  $I.id("GuardExceeded")
)(
  "GuardExceeded",
  {
    message: S.String.pipe(S.annotateKey({ description: "The reason, configured limit and observed depth." })),
    reason: GuardReason.pipe(S.annotateKey({ description: "The engine guard that exceeded its limit." })),
    limit: S.Finite.pipe(S.annotateKey({ description: "The configured nesting limit." })),
    actual: S.Finite.pipe(S.annotateKey({ description: "The observed nesting depth." })),
    offset: S.Finite.pipe(S.annotateKey({ description: "Source offset where the guard tripped." }))
  },
  {
    description: "A raw nesting guard trip materialized into a diagnostic by the facade."
  }
) {
  /**
   * Presents the guard-trip signal with the standard Error name.
   *
   * **Example** (Inspect the guard signal name)
   *
   * ```ts
   * import { GuardExceeded } from "./limits.ts"
   *
   * const error = GuardExceeded.new("NestingDepthExceeded", 256, 257, 12)
   * error.name // => "Error"
   * ```
   *
   * @category getters
   */
  override readonly name = "Error"

  /**
   * Builds a guard-trip signal with a message containing the reason, limit and actual depth.
   *
   * **Example** (Retain the opening bracket offset)
   *
   * ```ts
   * import { GuardExceeded } from "./limits.ts"
   *
   * const error = GuardExceeded.new("NestingDepthExceeded", 256, 257, 12)
   * error.offset // => 12
   * ```
   *
   * @category constructors
   */
  static readonly new: {
    /**
     * Data-first: the reason, the limit, the observed depth and the offset.
     *
     * **Example** (Build a guard trip)
     *
     * ```ts
     * import { GuardExceeded } from "./limits.ts"
     *
     * GuardExceeded.new("NestingDepthExceeded", 256, 257, 12).message // => "NestingDepthExceeded: limit 256, actual 257"
     * ```
     */
    (reason: GuardReason, limit: number, actual: number, offset: number): GuardExceeded
    /**
     * Data-last: the limit, the observed depth and the offset first, giving a function of the reason.
     *
     * **Example** (Build a guard trip in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { GuardExceeded } from "./limits.ts"
     *
     * pipe("NestingDepthExceeded", GuardExceeded.new(256, 257, 12)).actual // => 257
     * ```
     */
    (limit: number, actual: number, offset: number): (reason: GuardReason) => GuardExceeded
  } = dual(4, (reason: GuardReason, limit: number, actual: number, offset: number): GuardExceeded =>
    GuardExceeded.make({ reason, limit, actual, offset, message: `${reason}: limit ${limit}, actual ${actual}` })
  )

  /**
   * Recognizes a schema-valid guard-trip signal before the facade materializes it.
   *
   * **Example** (Recognize a nesting guard trip)
   *
   * ```ts
   * import { GuardExceeded } from "./limits.ts"
   *
   * const error = GuardExceeded.new("NestingDepthExceeded", 256, 257, 12)
   * GuardExceeded.is(error) // => true
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(GuardExceeded)
}
export declare namespace GuardExceeded {
  /**
   * `GuardExceeded` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GuardExceeded"
    readonly message: string
    readonly reason: "NestingDepthExceeded"
    readonly limit: number
    readonly actual: number
    readonly offset: number
  }
}

/**
 * Validates a programmer-supplied internal cap as a positive safe integer.
 *
 * **Gotchas**
 *
 * Internal caps are programmer-supplied. A NaN or non-integer reaching a guard
 * is a wiring bug and dies as a defect (walker maxDepth rule) — never coerced.
 *
 * **Example** (Validate a nesting cap in both call forms)
 *
 * ```ts
 * import { assertCap } from "./limits.ts"
 *
 * assertCap("maxDepth", 256) // => 256
 * assertCap(64)("maxDepth") // => 64
 * ```
 *
 * @category predicates
 */
export const assertCap: N.CapAssertion = N.makeCapAssertion("@beep/toml", (message) => TomlCapError.make({ message }))
