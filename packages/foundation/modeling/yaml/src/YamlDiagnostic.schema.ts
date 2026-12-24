/**
 * The structured diagnostic concept: YamlDiagnostic (carried by both error
 * payloads and YamlDocument's warnings-as-data arrays), the staged error-code
 * literal unions, and the single fatal-code predicate.
 *
 * **Details**
 *
 * Cycle firewall: the internal engine emits raw
 * `{ code, message, offset, length }` records; this module materializes them into `YamlDiagnostic`,
 * deriving `line`/`character` from `offset` against the source text. The
 * dependency edge runs public modules → engine only.
 *
 * The five-field positional core (`code`/`offset`/`length`/`line`/`character`)
 * is structurally identical to `JsoncParseErrorDetail` per the jsonc/yaml
 * parity convention; `message` is yaml's additive extra.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import * as Text from "@beep/utils/Text"

import {
  YAML_COMPOSE_ERROR_CODES,
  YAML_LEX_ERROR_CODES,
  YAML_MODIFY_ERROR_CODES,
  YAML_PARSE_ERROR_CODES,
  YAML_STRINGIFY_ERROR_CODES,
  isFatalCode
} from "./internal/diagnostics.ts"
import { $I } from "./internal/identity.ts"

/**
 * Error codes emitted by the lexer stage.
 *
 * **Example** (Validate a lexer diagnostic code)
 *
 * ```ts
 * import { YamlLexErrorCode } from "@beep/yaml/YamlDiagnostic"
 * import * as S from "effect/Schema"
 *
 * S.is(YamlLexErrorCode)("UnexpectedCharacter") // => true
 * ```
 *
 * @see {@link YamlLexErrorCode.Encoded} for the input alternatives including `"UnexpectedCharacter"` and `"UnterminatedString"`
 * @category models
 */
export const YamlLexErrorCode = LiteralKit(YAML_LEX_ERROR_CODES).pipe(
  $I.annotate("YamlLexErrorCode", { description: "Error codes emitted by the lexer stage." })
)

export type YamlLexErrorCode = typeof YamlLexErrorCode.Type

export declare namespace YamlLexErrorCode {
  /**
   * `YamlLexErrorCode` as it is encoded.
   *
   * @see {@link YamlLexErrorCode} for the schema that distinguishes the cases including `"UnexpectedCharacter"` and `"UnterminatedString"`
   * @category models
   */
  export type Encoded =
    | "UnexpectedCharacter"
    | "UnterminatedString"
    | "InvalidEscapeSequence"
    | "InvalidUnicode"
    | "UnterminatedBlockScalar"
    | "UnterminatedFlowCollection"
    | "InvalidDirective"
    | "InvalidTagHandle"
    | "InvalidAnchorName"
    | "UnexpectedByteOrderMark"
}

/**
 * Error codes emitted by the CST-parser stage.
 *
 * **Example** (Validate a parser diagnostic code)
 *
 * ```ts
 * import { YamlParseErrorCode } from "@beep/yaml/YamlDiagnostic"
 * import * as S from "effect/Schema"
 *
 * S.is(YamlParseErrorCode)("DuplicateKey") // => true
 * ```
 *
 * @see {@link YamlParseErrorCode.Encoded} for the input alternatives including `"InvalidIndentation"` and `"DuplicateKey"`
 * @category models
 */
export const YamlParseErrorCode = LiteralKit(YAML_PARSE_ERROR_CODES).pipe(
  $I.annotate("YamlParseErrorCode", { description: "Error codes emitted by the CST-parser stage." })
)

export type YamlParseErrorCode = typeof YamlParseErrorCode.Type

export declare namespace YamlParseErrorCode {
  /**
   * `YamlParseErrorCode` as it is encoded.
   *
   * @see {@link YamlParseErrorCode} for the schema that distinguishes the cases including `"InvalidIndentation"` and `"DuplicateKey"`
   * @category models
   */
  export type Encoded =
    | "InvalidIndentation"
    | "DuplicateKey"
    | "UnexpectedToken"
    | "MissingValue"
    | "MissingKey"
    | "TabIndentation"
    | "InvalidBlockStructure"
    | "MalformedFlowCollection"
    | "NestingDepthExceeded"
}

/**
 * Error codes emitted by the composer stage.
 *
 * **Example** (Validate a composer diagnostic code)
 *
 * ```ts
 * import { YamlComposerErrorCode } from "@beep/yaml/YamlDiagnostic"
 * import * as S from "effect/Schema"
 *
 * S.is(YamlComposerErrorCode)("UndefinedAlias") // => true
 * ```
 *
 * @see {@link YamlComposerErrorCode.Encoded} for the input alternatives including `"InvalidDirective"` and `"UndefinedAlias"`
 * @category models
 */
export const YamlComposerErrorCode = LiteralKit(YAML_COMPOSE_ERROR_CODES).pipe(
  $I.annotate("YamlComposerErrorCode", { description: "Error codes emitted by the composer stage." })
)

export type YamlComposerErrorCode = typeof YamlComposerErrorCode.Type

export declare namespace YamlComposerErrorCode {
  /**
   * `YamlComposerErrorCode` as it is encoded.
   *
   * @see {@link YamlComposerErrorCode} for the schema that distinguishes the cases including `"InvalidDirective"` and `"UndefinedAlias"`
   * @category models
   */
  export type Encoded =
    | "InvalidDirective"
    | "UndefinedAlias"
    | "DuplicateAnchor"
    | "CircularAlias"
    | "UnresolvedTag"
    | "InvalidTagValue"
    | "AliasCountExceeded"
}

/**
 * Error codes emitted by the stringifier (the circular-reference guard).
 *
 * **Example** (Validate a stringifier diagnostic code)
 *
 * ```ts
 * import { YamlStringifyErrorCode } from "@beep/yaml/YamlDiagnostic"
 * import * as S from "effect/Schema"
 *
 * S.is(YamlStringifyErrorCode)("CircularReference") // => true
 * ```
 *
 * @see {@link YamlStringifyErrorCode.Encoded} for the `"CircularReference"` input for YamlStringifyErrorCode
 * @category models
 */
export const YamlStringifyErrorCode = LiteralKit(YAML_STRINGIFY_ERROR_CODES).pipe(
  $I.annotate("YamlStringifyErrorCode", {
    description: "Error codes emitted by the stringifier (the circular-reference guard)."
  })
)

export type YamlStringifyErrorCode = typeof YamlStringifyErrorCode.Type

export declare namespace YamlStringifyErrorCode {
  /**
   * `YamlStringifyErrorCode` as it is encoded.
   *
   * @see {@link YamlStringifyErrorCode} for the schema that checks the `"CircularReference"` input for YamlStringifyErrorCode
   * @category models
   */
  export type Encoded = "CircularReference"
}

/**
 * Error codes emitted by `YamlFormat.modify`'s path navigation against an already-composed AST — not raised by
 * the parser/composer/stringifier.
 *
 * **Example** (Validate a modify diagnostic code)
 *
 * ```ts
 * import { YamlModifyErrorCode } from "@beep/yaml/YamlDiagnostic"
 * import * as S from "effect/Schema"
 *
 * S.is(YamlModifyErrorCode)("PathNotFound") // => true
 * ```
 *
 * @see {@link YamlModifyErrorCode.Encoded} for the input alternatives including `"NestingDepthExceeded"` and `"CircularReference"`
 * @category models
 */
export const YamlModifyErrorCode = LiteralKit(YAML_MODIFY_ERROR_CODES).pipe(
  $I.annotate("YamlModifyErrorCode", {
    description:
      "Error codes emitted by `YamlFormat.modify`'s path navigation against an already-composed AST — not raised by the parser/composer/stringifier."
  })
)

export type YamlModifyErrorCode = typeof YamlModifyErrorCode.Type

export declare namespace YamlModifyErrorCode {
  /**
   * `YamlModifyErrorCode` as it is encoded.
   *
   * @see {@link YamlModifyErrorCode} for the schema that distinguishes the cases including `"NestingDepthExceeded"` and `"CircularReference"`
   * @category models
   */
  export type Encoded =
    | "NestingDepthExceeded"
    | "CircularReference"
    | "EmptyDocument"
    | "PathNotFound"
    | "InvalidIndex"
    | "NotNavigable"
    | "MultiDocumentStream"
    | "DirectiveCarryingDocument"
    | "UnsupportedYamlVersion"
}

/**
 * Union of all YAML error codes across all pipeline stages. Stage discrimination lives here (in the code), not
 * in separate error classes.
 *
 * **Details**
 *
 * {@link YamlLexErrorCode} covers tokenization, {@link YamlParseErrorCode} syntax and {@link YamlComposerErrorCode} composition.
 * {@link YamlStringifyErrorCode} covers writing and {@link YamlModifyErrorCode} covers edits.
 *
 * **Example** (Validate a pipeline diagnostic code)
 *
 * ```ts
 * import { YamlErrorCode } from "@beep/yaml/YamlDiagnostic"
 * import * as S from "effect/Schema"
 *
 * S.is(YamlErrorCode)("UnexpectedToken") // => true
 * ```
 *
 * @see {@link YamlErrorCode.Encoded} for the input alternatives including `"UnexpectedCharacter"` and `"UnterminatedString"`
 * @category models
 */
export const YamlErrorCode = S.Union([
  YamlLexErrorCode,
  YamlParseErrorCode,
  YamlComposerErrorCode,
  YamlStringifyErrorCode,
  YamlModifyErrorCode
]).pipe(
  $I.annotate("YamlErrorCode", {
    description:
      "Union of all YAML error codes across all pipeline stages. Stage discrimination lives here (in the code), not in separate error classes."
  })
)

export type YamlErrorCode = typeof YamlErrorCode.Type

export declare namespace YamlErrorCode {
  /**
   * `YamlErrorCode` as it is encoded.
   *
   * @see {@link YamlErrorCode} for the schema that distinguishes the cases including `"UnexpectedCharacter"` and `"UnterminatedString"`
   * @category models
   */
  export type Encoded =
    | "UnexpectedCharacter"
    | "UnterminatedString"
    | "InvalidEscapeSequence"
    | "InvalidUnicode"
    | "UnterminatedBlockScalar"
    | "UnterminatedFlowCollection"
    | "InvalidDirective"
    | "InvalidTagHandle"
    | "InvalidAnchorName"
    | "UnexpectedByteOrderMark"
    | "InvalidIndentation"
    | "DuplicateKey"
    | "UnexpectedToken"
    | "MissingValue"
    | "MissingKey"
    | "TabIndentation"
    | "InvalidBlockStructure"
    | "MalformedFlowCollection"
    | "NestingDepthExceeded"
    | "UndefinedAlias"
    | "DuplicateAnchor"
    | "CircularAlias"
    | "UnresolvedTag"
    | "InvalidTagValue"
    | "AliasCountExceeded"
    | "CircularReference"
    | "EmptyDocument"
    | "PathNotFound"
    | "InvalidIndex"
    | "NotNavigable"
    | "MultiDocumentStream"
    | "DirectiveCarryingDocument"
    | "UnsupportedYamlVersion"
}

/**
 * One structured diagnostic: its (YamlErrorCode:type), a human-readable `message`, and its exact position
 * (`offset`/`length`, plus zero-based `line`/`character`). Used for both errors and warnings-as-data; fatality
 * is a property of the code — see YamlDiagnostic.isFatal.
 *
 * **Details**
 *
 * The five-field positional core (`code`/`offset`/`length`/`line`/`character`)
 * is structurally identical to `@beep/jsonc`'s parse-error detail shape;
 * `message` is this package's additive extra.
 *
 * **Example** (Construct a positioned diagnostic)
 *
 * ```ts
 * import { YamlDiagnostic } from "@beep/yaml/YamlDiagnostic"
 *
 * const diagnostic = YamlDiagnostic.make({
 *   code: "DuplicateKey", message: "Repeated mapping key",
 *   offset: 8, length: 4, line: 1, character: 0
 * })
 * diagnostic.message // => "Repeated mapping key"
 * ```
 *
 * @see {@link YamlDiagnostic.Encoded} for fields such as `code` and `message`
 * @see {@link YamlDiagnostic.isFatal} for whether the code makes the diagnostic fatal
 * @see {@link YamlErrorCode} for the codes for each stage of processing
 * @category models
 */
export class YamlDiagnostic extends S.Opaque<YamlDiagnostic, { readonly brand: unique symbol }>()(
  S.Struct({
    code: YamlErrorCode.pipe(
      S.annotateKey({
        description: "Pipeline error identifier used to classify the diagnostic and determine whether it is fatal"
      })
    ),
    message: S.String.pipe(S.annotateKey({ description: "Human-readable explanation of the YAML issue" })),
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based start position of the diagnostic span in source UTF-16 code units"
      })
    ),
    length: S.Finite.pipe(
      S.annotateKey({
        description: "Extent of the diagnostic span in source UTF-16 code units"
      })
    ),
    line: S.Finite.pipe(S.annotateKey({ description: "Zero-based source line containing the diagnostic's start" })),
    character: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based position within the source line, measured in UTF-16 code units"
      })
    )
  }).pipe(
    $I.annotate("YamlDiagnostic", {
      description:
        "One structured diagnostic: its (YamlErrorCode:type), a human-readable `message`, and its exact position (`offset`/`length`, plus zero-based `line`/`character`). Used for both errors and warnings-as-data; fatality is a property of the code — see YamlDiagnostic.isFatal."
    })
  )
) {
  /**
   * The single fatal-code predicate: whether diagnostics with this code
   * abort a parse (vs. being recoverable warnings-as-data). Declared once,
   * as a property of the code.
   *
   * **Details**
   *
   * - `code`: The diagnostic code to classify.
   *
   * Returns `true` when diagnostics with `code` abort a parse.
   *
   * **Example** (Distinguish fatal and recoverable codes)
   *
   * ```ts
   * import { YamlDiagnostic } from "@beep/yaml/YamlDiagnostic"
   *
   * YamlDiagnostic.isFatal("UndefinedAlias") // => true
   * YamlDiagnostic.isFatal("DuplicateKey") // => false
   * ```
   *
   * @category predicates
   */
  static isFatal(code: YamlErrorCode): boolean {
    return isFatalCode(code)
  }

  /**
   * Materialize a raw engine diagnostic record into a `YamlDiagnostic`,
   * deriving `line`/`character` from `offset` against the source `text`.
   * Advanced — the parse/stringify entry points call this for you.
   *
   * **Details**
   *
   * - `raw`: The engine record: `code`, `message`, `offset` and `length`.
   * - `text`: The source text the record's `offset` indexes into.
   *
   * Returns the diagnostic with `line` and `character` filled in.
   *
   * **Example** (Derive a position after a line break)
   *
   * ```ts
   * import { YamlDiagnostic } from "@beep/yaml/YamlDiagnostic"
   *
   * const diagnostic = YamlDiagnostic.fromRaw({
   *   code: "DuplicateKey", message: "Repeated key", offset: 5, length: 1
   * }, "a: 1\nb: 2\n")
   * diagnostic.line // => 1
   * diagnostic.character // => 0
   * ```
   *
   * @category constructors
   */
  static readonly fromRaw: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Place a record in a pipe)
     *
     * ```ts
     * import { YamlDiagnostic } from "@beep/yaml/YamlDiagnostic"
     * import { pipe } from "effect/Function"
     *
     * const text = "a: 1\nb: 2\n"
     * const diagnostic = pipe(
     *   { code: "DuplicateKey" as const, message: "Repeated key", offset: 5, length: 1 },
     *   YamlDiagnostic.fromRaw(text, YamlDiagnostic.positionIndex(text))
     * )
     * diagnostic.line // => 1
     * ```
     */
    (
      text: string,
      index?: ReturnType<typeof YamlDiagnostic.positionIndex>
    ): (raw: {
      readonly code: YamlErrorCode
      readonly message: string
      readonly offset: number
      readonly length: number
    }) => YamlDiagnostic
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Place a record with a prebuilt index)
     *
     * ```ts
     * import { YamlDiagnostic } from "@beep/yaml/YamlDiagnostic"
     *
     * const text = "a: 1\nb: 2\n"
     * const diagnostic = YamlDiagnostic.fromRaw(
     *   { code: "DuplicateKey", message: "Repeated key", offset: 5, length: 1 },
     *   text,
     *   YamlDiagnostic.positionIndex(text)
     * )
     * diagnostic.line // => 1
     * diagnostic.character // => 0
     * ```
     */
    (
      raw: { readonly code: YamlErrorCode; readonly message: string; readonly offset: number; readonly length: number },
      text: string,
      index?: ReturnType<typeof YamlDiagnostic.positionIndex>
    ): YamlDiagnostic
  } = dual(
    (args) => P.isObjectKeyword(args[0]),
    (
      raw: { readonly code: YamlErrorCode; readonly message: string; readonly offset: number; readonly length: number },
      text: string,
      index?: ReturnType<typeof YamlDiagnostic.positionIndex>
    ): YamlDiagnostic => {
      const { line, character } = P.isUndefined(index)
        ? Text.lineCharacterAt(text, raw.offset, standaloneLineGrammar)
        : index(raw.offset)
      return YamlDiagnostic.make({
        code: raw.code,
        message: raw.message,
        offset: raw.offset,
        length: raw.length,
        line,
        character
      })
    }
  )

  /**
   * Index line breaks once and return a reusable binary position lookup.
   * CRLF offsets between the two code units belong to the new line at character zero.
   *
   * **Details**
   *
   * - `text`: Source whose UTF-16 line breaks are indexed.
   *
   * Returns A lookup preserving standalone diagnostic position semantics.
   *
   * **Example** (Reuse positions for one source)
   *
   * ```ts
   * import { YamlDiagnostic } from "@beep/yaml/YamlDiagnostic"
   * const position = YamlDiagnostic.positionIndex("a\nb")
   * position(2).line // => 1
   * ```
   *
   * @category constructors
   */
  static positionIndex(text: string): (offset: number) => { readonly line: number; readonly character: number } {
    return Text.lineCharacterIndex(text, standaloneLineGrammar)
  }

  /**
   * Materialize an ordered batch using one source-position index.
   *
   * **Details**
   *
   * - `records`: Raw diagnostics in their emitted order.
   * - `text`: Source the offsets refer to.
   * - `index`: The line lookup of `text`, shared by batches from one operation.
   *
   * Returns positioned diagnostics in the original order.
   *
   * **Example** (Position a batch)
   *
   * ```ts
   * import { YamlDiagnostic } from "@beep/yaml/YamlDiagnostic"
   * const diagnostics = YamlDiagnostic.fromRawBatch([
   *   { code: "DuplicateKey", message: "Repeated key", offset: 2, length: 1 }
   * ], "a\nb", YamlDiagnostic.positionIndex("a\nb"))
   * diagnostics[0]?.line // => 1
   * ```
   *
   * @category constructors
   */
  static readonly fromRawBatch: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Place a batch of records in a pipe)
     *
     * ```ts
     * import { YamlDiagnostic } from "@beep/yaml/YamlDiagnostic"
     * import { pipe } from "effect/Function"
     *
     * const diagnostics = pipe(
     *   [{ code: "DuplicateKey" as const, message: "Repeated key", offset: 2, length: 1 }],
     *   YamlDiagnostic.fromRawBatch("a\nb", YamlDiagnostic.positionIndex("a\nb"))
     * )
     * diagnostics[0]?.line // => 1
     * ```
     */
    (
      text: string,
      index: ReturnType<typeof YamlDiagnostic.positionIndex>
    ): (
      records: ReadonlyArray<{
        readonly code: YamlErrorCode
        readonly message: string
        readonly offset: number
        readonly length: number
      }>
    ) => ReadonlyArray<YamlDiagnostic>
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Place a batch of records)
     *
     * ```ts
     * import { YamlDiagnostic } from "@beep/yaml/YamlDiagnostic"
     *
     * const diagnostics = YamlDiagnostic.fromRawBatch(
     *   [{ code: "DuplicateKey", message: "Repeated key", offset: 2, length: 1 }],
     *   "a\nb",
     *   YamlDiagnostic.positionIndex("a\nb")
     * )
     * diagnostics[0]?.line // => 1
     * ```
     */
    (
      records: ReadonlyArray<{
        readonly code: YamlErrorCode
        readonly message: string
        readonly offset: number
        readonly length: number
      }>,
      text: string,
      index: ReturnType<typeof YamlDiagnostic.positionIndex>
    ): ReadonlyArray<YamlDiagnostic>
  } = dual(
    3,
    (
      records: ReadonlyArray<{
        readonly code: YamlErrorCode
        readonly message: string
        readonly offset: number
        readonly length: number
      }>,
      text: string,
      index: ReturnType<typeof YamlDiagnostic.positionIndex>
    ): ReadonlyArray<YamlDiagnostic> => A.map(records, YamlDiagnostic.fromRaw(text, index))
  )
}

export declare namespace YamlDiagnostic {
  /**
   * `YamlDiagnostic` as it is encoded.
   *
   * @see {@link YamlDiagnostic} for the schema that checks fields such as `code` and `message`
   * @category models
   */
  export interface Encoded {
    readonly code: YamlErrorCode.Encoded
    readonly message: string
    readonly offset: number
    readonly length: number
    readonly line: number
    readonly character: number
  }
}

const standaloneLineGrammar = { unicodeSeparators: true, crlfLookahead: "prefix" } as const
