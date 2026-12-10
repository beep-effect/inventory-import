// The engine's raw carrier vocabulary. The internal parser throws these; ONLY
// the public modules (src/MarkdownDiagnostic.ts, src/Markdown.ts,
// src/MarkdownDocument.ts) catch them and materialize a MarkdownDiagnostic or
// a tagged error. This module imports nothing public — the dependency edge
// runs public modules -> engine only (toml src/internal/diagnostics.ts and
// src/internal/limits.ts precedent, collapsed into one file).

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./identity.ts"

/**
 * Defines the raw parse-condition vocabulary shared by the engine and public diagnostics.
 *
 * **Example** (Recognize the nesting guard code)
 *
 * ```ts
 * import { MarkdownParseErrorCodeRaw } from "./carriers.ts"
 *
 * MarkdownParseErrorCodeRaw.is.NestingDepthExceeded("NestingDepthExceeded") // => true
 * ```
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
 * console.log(MARKDOWN_PARSE_ERROR_CODES.join(", ")) // NestingDepthExceeded
 * ```
 *
 * @category constants
 */
export const MARKDOWN_PARSE_ERROR_CODES = MarkdownParseErrorCodeRaw.literals

/**
 * The union of all raw parse-error code string literals the engine emits.
 *
 * @category models
 */
export type MarkdownParseErrorCodeRaw = typeof MarkdownParseErrorCodeRaw.Type

/**
 * The engine's diagnostic record preserves a parse condition and its source span.
 *
 * **Details**
 *
 * Public modules derive `line`/`character` from `offset`.
 *
 * **Example** (Build an engine diagnostic record)
 *
 * ```ts
 * import { RawDiagnostic } from "./carriers.ts"
 *
 * const diagnostic = RawDiagnostic.make({ code: "NestingDepthExceeded", message: "too deep", offset: 7, length: 2 })
 * console.log(diagnostic.offset) // 7
 * ```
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
 * The engine's carrier for a recoverable-turned-fatal parse condition.
 *
 * **Example** (Carry a fatal diagnostic)
 *
 * ```ts
 * import { RawMarkdownError } from "./carriers.ts"
 *
 * const error = RawMarkdownError.make({
 *   code: "NestingDepthExceeded",
 *   message: "Markdown nesting exceeds the limit",
 *   offset: 12,
 *   length: 1
 * })
 * console.log(error.message) // Markdown nesting exceeds the limit
 * console.log(error.diagnostic.offset) // 12
 * ```
 *
 * @category errors
 */
export class RawMarkdownError extends S.TaggedError<RawMarkdownError, { readonly brand: unique symbol }>(
  $I.id("RawMarkdownError")
)("RawMarkdownError", RawDiagnostic.fields, {
  description: "The engine's diagnostic throw carrier, caught by the public facade."
}) {
  /**
   * Preserves the standard error name on the raw parse-condition carrier.
   *
   * **Example** (Inspect the raw parse error name)
   *
   * ```ts
   * import { RawMarkdownError } from "./carriers.ts"
   *
   * const error = RawMarkdownError.make({
   *   code: "NestingDepthExceeded",
   *   message: "Nesting limit exceeded",
   *   offset: 0,
   *   length: 1
   * })
   * console.log(error.name) // Error
   * ```
   *
   * @category getters
   */
  override readonly name = "Error"

  /**
   * Exposes the carried code, message and source span as a raw diagnostic record.
   *
   * **Example** (Read the carried diagnostic offset)
   *
   * ```ts
   * import { RawMarkdownError } from "./carriers.ts"
   *
   * const error = RawMarkdownError.make({
   *   code: "NestingDepthExceeded",
   *   message: "Nesting limit exceeded",
   *   offset: 3,
   *   length: 1
   * })
   * console.log(error.diagnostic.offset) // 3
   * ```
   *
   * @category getters
   */
  readonly diagnostic: RawDiagnostic = RawDiagnostic.make({
    code: this.code,
    message: this.message,
    offset: this.offset,
    length: this.length
  })
}

/**
 * Recognizes the raw parse-condition carrier; never a bare `instanceof` at a call site.
 *
 * **Example** (Recognize a raw parse error)
 *
 * ```ts
 * import { RawMarkdownError, isRawMarkdownError } from "./carriers.ts"
 *
 * const error: unknown = RawMarkdownError.make({
 *   code: "NestingDepthExceeded",
 *   message: "Nesting limit exceeded",
 *   offset: 0,
 *   length: 1
 * })
 * console.log(isRawMarkdownError(error)) // true
 * console.log(isRawMarkdownError("Nesting limit exceeded")) // false
 * ```
 *
 * @category predicates
 */
export const isRawMarkdownError = S.is(RawMarkdownError)

/**
 * The reasons a guard can trip; mirrors {@link MarkdownParseErrorCodeRaw}'s guard members.
 *
 * @category models
 */
export type GuardReason = MarkdownParseErrorCodeRaw

/** The guard-trip message: the reason, the configured limit and the observed depth. */
const guardMessage = (reason: GuardReason, limit: number, actual: number): string =>
  `${reason}: limit ${limit}, actual ${actual}`

/**
 * Signals that the engine exceeded a hardening cap.
 *
 * **Details**
 *
 * The engine throws this raw guard-trip signal when a hardening cap
 * (`MAX_NESTING_DEPTH`) is exceeded. Build it with {@link GuardExceeded.new},
 * which derives the message from the reason, limit and observed depth.
 *
 * **Gotchas**
 *
 * It must never escape a public entry point as a defect — the facade catches it
 * and materializes a typed `MarkdownParseError` carrying a `NestingDepthExceeded`
 * diagnostic.
 *
 * **Example** (Inspect a nesting guard trip)
 *
 * ```ts
 * import { GuardExceeded } from "./carriers.ts"
 *
 * const error = GuardExceeded.new("NestingDepthExceeded", 128, 129, 12)
 * console.log(error.message) // NestingDepthExceeded: limit 128, actual 129
 * console.log(error.offset) // 12
 * ```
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
   * console.log(error.offset) // 12
   * ```
   *
   * @category constructors
   */
  static new(reason: GuardReason, limit: number, actual: number, offset: number): GuardExceeded {
    return GuardExceeded.make({ reason, offset, limit, actual, message: guardMessage(reason, limit, actual) })
  }

  /**
   * Preserves the standard error name on the raw guard-trip signal.
   *
   * **Example** (Inspect the guard error name)
   *
   * ```ts
   * import { GuardExceeded } from "./carriers.ts"
   *
   * const error = GuardExceeded.new("NestingDepthExceeded", 128, 129, 12)
   * console.log(error.name) // Error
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
 * console.log(isGuardExceeded(error)) // true
 * console.log(isGuardExceeded("NestingDepthExceeded")) // false
 * ```
 *
 * @category predicates
 */
export const isGuardExceeded = S.is(GuardExceeded)
