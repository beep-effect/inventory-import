/**
 * The raw diagnostics of each pipeline stage and the codes they carry. Each code belongs to one stage; the public diagnostic is built from these and never invents a code.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./identity.ts"

/**
 * Error codes emitted by the lexer stage.
 *
 * **Example** (Inspect the first lexer error code)
 *
 * ```ts
 * import { YAML_LEX_ERROR_CODES } from "./diagnostics.ts"
 *
 * console.log(YAML_LEX_ERROR_CODES[0]) // UnexpectedCharacter
 * ```
 *
 * @category constants
 */
export const YAML_LEX_ERROR_CODES = [
  "UnexpectedCharacter",
  "UnterminatedString",
  "InvalidEscapeSequence",
  "InvalidUnicode",
  "UnterminatedBlockScalar",
  "UnterminatedFlowCollection",
  "InvalidDirective",
  "InvalidTagHandle",
  "InvalidAnchorName",
  "UnexpectedByteOrderMark"
] as const

/**
 * Error codes emitted by the CST-parser stage.
 *
 * **Example** (Inspect the first CST-parser error code)
 *
 * ```ts
 * import { YAML_PARSE_ERROR_CODES } from "./diagnostics.ts"
 *
 * console.log(YAML_PARSE_ERROR_CODES[0]) // InvalidIndentation
 * ```
 *
 * @category constants
 */
export const YAML_PARSE_ERROR_CODES = [
  "InvalidIndentation",
  "DuplicateKey",
  "UnexpectedToken",
  "MissingValue",
  "MissingKey",
  "TabIndentation",
  "InvalidBlockStructure",
  "MalformedFlowCollection",
  "NestingDepthExceeded"
] as const

/**
 * Error codes emitted by the composer stage.
 *
 * **Example** (Inspect the first composer error code)
 *
 * ```ts
 * import { YAML_COMPOSE_ERROR_CODES } from "./diagnostics.ts"
 *
 * console.log(YAML_COMPOSE_ERROR_CODES[0]) // UndefinedAlias
 * ```
 *
 * @category constants
 */
export const YAML_COMPOSE_ERROR_CODES = [
  "UndefinedAlias",
  "DuplicateAnchor",
  "CircularAlias",
  "UnresolvedTag",
  "InvalidTagValue",
  "AliasCountExceeded",
  "InvalidDirective"
] as const

/**
 * Error codes for the stringifier stage.
 *
 * **Details**
 *
 * The engine's only deliberate stringify failure is the circular-reference guard
 * (thrown as `StringifyFailure`); the facade materializes it under this code so
 * `YamlStringifyError` carries structured diagnostics rather than a `reason` string.
 *
 * **Example** (Inspect the circular-reference code)
 *
 * ```ts
 * import { YAML_STRINGIFY_ERROR_CODES } from "./diagnostics.ts"
 *
 * console.log(YAML_STRINGIFY_ERROR_CODES[0]) // CircularReference
 * ```
 *
 * @category constants
 */
export const YAML_STRINGIFY_ERROR_CODES = ["CircularReference"] as const

/**
 * Error codes for the modify stage (`YamlFormat.modify`'s guards and path
 * navigation against an already-composed AST).
 *
 * **Gotchas**
 *
 * Not raised by the
 * parser/composer. `MultiDocumentStream` is the single-document-contract
 * refusal: `modify` re-emits exactly one document, so a multi-document
 * stream fails typed rather than silently truncating documents 2..n.
 * `DirectiveCarryingDocument` is the directive refusal: the stringifier does
 * not re-emit `%YAML`/`%TAG` directive lines, so modify keeps the source's
 * directive prologue verbatim and renders only the body after it; when the
 * `---` line ending the directives carries content the two cannot be split,
 * and re-emitting without the `%TAG` would orphan every shorthand tag that
 * depends on it, so modify fails typed rather than corrupting.
 * `UnsupportedYamlVersion` is the version refusal: modify writes YAML 1.2,
 * and under `%YAML 1.1` it also quotes every fresh string a 1.1 reader would
 * coerce; any other declared version has no known resolution rules, so
 * modify refuses rather than guessing.
 *
 * `CircularReference` and `NestingDepthExceeded` are the two limits on the
 * replacement value itself: `modify` lowers a plain JavaScript value into
 * AST nodes, and an object graph that points back at itself or nests deeper
 * than `MAX_NESTING_DEPTH` has no finite YAML rendering. Both names are
 * deliberately the ones the stringify and compose stages already use for the
 * same conditions, so `YamlErrorCode` gains no member.
 *
 * **Example** (Inspect the empty-document guard)
 *
 * ```ts
 * import { YAML_MODIFY_ERROR_CODES } from "./diagnostics.ts"
 *
 * console.log(YAML_MODIFY_ERROR_CODES[0]) // EmptyDocument
 * ```
 *
 * @category constants
 */
export const YAML_MODIFY_ERROR_CODES = [
  "EmptyDocument",
  "PathNotFound",
  "InvalidIndex",
  "NotNavigable",
  "MultiDocumentStream",
  "DirectiveCarryingDocument",
  "UnsupportedYamlVersion",
  "CircularReference",
  "NestingDepthExceeded"
] as const

/**
 * The lexer-stage error-code union.
 *
 * @category type-level
 */
export type YamlLexErrorCode = (typeof YAML_LEX_ERROR_CODES)[number]

/**
 * The CST-parser-stage error-code union.
 *
 * @category type-level
 */
export type YamlParseStageErrorCode = (typeof YAML_PARSE_ERROR_CODES)[number]

/**
 * The composer-stage error-code union.
 *
 * @category type-level
 */
export type YamlComposeErrorCode = (typeof YAML_COMPOSE_ERROR_CODES)[number]

/**
 * The stringifier-stage error-code union.
 *
 * @category type-level
 */
export type YamlStringifyStageErrorCode = (typeof YAML_STRINGIFY_ERROR_CODES)[number]

/**
 * The modify-stage error-code union.
 *
 * @category type-level
 */
export type YamlModifyStageErrorCode = (typeof YAML_MODIFY_ERROR_CODES)[number]

/**
 * **Example** (Validate a pipeline error code)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { YamlErrorCode } from "./diagnostics.ts"
 *
 * console.log(S.is(YamlErrorCode)("UnexpectedToken")) // true
 * ```
 *
 * @category schemas
 */
export const YamlErrorCode = LiteralKit([
  ...YAML_LEX_ERROR_CODES,
  ...YAML_PARSE_ERROR_CODES,
  ...YAML_COMPOSE_ERROR_CODES,
  ...YAML_STRINGIFY_ERROR_CODES,
  ...YAML_MODIFY_ERROR_CODES
]).pipe($I.annotate("RawYamlErrorCode", { description: "All raw diagnostic codes emitted by YAML pipeline stages." }))

/**
 * @category type-level
 */
export type YamlErrorCode = typeof YamlErrorCode.Type

export declare namespace YamlErrorCode {
  /**
   * `YamlErrorCode` as it is encoded.
   *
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
 * **Details**
 *
 * Position is offset-based only; the facade computes `line`/`character`
 * when materializing the public `YamlDiagnostic`.
 *
 * **Example** (Validate an offset-based diagnostic)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { RawDiagnostic } from "./diagnostics.ts"
 *
 * console.log(S.is(RawDiagnostic)({ code: "UnexpectedToken", message: "Unexpected token", offset: 0, length: 1 })) // true
 * ```
 *
 * @category models
 */
export class RawDiagnostic extends S.Opaque<RawDiagnostic, { readonly brand: unique symbol }>()(
  S.Struct({
    code: YamlErrorCode.pipe(S.annotateKey({ description: "The pipeline error or warning code." })),
    message: S.String.pipe(S.annotateKey({ description: "The human-readable diagnostic message." })),
    offset: S.Finite.pipe(S.annotateKey({ description: "The source offset at which the diagnostic starts." })),
    length: S.Finite.pipe(S.annotateKey({ description: "The length of the diagnostic's source span." }))
  }).pipe(
    $I.annotate("RawDiagnostic", {
      description: "A plain, offset-based diagnostic emitted by the engine before facade materialization."
    })
  )
) {}

export declare namespace RawDiagnostic {
  /**
   * `RawDiagnostic` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly code: YamlErrorCode.Encoded
    readonly message: string
    readonly offset: number
    readonly length: number
  }
}

/**
 * The single source of truth for which diagnostic codes are fatal to a parse
 * (vs. recoverable warnings-as-data): fatality is a property of the code, declared once.
 *
 * **Example** (Inspect fatal and recoverable codes)
 *
 * ```ts
 * import { FATAL_CODES } from "./diagnostics.ts"
 * import * as HashSet from "effect/HashSet"
 *
 * console.log(HashSet.has(FATAL_CODES, "UndefinedAlias")) // true
 * console.log(HashSet.has(FATAL_CODES, "DuplicateKey")) // false
 * ```
 *
 * @category constants
 */
export const FATAL_CODES: HashSet.HashSet<YamlErrorCode> = HashSet.fromIterable([
  "UndefinedAlias",
  "DuplicateAnchor",
  "AliasCountExceeded",
  "UnexpectedToken",
  "InvalidDirective",
  "MalformedFlowCollection",
  "InvalidIndentation",
  "TabIndentation",
  "UnresolvedTag",
  "UnexpectedCharacter",
  "NestingDepthExceeded"
])

/**
 * Tests whether a diagnostic code is fatal to a parse.
 *
 * **Example** (Distinguish fatal errors from warnings)
 *
 * ```ts
 * import { isFatalCode } from "./diagnostics.ts"
 *
 * console.log(isFatalCode("UndefinedAlias")) // true
 * ```
 *
 * @category predicates
 */
export function isFatalCode(code: YamlErrorCode): boolean {
  return HashSet.has(FATAL_CODES, code)
}

/**
 * Throws a value the engine does not own back out unchanged: a defect that is not one of the engine's own failures is
 * a genuine bug, so a public entry point lets it escape as it was thrown instead of typing it.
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
 * @category constructors
 */
export const rethrowForeign = (thrown: unknown): never => Result.getOrThrowWith(Result.fail(thrown), identity)
