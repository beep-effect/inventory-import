/**
 * The engine's raw carrier vocabulary. The internal parser throws these; ONLY
 * the public modules (MarkdownDiagnostic, Markdown,
 * MarkdownDocument) catch them and materialize a MarkdownDiagnostic or
 * a tagged error. This module imports nothing public — the dependency edge
 * runs public modules -> engine only (toml diagnostics and
 * limits precedent, collapsed into one file).
 *
 * @packageDocumentation
 */

import { dual, identity } from "effect/Function"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./identity.ts"

/**
 * Rethrow an unknown defect untouched inside a `Result.try` catch handler.
 *
 * @category errors
 */
export const rethrowForeign = (thrown: unknown): never => Result.getOrThrowWith(Result.fail(thrown), identity)

/**
 * Raw parse-condition codes emitted by the markdown engine.
 *
 * @see {@link MarkdownParseErrorCodeRaw.Encoded} for the `"NestingDepthExceeded"` input for MarkdownParseErrorCodeRaw
 * @category models
 
 */
export const MarkdownParseErrorCodeRaw = LiteralKit(["NestingDepthExceeded"]).pipe(
  $I.annotate("MarkdownParseErrorCodeRaw", {
    description: "Raw parse-condition codes emitted by the markdown engine."
  })
)

/**
 * The engine's error-code vocabulary identifies parse conditions reported by the engine.
 *
 * **Details**
 *
 * Currently exactly one code represents the hardening-guard trip. The vocabulary
 * widens as new parse-error kinds are added.
 *
 * **Example** (Inspect the hardening error code)
 *
 * ```ts
 * import { MARKDOWN_PARSE_ERROR_CODES } from "./carriers.ts"
 *
 * void [MARKDOWN_PARSE_ERROR_CODES]
 * ```
 *
 * @category constants
 */
export const MARKDOWN_PARSE_ERROR_CODES = MarkdownParseErrorCodeRaw.literals

export type MarkdownParseErrorCodeRaw = typeof MarkdownParseErrorCodeRaw.Type

export declare namespace MarkdownParseErrorCodeRaw {
  /**
   * The encoded form accepted by `MarkdownParseErrorCodeRaw`.
   *
   * @see {@link MarkdownParseErrorCodeRaw} for the schema that checks the `"NestingDepthExceeded"` input for MarkdownParseErrorCodeRaw
   * @category models
   */
  export type Encoded = "NestingDepthExceeded"
}

/**
 * An engine diagnostic record before public source coordinates are materialized.
 *
 * @see {@link RawDiagnostic.Encoded} for fields such as `code` and `message`
 * @category models
 
 */
export class RawDiagnostic extends S.Opaque<RawDiagnostic, { readonly brand: unique symbol }>()(
  S.Struct({
    code: MarkdownParseErrorCodeRaw.pipe(S.annotateKey({ description: "Parse condition reported by the engine." })),
    message: S.String.pipe(S.annotateKey({ description: "Human-readable explanation of the parse condition." })),
    offset: S.Finite.pipe(S.annotateKey({ description: "Zero-based UTF-16 source offset of the parse condition." })),
    length: S.Finite.pipe(S.annotateKey({ description: "Extent of the source span in UTF-16 code units." }))
  }).pipe(
    $I.annotate("RawDiagnostic", {
      description: "An engine diagnostic record before public source coordinates are materialized."
    })
  )
) {}

export declare namespace RawDiagnostic {
  /**
   * The plain diagnostic record: a constructed {@link RawDiagnostic} or an object literal with the same fields.
   *
   * @see {@link RawDiagnostic} for the schema that checks fields such as `code` and `message`
   * @category models
   */
  export interface Encoded {
    readonly code: MarkdownParseErrorCodeRaw
    readonly message: string
    readonly offset: number
    readonly length: number
  }
}

/**
 * The engine's diagnostic throw carrier, caught by the public facade.
 *
 * @see {@link RawMarkdownError.Encoded} for fields such as `_tag` and `code`
 * @category errors
 
 */
export class RawMarkdownError extends S.TaggedError<RawMarkdownError, { readonly brand: unique symbol }>(
  $I.id("RawMarkdownError")
)("RawMarkdownError", RawDiagnostic.fields, {
  description: "The engine's diagnostic throw carrier, caught by the public facade."
}) {
  /**
   * Type guard recognizing a `RawMarkdownError` instance.
   *
   * @category predicates
   */
  static readonly is = S.is(this)
}

export declare namespace RawMarkdownError {
  /**
   * The encoded form accepted by `RawMarkdownError`.
   *
   * @see {@link RawMarkdownError} for the schema that checks fields such as `_tag` and `code`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "RawMarkdownError"
    readonly code: MarkdownParseErrorCodeRaw.Encoded
    readonly message: string
    readonly offset: number
    readonly length: number
  }
}

/**
 * The reasons a guard can trip; mirrors {@link MarkdownParseErrorCodeRaw}'s guard members.
 *
 * @category models
 */
export type GuardReason = MarkdownParseErrorCodeRaw

/** The guard-trip message: the reason, the configured limit and the observed depth. */
const guardMessage = (args: {
  readonly reason: GuardReason
  readonly limit: number
  readonly actual: number
}): string => `${args.reason}: limit ${args.limit}, actual ${args.actual}`

/**
 * A raw nesting guard trip materialized into a diagnostic by the facade.
 *
 * @see {@link GuardExceeded.Encoded} for fields such as `_tag` and `reason`
 * @category errors
 
 */
export class GuardExceeded extends S.TaggedError<GuardExceeded, { readonly brand: unique symbol }>(
  $I.id("GuardExceeded")
)(
  "GuardExceeded",
  {
    reason: MarkdownParseErrorCodeRaw.pipe(S.annotateKey({ description: "The engine guard that exceeded its limit." })),
    offset: RawDiagnostic.fields.offset.pipe(S.annotateKey({ description: "Source offset where the guard tripped." })),
    limit: S.Finite.pipe(S.annotateKey({ description: "The configured nesting limit." })),
    actual: S.Finite.pipe(S.annotateKey({ description: "The observed nesting depth." })),
    message: RawDiagnostic.fields.message.pipe(
      S.annotateKey({ description: "The reason, configured limit and observed depth." })
    )
  },
  {
    description: "A raw nesting guard trip materialized into a diagnostic by the facade."
  }
) {
  /**
   * Builds a guard-trip signal whose message names the reason, limit and observed depth.
   *
   * @category constructors
   */
  static readonly new: {
    /**
     * Data-last: supply the guard limit, observed depth and offset first for use in a pipe.
     *
     * **Example** (Pipe a guard reason into a guard-trip carrier)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import { GuardExceeded } from "./carriers.ts"
     *
     * const error = pipe("NestingDepthExceeded", GuardExceeded.new(256, 257, 12))
     * void error.offset
     * ```
     */
    (limit: number, actual: number, offset: number): (reason: GuardReason) => GuardExceeded
    /**
     * Data-first: pass the guard reason, limit, observed depth and offset directly.
     *
     * **Example** (Retain the offending offset)
     *
     * ```ts
     * import { GuardExceeded } from "./carriers.ts"
     *
     * const error = GuardExceeded.new("NestingDepthExceeded", 256, 257, 12)
     * void error.offset
     * ```
     */
    (reason: GuardReason, limit: number, actual: number, offset: number): GuardExceeded
  } = dual(4, (reason: GuardReason, limit: number, actual: number, offset: number): GuardExceeded =>
    GuardExceeded.make({ reason, offset, limit, actual, message: guardMessage({ reason, limit, actual }) })
  )

  /**
   * Type guard recognizing a `GuardExceeded` instance.
   *
   * @category predicates
   */
  static readonly is = S.is(this)
}

export declare namespace GuardExceeded {
  /**
   * The encoded form accepted by `GuardExceeded`.
   *
   * @see {@link GuardExceeded} for the schema that checks fields such as `_tag` and `reason`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GuardExceeded"
    readonly reason: MarkdownParseErrorCodeRaw.Encoded
    readonly offset: number
    readonly limit: number
    readonly actual: number
    readonly message: string
  }
}
