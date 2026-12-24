/**
 * The engine's raw diagnostics: the staged error-code lists, the record a failure carries before a public module
 * positions it, and the one way the scanner and the parser fail.
 *
 * @packageDocumentation
 */

import { dual, identity } from "effect/Function"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { defect } from "@beep/utils/Defect"

import { $I } from "./identity.ts"

/**
 * Lists the diagnostic codes emitted while scanning TOML source.
 *
 * **Example** (Count lexical diagnostic codes)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { TOML_LEX_ERROR_CODES } from "./diagnostics.ts"
 *
 * A.length(TOML_LEX_ERROR_CODES) // => 8
 * ```
 *
 * @category constants
 */
export const TOML_LEX_ERROR_CODES = [
  "InvalidUtf8",
  "UnterminatedString",
  "InvalidEscape",
  "InvalidUnicodeEscape",
  "ControlCharacterInString",
  "ControlCharacterInComment",
  "InvalidCharacter",
  "BareCarriageReturn"
] as const

/**
 * Lists the diagnostic codes emitted while parsing TOML expressions and values.
 *
 * **Example** (Count parsing diagnostic codes)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { TOML_PARSE_ERROR_CODES } from "./diagnostics.ts"
 *
 * A.length(TOML_PARSE_ERROR_CODES) // => 12
 * ```
 *
 * @category constants
 */
export const TOML_PARSE_ERROR_CODES = [
  "ExpectedKey",
  "ExpectedEquals",
  "ExpectedValue",
  "ExpectedNewline",
  "ExpectedTableHeaderClose",
  "UnterminatedArray",
  "UnterminatedInlineTable",
  "InvalidValue",
  "InvalidNumber",
  "IntegerOutOfRange",
  "InvalidDateTime",
  "NestingDepthExceeded"
] as const

/**
 * Lists the diagnostic codes emitted when TOML keys and tables conflict.
 *
 * **Example** (Count semantic diagnostic codes)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { TOML_SEMANTIC_ERROR_CODES } from "./diagnostics.ts"
 *
 * A.length(TOML_SEMANTIC_ERROR_CODES) // => 5
 * ```
 *
 * @category constants
 */
export const TOML_SEMANTIC_ERROR_CODES = [
  "DuplicateKey",
  "TableRedefined",
  "ArrayOfTablesConflict",
  "DottedKeyConflict",
  "InlineTableExtended"
] as const

/**
 * Lists the diagnostic codes emitted when serializing unsupported or invalid TOML values.
 *
 * **Details**
 *
 * `IntegerOutOfRange` and `NestingDepthExceeded` are intentionally shared
 * with parsing: the same concepts apply on both the parse and stringify sides.
 *
 * **Example** (Count stringify diagnostic codes)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { TOML_STRINGIFY_ERROR_CODES } from "./diagnostics.ts"
 *
 * A.length(TOML_STRINGIFY_ERROR_CODES) // => 4
 * ```
 *
 * @category constants
 */
export const TOML_STRINGIFY_ERROR_CODES = [
  "CircularReference",
  "UnsupportedValue",
  "IntegerOutOfRange",
  "NestingDepthExceeded"
] as const

/**
 * Identifies a diagnostic produced by the TOML scanner.
 *
 * @category models
 */
export type TomlLexErrorCodeRaw = (typeof TOML_LEX_ERROR_CODES)[number]
/**
 * Identifies a diagnostic produced by TOML syntax or value parsing.
 *
 * @category models
 */
export type TomlParseErrorCodeRaw = (typeof TOML_PARSE_ERROR_CODES)[number]
/**
 * Identifies a diagnostic produced by TOML key and table analysis.
 *
 * @category models
 */
export type TomlSemanticErrorCodeRaw = (typeof TOML_SEMANTIC_ERROR_CODES)[number]
/**
 * Identifies a diagnostic produced by TOML serialization.
 *
 * @category models
 */
export type TomlStringifyErrorCodeRaw = (typeof TOML_STRINGIFY_ERROR_CODES)[number]
/**
 * Combines the raw diagnostic codes accepted across all TOML engine stages.
 *
 * @category models
 */
export type TomlErrorCodeRaw =
  | TomlLexErrorCodeRaw
  | TomlParseErrorCodeRaw
  | TomlSemanticErrorCodeRaw
  | TomlStringifyErrorCodeRaw

/**
 * An engine diagnostic before the facade derives line and character positions.
 *
 * **Example** (Decode a raw diagnostic)
 *
 * ```ts
 * import { RawDiagnostic } from "./diagnostics.ts"
 * import * as S from "effect/Schema";
 *
 * const diagnostic = RawDiagnostic.make({
 *   code: "ExpectedKey", message: "Expected a key", offset: 0, length: 1,
 * });
 * S.is(RawDiagnostic)(diagnostic) // => true
 * ```
 *
 * @see {@link RawDiagnostic.Encoded} for fields such as `code` and `message`
 * @category models
 */
export class RawDiagnostic extends S.Opaque<RawDiagnostic, { readonly brand: unique symbol }>()(
  S.Struct({
    code: S.Union([
      S.Literals(TOML_LEX_ERROR_CODES),
      S.Literals(TOML_PARSE_ERROR_CODES),
      S.Literals(TOML_SEMANTIC_ERROR_CODES),
      S.Literals(TOML_STRINGIFY_ERROR_CODES)
    ]).pipe(S.annotateKey({ description: "The engine stage's diagnostic code." })),
    message: S.String.pipe(S.annotateKey({ description: "The diagnostic's explanatory text." })),
    offset: S.Finite.pipe(S.annotateKey({ description: "Zero-based source offset of the offending span." })),
    length: S.Finite.pipe(S.annotateKey({ description: "Length of the offending source span." }))
  }).pipe(
    $I.annotate("RawDiagnostic", {
      description: "An engine diagnostic before the facade derives line and character positions."
    })
  )
) {}
export declare namespace RawDiagnostic {
  /**
   * `RawDiagnostic` as it is encoded.
   *
   * @see {@link RawDiagnostic} for the schema that checks fields such as `code` and `message`
   * @category models
   */
  export interface Encoded {
    readonly code: TomlErrorCodeRaw
    readonly message: string
    readonly offset: number
    readonly length: number
  }
}

/**
 * The engine's diagnostic throw carrier, caught by the public facade.
 *
 * **Details**
 *
 * Carries engine diagnostics as the engine's only throw carrier besides `GuardExceeded`.
 *
 * **Example** (Inspect the carried diagnostic)
 *
 * ```ts
 * import { RawTomlError } from "./diagnostics.ts"
 *
 * const error = RawTomlError.make({
 *   code: "ExpectedKey", message: "Expected a key", offset: 0, length: 1,
 * });
 * error.diagnostic.code // => "ExpectedKey"
 * ```
 *
 * @see {@link RawTomlError.Encoded} for fields such as `_tag` and `code`
 * @category errors
 */
export class RawTomlError extends S.TaggedError<RawTomlError, { readonly brand: unique symbol }>($I.id("RawTomlError"))(
  "RawTomlError",
  RawDiagnostic.fields,
  {
    description: "The engine's diagnostic throw carrier, caught by the public facade."
  }
) {
  /**
   * Exposes the carried code, message and source span as a raw diagnostic record.
   *
   * **Example** (Read the diagnostic source offset)
   *
   * ```ts
   * import { RawTomlError } from "./diagnostics.ts"
   *
   * const error = RawTomlError.make({
   *   code: "ExpectedKey", message: "Expected a key", offset: 0, length: 1,
   * });
   * error.diagnostic.offset // => 0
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

  /**
   * Recognizes the raw TOML error carrier before public facades materialize a typed diagnostic.
   *
   * **Example** (Recognize a raw error carrier)
   *
   * ```ts
   * import { RawTomlError } from "./diagnostics.ts"
   *
   * const error = RawTomlError.make({
   *   code: "ExpectedKey", message: "Expected a key", offset: 0, length: 1,
   * });
   * RawTomlError.is(error) // => true
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(RawTomlError)
}
export declare namespace RawTomlError {
  /**
   * `RawTomlError` as it is encoded.
   *
   * @see {@link RawTomlError} for the schema that checks fields such as `_tag` and `code`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "RawTomlError"
    readonly code: TomlErrorCodeRaw
    readonly message: string
    readonly offset: number
    readonly length: number
  }
}

/**
 * A programmer defect encountered while computing TOML formatting or
 * modification edits.
 *
 * **Example** (Recognize a formatting invariant defect)
 *
 * ```ts
 * import { TomlFormatInvariantError } from "./diagnostics.ts"
 *
 * const error = TomlFormatInvariantError.make({ message: "missing TOML path segment" })
 * TomlFormatInvariantError.is(error) // => true
 * ```
 *
 * @see {@link TomlFormatInvariantError.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class TomlFormatInvariantError extends S.TaggedError<
  TomlFormatInvariantError,
  {
    readonly brand: unique symbol
  }
>($I.id("TomlFormatInvariantError"))(
  "TomlFormatInvariantError",
  {
    message: S.String.pipe(
      S.annotateKey({
        description:
          "Explanation of the missing CST node, path segment or splice span required by formatting or modification."
      })
    )
  },
  {
    description: "A programmer defect encountered while computing TOML formatting or modification edits."
  }
) {
  /**
   * Recognizes a formatting invariant defect.
   *
   * **Example** (Recognize the defect)
   *
   * ```ts
   * import { TomlFormatInvariantError } from "./diagnostics.ts"
   *
   * TomlFormatInvariantError.is(TomlFormatInvariantError.make({ message: "m" })) // => true
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(TomlFormatInvariantError)
}
export declare namespace TomlFormatInvariantError {
  /**
   * `TomlFormatInvariantError` as it is encoded.
   *
   * @see {@link TomlFormatInvariantError} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TomlFormatInvariantError"
    readonly message: string
  }
}

/**
 * Throws a {@link RawTomlError} for the span `[offset, offset + length)`: the
 * lexer's and parser's shared failure exit.
 *
 * **Example** (Raise a positioned engine error)
 *
 * ```ts
 * import { RawTomlError, raise } from "./diagnostics.ts"
 * import * as Result from "effect/Result";
 *
 * const result = Result.try({
 *   try: () => raise("ExpectedKey", "Expected a key", 3, 1),
 *   catch: (defect) => (RawTomlError.is(defect) ? defect.diagnostic.offset : -1),
 * });
 * Result.isFailure(result) && result.failure // => 3
 * ```
 *
 * @category programs
 */
export const raise: {
  /**
   * Data-first: the code, then the message and the span.
   *
   * **Example** (Raise a positioned engine error)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { RawTomlError, raise } from "./diagnostics.ts"
   *
   * const result = Result.try({
   *   try: () => raise("ExpectedKey", "Expected a key", 3, 1),
   *   catch: (defect) => (RawTomlError.is(defect) ? defect.diagnostic.offset : -1)
   * })
   * Result.isFailure(result) // => true
   * ```
   */
  (code: TomlErrorCodeRaw, message: string, offset: number, length: number): never
  /**
   * Data-last: the message and the span first, the code last, for a pipe.
   *
   * **Example** (Raise in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Result from "effect/Result"
   * import { RawTomlError, raise } from "./diagnostics.ts"
   *
   * const result = Result.try({
   *   try: () => pipe("ExpectedKey", raise("Expected a key", 3, 1)),
   *   catch: (defect) => (RawTomlError.is(defect) ? defect.diagnostic.code : "Other")
   * })
   * Result.isFailure(result) // => true
   * ```
   */
  (message: string, offset: number, length: number): (code: TomlErrorCodeRaw) => never
} = dual(4, (code: TomlErrorCodeRaw, message: string, offset: number, length: number): never =>
  defect(RawTomlError.make({ code, message, offset, length }))
)

/**
 * Throws a value the engine does not own back out unchanged: a defect that is neither a {@link RawTomlError} nor a
 * guard trip is a genuine bug, so a public entry point lets it escape as it was thrown instead of typing it.
 *
 * **Example** (Let a foreign defect escape unchanged)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { rethrowForeign } from "./diagnostics.ts"
 *
 * const result = Result.try({ try: () => rethrowForeign("boom"), catch: (thrown) => thrown })
 * Result.isFailure(result) && result.failure // => "boom"
 * ```
 *
 * @category programs
 */
export const rethrowForeign = (thrown: unknown): never => Result.getOrThrowWith(Result.fail(thrown), identity)
