/**
 * The `Toml` facade: value-level parsing, canonical stringification and the
 * flagship schema factories, plus the stringify options and the errors the
 * entry points raise.
 *
 * **Details**
 *
 * Cycle firewall: the internal engine throws raw carriers (`RawTomlError`
 * with a `{ code, message, offset, length }` record, `GuardExceeded` from the
 * depth guards); this module materializes `TomlDiagnostic` instances
 * (deriving `line`/`character` from `offset`) and constructs the tagged
 * TomlParseError / TomlStringifyError. The dependency edge runs facade →
 * engine only, so the import graph stays acyclic.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { withStatics } from "@beep/schema/SchemaUtils"

import { TomlDiagnostic } from "./TomlDiagnostic.schema.ts"
import { RawTomlError, rethrowForeign } from "./internal/diagnostics.ts"
import { $I } from "./internal/identity.ts"
import { GuardExceeded } from "./internal/limits.ts"
import { parseExpressions } from "./internal/parser.ts"
import { buildValue } from "./internal/semantic.ts"
import { stringifyValue } from "./internal/stringifyValue.ts"

/**
 * Options controlling stringify behavior. The only knob is `newline`, which defaults to `"\n"`.
 *
 * **Details**
 *
 * {@link Toml.stringifyWith} emits only TOML 1.0.0 spellings — seconds always
 * present in times, no `\e`/`\xHH` escapes, single-line inline tables — even
 * though {@link Toml.parse} accepts the full TOML 1.1.0 grammar. Every 1.0
 * document is valid 1.1, so this conservative-write/liberal-read asymmetry
 * keeps emitted documents readable by 1.0-only consumers.
 *
 * **Example** (Choose CRLF line separators)
 *
 * ```ts
 * import { TomlStringifyOptions } from "@beep/toml/Toml";
 *
 * TomlStringifyOptions.make({ newline: "\r\n" }).newline // => "\r\n"
 * TomlStringifyOptions.make({}).newline // => "\n"
 * ```
 *
 * @see {@link TomlStringifyOptions.Encoded} for the `newline` field
 * @category models
 */
export class TomlStringifyOptions extends S.Opaque<TomlStringifyOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: the two line separators TOML allows, written as they are
    newline: S.Literals(["\n", "\r\n"]).pipe(
      S.withConstructorDefault(Effect.succeed<"\n" | "\r\n">("\n")),
      S.withDecodingDefaultKey(Effect.succeed<"\n" | "\r\n">("\n")),
      S.annotateKey({
        description: "Line separator in emitted TOML, either LF or CRLF, defaulting to LF"
      })
    )
  }).pipe(
    $I.annotate("TomlStringifyOptions", {
      description: 'Options controlling stringify behavior. The only knob is `newline`, which defaults to `"\\n"`.'
    })
  )
) {}
export declare namespace TomlStringifyOptions {
  /**
   * `TomlStringifyOptions` as it is encoded.
   *
   * @see {@link TomlStringifyOptions} for the schema that checks the `newline` field
   * @category models
   */
  export interface Encoded {
    readonly newline?: "\n" | "\r\n"
  }
}

/**
 * Parse failure: the TomlDiagnostic entries describing why the document was rejected (first violation wins, so there is one today; the array shape matches `@beep/yaml`'s aggregate contract). Raised by Toml.parse and the decode direction of the schema factories.
 *
 * **Details**
 *
 * The `message` renders the first diagnostic's position 1-based
 * (`line + 1:character + 1`) for human readers — a CLI printing this string
 * shows the line/column a person counts in their editor. The structured
 * {@link TomlDiagnostic} `line`/`character` fields stay 0-based (LSP
 * convention); the offset applies to the rendered message only.
 *
 * **Example** (Inspect an empty parse failure)
 *
 * ```ts
 * import { TomlParseError } from "@beep/toml/Toml";
 *
 * TomlParseError.make({ diagnostics: [] }).message // => "TOML parse failed with 0 errors"
 * ```
 *
 * @see {@link TomlParseError.Encoded} for the `_tag` and `diagnostics` fields
 * @see {@link Toml.parse} for the operation that reports invalid TOML
 * @category errors
 */
export class TomlParseError extends S.TaggedError<TomlParseError, { readonly brand: unique symbol }>(
  $I.id("TomlParseError")
)(
  "TomlParseError",
  {
    diagnostics: S.Array(TomlDiagnostic).pipe(
      S.annotateKey({
        description: "Structured reasons the TOML document was rejected, currently containing only the first violation"
      })
    )
  },
  {
    description:
      "Parse failure: the TomlDiagnostic entries describing why the document was rejected (first violation wins, so there is one today; the array shape matches `@beep/yaml`'s aggregate contract). Raised by Toml.parse and the decode direction of the schema factories."
  }
) {
  static readonly is = S.is(this)

  /**
   * Formats the diagnostic count and first diagnostic with a human-readable, 1-based position.
   *
   * **Example** (Inspect an empty parse failure message)
   *
   * ```ts
   * import { TomlParseError } from "@beep/toml/Toml";
   *
   * TomlParseError.make({ diagnostics: [] }).message // => "TOML parse failed with 0 errors"
   * ```
   *
   * @category getters
   */
  override get message(): string {
    const count = this.diagnostics.length
    const detail = O.match(A.head(this.diagnostics), {
      onNone: () => "",
      onSome: (first) => `: ${first.code} at ${first.line + 1}:${first.character + 1} ${first.message}`
    })
    return `TOML parse failed with ${count} error${count === 1 ? "" : "s"}${detail}`
  }

  /**
   * Materialize an engine throw into the typed parse error: a raw engine
   * diagnostic becomes a positioned {@link TomlDiagnostic}, and a tripped
   * depth guard becomes a `NestingDepthExceeded` diagnostic at the guard's
   * offset. Anything else is a genuine defect and is rethrown. Advanced: the
   * parse entry points call this for you.
   *
   * **Example** (Rethrow a foreign defect)
   *
   * ```ts
   * import { TomlParseError } from "@beep/toml/Toml";
   * import * as Result from "effect/Result";
   *
   * const result = Result.try(() => TomlParseError.fromDefect("a = 1\n", "boom"));
   * Result.isFailure(result) // => true
   * ```
   *
   * @category constructors
   */
  static readonly fromDefect: {
    /**
     * Data-first: the source text, then the thrown value.
     *
     * **Example** (Rethrow a foreign defect)
     *
     * ```ts
     * import * as Result from "effect/Result"
     * import { TomlParseError } from "@beep/toml/Toml"
     *
     * Result.isFailure(Result.try(() => TomlParseError.fromDefect("a = 1\n", "boom"))) // => true
     * ```
     */
    (text: string, defect: unknown): TomlParseError
    /**
     * Data-last: the thrown value first, for a pipe.
     *
     * **Example** (Rethrow a foreign defect in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as Result from "effect/Result"
     * import { TomlParseError } from "@beep/toml/Toml"
     *
     * Result.isFailure(Result.try(() => pipe("a = 1\n", TomlParseError.fromDefect("boom")))) // => true
     * ```
     */
    (defect: unknown): (text: string) => TomlParseError
  } = dual(2, (text: string, defect: unknown): TomlParseError => {
    if (RawTomlError.is(defect)) {
      return TomlParseError.make({ diagnostics: [TomlDiagnostic.fromRaw(text, defect.diagnostic)] })
    }
    if (GuardExceeded.is(defect)) {
      return TomlParseError.make({
        diagnostics: [
          TomlDiagnostic.fromRaw(text, {
            code: "NestingDepthExceeded",
            message: defect.message,
            offset: defect.offset,
            length: 0
          })
        ]
      })
    }
    return rethrowForeign(defect)
  })
}
export declare namespace TomlParseError {
  /**
   * `TomlParseError` as it is encoded.
   *
   * @see {@link TomlParseError} for the schema that checks the `_tag` and `diagnostics` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TomlParseError"
    readonly diagnostics: ReadonlyArray<TomlDiagnostic.Encoded>
  }
}

/**
 * Stringification failure: an unsupported value, an out-of-range integer, a circular reference or a tripped depth guard, as one structured TomlDiagnostic (offset `0` — there is no source text). Raised by Toml.stringify and the encode direction of the schema factories.
 *
 * **Example** (Inspect unsupported null values)
 *
 * ```ts
 * import { Toml } from "@beep/toml/Toml";
 * import * as Result from "effect/Result";
 *
 * const result = Toml.stringifyResult({ value: null });
 * Result.isFailure(result) && result.failure.diagnostic.code // => "UnsupportedValue"
 * ```
 *
 * @see {@link TomlStringifyError.Encoded} for the `_tag` and `diagnostic` fields
 * @see {@link Toml.stringify} for the operation that raises this error
 * @see {@link TomlDiagnostic} for the code and message explaining the failure
 * @category errors
 */
export class TomlStringifyError extends S.TaggedError<TomlStringifyError, { readonly brand: unique symbol }>(
  $I.id("TomlStringifyError")
)(
  "TomlStringifyError",
  {
    diagnostic: TomlDiagnostic.pipe(
      S.annotateKey({
        description: "Structured reason TOML encoding failed, with source offset zero because no source text exists"
      })
    )
  },
  {
    description:
      "Stringification failure: an unsupported value, an out-of-range integer, a circular reference or a tripped depth guard, as one structured TomlDiagnostic (offset `0` — there is no source text). Raised by Toml.stringify and the encode direction of the schema factories."
  }
) {
  /**
   * Formats the diagnostic code and explanation as a stringification failure message.
   *
   * **Example** (Inspect unsupported null values message)
   *
   * ```ts
   * import { Toml } from "@beep/toml/Toml";
   * import * as Result from "effect/Result";
   *
   * const result = Toml.stringifyResult({ value: null });
   * Result.isFailure(result) && result.failure.message // => "TOML stringify failed: UnsupportedValue unsupported null value at value"
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return `TOML stringify failed: ${this.diagnostic.code} ${this.diagnostic.message}`
  }
}
export declare namespace TomlStringifyError {
  /**
   * `TomlStringifyError` as it is encoded.
   *
   * @see {@link TomlStringifyError} for the schema that checks the `_tag` and `diagnostic` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TomlStringifyError"
    readonly diagnostic: TomlDiagnostic.Encoded
  }
}

const parseToResult = (text: string): Result.Result<unknown, TomlParseError> =>
  Result.try({
    try: () => buildValue(parseExpressions(text)),
    catch: (defect) => TomlParseError.fromDefect(text, defect)
  })

const stringifyToResult: {
  (value: unknown, options: TomlStringifyOptions): Result.Result<string, TomlStringifyError>
  (options: TomlStringifyOptions): (value: unknown) => Result.Result<string, TomlStringifyError>
} = dual(2, (value: unknown, options: TomlStringifyOptions): Result.Result<string, TomlStringifyError> =>
  Result.try({
    try: () => stringifyValue(value, options.newline),
    catch: (defect) => {
      if (RawTomlError.is(defect)) {
        return TomlStringifyError.make({ diagnostic: TomlDiagnostic.fromRaw("", defect.diagnostic) })
      }
      if (GuardExceeded.is(defect)) {
        return TomlStringifyError.make({
          diagnostic: TomlDiagnostic.fromRaw("", {
            code: "NestingDepthExceeded",
            message: defect.message,
            offset: 0,
            length: 0
          })
        })
      }
      return rethrowForeign(defect)
    }
  })
)

/**
 * A domain codec pre-bound to its two directions, returned by
 * {@link Toml.bind}: the composed `schema` (what {@link Toml.schema} returns)
 * plus `decode` and `encode` functions derived from it once, so callers need
 * no generic `Schema` machinery at the use site.
 *
 * @see {@link Toml.bind} for the constructor.
 * @category models
 */
export interface TomlBoundCodec<T, RD = never, RE = never> {
  /** Decode TOML text into a validated `T`. */
  readonly decode: (text: string) => Effect.Effect<T, S.SchemaError, RD>
  /** Encode a `T` back to canonical TOML text. */
  readonly encode: (value: T) => Effect.Effect<string, S.SchemaError, RE>
  /** The composed codec decoding a TOML `string` straight into `T`. */
  readonly schema: S.Codec<T, string, RD, RE>
}

/**
 * Static entry points for TOML parsing, stringification and the schema
 * factories. Not instantiable.
 *
 * **Details**
 *
 * `parse`, `stringify` and the schema factories carry real typed error
 * channels — including the hardening guards (nesting-depth caps on both
 * sides, circular-reference detection on encode) that keep malformed or
 * adversarial input on the typed channel instead of surfacing as an
 * unhandled defect. `parse` takes no options: TOML 1.1.0 parsing has no
 * knobs.
 *
 * **Example** (Parse TOML values in an Effect)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { Toml } from "@beep/toml/Toml"
 *
 * const program = Effect.gen(function* () {
 *   const value = yield* Toml.parse('name = "Alice"\nage = 30')
 *   return value
 * })
 *
 * Effect.runSync(program) // => { name: "Alice", age: 30 }
 * ```
 *
 * @category services
 */
export abstract class Toml {
  /**
   * Parse a TOML 1.1.0 document into a plain JavaScript value, synchronously,
   * returning a `Result` instead of an `Effect`: tables and inline tables
   * become plain objects (`__proto__` lands as an own data property), arrays
   * become plain arrays, integers become `number` (or `bigint` past 2^53) and
   * date-times become the four `TomlDateTime` classes. Fails with
   * {@link TomlParseError} at the first violation; returns `unknown`,
   * with no unchecked escape type.
   *
   * **When to use**
   *
   * Reach for this one at synchronous boundaries such as a lint-staged
   * handler; inside Effect code use {@link Toml.parse}, which carries the
   * `Toml.parse` tracing span and is defined in terms of this function.
   *
   * **Details**
   *
   * A nesting-depth bomb (arrays or inline tables past the engine cap) also
   * fails through {@link TomlParseError} with a `NestingDepthExceeded`
   * diagnostic, never as an unhandled defect.
   *
   * **Example** (Handle synchronous TOML parse results)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { Toml } from "@beep/toml/Toml"
   *
   * Result.getOrThrow(Toml.parseResult('name = "Alice"')) // => { name: "Alice" }
   * Result.isFailure(Toml.parseResult("name = ")) // => true
   * ```
   *
   * @category converting
   */
  static parseResult(text: string): Result.Result<unknown, TomlParseError> {
    return parseToResult(text)
  }

  /**
   * Parse a TOML 1.1.0 document into a plain JavaScript value. Defined in
   * terms of {@link Toml.parseResult} — synchronous callers can use that
   * variant directly.
   *
   * **Example** (Run a TOML parse)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { Toml } from "@beep/toml/Toml"
   *
   * Effect.runSync(Toml.parse("age = 30")) // => { age: 30 }
   * ```
   *
   * @category converting
   */
  static readonly parse = Effect.fn("Toml.parse")((text: string) => Effect.fromResult(Toml.parseResult(text)))

  /**
   * Stringify a plain JavaScript value as a canonical TOML document,
   * synchronously, returning a `Result` instead of an `Effect`: within a
   * table, non-table pairs first, then sub-tables as `[dotted.header]`
   * sections depth-first, then arrays of tables as `[[dotted.header]]`
   * sections, a blank line before every header except at document start.
   * Fails with {@link TomlStringifyError} on unsupported values (TOML has no
   * null), out-of-int64-range `bigint`s, circular references and
   * depth-guard trips — all on the typed channel.
   *
   * **When to use**
   *
   * Reach for this one at synchronous boundaries; inside Effect code use
   * {@link Toml.stringify}, which carries the `Toml.stringify` tracing span and
   * is defined in terms of this function. To choose the line separator use
   * {@link Toml.stringifyResultWith}.
   *
   * **Example** (Handle synchronous TOML stringify results)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { Toml } from "@beep/toml/Toml"
   *
   * Result.getOrThrow(Toml.stringifyResult({ name: "Alice" })) // => 'name = "Alice"\n'
   * Result.isFailure(Toml.stringifyResult({ nope: null })) // => true
   * ```
   *
   * @category converting
   */
  static stringifyResult(value: unknown): Result.Result<string, TomlStringifyError> {
    return stringifyToResult(value, TomlStringifyOptions.make({}))
  }

  /**
   * Stringify a plain JavaScript value as a canonical TOML document with the
   * given options, synchronously, returning a `Result`.
   *
   * **Details**
   *
   * {@link Toml.stringifyResult} with its options stated: `newline` chooses
   * the line separator. The failure channel is the same.
   *
   * @category converting
   */
  static readonly stringifyResultWith: {
    /**
     * Data-last: the options first, giving a function of the value, for a pipe.
     *
     * **Example** (Write CRLF line separators in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as Result from "effect/Result"
     * import { Toml, TomlStringifyOptions } from "@beep/toml/Toml"
     *
     * pipe({ a: 1, b: 2 }, Toml.stringifyResultWith(TomlStringifyOptions.make({ newline: "\r\n" })), Result.getOrThrow) // => "a = 1\r\nb = 2\r\n"
     * ```
     */
    (options: TomlStringifyOptions): (value: unknown) => Result.Result<string, TomlStringifyError>
    /**
     * Data-first: the value and the options in one call.
     *
     * **Example** (Write CRLF line separators)
     *
     * ```ts
     * import * as Result from "effect/Result"
     * import { Toml, TomlStringifyOptions } from "@beep/toml/Toml"
     *
     * Result.getOrThrow(Toml.stringifyResultWith({ a: 1 }, TomlStringifyOptions.make({ newline: "\r\n" }))) // => "a = 1\r\n"
     * ```
     */
    (value: unknown, options: TomlStringifyOptions): Result.Result<string, TomlStringifyError>
  } = dual(2, (value: unknown, options: TomlStringifyOptions): Result.Result<string, TomlStringifyError> =>
    stringifyToResult(value, options)
  )

  /**
   * Stringify a plain JavaScript value as a canonical TOML document. Defined
   * in terms of {@link Toml.stringifyResult} — synchronous callers can use
   * that variant directly.
   *
   * **Example** (Emit a canonical TOML line)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { Toml } from "@beep/toml/Toml"
   *
   * Effect.runSync(Toml.stringify({ age: 30 })) // => "age = 30\n"
   * ```
   *
   * @category converting
   */
  static readonly stringify = Effect.fn("Toml.stringify")((value: unknown) =>
    Effect.fromResult(Toml.stringifyResult(value))
  )

  /**
   * Stringify a plain JavaScript value as a canonical TOML document with the
   * given options.
   *
   * **Details**
   *
   * {@link Toml.stringify} with its options stated; defined in terms of
   * {@link Toml.stringifyResultWith}.
   *
   * @category converting
   */
  static readonly stringifyWith: {
    /**
     * Data-last: the options first, giving a function of the value, for a pipe.
     *
     * **Example** (Write CRLF inside an Effect, in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import { Toml, TomlStringifyOptions } from "@beep/toml/Toml"
     *
     * pipe({ a: 1 }, Toml.stringifyWith(TomlStringifyOptions.make({ newline: "\r\n" })), Effect.runSync) // => "a = 1\r\n"
     * ```
     */
    (options: TomlStringifyOptions): (value: unknown) => Effect.Effect<string, TomlStringifyError>
    /**
     * Data-first: the value and the options in one call.
     *
     * **Example** (Write CRLF inside an Effect)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Toml, TomlStringifyOptions } from "@beep/toml/Toml"
     *
     * Effect.runSync(Toml.stringifyWith({ a: 1 }, TomlStringifyOptions.make({ newline: "\r\n" }))) // => "a = 1\r\n"
     * ```
     */
    (value: unknown, options: TomlStringifyOptions): Effect.Effect<string, TomlStringifyError>
  } = dual(2, (value: unknown, options: TomlStringifyOptions): Effect.Effect<string, TomlStringifyError> =>
    Effect.fromResult(Toml.stringifyResultWith(value, options)).pipe(Effect.withSpan("Toml.stringify"))
  )

  /**
   * A `Schema<unknown, string>` decoding a TOML document and encoding values
   * back to canonical TOML text.
   *
   * **Details**
   *
   * Schema-producing: each call returns a fresh schema whose derivation
   * caches are not shared across calls. Bind the result to a `const` on hot
   * paths; the pre-bound {@link Toml.TomlFromString} covers the common case.
   *
   * **Example** (Decode with a fresh TOML codec)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { Toml } from "@beep/toml/Toml"
   *
   * const codec = Toml.fromString()
   * Result.getOrThrow(S.decodeResult(codec)("age = 30")) // => { age: 30 }
   * ```
   *
   * @category converting
   */
  static fromString(): S.Codec<unknown, string> {
    return S.String.pipe(
      S.decodeTo(
        S.Unknown,
        SchemaTransformation.transformEffect({
          decode: (input: string) =>
            Toml.parse(input).pipe(
              Effect.mapError((error) => new SchemaIssue.InvalidValue({ message: error.message }, input))
            ),
          encode: (value: unknown) =>
            Effect.fromResult(Toml.stringifyResult(value)).pipe(
              Effect.mapError((error) => new SchemaIssue.InvalidValue({ message: error.message }, value))
            )
        })
      )
    )
  }

  /**
   * The zero-config `Schema<unknown, string>` — `Toml.fromString()`
   * pre-bound so the common case needs no memoization discipline.
   *
   * **Example** (Decode with the shared TOML codec)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { Toml } from "@beep/toml/Toml"
   *
   * Result.getOrThrow(S.decodeResult(Toml.TomlFromString)("age = 30")) // => { age: 30 }
   * ```
   *
   * @category models
   */
  static readonly TomlFromString = Toml.fromString().pipe(
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      encodeUnknownEffect: S.encodeUnknownEffect(schema)
    }))
  )

  /**
   * Compose {@link Toml.fromString} with a target schema, yielding a
   * `Schema<A, string>` that decodes TOML straight into a validated domain
   * value. The target's decoding/encoding service requirements flow through.
   *
   * **Details**
   *
   * Schema-producing: bind the result to a `const` on hot paths (see
   * {@link Toml.fromString}). `target` is the domain schema decoded values
   * must satisfy.
   *
   * **Example** (Validate a TOML domain value)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { Toml } from "@beep/toml/Toml"
   *
   * const Config = Toml.schema(S.Struct({ name: S.String }))
   * Result.getOrThrow(S.decodeResult(Config)('name = "Alice"')) // => { name: "Alice" }
   * ```
   *
   * @category converting
   */
  static schema<T, E, RD = never, RE = never>(target: S.Codec<T, E, RD, RE>): S.Codec<T, string, RD, RE> {
    return Toml.TomlFromString.pipe(S.decodeTo(target))
  }

  /**
   * Bind a target schema to the TOML codec once, yielding the composed
   * schema plus pre-derived `decode`/`encode` directions — the
   * {@link Toml.schema} composition without the generic `Schema` machinery
   * at every use site. Binds the plain form only: TOML 1.1.0 parsing on
   * decode, default stringify options on encode.
   *
   * **Details**
   *
   * Both directions fail with `Schema.SchemaError`, exactly as
   * `Schema.decodeEffect`/`Schema.encodeEffect` over {@link Toml.schema}
   * would; the target's decoding/encoding service requirements flow through.
   *
   * Schema-producing: each call composes a fresh schema and derives both
   * directions from it. Bind the result to a `const` — that single binding is
   * the point.
   *
   * **Example** (Bind a schema to decode and encode TOML)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   * import { Toml } from "@beep/toml/Toml"
   *
   * const config = Toml.bind(S.Struct({ name: S.String }))
   *
   * const program = Effect.gen(function* () {
   *   const value = yield* config.decode('name = "Alice"')
   *   return yield* config.encode(value)
   * })
   *
   * Effect.runSync(program) // => 'name = "Alice"\n'
   * ```
   *
   * @category converting
   */
  static bind<T, E, RD = never, RE = never>(target: S.Codec<T, E, RD, RE>): TomlBoundCodec<T, RD, RE> {
    const schema = Toml.schema(target)
    return {
      schema,
      decode: S.decodeEffect(schema),
      encode: S.encodeEffect(schema)
    }
  }
}
