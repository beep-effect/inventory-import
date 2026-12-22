/**
 * The structured diagnostic concept: TomlDiagnostic and the staged
 * error-code literal unions.
 *
 * **Details**
 *
 * Cycle firewall: the internal engine emits raw records carrying `code`,
 * `message`, `offset` and `length`; this module materializes them into
 * `TomlDiagnostic`, deriving `line`/`character` from `offset` against the
 * source text. The dependency edge runs public modules → engine only.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import * as Text from "@beep/utils/Text"

import {
  TOML_LEX_ERROR_CODES,
  TOML_PARSE_ERROR_CODES,
  TOML_SEMANTIC_ERROR_CODES,
  TOML_STRINGIFY_ERROR_CODES
} from "./internal/diagnostics.ts"
import { $I } from "./internal/identity.ts"

/**
 * Error codes emitted by the lexer stage.
 *
 * **Example** (Recognize a lexical error code)
 *
 * ```ts
 * import { TomlLexErrorCode } from "@beep/toml/TomlDiagnostic";
 * import * as S from "effect/Schema";
 *
 * S.is(TomlLexErrorCode)("UnterminatedString") // => true
 * ```
 *
 * @see {@link TomlLexErrorCode.Encoded} for the input alternatives including `"InvalidUtf8"` and `"UnterminatedString"`
 * @category models
 */
export const TomlLexErrorCode = LiteralKit(TOML_LEX_ERROR_CODES).pipe(
  $I.annotate("TomlLexErrorCode", { description: "Error codes emitted by the lexer stage." })
)

export type TomlLexErrorCode = typeof TomlLexErrorCode.Type
export declare namespace TomlLexErrorCode {
  /**
   * `TomlLexErrorCode` as it is encoded.
   *
   * @see {@link TomlLexErrorCode} for the schema that distinguishes the cases including `"InvalidUtf8"` and `"UnterminatedString"`
   * @category models
   */
  export type Encoded =
    | "InvalidUtf8"
    | "UnterminatedString"
    | "InvalidEscape"
    | "InvalidUnicodeEscape"
    | "ControlCharacterInString"
    | "ControlCharacterInComment"
    | "InvalidCharacter"
    | "BareCarriageReturn"
}

/**
 * Error codes emitted by the parser stage.
 *
 * **Example** (Recognize a syntax error code)
 *
 * ```ts
 * import { TomlParseErrorCode } from "@beep/toml/TomlDiagnostic";
 * import * as S from "effect/Schema";
 *
 * S.is(TomlParseErrorCode)("ExpectedEquals") // => true
 * ```
 *
 * @see {@link TomlParseErrorCode.Encoded} for the input alternatives including `"ExpectedKey"` and `"ExpectedEquals"`
 * @category models
 */
export const TomlParseErrorCode = LiteralKit(TOML_PARSE_ERROR_CODES).pipe(
  $I.annotate("TomlParseErrorCode", { description: "Error codes emitted by the parser stage." })
)

export type TomlParseErrorCode = typeof TomlParseErrorCode.Type
export declare namespace TomlParseErrorCode {
  /**
   * `TomlParseErrorCode` as it is encoded.
   *
   * @see {@link TomlParseErrorCode} for the schema that distinguishes the cases including `"ExpectedKey"` and `"ExpectedEquals"`
   * @category models
   */
  export type Encoded =
    | "ExpectedKey"
    | "ExpectedEquals"
    | "ExpectedValue"
    | "ExpectedNewline"
    | "ExpectedTableHeaderClose"
    | "UnterminatedArray"
    | "UnterminatedInlineTable"
    | "InvalidValue"
    | "InvalidNumber"
    | "IntegerOutOfRange"
    | "InvalidDateTime"
    | "NestingDepthExceeded"
}

/**
 * Error codes emitted by the semantic (table/key conflict) stage.
 *
 * **Example** (Recognize a key conflict code)
 *
 * ```ts
 * import { TomlSemanticErrorCode } from "@beep/toml/TomlDiagnostic";
 * import * as S from "effect/Schema";
 *
 * S.is(TomlSemanticErrorCode)("DuplicateKey") // => true
 * ```
 *
 * @see {@link TomlSemanticErrorCode.Encoded} for the input alternatives including `"DuplicateKey"` and `"TableRedefined"`
 * @category models
 */
export const TomlSemanticErrorCode = LiteralKit(TOML_SEMANTIC_ERROR_CODES).pipe(
  $I.annotate("TomlSemanticErrorCode", {
    description: "Error codes emitted by the semantic (table/key conflict) stage."
  })
)

export type TomlSemanticErrorCode = typeof TomlSemanticErrorCode.Type
export declare namespace TomlSemanticErrorCode {
  /**
   * `TomlSemanticErrorCode` as it is encoded.
   *
   * @see {@link TomlSemanticErrorCode} for the schema that distinguishes the cases including `"DuplicateKey"` and `"TableRedefined"`
   * @category models
   */
  export type Encoded =
    | "DuplicateKey"
    | "TableRedefined"
    | "ArrayOfTablesConflict"
    | "DottedKeyConflict"
    | "InlineTableExtended"
}

/**
 * Error codes emitted by the stringifier stage.
 *
 * **Example** (Recognize a serialization error code)
 *
 * ```ts
 * import { TomlStringifyErrorCode } from "@beep/toml/TomlDiagnostic";
 * import * as S from "effect/Schema";
 *
 * S.is(TomlStringifyErrorCode)("UnsupportedValue") // => true
 * ```
 *
 * @see {@link TomlStringifyErrorCode.Encoded} for the input alternatives including `"CircularReference"` and `"UnsupportedValue"`
 * @category models
 */
export const TomlStringifyErrorCode = LiteralKit(TOML_STRINGIFY_ERROR_CODES).pipe(
  $I.annotate("TomlStringifyErrorCode", { description: "Error codes emitted by the stringifier stage." })
)

export type TomlStringifyErrorCode = typeof TomlStringifyErrorCode.Type
export declare namespace TomlStringifyErrorCode {
  /**
   * `TomlStringifyErrorCode` as it is encoded.
   *
   * @see {@link TomlStringifyErrorCode} for the schema that distinguishes the cases including `"CircularReference"` and `"UnsupportedValue"`
   * @category models
   */
  export type Encoded = "CircularReference" | "UnsupportedValue" | "IntegerOutOfRange" | "NestingDepthExceeded"
}

/**
 * Union of all TOML error codes across all pipeline stages. Stage discrimination lives here (in the code), not in separate error classes.
 *
 * **Details**
 *
 * {@link TomlLexErrorCode} covers tokenization. {@link TomlParseErrorCode} covers syntax.
 * {@link TomlSemanticErrorCode} covers document rules and {@link TomlStringifyErrorCode} covers writing.
 *
 * **Example** (Recognize a code across pipeline stages)
 *
 * ```ts
 * import { TomlErrorCode } from "@beep/toml/TomlDiagnostic";
 * import * as S from "effect/Schema";
 *
 * S.is(TomlErrorCode)("DuplicateKey") // => true
 * ```
 *
 * @see {@link TomlErrorCode.Encoded} for the input alternatives including `"InvalidUtf8"` and `"UnterminatedString"`
 * @category models
 */
export const TomlErrorCode = S.Union([
  TomlLexErrorCode,
  TomlParseErrorCode,
  TomlSemanticErrorCode,
  TomlStringifyErrorCode
]).pipe(
  $I.annotate("TomlErrorCode", {
    description:
      "Union of all TOML error codes across all pipeline stages. Stage discrimination lives here (in the code), not in separate error classes."
  })
)

export type TomlErrorCode = typeof TomlErrorCode.Type
export declare namespace TomlErrorCode {
  /**
   * `TomlErrorCode` as it is encoded.
   *
   * @see {@link TomlErrorCode} for the schema that distinguishes the cases including `"InvalidUtf8"` and `"UnterminatedString"`
   * @category models
   */
  export type Encoded =
    | "InvalidUtf8"
    | "UnterminatedString"
    | "InvalidEscape"
    | "InvalidUnicodeEscape"
    | "ControlCharacterInString"
    | "ControlCharacterInComment"
    | "InvalidCharacter"
    | "BareCarriageReturn"
    | "ExpectedKey"
    | "ExpectedEquals"
    | "ExpectedValue"
    | "ExpectedNewline"
    | "ExpectedTableHeaderClose"
    | "UnterminatedArray"
    | "UnterminatedInlineTable"
    | "InvalidValue"
    | "InvalidNumber"
    | "IntegerOutOfRange"
    | "InvalidDateTime"
    | "NestingDepthExceeded"
    | "DuplicateKey"
    | "TableRedefined"
    | "ArrayOfTablesConflict"
    | "DottedKeyConflict"
    | "InlineTableExtended"
    | "CircularReference"
    | "UnsupportedValue"
}

/**
 * One structured diagnostic: its (TomlErrorCode:type), a human-readable `message`, and its exact position (`offset`/`length`, plus zero-based `line`/`character`).
 *
 * **Details**
 *
 * The five-field positional core (`code`/`offset`/`length`/`line`/`character`)
 * is structurally identical to `@beep/jsonc`'s parse-error detail shape
 * and `@beep/yaml`'s `YamlDiagnostic`; `message` is this package's
 * additive extra.
 *
 * **Example** (Construct a positioned diagnostic)
 *
 * ```ts
 * import { TomlDiagnostic } from "@beep/toml/TomlDiagnostic";
 *
 * const diagnostic = TomlDiagnostic.make({
 *   code: "ExpectedKey", message: "Expected a key",
 *   offset: 0, length: 1, line: 0, character: 0,
 * });
 * diagnostic.code // => "ExpectedKey"
 * ```
 *
 * @see {@link TomlDiagnostic.Encoded} for fields such as `code` and `message`
 * @see {@link TomlErrorCode} for the codes for each stage of processing
 * @category models
 */
export class TomlDiagnostic extends S.Opaque<TomlDiagnostic, { readonly brand: unique symbol }>()(
  S.Struct({
    code: TomlErrorCode.pipe(
      S.annotateKey({
        description: "Failure category emitted during TOML lexing, parsing, semantic validation, or stringification"
      })
    ),
    message: S.String.pipe(
      S.annotateKey({
        description: "Human-readable explanation supplied by the TOML engine for the failure"
      })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description:
          "Zero-based start position of the diagnostic span in source UTF-16 code units, or zero for stringification failures"
      })
    ),
    length: S.Finite.pipe(
      S.annotateKey({
        description:
          "Diagnostic span length in source UTF-16 code units, with zero used for position-only or stringification failures"
      })
    ),
    line: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based source line derived from the diagnostic offset, counting CRLF as one line break"
      })
    ),
    character: S.Finite.pipe(
      S.annotateKey({
        description:
          "Zero-based position within the source line in UTF-16 code units, derived from the diagnostic offset"
      })
    )
  }).pipe(
    $I.annotate("TomlDiagnostic", {
      description:
        "One structured diagnostic: its (TomlErrorCode:type), a human-readable `message`, and its exact position (`offset`/`length`, plus zero-based `line`/`character`)."
    })
  )
) {
  /**
   * Materialize an engine record, deriving `line`/`character` (0-based)
   * from `offset` against the source text. Advanced — the parse/stringify
   * entry points call this for you.
   *
   * **Details**
   *
   * `source` is the text the record's `offset` indexes into; `raw` is the engine record (`code`, `message`, `offset`
   * and `length`). The result is the diagnostic with `line` and `character` filled in.
   *
   * **Example** (Derive a position after a CRLF newline)
   *
   * ```ts
   * import { TomlDiagnostic } from "@beep/toml/TomlDiagnostic";
   *
   * const diagnostic = TomlDiagnostic.fromRaw("a = 1\r\n?", {
   *   code: "ExpectedKey", message: "Expected a key", offset: 7, length: 1,
   * });
   * `${diagnostic.line}:${diagnostic.character}` // => "1:0"
   * ```
   *
   * @category constructors
   */
  static readonly fromRaw: {
    /**
     * Data-first: the source text, then the engine record.
     *
     * **Example** (Derive a position after a CRLF newline)
     *
     * ```ts
     * import { TomlDiagnostic } from "@beep/toml/TomlDiagnostic"
     *
     * const diagnostic = TomlDiagnostic.fromRaw("a = 1\r\n?", {
     *   code: "ExpectedKey",
     *   message: "Expected a key",
     *   offset: 7,
     *   length: 1
     * })
     * diagnostic.line // => 1
     * ```
     */
    (
      source: string,
      raw: { readonly code: TomlErrorCode; readonly message: string; readonly offset: number; readonly length: number }
    ): TomlDiagnostic
    /**
     * Data-last: the engine record first, for a pipe.
     *
     * **Example** (Derive a position in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { TomlDiagnostic } from "@beep/toml/TomlDiagnostic"
     *
     * const diagnostic = pipe(
     *   "a = 1\n?",
     *   TomlDiagnostic.fromRaw({ code: "ExpectedKey", message: "Expected a key", offset: 6, length: 1 })
     * )
     * diagnostic.character // => 0
     * ```
     */
    (raw: {
      readonly code: TomlErrorCode
      readonly message: string
      readonly offset: number
      readonly length: number
    }): (source: string) => TomlDiagnostic
  } = dual(
    2,
    (
      source: string,
      raw: { readonly code: TomlErrorCode; readonly message: string; readonly offset: number; readonly length: number }
    ): TomlDiagnostic => {
      const { line, character } = Text.lineCharacterAt(source, raw.offset)
      return TomlDiagnostic.make({
        code: raw.code,
        message: raw.message,
        offset: raw.offset,
        length: raw.length,
        line,
        character
      })
    }
  )
}
export declare namespace TomlDiagnostic {
  /**
   * `TomlDiagnostic` as it is encoded.
   *
   * @see {@link TomlDiagnostic} for the schema that checks fields such as `code` and `message`
   * @category models
   */
  export interface Encoded {
    readonly code: TomlErrorCode.Encoded
    readonly message: string
    readonly offset: number
    readonly length: number
    readonly line: number
    readonly character: number
  }
}
