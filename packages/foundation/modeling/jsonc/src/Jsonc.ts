/**
 * The `Jsonc` facade: parsing, comment stripping, semantic equality and the
 * flagship schema factories, plus the parse-error vocabulary they raise.
 *
 * **Details**
 *
 * `Jsonc` is a namespace of statics over the internal parser and the schema
 * layer, not itself a schema class. `parse`/`parseTree` and schema decoding
 * carry a real `JsoncParseError` channel; `stripComments`/`equals`/
 * `equalsValue` are pure total functions.
 *
 * Cycle firewall: the internal parser returns raw error records and this
 * module maps them into `JsoncParseErrorDetail` (deriving `line`/`character`
 * from `offset`) and builds the aggregate `JsoncParseError`. The dependency
 * edge runs facade to parser only.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import type { TextDecodeTo } from "@beep/utils/Schema"
import { makeTextDecodeTo } from "@beep/utils/Schema"
import * as Text from "@beep/utils/Text"

import type { JsoncNode } from "./JsoncNode.ts"
import { accumulation } from "./internal/accumulation.ts"
import { $I } from "./internal/identity.ts"
import { MAX_NESTING_DEPTH } from "./internal/limits.ts"
import type { RawParseError } from "./internal/parser.ts"
import {
  ParseCode,
  ParseFlags,
  parseTree as parseTreeInternal,
  parseValue as parseValueInternal
} from "./internal/parser.ts"
import { SyntaxKind, createScanner } from "./internal/scanner.ts"

/**
 * The code of one recovered JSONC parse error.
 *
 * **Details**
 *
 * The public parse-error code vocabulary, appearing as the `code` field of {@link JsoncParseErrorDetail}.
 *
 * **Example** (Guard a code with the kit)
 *
 * ```ts
 * import { JsoncParseErrorCode } from "@beep/jsonc/Jsonc"
 *
 * JsoncParseErrorCode.is.CommaExpected("CommaExpected") // => true
 * ```
 *
 * @see {@link JsoncParseErrorCode.Encoded} for the input alternatives including `"NestingDepthExceeded"` and `"UnexpectedEndOfComment"`
 * @category models
 */
export const JsoncParseErrorCode = LiteralKit(ParseCode.literals).pipe(
  $I.annotate("JsoncParseErrorCode", {
    description: "The code of one recovered JSONC parse error."
  })
)

export type JsoncParseErrorCode = typeof JsoncParseErrorCode.Type
export declare namespace JsoncParseErrorCode {
  /**
   * `JsoncParseErrorCode` as it is encoded.
   *
   * @see {@link JsoncParseErrorCode} for the schema that distinguishes the cases including `"NestingDepthExceeded"` and `"UnexpectedEndOfComment"`
   * @category models
   */
  export type Encoded =
    | "NestingDepthExceeded"
    | "UnexpectedEndOfComment"
    | "UnexpectedEndOfString"
    | "UnexpectedEndOfNumber"
    | "InvalidUnicode"
    | "InvalidEscapeCharacter"
    | "InvalidCharacter"
    | "InvalidSymbol"
    | "InvalidNumberFormat"
    | "PropertyNameExpected"
    | "ValueExpected"
    | "ColonExpected"
    | "CommaExpected"
    | "CloseBraceExpected"
    | "CloseBracketExpected"
    | "EndOfFileExpected"
    | "InvalidCommentToken"
}

/**
 * A recovered parse error with its offset, length, line and character.
 *
 * **Details**
 *
 * One recovered parse error: its code and its exact position as `offset` and `length` plus zero-based `line` and
 * `character`.
 *
 * **Example** (Read the first detail of a failed parse)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { Jsonc } from "@beep/jsonc/Jsonc"
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 *
 * const result = Jsonc.parseResult('{ "a": }')
 *
 * const detail = O.getOrThrow(A.head(result.pipe(Result.flip, Result.getOrThrow).errors))
 * detail.code // => "ValueExpected"
 * detail.character // => 7
 * ```
 *
 * @see {@link JsoncParseErrorDetail.Encoded} for fields such as `code` and `offset`
 * @see {@link JsoncParseErrorCode} for the codes reported at the source offset
 * @category models
 */
export class JsoncParseErrorDetail extends S.Opaque<JsoncParseErrorDetail, { readonly brand: unique symbol }>()(
  S.Struct({
    code: JsoncParseErrorCode,
    offset: S.Finite,
    length: S.Finite,
    line: S.Finite,
    character: S.Finite
  }).pipe(
    $I.annotate("JsoncParseErrorDetail", {
      description: "A recovered parse error with its offset, length, line and character."
    })
  )
) {}
export declare namespace JsoncParseErrorDetail {
  /**
   * `JsoncParseErrorDetail` as it is encoded.
   *
   * @see {@link JsoncParseErrorDetail} for the schema that checks fields such as `code` and `offset`
   * @category models
   */
  export interface Encoded {
    readonly code:
      | "NestingDepthExceeded"
      | "UnexpectedEndOfComment"
      | "UnexpectedEndOfString"
      | "UnexpectedEndOfNumber"
      | "InvalidUnicode"
      | "InvalidEscapeCharacter"
      | "InvalidCharacter"
      | "InvalidSymbol"
      | "InvalidNumberFormat"
      | "PropertyNameExpected"
      | "ValueExpected"
      | "ColonExpected"
      | "CommaExpected"
      | "CloseBraceExpected"
      | "CloseBracketExpected"
      | "EndOfFileExpected"
      | "InvalidCommentToken"
    readonly offset: number
    readonly length: number
    readonly line: number
    readonly character: number
  }
}

/**
 * Every parse error recovered from one JSONC document, with the source text.
 *
 * **Details**
 *
 * Error-recovery parse failure: aggregates every {@link JsoncParseErrorDetail} encountered so a single failure
 * reports the whole batch.
 *
 * Raised by {@link Jsonc.parse}, {@link Jsonc.parseTree} and the decode
 * direction of the schema factories. The `message` renders each position
 * 1-based (`line + 1:character + 1`) for human readers while the structured
 * detail fields stay 0-based, following the LSP convention.
 *
 * **Example** (Render the aggregate message)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { Jsonc } from "@beep/jsonc/Jsonc"
 *
 * const result = Jsonc.parseResult('{ "a": }')
 *
 * result.pipe(Result.flip, Result.getOrThrow).message // => "JSONC parse failed with 1 error: ValueExpected at 1:8"
 * ```
 *
 * @see {@link JsoncParseError.Encoded} for fields such as `_tag` and `errors`
 * @category errors
 */
export class JsoncParseError extends S.TaggedError<JsoncParseError, { readonly brand: unique symbol }>(
  $I.id("JsoncParseError")
)(
  "JsoncParseError",
  {
    errors: S.Array(JsoncParseErrorDetail),
    input: S.String
  },
  {
    description: "Every parse error recovered from one JSONC document, with the source text."
  }
) {
  /**
   * Render every recovered error as `code at line:character`, 1-based for
   * human readers.
   *
   * **Example** (Read the rendered summary)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { Jsonc } from "@beep/jsonc/Jsonc"
   *
   * const result = Jsonc.parseResult("[1 2]")
   *
   * Result.isFailure(result) && result.failure.message // => "JSONC parse failed with 1 error: CommaExpected at 1:4"
   * ```
   */
  override get message(): string {
    const count = this.errors.length
    const summary = A.join(
      A.map(this.errors, (e) => `${e.code} at ${e.line + 1}:${e.character + 1}`),
      "; "
    )
    return `JSONC parse failed with ${count} error${count === 1 ? "" : "s"}: ${summary}`
  }

  static readonly is = S.is(this)
}
export declare namespace JsoncParseError {
  /**
   * `JsoncParseError` as it is encoded.
   *
   * @see {@link JsoncParseError} for the schema that checks fields such as `_tag` and `errors`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "JsoncParseError"
    readonly errors: ReadonlyArray<{
      readonly code:
        | "NestingDepthExceeded"
        | "UnexpectedEndOfComment"
        | "UnexpectedEndOfString"
        | "UnexpectedEndOfNumber"
        | "InvalidUnicode"
        | "InvalidEscapeCharacter"
        | "InvalidCharacter"
        | "InvalidSymbol"
        | "InvalidNumberFormat"
        | "PropertyNameExpected"
        | "ValueExpected"
        | "ColonExpected"
        | "CommaExpected"
        | "CloseBraceExpected"
        | "CloseBracketExpected"
        | "EndOfFileExpected"
        | "InvalidCommentToken"
      readonly offset: number
      readonly length: number
      readonly line: number
      readonly character: number
    }>
    readonly input: string
  }
}

/**
 * Comment, trailing-comma and empty-content behaviour of the JSONC parser.
 *
 * **Details**
 *
 * Options controlling parse behavior. Every field has a schema default, so `JsoncParseOptions.make({})` is the
 * JSONC convention.
 *
 * - `disallowComments`: reject line and block comments as a parse error.
 *   Defaults to `false`.
 * - `allowTrailingComma`: accept a trailing comma before a closing `}` or
 *   `]`. Defaults to `true`, the deliberate JSONC-convention default.
 * - `allowEmptyContent`: treat empty or whitespace/comment-only input as
 *   valid, yielding `O.none()` from {@link Jsonc.parseTree} instead of a
 *   `ValueExpected` error. Defaults to `false`.
 *
 * **Example** (Reject comments)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { Jsonc, JsoncParseOptions } from "@beep/jsonc/Jsonc"
 *
 * const strict = JsoncParseOptions.make({ disallowComments: true })
 *
 * strict.allowTrailingComma // => true
 * Result.isFailure(Jsonc.parseResult("1 // note", strict)) // => true
 * ```
 *
 * @see {@link JsoncParseOptions.Encoded} for fields such as `disallowComments` and `allowTrailingComma`
 * @category models
 */
export class JsoncParseOptions extends S.Opaque<JsoncParseOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    disallowComments: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultKey(Effect.succeed(false))
    ),
    allowTrailingComma: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(true)),
      S.withDecodingDefaultKey(Effect.succeed(true))
    ),
    allowEmptyContent: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultKey(Effect.succeed(false))
    )
  }).pipe(
    $I.annotate("JsoncParseOptions", {
      description: "Comment, trailing-comma and empty-content behaviour of the JSONC parser."
    })
  )
) {}
export declare namespace JsoncParseOptions {
  /**
   * `JsoncParseOptions` as it is encoded.
   *
   * @see {@link JsoncParseOptions} for the schema that checks fields such as `disallowComments` and `allowTrailingComma`
   * @category models
   */
  export interface Encoded {
    readonly disallowComments?: boolean
    readonly allowTrailingComma?: boolean
    readonly allowEmptyContent?: boolean
  }
}

/**
 * Why a value could not be serialized to JSON text.
 *
 * **Details**
 *
 * The public stringify-error code vocabulary, appearing as the `code` field of {@link JsoncStringifyError}.
 *
 * - `CircularReference`: the value contains a reference cycle.
 * - `BigIntValue`: the value contains a `bigint` anywhere, primitive or boxed
 *   (`Object(1n)`).
 * - `TopLevelUnrepresentable`: the top-level value (`undefined`, a function
 *   or a symbol) serializes to no output at all.
 * - `SerializationFailed`: serialization threw for another reason, typically
 *   a `toJSON` method or getter that threw.
 *
 * **Example** (Guard a code with the kit)
 *
 * ```ts
 * import { JsoncStringifyErrorCode } from "@beep/jsonc/Jsonc"
 *
 * JsoncStringifyErrorCode.is.BigIntValue("BigIntValue") // => true
 * ```
 *
 * @see {@link JsoncStringifyErrorCode.Encoded} for the input alternatives including `"BigIntValue"` and `"CircularReference"`
 * @category models
 */
export const JsoncStringifyErrorCode = LiteralKit([
  "CircularReference",
  "BigIntValue",
  "TopLevelUnrepresentable",
  "SerializationFailed"
]).pipe(
  $I.annotate("JsoncStringifyErrorCode", {
    description: "Why a value could not be serialized to JSON text."
  })
)

export type JsoncStringifyErrorCode = typeof JsoncStringifyErrorCode.Type
export declare namespace JsoncStringifyErrorCode {
  /**
   * `JsoncStringifyErrorCode` as it is encoded.
   *
   * @see {@link JsoncStringifyErrorCode} for the schema that distinguishes the cases including `"BigIntValue"` and `"CircularReference"`
   * @category models
   */
  export type Encoded = "BigIntValue" | "CircularReference" | "TopLevelUnrepresentable" | "SerializationFailed"
}

/**
 * Indentation settings for JSON emission.
 *
 * **Details**
 *
 * Options controlling stringify behavior. Every field has a schema default.
 *
 * - `tabSize`: indent width in spaces when `insertSpaces` is `true`. Defaults
 *   to `2`; `0` produces compact single-line output. Any finite number is
 *   accepted and handed to `JSON.stringify` as its `space` argument, which
 *   truncates it and caps it at `10`; a negative width is compact too.
 * - `insertSpaces`: indent with spaces when `true`, one tab when `false`.
 *   Defaults to `true`.
 *
 * **Example** (Emit compact JSON)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { Jsonc, JsoncStringifyOptions } from "@beep/jsonc/Jsonc"
 *
 * const compact = JsoncStringifyOptions.make({ tabSize: 0 })
 *
 * Result.getOrThrow(Jsonc.stringifyResultWith({ a: [1] }, compact)) // => '{"a":[1]}'
 * ```
 *
 * @see {@link JsoncStringifyOptions.Encoded} for the `tabSize` and `insertSpaces` fields
 * @see {@link Jsonc.stringifyResultWith} for how to write JSON text with these options
 * @category models
 */
export class JsoncStringifyOptions extends S.Opaque<JsoncStringifyOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    tabSize: S.Finite.pipe(S.withConstructorDefault(Effect.succeed(2)), S.withDecodingDefaultKey(Effect.succeed(2))),
    insertSpaces: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(true)),
      S.withDecodingDefaultKey(Effect.succeed(true))
    )
  }).pipe(
    $I.annotate("JsoncStringifyOptions", {
      description: "Indentation settings for JSON emission."
    })
  )
) {}
export declare namespace JsoncStringifyOptions {
  /**
   * `JsoncStringifyOptions` as it is encoded.
   *
   * @see {@link JsoncStringifyOptions} for the schema that checks the `tabSize` and `insertSpaces` fields
   * @category models
   */
  export interface Encoded {
    readonly tabSize?: number
    readonly insertSpaces?: boolean
  }
}

/**
 * A value that could not be serialized to JSON text, with the reason.
 *
 * **Details**
 *
 * Stringification failure: a {@link JsoncStringifyErrorCode} naming the failure mode, a human-readable `detail` and
 * the offending `value`.
 *
 * Raised by {@link Jsonc.stringify}, {@link Jsonc.stringifyResult} and the
 * encode direction of the schema factories. The `code` carries the reason.
 * For `TopLevelUnrepresentable` the `detail` names the absent output; for the
 * other codes it is the sentence of the schema JSON codec that refused the
 * value, the same for each, not the JavaScript engine's own message.
 *
 * **Example** (Classify a bigint failure)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { Jsonc } from "@beep/jsonc/Jsonc"
 *
 * const result = Jsonc.stringifyResult({ n: 1n })
 *
 * result.pipe(Result.flip, Result.getOrThrow).code // => "BigIntValue"
 * ```
 *
 * @see {@link JsoncStringifyError.Encoded} for fields such as `_tag` and `code`
 * @category errors
 */
export class JsoncStringifyError extends S.TaggedError<JsoncStringifyError, { readonly brand: unique symbol }>(
  $I.id("JsoncStringifyError")
)(
  "JsoncStringifyError",
  {
    code: JsoncStringifyErrorCode,
    detail: S.String,
    value: S.Unknown
  },
  {
    description: "A value that could not be serialized to JSON text, with the reason."
  }
) {
  /**
   * Render the failure code and its detail as one line.
   *
   * **Example** (Read the rendered message)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { Jsonc } from "@beep/jsonc/Jsonc"
   * import * as Str from "effect/String"
   *
   * const result = Jsonc.stringifyResult(undefined)
   *
   * Str.startsWith("JSONC stringify failed: TopLevelUnrepresentable")(result.pipe(Result.flip, Result.getOrThrow).message) // => true
   * ```
   */
  override get message(): string {
    return `JSONC stringify failed: ${this.code} — ${this.detail}`
  }
}
export declare namespace JsoncStringifyError {
  /**
   * `JsoncStringifyError` as it is encoded.
   *
   * @see {@link JsoncStringifyError} for the schema that checks fields such as `_tag` and `code`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "JsoncStringifyError"
    readonly code: "BigIntValue" | "CircularReference" | "TopLevelUnrepresentable" | "SerializationFailed"
    readonly detail: string
    readonly value: unknown
  }
}

const toFlags = (options?: JsoncParseOptions): ParseFlags =>
  O.match(O.fromUndefinedOr(options), {
    onNone: () => ParseFlags.make(JsoncParseOptions.make({})),
    onSome: (given) => ParseFlags.make(given)
  })

const spaceOf = (options: JsoncStringifyOptions): number | string => (options.insertSpaces ? options.tabSize : "\t")

const lineGrammarCountingLsAndPsLikeTheScanner = { unicodeSeparators: true } as const

const toDetails: {
  (text: string, errors: ReadonlyArray<RawParseError>): ReadonlyArray<JsoncParseErrorDetail>
  (errors: ReadonlyArray<RawParseError>): (text: string) => ReadonlyArray<JsoncParseErrorDetail>
} = dual(2, (text: string, errors: ReadonlyArray<RawParseError>): ReadonlyArray<JsoncParseErrorDetail> => {
  const position = Text.lineCharacterIndex(text, lineGrammarCountingLsAndPsLikeTheScanner)
  return A.map(errors, (e) => JsoncParseErrorDetail.make(Struct.assign(e, position(e.offset))))
})

const aggregate: {
  (text: string, errors: ReadonlyArray<RawParseError>): O.Option<JsoncParseError>
  (errors: ReadonlyArray<RawParseError>): (text: string) => O.Option<JsoncParseError>
} = dual(2, (text: string, errors: ReadonlyArray<RawParseError>): O.Option<JsoncParseError> =>
  A.isReadonlyArrayNonEmpty(errors)
    ? O.some(JsoncParseError.make({ errors: toDetails(text, errors), input: text }))
    : O.none()
)

const arraysEqualReadingSparseHolesAsUndefined: {
  (b: ReadonlyArray<unknown>, depth: number): (a: ReadonlyArray<unknown>) => boolean
  (a: ReadonlyArray<unknown>, b: ReadonlyArray<unknown>, depth: number): boolean
} = dual(3, (a: ReadonlyArray<unknown>, b: ReadonlyArray<unknown>, depth: number): boolean => {
  if (a.length !== b.length) {
    return false
  }
  for (let index = 0; index < a.length; index++) {
    if (!deepEqual(a[index], b[index], depth + 1)) {
      return false
    }
  }
  return true
})

const recordsEqual: {
  (b: Readonly<Record<PropertyKey, unknown>>, depth: number): (a: Readonly<Record<PropertyKey, unknown>>) => boolean
  (a: Readonly<Record<PropertyKey, unknown>>, b: Readonly<Record<PropertyKey, unknown>>, depth: number): boolean
} = dual(
  3,
  (a: Readonly<Record<PropertyKey, unknown>>, b: Readonly<Record<PropertyKey, unknown>>, depth: number): boolean =>
    R.size(a) === R.size(b) && R.isSubrecordBy<unknown>((left, right) => deepEqual(left, right, depth + 1))(a, b)
)

const deepEqual: {
  (a: unknown, b: unknown, depth: number): boolean
  (b: unknown, depth: number): (a: unknown) => boolean
} = dual(3, (a: unknown, b: unknown, depth: number): boolean => {
  if (a === b) {
    return true
  }
  if (depth >= MAX_NESTING_DEPTH) {
    return false
  }
  return containersEqual(a, b, depth)
})

const containersEqual: {
  (b: unknown, depth: number): (a: unknown) => boolean
  (a: unknown, b: unknown, depth: number): boolean
} = dual(3, (a: unknown, b: unknown, depth: number): boolean => {
  if (A.isArray(a) || A.isArray(b)) {
    return A.isArray(a) && A.isArray(b) && arraysEqualReadingSparseHolesAsUndefined(a, b, depth)
  }
  return P.isObject(a) && P.isObject(b) && recordsEqual(a, b, depth)
})

const isComment = S.is(SyntaxKind.pick(["LineComment", "BlockComment"]))

const isUnrepresentable = (value: unknown): boolean => P.isUndefined(value) || P.isFunction(value) || P.isSymbol(value)

const topLevelUnrepresentableDetail =
  "the top-level value (undefined, a function or a symbol) has no JSON representation"

const isBigIntByInternalSlotWithoutRunningValueCode = (value: unknown): boolean =>
  Result.isSuccess(Result.try(() => BigInt.prototype.valueOf.call(value)))

const commentsRewritten: {
  (rewrite: (comment: string) => string): (text: string) => string
  (text: string, rewrite: (comment: string) => string): string
} = dual(2, (text: string, rewrite: (comment: string) => string): string => {
  const scanner = createScanner(text)
  const parts: Array<string> = []
  let lastOffset = 0
  let kind = scanner.scan()
  while (kind !== "EOF") {
    if (isComment(kind)) {
      const offset = scanner.getTokenOffset()
      const length = scanner.getTokenLength()
      accumulation.append(parts, Str.substring(lastOffset, offset)(text))
      accumulation.append(parts, rewrite(Str.substring(offset, offset + length)(text)))
      lastOffset = offset + length
    }
    kind = scanner.scan()
  }
  accumulation.append(parts, Str.substring(lastOffset)(text))
  return A.join(parts, Str.empty)
})

const blankComment: {
  (comment: string, replaceCh: string): string
  (replaceCh: string): (comment: string) => string
} = dual(2, (comment: string, replaceCh: string): string =>
  A.join(
    A.map(Str.split(comment, Str.empty), (unit) => (unit === "\n" || unit === "\r" ? unit : replaceCh)),
    Str.empty
  )
)

/**
 * A domain codec pre-bound to its two directions, returned by
 * {@link Jsonc.bind}: the composed `schema` plus `decode` and `encode`
 * functions derived from it once.
 *
 * @see {@link Jsonc.bind} for the constructor.
 * @category models
 */
export interface JsoncBoundCodec<T, RD = never, RE = never> {
  /** Decode JSONC text into a validated `T`. */
  readonly decode: (text: string) => Effect.Effect<T, S.SchemaError, RD>
  /** Encode a `T` back to JSON text with a two-space indent. */
  readonly encode: (value: T) => Effect.Effect<string, S.SchemaError, RE>
  /** The composed codec decoding a JSONC `string` straight into `T`. */
  readonly schema: S.Codec<T, string, RD, RE>
}

/**
 * Static entry points for JSONC parsing, comment stripping, semantic equality
 * and the schema factories. Not instantiable.
 *
 * **Example** (Parse a commented document)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { Jsonc } from "@beep/jsonc/Jsonc"
 *
 * Result.getOrThrow(Jsonc.parseResult('{ "port": 3000 // dev\n }')) // => { port: 3000 }
 * ```
 *
 * @category services
 */
export abstract class Jsonc {
  /**
   * Parse JSONC into a plain JavaScript value, synchronously, returning a
   * `Result`.
   *
   * **When to use**
   *
   * Use when a synchronous boundary, such as a plain config loader or a build
   * script, needs the value. Inside Effect code reach for {@link Jsonc.parse},
   * which carries a tracing span and is defined in terms of this function.
   *
   * **Details**
   *
   * Error-recovery parsing: every parse error is collected and the failure
   * side carries one aggregate {@link JsoncParseError}. The success value is
   * `unknown`.
   *
   * **Example** (Succeed and fail synchronously)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { Jsonc } from "@beep/jsonc/Jsonc"
   *
   * Result.getOrThrow(Jsonc.parseResult("[1, 2, ]")) // => [1, 2]
   * Result.isFailure(Jsonc.parseResult("{ bad }")) // => true
   * ```
   */
  static readonly parseResult: {
    /**
     * Data-first: the text, then the options.
     *
     * **Example** (Parse with options)
     *
     * ```ts
     * import * as Result from "effect/Result"
     * import { Jsonc, JsoncParseOptions } from "@beep/jsonc/Jsonc"
     *
     * Result.isFailure(Jsonc.parseResult("1 // c", JsoncParseOptions.make({ disallowComments: true }))) // => true
     * ```
     */
    (text: string, options?: JsoncParseOptions): Result.Result<unknown, JsoncParseError>
    /**
     * Data-last: the options first, for a pipe.
     *
     * **Example** (Parse in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as Result from "effect/Result"
     * import { Jsonc, JsoncParseOptions } from "@beep/jsonc/Jsonc"
     *
     * Result.getOrThrow(pipe("[1, 2, ]", Jsonc.parseResult(JsoncParseOptions.make({})))) // => [1, 2]
     * ```
     */
    (options?: JsoncParseOptions): (text: string) => Result.Result<unknown, JsoncParseError>
  } = dual(
    (args) => P.isString(args[0]),
    (text: string, options?: JsoncParseOptions): Result.Result<unknown, JsoncParseError> => {
      const { value, errors } = parseValueInternal(text, toFlags(options))
      return O.match(aggregate(text, errors), {
        onNone: () => Result.succeed(value),
        onSome: Result.fail
      })
    }
  )

  /**
   * Parse JSONC into a plain JavaScript value.
   *
   * **Details**
   *
   * Collects every parse error and fails once with the aggregate
   * {@link JsoncParseError}. Defined in terms of {@link Jsonc.parseResult}.
   *
   * **Example** (Parse inside an Effect)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { Jsonc } from "@beep/jsonc/Jsonc"
   *
   * const program = Jsonc.parse('{ "a": [1, 2] }')
   *
   * Effect.runSync(program) // => { a: [1, 2] }
   * ```
   */
  static readonly parse: {
    /**
     * Data-first: the text, then the options.
     *
     * **Example** (Parse with options)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Jsonc, JsoncParseOptions } from "@beep/jsonc/Jsonc"
     *
     * Effect.runSync(Jsonc.parse("[1, 2, ]", JsoncParseOptions.make({}))) // => [1, 2]
     * ```
     */
    (text: string, options?: JsoncParseOptions): Effect.Effect<unknown, JsoncParseError>
    /**
     * Data-last: the options first, for a pipe.
     *
     * **Example** (Parse in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import { Jsonc, JsoncParseOptions } from "@beep/jsonc/Jsonc"
     *
     * Effect.runSync(pipe("[1]", Jsonc.parse(JsoncParseOptions.make({})))) // => [1]
     * ```
     */
    (options?: JsoncParseOptions): (text: string) => Effect.Effect<unknown, JsoncParseError>
  } = dual(
    (args) => P.isString(args[0]),
    (text: string, options?: JsoncParseOptions): Effect.Effect<unknown, JsoncParseError> =>
      Effect.fromResult(Jsonc.parseResult(text, options)).pipe(Effect.withSpan("Jsonc.parse"))
  )

  /**
   * Parse JSONC into an immutable {@link JsoncNode} AST, synchronously,
   * returning a `Result`.
   *
   * **Details**
   *
   * `O.none()` for empty input when `allowEmptyContent` is set; the aggregate
   * {@link JsoncParseError} for malformed input. {@link Jsonc.parseTree} is
   * defined in terms of this function.
   *
   * **Example** (Read the root node type)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import { Jsonc } from "@beep/jsonc/Jsonc"
   *
   * const root = Result.getOrThrow(Jsonc.parseTreeResult('{ "port": 3000 }'))
   *
   * O.map(root, (node) => node.type) // => O.some("object")
   * ```
   */
  static readonly parseTreeResult: {
    /**
     * Data-first: the text, then the options.
     *
     * **Example** (Parse a tree with options)
     *
     * ```ts
     * import * as O from "effect/Option"
     * import * as Result from "effect/Result"
     * import { Jsonc, JsoncParseOptions } from "@beep/jsonc/Jsonc"
     *
     * Jsonc.parseTreeResult("", JsoncParseOptions.make({ allowEmptyContent: true })).pipe(Result.getOrThrow, O.isNone) // => true
     * ```
     */
    (text: string, options?: JsoncParseOptions): Result.Result<O.Option<JsoncNode>, JsoncParseError>
    /**
     * Data-last: the options first, for a pipe.
     *
     * **Example** (Parse a tree in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as O from "effect/Option"
     * import * as Result from "effect/Result"
     * import { Jsonc, JsoncParseOptions } from "@beep/jsonc/Jsonc"
     *
     * pipe("[1]", Jsonc.parseTreeResult(JsoncParseOptions.make({})), Result.getOrThrow, O.isSome) // => true
     * ```
     */
    (options?: JsoncParseOptions): (text: string) => Result.Result<O.Option<JsoncNode>, JsoncParseError>
  } = dual(
    (args) => P.isString(args[0]),
    (text: string, options?: JsoncParseOptions): Result.Result<O.Option<JsoncNode>, JsoncParseError> => {
      const { root, errors } = parseTreeInternal(text, toFlags(options))
      return O.match(aggregate(text, errors), {
        onNone: () => Result.succeed(root),
        onSome: Result.fail
      })
    }
  )

  /**
   * Parse JSONC into an immutable {@link JsoncNode} AST.
   *
   * **Details**
   *
   * `O.none()` for empty input when `allowEmptyContent` is set; the aggregate
   * {@link JsoncParseError} for malformed input. Defined in terms of
   * {@link Jsonc.parseTreeResult}.
   *
   * **Example** (Walk to a nested value)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Jsonc } from "@beep/jsonc/Jsonc"
   *
   * const program = Effect.map(Jsonc.parseTree('{ "a": [10, 20] }'), (root) =>
   *   O.flatMap(root, (node) => node.find(["a", 1]))
   * )
   *
   * program.pipe(Effect.runSync, O.map((node) => node.value)) // => O.some(20)
   * ```
   */
  static readonly parseTree: {
    /**
     * Data-first: the text, then the options.
     *
     * **Example** (Parse a tree with options)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as O from "effect/Option"
     * import { Jsonc, JsoncParseOptions } from "@beep/jsonc/Jsonc"
     *
     * Jsonc.parseTree("[1]", JsoncParseOptions.make({})).pipe(Effect.runSync, O.isSome) // => true
     * ```
     */
    (text: string, options?: JsoncParseOptions): Effect.Effect<O.Option<JsoncNode>, JsoncParseError>
    /**
     * Data-last: the options first, for a pipe.
     *
     * **Example** (Parse a tree in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import * as O from "effect/Option"
     * import { Jsonc, JsoncParseOptions } from "@beep/jsonc/Jsonc"
     *
     * pipe("", Jsonc.parseTree(JsoncParseOptions.make({ allowEmptyContent: true })), Effect.runSync, O.isNone) // => true
     * ```
     */
    (options?: JsoncParseOptions): (text: string) => Effect.Effect<O.Option<JsoncNode>, JsoncParseError>
  } = dual(
    (args) => P.isString(args[0]),
    (text: string, options?: JsoncParseOptions): Effect.Effect<O.Option<JsoncNode>, JsoncParseError> =>
      Effect.fromResult(Jsonc.parseTreeResult(text, options)).pipe(Effect.withSpan("Jsonc.parseTree"))
  )

  /**
   * Stringify a plain JavaScript value as JSON text, synchronously, returning
   * a `Result`.
   *
   * **Details**
   *
   * With default options the output is a two-space-indented document. Nested
   * `undefined`, functions and symbols follow `JSON.stringify` semantics:
   * dropped from objects, `null` in arrays. The failure channel classifies
   * cycles, `bigint` values, a top-level value with no representation and any
   * other serialization failure (such as a throwing `toJSON`).
   * {@link Jsonc.stringify} is defined in terms of this function.
   *
   * **Gotchas**
   *
   * JSONC comments live in the document and edit layer. Value-level
   * stringification never emits them.
   *
   * **Example** (Emit and classify)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { Jsonc } from "@beep/jsonc/Jsonc"
   *
   * Result.getOrThrow(Jsonc.stringifyResult({ port: 3000 })) // => '{\n  "port": 3000\n}'
   *
   * const bad = Jsonc.stringifyResult(0n)
   * Result.isFailure(bad) && bad.failure.code // => "BigIntValue"
   * ```
   */
  static stringifyResult(value: unknown): Result.Result<string, JsoncStringifyError> {
    return Jsonc.stringifyResultWith(value, JsoncStringifyOptions.make({}))
  }

  /**
   * Stringify a plain JavaScript value as JSON text with the given options,
   * synchronously, returning a `Result`.
   *
   * **Details**
   *
   * {@link Jsonc.stringifyResult} with its options stated: the indent comes
   * from `tabSize` and `insertSpaces`, and a `tabSize` of 0 writes compact
   * JSON. The failure channel is the same.
   */
  static readonly stringifyResultWith: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Compact output, data-last)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as Result from "effect/Result"
     * import { Jsonc, JsoncStringifyOptions } from "@beep/jsonc/Jsonc"
     *
     * pipe([1, 2], Jsonc.stringifyResultWith(JsoncStringifyOptions.make({ tabSize: 0 })), Result.getOrThrow) // => "[1,2]"
     * ```
     */
    (options: JsoncStringifyOptions): (value: unknown) => Result.Result<string, JsoncStringifyError>
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Compact output)
     *
     * ```ts
     * import * as Result from "effect/Result"
     * import { Jsonc, JsoncStringifyOptions } from "@beep/jsonc/Jsonc"
     *
     * Result.getOrThrow(Jsonc.stringifyResultWith([1, 2], JsoncStringifyOptions.make({ tabSize: 0 }))) // => "[1,2]"
     * ```
     */
    (value: unknown, options: JsoncStringifyOptions): Result.Result<string, JsoncStringifyError>
  } = dual(2, (value: unknown, options: JsoncStringifyOptions): Result.Result<string, JsoncStringifyError> => {
    const space = spaceOf(options)
    let codeClassifiedByReplacerAheadOfCodec: JsoncStringifyErrorCode = JsoncStringifyErrorCode.Enum.SerializationFailed
    let awaitingRootAfterToJson = true
    // The engine refuses a bigint, primitive or boxed, the moment the replacer returns one, so after a failure the
    // value returned last is the one to test; popping the ancestors in place keeps each visit to the cycle scan.
    let lastReplacerResultForBigIntCheck: unknown
    const openAncestorsPoppedInPlace = A.empty<object>()
    const noteRoot = (current: unknown): void => {
      if (!awaitingRootAfterToJson) {
        return
      }
      awaitingRootAfterToJson = false
      if (isUnrepresentable(current)) {
        codeClassifiedByReplacerAheadOfCodec = JsoncStringifyErrorCode.Enum.TopLevelUnrepresentable
      }
    }
    const popToHolderFlagCycleThenOpen: {
      (current: object): (holder: unknown) => void
      (holder: unknown, current: object): void
    } = dual(2, (holder: unknown, current: object): void => {
      while (A.isArrayNonEmpty(openAncestorsPoppedInPlace) && A.lastNonEmpty(openAncestorsPoppedInPlace) !== holder) {
        openAncestorsPoppedInPlace.pop()
      }
      if (A.some(openAncestorsPoppedInPlace, (ancestor) => ancestor === current)) {
        codeClassifiedByReplacerAheadOfCodec = JsoncStringifyErrorCode.Enum.CircularReference
      }
      openAncestorsPoppedInPlace.push(current)
    })
    // The replacer closes over this call's own state, so the JSON codec is built for the call and used at once.
    return S.encodeResult(
      S.fromJsonString(S.Unknown, {
        space,
        replacer: function (this: unknown, _key: string, current: unknown): unknown {
          noteRoot(current)
          lastReplacerResultForBigIntCheck = current
          if (P.isObjectKeyword(current)) {
            popToHolderFlagCycleThenOpen(this, current)
          }
          return current
        }
      })
    )(value).pipe(
      Result.mapError((error) =>
        JsoncStringifyError.make({
          code: isBigIntByInternalSlotWithoutRunningValueCode(lastReplacerResultForBigIntCheck)
            ? JsoncStringifyErrorCode.Enum.BigIntValue
            : codeClassifiedByReplacerAheadOfCodec,
          detail: JsoncStringifyErrorCode.is.TopLevelUnrepresentable(codeClassifiedByReplacerAheadOfCodec)
            ? topLevelUnrepresentableDetail
            : error.message,
          value
        })
      )
    )
  })

  /**
   * Stringify a plain JavaScript value as JSON text.
   *
   * **Details**
   *
   * Fails with {@link JsoncStringifyError} on cycles, `bigint` values, a
   * top-level value with no JSON representation and any other serialization
   * failure. Defined in terms of {@link Jsonc.stringifyResult}.
   *
   * **Example** (Stringify inside an Effect)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { Jsonc } from "@beep/jsonc/Jsonc"
   *
   * Effect.runSync(Jsonc.stringify([1, 2])) // => '[\n  1,\n  2\n]'
   * ```
   */
  static readonly stringify = Effect.fn("Jsonc.stringify")((value: unknown) =>
    Effect.fromResult(Jsonc.stringifyResult(value))
  )

  /**
   * Stringify a plain JavaScript value as JSON text with the given options.
   *
   * **Details**
   *
   * {@link Jsonc.stringify} with its options stated; defined in terms of
   * {@link Jsonc.stringifyResultWith}.
   */
  static readonly stringifyWith: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Four-space indent inside an Effect, data-last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import { Jsonc, JsoncStringifyOptions } from "@beep/jsonc/Jsonc"
     *
     * pipe([1], Jsonc.stringifyWith(JsoncStringifyOptions.make({ tabSize: 4 })), Effect.runSync) // => '[\n    1\n]'
     * ```
     */
    (options: JsoncStringifyOptions): (value: unknown) => Effect.Effect<string, JsoncStringifyError>
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Four-space indent inside an Effect)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Jsonc, JsoncStringifyOptions } from "@beep/jsonc/Jsonc"
     *
     * Effect.runSync(Jsonc.stringifyWith([1], JsoncStringifyOptions.make({ tabSize: 4 }))) // => '[\n    1\n]'
     * ```
     */
    (value: unknown, options: JsoncStringifyOptions): Effect.Effect<string, JsoncStringifyError>
  } = dual(2, (value: unknown, options: JsoncStringifyOptions): Effect.Effect<string, JsoncStringifyError> =>
    Effect.fromResult(Jsonc.stringifyResultWith(value, options)).pipe(Effect.withSpan("Jsonc.stringifyWith"))
  )

  /**
   * Remove all comments from JSONC, producing valid JSON.
   *
   * **Details**
   *
   * Line breaks inside block comments are kept. To keep every offset stable,
   * use {@link Jsonc.replaceComments} instead. Pure and total.
   *
   * **Example** (Strip comments)
   *
   * ```ts
   * import { Jsonc } from "@beep/jsonc/Jsonc"
   *
   * Jsonc.stripComments('{ "a": 1 /* c *\/ }') // => '{ "a": 1  }'
   * ```
   */
  static stripComments(text: string): string {
    return commentsRewritten(text, () => Str.empty)
  }

  /**
   * Replace each comment character in JSONC with `replaceCh`.
   *
   * **Details**
   *
   * Every offset stays where it was; line breaks inside block comments are
   * kept. Pure and total.
   */
  static readonly replaceComments: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Blank out comments, data-last)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { Jsonc } from "@beep/jsonc/Jsonc"
     *
     * pipe('{ "a": 1 /* c *\/ }', Jsonc.replaceComments(" ")) // => '{ "a": 1         }'
     * ```
     */
    (replaceCh: string): (text: string) => string
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Blank out comments)
     *
     * ```ts
     * import { Jsonc } from "@beep/jsonc/Jsonc"
     *
     * Jsonc.replaceComments('{ "a": 1 /* c *\/ }', " ") // => '{ "a": 1         }'
     * ```
     */
    (text: string, replaceCh: string): string
  } = dual(2, (text: string, replaceCh: string): string =>
    commentsRewritten(text, (comment) => blankComment(comment, replaceCh))
  )

  /**
   * Compare two JSONC strings for semantic equality.
   *
   * **Details**
   *
   * Comments, whitespace, formatting and object key order are ignored; array
   * order is significant. Malformed input is never equal to anything. Pure
   * and total.
   *
   * **Example** (Ignore formatting and key order)
   *
   * ```ts
   * import { Jsonc } from "@beep/jsonc/Jsonc"
   *
   * Jsonc.equals('{ "a": 1, "b": 2 } // c', '{"b":2,"a":1}') // => true
   * Jsonc.equals("[1, 2]", "[2, 1]") // => false
   * ```
   */
  static readonly equals: {
    /**
     * Data-first: both texts.
     *
     * **Example** (Compare two texts)
     *
     * ```ts
     * import { Jsonc } from "@beep/jsonc/Jsonc"
     *
     * Jsonc.equals("[1, 2]", "[1,2] // same") // => true
     * ```
     */
    (a: string, b: string): boolean
    /**
     * Data-last: the second text first, for a pipe.
     *
     * **Example** (Compare in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { Jsonc } from "@beep/jsonc/Jsonc"
     *
     * pipe("[1, 2]", Jsonc.equals("[2, 1]")) // => false
     * ```
     */
    (b: string): (a: string) => boolean
  } = dual(2, (a: string, b: string): boolean => {
    const ra = parseValueInternal(a, toFlags())
    const rb = parseValueInternal(b, toFlags())
    return A.isReadonlyArrayEmpty(ra.errors) && A.isReadonlyArrayEmpty(rb.errors) && deepEqual(ra.value, rb.value, 0)
  })

  /**
   * Compare a JSONC string against an existing JavaScript value with the same
   * semantics as {@link Jsonc.equals}.
   *
   * **Example** (Compare against a value)
   *
   * ```ts
   * import { Jsonc } from "@beep/jsonc/Jsonc"
   *
   * Jsonc.equalsValue('{ "port": 3000 }', { port: 3000 }) // => true
   * Jsonc.equalsValue("{ bad }", {}) // => false
   * ```
   */
  static readonly equalsValue: {
    /**
     * Data-first: the text, then the value.
     *
     * **Example** (Compare text with a value)
     *
     * ```ts
     * import { Jsonc } from "@beep/jsonc/Jsonc"
     *
     * Jsonc.equalsValue("[1, 2]", [1, 2]) // => true
     * ```
     */
    (text: string, value: unknown): boolean
    /**
     * Data-last: the value first, for a pipe.
     *
     * **Example** (Compare in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { Jsonc } from "@beep/jsonc/Jsonc"
     *
     * pipe('{ "a": 1 }', Jsonc.equalsValue({ a: 2 })) // => false
     * ```
     */
    (value: unknown): (text: string) => boolean
  } = dual(2, (text: string, value: unknown): boolean => {
    const r = parseValueInternal(text, toFlags())
    return A.isReadonlyArrayEmpty(r.errors) && deepEqual(r.value, value, 0)
  })

  /**
   * A codec from JSONC text to `unknown`, decoding with the given options.
   *
   * **Details**
   *
   * Encoding is {@link Jsonc.stringifyResult} with default options, so
   * comments do not survive a round trip; a {@link JsoncStringifyError} on the
   * encode side surfaces as a schema issue. Each call returns a fresh schema,
   * so bind the result to a constant; for the default options use
   * {@link Jsonc.JsoncFromString}.
   *
   * **Example** (Decode strictly)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { Jsonc, JsoncParseOptions } from "@beep/jsonc/Jsonc"
   *
   * const Strict = Jsonc.fromString(JsoncParseOptions.make({ allowTrailingComma: false }))
   *
   * Result.isFailure(S.decodeResult(Strict)("[1,]")) // => true
   * ```
   */
  static fromString(options?: JsoncParseOptions): S.Codec<unknown, string> {
    const flags = toFlags(options)
    return S.String.pipe(
      S.decodeTo(
        S.Unknown,
        SchemaTransformation.transformEffect({
          decode: (input: string) => {
            const { value, errors } = parseValueInternal(input, flags)
            return O.match(aggregate(input, errors), {
              onNone: () => Effect.succeed(value),
              onSome: (error) => Effect.fail(new SchemaIssue.InvalidValue({ message: error.message }, input))
            })
          },
          encode: (value: unknown) =>
            Effect.fromResult(Jsonc.stringifyResult(value)).pipe(
              Effect.mapError((error) => new SchemaIssue.InvalidValue({ message: error.message }, value))
            )
        })
      )
    )
  }

  /**
   * The zero-config codec from JSONC text to `unknown`:
   * {@link Jsonc.fromString} with default options, pre-bound so the common
   * case needs no memoization discipline.
   *
   * **Example** (Decode with the default options)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { Jsonc } from "@beep/jsonc/Jsonc"
   *
   * Result.getOrThrow(S.decodeResult(Jsonc.JsoncFromString)('{ "k": 42 // c\n}')) // => { k: 42 }
   * ```
   */
  static readonly JsoncFromString = Jsonc.fromString().pipe(
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      encodeUnknownEffect: S.encodeUnknownEffect(schema)
    }))
  )

  /**
   * Compose {@link Jsonc.fromString} with a target schema, yielding a codec
   * that decodes JSONC straight into a validated domain value.
   *
   * **Details**
   *
   * Each call composes a fresh schema; bind the result to a constant.
   *
   * **Example** (Decode into a domain struct)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { Jsonc } from "@beep/jsonc/Jsonc"
   *
   * const Config = S.Struct({ port: S.Finite })
   * const ConfigFromJsonc = Jsonc.schema(Config)
   *
   * Result.getOrThrow(S.decodeResult(ConfigFromJsonc)('{ "port": 3000 // dev\n }')) // => { port: 3000 }
   * ```
   */
  static readonly schema: TextDecodeTo<JsoncParseOptions> = makeTextDecodeTo(Jsonc.fromString)

  /**
   * Bind a target schema to the JSONC codec once, yielding the composed
   * schema plus pre-derived `decode` and `encode` directions.
   *
   * **Details**
   *
   * Binds the plain form only: default {@link JsoncParseOptions} on decode and
   * default stringify options on encode. Both directions fail with
   * `S.SchemaError`, and the target's service requirements flow through. The
   * binding is generic over the target schema, so an `S.Opaque` class decodes
   * to its branded type rather than the underlying struct.
   *
   * **Example** (Round-trip a config)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   * import { Jsonc } from "@beep/jsonc/Jsonc"
   *
   * const config = Jsonc.bind(S.Struct({ port: S.Finite }))
   *
   * const program = Effect.gen(function* () {
   *   const value = yield* config.decode('{ "port": 3000 // dev\n }')
   *   return yield* config.encode(value)
   * })
   *
   * Effect.runSync(program) // => '{\n  "port": 3000\n}'
   * ```
   */
  static bind<Target extends S.Top>(
    target: Target
  ): JsoncBoundCodec<Target["Type"], Target["DecodingServices"], Target["EncodingServices"]> {
    const schema = Jsonc.schema(target)
    return {
      schema,
      decode: S.decodeEffect(schema),
      encode: S.encodeEffect(schema)
    }
  }
}
