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
 * void [MARKDOWN_PARSE_ERROR_CODES.join(", ")]
 * ```
 *
 * @category constants
 */
export const MARKDOWN_PARSE_ERROR_CODES = MarkdownParseErrorCodeRaw.literals

/**
 * @category models
 */
export type MarkdownParseErrorCodeRaw = S.Schema.Type<typeof MarkdownParseErrorCodeRaw>

/**
 * An engine diagnostic record before public source coordinates are materialized.
 *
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

/**
 * @category models
 */
export declare namespace RawDiagnostic {
  /**
   * The plain diagnostic record: a constructed {@link RawDiagnostic} or an object literal with the same fields.
   *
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
 * @category errors
 
 */
export class RawMarkdownError extends S.TaggedError<RawMarkdownError, { readonly brand: unique symbol }>(
  $I.id("RawMarkdownError")
)("RawMarkdownError", RawDiagnostic.fields, {
  description: "The engine's diagnostic throw carrier, caught by the public facade."
}) {
  static readonly is = S.is(this)
}

/**
 * Recognizes the raw parse-condition carrier; never a bare `instanceof` at a call site.
 *
 * **Example** (Recognize a raw parse error)
 *
 * ```ts
 * import { isRawMarkdownError, RawMarkdownError } from "./carriers.ts"
 *
 * const error: unknown = RawMarkdownError.make({
 *   code: "NestingDepthExceeded",
 *   message: "Nesting limit exceeded",
 *   offset: 0,
 *   length: 1
 * })
 * void (isRawMarkdownError(error))
 * void (isRawMarkdownError("Nesting limit exceeded"))
 * ```
 *
 * @category predicates
 */
export const isRawMarkdownError = RawMarkdownError.is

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
   * **Example** (Retain the offending offset)
   *
   * ```ts
   * import { GuardExceeded } from "./carriers.ts"
   *
   * const error = GuardExceeded.new("NestingDepthExceeded", 256, 257, 12)
   * void (error.offset)
   * ```
   *
   * @category constructors
   */
  static readonly is = S.is(this)

  static readonly new: {
    (limit: number, actual: number, offset: number): (reason: GuardReason) => GuardExceeded
    (reason: GuardReason, limit: number, actual: number, offset: number): GuardExceeded
  } = dual(4, (reason: GuardReason, limit: number, actual: number, offset: number): GuardExceeded =>
    GuardExceeded.make({ reason, offset, limit, actual, message: guardMessage({ reason, limit, actual }) })
  )

  /**
   * Preserves the standard error name on the raw guard-trip signal.
   *
   * **Example** (Inspect the guard error name)
   *
   * ```ts
   * import { GuardExceeded } from "./carriers.ts"
   *
   * const error = GuardExceeded.new("NestingDepthExceeded", 128, 129, 12)
   * void (error.name)
   * ```
   *
   * @category getters
   */
  override readonly name = "Error"
}

/**
 * Recognizes a guard-trip signal; never a bare `instanceof` at a call site.
 *
 * **Example** (Recognize a guard signal)
 *
 * ```ts
 * import { GuardExceeded, isGuardExceeded } from "./carriers.ts"
 *
 * const error: unknown = GuardExceeded.new("NestingDepthExceeded", 128, 129, 12)
 * void (isGuardExceeded(error))
 * void (isGuardExceeded("NestingDepthExceeded"))
 * ```
 *
 * @category predicates
 */
export const isGuardExceeded = GuardExceeded.is
