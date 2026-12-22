/**
 * The `JsoncFingerprint` facade: canonical JSON serialization (RFC 8785, the
 * JSON Canonicalization Scheme) and SHA-256 content fingerprints over it.
 *
 * **Details**
 *
 * The pure core is the JCS emitter: compact output, object keys sorted by
 * UTF-16 code units, ECMAScript number serialization, with the package's
 * usual `Result` primitive / spanned `Effect` twin arrangement. Hashing is the
 * one effectful edge: it requires core's `Digest.Digest` service and owns no
 * backend, so consumers provide a `Crypto` layer at the application edge.
 *
 * This is a deliberately different contract from `Jsonc.stringify`:
 * fingerprints must never silently alter the document, so every non-JSON
 * value is a typed failure carrying the JSON-pointer path to fix.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, flow, identity } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as Hex from "effect/encoding/Hex"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { defect } from "@beep/utils/Defect"

import { $I } from "./internal/identity.ts"
import { MAX_NESTING_DEPTH } from "./internal/limits.ts"

/**
 * Why a value could not be canonicalized or fingerprinted.
 *
 * **Details**
 *
 * The public canonicalize-error code vocabulary, appearing as the `code` field of {@link JsoncCanonicalizeError}.
 *
 * - `UnrepresentableValue`: an `undefined`, function or symbol anywhere in the
 *   value, an array hole, or a property getter or Proxy trap that threw during inspection.
 *   The one exception is an object member read as `undefined` under
 *   {@link JsoncCanonicalizeOptions} `omitUndefinedMembers`, which is left out.
 * - `BigIntValue`: a `bigint` anywhere.
 * - `NonFiniteNumber`: `NaN` or an infinity, which RFC 8785 forbids.
 * - `LoneSurrogate`: a string value or member key with an unpaired UTF-16
 *   surrogate; RFC 8785 requires I-JSON (well-formed Unicode) input.
 * - `NonPlainObject`: an object that is neither an array nor a plain object.
 *   `toJSON` methods are deliberately ignored; encode domain values to plain
 *   JSON first.
 * - `NestingDepthExceeded`: nesting past the hardening cap, which also
 *   intercepts cyclic values.
 * - `InvalidDigest`: the {@link JsoncDigest} given to a synchronous twin threw
 *   or returned something other than 32 bytes. The `path` is `""`.
 *
 * **Example** (Guard a code with the kit)
 *
 * ```ts
 * import { JsoncCanonicalizeErrorCode } from "@beep/jsonc/JsoncFingerprint"
 *
 * JsoncCanonicalizeErrorCode.is.LoneSurrogate("LoneSurrogate") // => true
 * ```
 *
 * @see {@link JsoncCanonicalizeErrorCode.Encoded} for the input alternatives including `"UnrepresentableValue"` and `"BigIntValue"`
 * @category models
 */
export const JsoncCanonicalizeErrorCode = LiteralKit([
  "UnrepresentableValue",
  "BigIntValue",
  "NonFiniteNumber",
  "LoneSurrogate",
  "NonPlainObject",
  "NestingDepthExceeded",
  "InvalidDigest"
]).pipe(
  $I.annotate("JsoncCanonicalizeErrorCode", {
    description: "Why a value could not be canonicalized or fingerprinted."
  })
)

export type JsoncCanonicalizeErrorCode = typeof JsoncCanonicalizeErrorCode.Type
export declare namespace JsoncCanonicalizeErrorCode {
  /**
   * `JsoncCanonicalizeErrorCode` as it is encoded.
   *
   * @see {@link JsoncCanonicalizeErrorCode} for the schema that distinguishes the cases including `"UnrepresentableValue"` and `"BigIntValue"`
   * @category models
   */
  export type Encoded =
    | "UnrepresentableValue"
    | "BigIntValue"
    | "NonFiniteNumber"
    | "LoneSurrogate"
    | "NonPlainObject"
    | "NestingDepthExceeded"
    | "InvalidDigest"
}

/**
 * A value that has no RFC 8785 canonical form, located by JSON pointer.
 *
 * **Details**
 *
 * Canonicalization failure: a {@link JsoncCanonicalizeErrorCode}, the JSON-pointer `path` to the offending value
 * (`""` is the root) and a human-readable `detail`.
 *
 * **Example** (Locate the offending member)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"
 *
 * const result = JsoncFingerprint.canonicalizeResult({ a: { b: undefined } })
 *
 * const error = result.pipe(Result.flip, Result.getOrThrow)
 * error.code // => "UnrepresentableValue"
 * error.path // => "/a/b"
 * ```
 *
 * @see {@link JsoncCanonicalizeError.Encoded} for fields such as `_tag` and `code`
 * @category errors
 */
export class JsoncCanonicalizeError extends S.TaggedError<JsoncCanonicalizeError, { readonly brand: unique symbol }>(
  $I.id("JsoncCanonicalizeError")
)(
  "JsoncCanonicalizeError",
  {
    code: JsoncCanonicalizeErrorCode,
    path: S.String,
    detail: S.String
  },
  {
    description: "A value that has no RFC 8785 canonical form, located by JSON pointer."
  }
) {
  /**
   * Render the code, the JSON-pointer path and the detail as one line.
   *
   * **Example** (Read the rendered message)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"
   * import * as Str from "effect/String"
   *
   * const result = JsoncFingerprint.canonicalizeResult({ n: 1n })
   *
   * Str.includes('BigIntValue at "/n"')(result.pipe(Result.flip, Result.getOrThrow).message) // => true
   * ```
   */
  override get message(): string {
    return `Canonical JSON serialization failed: ${this.code} at "${this.path}" — ${this.detail}`
  }

  static readonly is = S.is(this)
}
export declare namespace JsoncCanonicalizeError {
  /**
   * `JsoncCanonicalizeError` as it is encoded.
   *
   * @see {@link JsoncCanonicalizeError} for the schema that checks fields such as `_tag` and `code`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "JsoncCanonicalizeError"
    readonly code:
      | "UnrepresentableValue"
      | "BigIntValue"
      | "NonFiniteNumber"
      | "LoneSurrogate"
      | "NonPlainObject"
      | "NestingDepthExceeded"
      | "InvalidDigest"
    readonly path: string
    readonly detail: string
  }
}

/**
 * Whether an object member read as undefined is left out of the canonical form or refused.
 *
 * **Details**
 *
 * Options controlling canonicalization and the value fingerprints built on it. Every field has a schema default.
 *
 * `omitUndefinedMembers` leaves out an object member whose value reads as
 * `undefined`, the way `JSON.stringify` does, so a wire-form object whose
 * optional members are present but unset canonicalizes as if they were absent.
 * Defaults to `false`: such a member is an `UnrepresentableValue` failure.
 *
 * This is the only relaxation. An `undefined` array element or array hole, an
 * `undefined` root, a function, a symbol and every other non-JSON value still
 * fail typed with the option set, and so does a member key with an unpaired
 * surrogate even when its value is `undefined`.
 *
 * {@link JsoncFingerprint.canonicalizeResultWith} applies these settings. See {@link JsoncCanonicalizeErrorCode} for the possible failure codes.
 *
 * **Example** (Leave out unset optional members)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { JsoncCanonicalizeOptions, JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"
 *
 * const options = JsoncCanonicalizeOptions.make({ omitUndefinedMembers: true })
 *
 * Result.getOrThrow(JsoncFingerprint.canonicalizeResultWith({ b: 1, a: undefined }, options)) // => '{"b":1}'
 * Result.isFailure(JsoncFingerprint.canonicalizeResultWith([undefined], options)) // => true
 * JsoncCanonicalizeOptions.make({}).omitUndefinedMembers // => false
 * ```
 *
 * @see {@link JsoncCanonicalizeOptions.Encoded} for the `omitUndefinedMembers` field
 * @category models
 */
export class JsoncCanonicalizeOptions extends S.Opaque<JsoncCanonicalizeOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    omitUndefinedMembers: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultKey(Effect.succeed(false))
    )
  }).pipe(
    $I.annotate("JsoncCanonicalizeOptions", {
      description: "Whether an object member read as undefined is left out of the canonical form or refused."
    })
  )
) {}
export declare namespace JsoncCanonicalizeOptions {
  /**
   * `JsoncCanonicalizeOptions` as it is encoded.
   *
   * @see {@link JsoncCanonicalizeOptions} for the schema that checks the `omitUndefinedMembers` field
   * @category models
   */
  export interface Encoded {
    readonly omitUndefinedMembers?: boolean
  }
}

/**
 * Line-ending normalization applied before hashing raw text.
 *
 * **Details**
 *
 * Options controlling {@link JsoncFingerprint.hashText}. Every field has a schema default.
 *
 * `normalizeEol` normalizes `\r\n` and bare `\r` to `\n` before hashing, so
 * the same file content fingerprints identically across checkout line-ending
 * settings. Defaults to `false`: the bytes hashed are exactly the UTF-8
 * encoding of the text given.
 *
 * **Example** (Construct the normalizing options)
 *
 * ```ts
 * import { JsoncTextHashOptions } from "@beep/jsonc/JsoncFingerprint"
 *
 * JsoncTextHashOptions.make({}).normalizeEol // => false
 * JsoncTextHashOptions.make({ normalizeEol: true }).normalizeEol // => true
 * ```
 *
 * @see {@link JsoncTextHashOptions.Encoded} for the `normalizeEol` field
 * @category models
 */
export class JsoncTextHashOptions extends S.Opaque<JsoncTextHashOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    normalizeEol: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultKey(Effect.succeed(false))
    )
  }).pipe(
    $I.annotate("JsoncTextHashOptions", {
      description: "Line-ending normalization applied before hashing raw text."
    })
  )
) {}
export declare namespace JsoncTextHashOptions {
  /**
   * `JsoncTextHashOptions` as it is encoded.
   *
   * @see {@link JsoncTextHashOptions} for the schema that checks the `normalizeEol` field
   * @category models
   */
  export interface Encoded {
    readonly normalizeEol?: boolean
  }
}

/**
 * The synchronous SHA-256 implementation the `Result` twins hash through,
 * supplied by the consumer because this module assumes no runtime.
 *
 * **Details**
 *
 * The function must compute SHA-256 over exactly the bytes it is given. Its
 * 32-byte output width is checked and a wrong width fails typed with the
 * `InvalidDigest` code, but no check can catch a different 32-byte algorithm.
 * It may throw: the throw surfaces as an `InvalidDigest` failure carrying its
 * message, never as an escaping exception.
 *
 * @see {@link JsoncFingerprint.hashResult} for the synchronous value twin.
 * @category services
 */
export type JsoncDigest = (bytes: Uint8Array) => Uint8Array

type Emit = Result.Result<string, JsoncCanonicalizeError>

type Walk = { readonly depth: number; readonly omitUndefinedMembers: boolean }

const startWalk = (options?: JsoncCanonicalizeOptions): Walk => ({
  depth: 0,
  omitUndefinedMembers: O.exists(O.fromUndefinedOr(options), (given) => given.omitUndefinedMembers)
})

const descend = (walk: Walk): Walk => ({ depth: walk.depth + 1, omitUndefinedMembers: walk.omitUndefinedMembers })

const escapePointerSegment = flow(Str.replaceAll("~", "~0"), Str.replaceAll("/", "~1"))

const fail: {
  (code: JsoncCanonicalizeErrorCode, path: string, detail: string): Emit
  (path: string, detail: string): (code: JsoncCanonicalizeErrorCode) => Emit
} = dual(3, (code: JsoncCanonicalizeErrorCode, path: string, detail: string): Emit =>
  Result.fail(JsoncCanonicalizeError.make({ code, path, detail }))
)

const encodeScalar = S.encodeResult(S.fromJsonString(S.Union([S.String, S.Finite, S.Boolean, S.Null])))

const emitScalarTotalOnFiniteWellFormedInput = (value: string | number | boolean | null): string =>
  Result.match(encodeScalar(value), { onFailure: defect, onSuccess: identity })

const readProperty: {
  (container: object, key: string | number, path: string): Result.Result<unknown, JsoncCanonicalizeError>
  (key: string | number, path: string): (container: object) => Result.Result<unknown, JsoncCanonicalizeError>
} = dual(3, (container: object, key: string | number, path: string): Result.Result<unknown, JsoncCanonicalizeError> =>
  Result.try({
    try: () => Reflect.get(container, key),
    catch: () =>
      JsoncCanonicalizeError.make({
        code: "UnrepresentableValue",
        path,
        detail: "the property getter for this value threw; getters must return plain JSON values"
      })
  })
)

const isPlainObject = (value: object): boolean => {
  const prototype: unknown = Reflect.getPrototypeOf(value)
  return prototype === Object.prototype || P.isNull(prototype)
}

const emitElement: {
  (container: object, index: number, elementPath: string, walk: Walk): Emit
  (index: number, elementPath: string, walk: Walk): (container: object) => Emit
} = dual(4, (container: object, index: number, elementPath: string, walk: Walk): Emit =>
  readProperty(container, index, elementPath).pipe(Result.flatMap(emit(elementPath, descend(walk))))
)

const emitMember: {
  (
    container: object,
    key: string,
    memberPath: string,
    walk: Walk
  ): Result.Result<O.Option<string>, JsoncCanonicalizeError>
  (
    key: string,
    memberPath: string,
    walk: Walk
  ): (container: object) => Result.Result<O.Option<string>, JsoncCanonicalizeError>
} = dual(
  4,
  (
    container: object,
    key: string,
    memberPath: string,
    walk: Walk
  ): Result.Result<O.Option<string>, JsoncCanonicalizeError> =>
    readProperty(container, key, memberPath).pipe(
      Result.flatMap((read) =>
        walk.omitUndefinedMembers && P.isUndefined(read)
          ? Result.succeed(O.none())
          : emit(read, memberPath, descend(walk)).pipe(
              Result.map((item) => O.some(`${emitScalarTotalOnFiniteWellFormedInput(key)}:${item}`))
            )
      )
    )
)

const emitMembers: {
  <K, A>(
    keys: Iterable<K>,
    member: (key: K) => Result.Result<A, JsoncCanonicalizeError>
  ): Result.Result<Array<A>, JsoncCanonicalizeError>
  <K, A>(
    member: (key: K) => Result.Result<A, JsoncCanonicalizeError>
  ): (keys: Iterable<K>) => Result.Result<Array<A>, JsoncCanonicalizeError>
} = dual(
  2,
  <K, A>(
    keys: Iterable<K>,
    member: (key: K) => Result.Result<A, JsoncCanonicalizeError>
  ): Result.Result<Array<A>, JsoncCanonicalizeError> => Result.all(Iterable.map(keys, member))
)

const indices = (value: ReadonlyArray<unknown>): Iterable<number> =>
  Iterable.takeWhile(Iterable.range(0), (index) => index < value.length)

const emitArray: {
  (value: ReadonlyArray<unknown>, path: string, walk: Walk): Emit
  (path: string, walk: Walk): (value: ReadonlyArray<unknown>) => Emit
} = dual(3, (value: ReadonlyArray<unknown>, path: string, walk: Walk): Emit =>
  emitMembers(indices(value), (index: number) => emitElement(value, index, `${path}/${index}`, walk)).pipe(
    Result.map((items) => `[${A.join(items, ",")}]`)
  )
)

const emitRecord: {
  (value: { readonly [x: PropertyKey]: unknown }, path: string, walk: Walk): Emit
  (path: string, walk: Walk): (value: { readonly [x: PropertyKey]: unknown }) => Emit
} = dual(3, (value: { readonly [x: PropertyKey]: unknown }, path: string, walk: Walk): Emit => {
  if (!isPlainObject(value)) {
    return fail(
      "NonPlainObject",
      path,
      "only arrays and plain objects canonicalize; encode domain values to plain JSON first"
    )
  }
  return emitMembers(A.sort(R.keys(value), Order.String), (key) => {
    const memberPath = `${path}/${escapePointerSegment(key)}`
    const wellFormedKeyCheckedBeforeItsMemberIsReadOrOmitted = key.isWellFormed()
    return wellFormedKeyCheckedBeforeItsMemberIsReadOrOmitted
      ? emitMember(value, key, memberPath, walk)
      : Result.fail(
          JsoncCanonicalizeError.make({
            code: "LoneSurrogate",
            path: memberPath,
            detail: "object member key contains an unpaired surrogate; RFC 8785 requires well-formed Unicode"
          })
        )
  }).pipe(Result.map((members) => `{${A.join(A.getSomes(members), ",")}}`))
})

const isFiniteNumber = S.is(S.Finite)

const emitNumber: {
  (path: string): (value: number) => Emit
  (value: number, path: string): Emit
} = dual(2, (value: number, path: string): Emit =>
  isFiniteNumber(value)
    ? Result.succeed(emitScalarTotalOnFiniteWellFormedInput(value))
    : fail("NonFiniteNumber", path, `${String(value)} has no canonical JSON representation`)
)

const emitString: {
  (path: string): (value: string) => Emit
  (value: string, path: string): Emit
} = dual(2, (value: string, path: string): Emit =>
  value.isWellFormed()
    ? Result.succeed(emitScalarTotalOnFiniteWellFormedInput(value))
    : fail("LoneSurrogate", path, "string contains an unpaired surrogate; RFC 8785 requires well-formed Unicode")
)

const emitPrimitive: {
  (path: string): (value: unknown) => Emit
  (value: unknown, path: string): Emit
} = dual(2, (value: unknown, path: string): Emit => {
  if (P.isNull(value) || P.isBoolean(value)) {
    return Result.succeed(emitScalarTotalOnFiniteWellFormedInput(value))
  }
  if (P.isNumber(value)) {
    return emitNumber(value, path)
  }
  if (P.isString(value)) {
    return emitString(value, path)
  }
  if (P.isBigInt(value)) {
    return fail("BigIntValue", path, "bigint values cannot be represented in JSON")
  }
  return fail("UnrepresentableValue", path, `${typeof value} values have no JSON representation`)
})

const emitContainer: {
  (path: string, walk: Walk): (value: Array<unknown> | { readonly [x: PropertyKey]: unknown }) => Emit
  (value: Array<unknown> | { readonly [x: PropertyKey]: unknown }, path: string, walk: Walk): Emit
} = dual(3, (value: Array<unknown> | { readonly [x: PropertyKey]: unknown }, path: string, walk: Walk): Emit => {
  if (walk.depth >= MAX_NESTING_DEPTH) {
    return fail(
      "NestingDepthExceeded",
      path,
      `nesting exceeds ${MAX_NESTING_DEPTH} levels (a cyclic value also fails here)`
    )
  }
  return A.isArray(value) ? emitArray(value, path, walk) : emitRecord(value, path, walk)
})

const emit: {
  (value: unknown, path: string, walk: Walk): Emit
  (path: string, walk: Walk): (value: unknown) => Emit
} = dual(3, (value: unknown, path: string, walk: Walk): Emit =>
  P.isObjectOrArray(value)
    ? Result.try({
        try: () => emitContainer(value, path, walk),
        catch: () =>
          JsoncCanonicalizeError.make({
            code: "UnrepresentableValue",
            path,
            detail: "inspecting this value's metadata threw; canonicalization requires inspectable JSON values"
          })
      }).pipe(Result.flatMap(identity))
    : emitPrimitive(value, path)
)

const encoder = new TextEncoder()

const SHA256_DIGEST_BYTES = 32

const isDataFirstSinceOnlyTheDigestFunctionCanSitSecond = (args: IArguments): boolean => P.isFunction(args[1])

const digestHexResult: {
  (text: string, digest: JsoncDigest): Result.Result<string, JsoncCanonicalizeError>
  (digest: JsoncDigest): (text: string) => Result.Result<string, JsoncCanonicalizeError>
} = dual(2, (text: string, digest: JsoncDigest): Result.Result<string, JsoncCanonicalizeError> =>
  Result.try({
    try: () => digest(encoder.encode(text)),
    catch: (thrown) =>
      JsoncCanonicalizeError.make({
        code: "InvalidDigest",
        path: "",
        detail: `the supplied digest threw: ${P.isError(thrown) ? thrown.message : String(thrown)}`
      })
  }).pipe(
    Result.flatMap((bytes) =>
      bytes.length === SHA256_DIGEST_BYTES
        ? Result.succeed(Hex.encode(bytes))
        : fail(
            "InvalidDigest",
            "",
            `the supplied digest returned ${bytes.length} bytes; SHA-256 produces ${SHA256_DIGEST_BYTES}`
          )
    )
  )
)

const digestHex = Effect.fnUntraced(function* (text: string): Effect.fn.Return<string, never, Digest.Digest> {
  const crypto = yield* Digest.Digest
  const digest = yield* crypto.digest(Digest.sha256, encoder.encode(text))
  return Hex.encode(digest)
})

const normalizeEol = Str.replace(/\r\n?/g, "\n")

const prepareText: {
  (text: string, options?: JsoncTextHashOptions): string
  (options?: JsoncTextHashOptions): (text: string) => string
} = dual(
  (args) => P.isString(args[0]),
  (text: string, options?: JsoncTextHashOptions): string =>
    O.exists(O.fromUndefinedOr(options), (given) => given.normalizeEol) ? normalizeEol(text) : text
)

/**
 * Static entry points for canonical JSON serialization (RFC 8785) and
 * SHA-256 content fingerprints. Not instantiable.
 *
 * **Details**
 *
 * Canonicalization is pure. The two hashing statics require core's
 * `Digest.Digest` service and own no backend; provide any `Crypto` layer at
 * the application edge. Their `Result` twins take the digest as a plain
 * function so a synchronous host hook can fingerprint at all.
 *
 * Every value entry point refuses a non-JSON value. The one opt-in relaxation
 * is {@link JsoncCanonicalizeOptions} `omitUndefinedMembers`, accepted by
 * `canonicalizeResult`, `canonicalize`, `hashResult` and `hash` alike.
 *
 * **Example** (Key order never matters)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"
 *
 * const a = JsoncFingerprint.canonicalizeResult({ b: 2, a: 1 })
 * const b = JsoncFingerprint.canonicalizeResult({ a: 1, b: 2 })
 *
 * Result.getOrThrow(a) === Result.getOrThrow(b) // => true
 * Result.getOrThrow(a) // => '{"a":1,"b":2}'
 * ```
 *
 * @category services
 */
export abstract class JsoncFingerprint {
  /**
   * Serialize a JSON value to its RFC 8785 canonical text, synchronously,
   * returning a `Result`.
   *
   * **Details**
   *
   * Compact output, object keys sorted by UTF-16 code units, ECMAScript
   * number serialization and `JSON.stringify` string escaping. Equal JSON
   * values canonicalize to equal strings. Unlike `Jsonc.stringify`, every
   * non-JSON value fails typed with the JSON-pointer path to fix: a
   * fingerprint of a silently altered document would be a lie.
   * {@link JsoncFingerprint.canonicalize} is defined in terms of this
   * function. With `omitUndefinedMembers` set, an object member read as
   * `undefined` is left out and nothing else changes.
   *
   * **Example** (Canonicalize nested values)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"
   *
   * Result.getOrThrow(JsoncFingerprint.canonicalizeResult({ b: { d: 2, c: [1] }, a: null }))
   * // => '{"a":null,"b":{"c":[1],"d":2}}'
   * ```
   *
   * **Example** (Leave out unset members, refuse everything else)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { JsoncCanonicalizeOptions, JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"
   *
   * const options = JsoncCanonicalizeOptions.make({ omitUndefinedMembers: true })
   *
   * Result.getOrThrow(JsoncFingerprint.canonicalizeResultWith({ a: 1, b: undefined }, options)) // => '{"a":1}'
   * Result.isFailure(JsoncFingerprint.canonicalizeResult({ a: 1, b: undefined })) // => true
   * Result.isFailure(JsoncFingerprint.canonicalizeResultWith({ a: Number.NaN }, options)) // => true
   * ```
   */
  static canonicalizeResult(value: unknown): Result.Result<string, JsoncCanonicalizeError> {
    return emit(value, Str.empty, startWalk(JsoncCanonicalizeOptions.make({})))
  }

  /**
   * {@link JsoncFingerprint.canonicalizeResult} with its options stated.
   *
   * **Details**
   *
   * The options say how an `undefined` member is read; the canonical text and
   * the failure channel are otherwise the same.
   */
  static readonly canonicalizeResultWith: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Omit undefined members, data-last)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as Result from "effect/Result"
     * import { JsoncCanonicalizeOptions, JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"
     *
     * const omitting = JsoncCanonicalizeOptions.make({ omitUndefinedMembers: true })
     * pipe({ b: undefined, a: 1 }, JsoncFingerprint.canonicalizeResultWith(omitting), Result.getOrThrow) // => '{"a":1}'
     * ```
     */
    (options: JsoncCanonicalizeOptions): (value: unknown) => Result.Result<string, JsoncCanonicalizeError>
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Omit undefined members)
     *
     * ```ts
     * import * as Result from "effect/Result"
     * import { JsoncCanonicalizeOptions, JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"
     *
     * const omitting = JsoncCanonicalizeOptions.make({ omitUndefinedMembers: true })
     * Result.getOrThrow(JsoncFingerprint.canonicalizeResultWith({ b: undefined, a: 1 }, omitting)) // => '{"a":1}'
     * ```
     */
    (value: unknown, options: JsoncCanonicalizeOptions): Result.Result<string, JsoncCanonicalizeError>
  } = dual(2, (value: unknown, options: JsoncCanonicalizeOptions): Result.Result<string, JsoncCanonicalizeError> =>
    emit(value, Str.empty, startWalk(options))
  )

  /**
   * Serialize a JSON value to its RFC 8785 canonical text.
   *
   * **Details**
   *
   * Fails with {@link JsoncCanonicalizeError} on any non-JSON value and on
   * nesting past the hardening cap. Defined in terms of
   * {@link JsoncFingerprint.canonicalizeResult}.
   *
   * **Example** (Canonicalize inside an Effect)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"
   *
   * Effect.runSync(JsoncFingerprint.canonicalize([1, "x", true])) // => '[1,"x",true]'
   * ```
   */
  static readonly canonicalize = Effect.fn("JsoncFingerprint.canonicalize")((value: unknown) =>
    Effect.fromResult(JsoncFingerprint.canonicalizeResult(value))
  )

  /**
   * {@link JsoncFingerprint.canonicalize} with its options stated.
   *
   * **Details**
   *
   * Defined in terms of {@link JsoncFingerprint.canonicalizeResultWith}.
   */
  static readonly canonicalizeWith: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Omit undefined members inside an Effect, data-last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import { JsoncCanonicalizeOptions, JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"
     *
     * const omitting = JsoncCanonicalizeOptions.make({ omitUndefinedMembers: true })
     * pipe({ a: undefined }, JsoncFingerprint.canonicalizeWith(omitting), Effect.runSync) // => "{}"
     * ```
     */
    (options: JsoncCanonicalizeOptions): (value: unknown) => Effect.Effect<string, JsoncCanonicalizeError>
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Omit undefined members inside an Effect)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { JsoncCanonicalizeOptions, JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"
     *
     * const omitting = JsoncCanonicalizeOptions.make({ omitUndefinedMembers: true })
     * Effect.runSync(JsoncFingerprint.canonicalizeWith({ a: undefined }, omitting)) // => "{}"
     * ```
     */
    (value: unknown, options: JsoncCanonicalizeOptions): Effect.Effect<string, JsoncCanonicalizeError>
  } = dual(2, (value: unknown, options: JsoncCanonicalizeOptions): Effect.Effect<string, JsoncCanonicalizeError> =>
    Effect.fromResult(JsoncFingerprint.canonicalizeResultWith(value, options)).pipe(
      Effect.withSpan("JsoncFingerprint.canonicalizeWith")
    )
  )

  /**
   * {@link JsoncFingerprint.canonicalizeResult} with its refusal carried as an
   * `S.SchemaError`, for digest helpers whose error channel is already the
   * schema error.
   *
   * **Details**
   *
   * The canonical text is the same string. A refusal becomes a `SchemaError`
   * over one `InvalidValue` issue whose message is the
   * {@link JsoncCanonicalizeError} message, so the code and the JSON pointer
   * survive in the rendered error.
   *
   * **Example** (Report a refusal on the schema channel)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"
   * import * as Str from "effect/String"
   *
   * Result.getOrThrow(JsoncFingerprint.canonicalizeSchemaResult({ b: 1, a: 2 })) // => '{"a":2,"b":1}'
   *
   * const refused = JsoncFingerprint.canonicalizeSchemaResult({ n: 1n })
   * Str.includes("BigIntValue")(refused.pipe(Result.flip, Result.getOrThrow).message) // => true
   * ```
   */
  static canonicalizeSchemaResult(value: unknown): Result.Result<string, S.SchemaError> {
    return Result.mapError(
      JsoncFingerprint.canonicalizeResult(value),
      (error) => new S.SchemaError(new SchemaIssue.InvalidValue({ message: error.message }))
    )
  }

  /**
   * Normalize line endings for hashing: `\r\n` and bare `\r` become `\n`.
   *
   * **Details**
   *
   * Exactly the normalization {@link JsoncFingerprint.hashText} applies when
   * its `normalizeEol` option is set, exposed so split or inspect flows can
   * share it. Pure and total.
   *
   * **Example** (Normalize mixed endings)
   *
   * ```ts
   * import { JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"
   *
   * JsoncFingerprint.normalizeEol("a\r\nb\rc\nd") // => "a\nb\nc\nd"
   * ```
   */
  static normalizeEol(text: string): string {
    return normalizeEol(text)
  }

  /**
   * The content fingerprint of a JSON value, computed synchronously through a
   * caller-supplied digest: the lowercase-hex SHA-256 of the UTF-8 bytes of
   * the value's RFC 8785 canonical serialization.
   *
   * **When to use**
   *
   * Use when there is no fiber to run {@link JsoncFingerprint.hash} in, such
   * as a bundler plugin's synchronous hook. The two agree byte for byte.
   *
   * **Example** (Fingerprint through WebCrypto-free SHA-256)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"
   *
   * const digest = (bytes: Uint8Array): Uint8Array => new Uint8Array(32).fill(bytes.length)
   *
   * Result.getOrThrow(JsoncFingerprint.hashResult({ a: 1 }, digest)).length // => 64
   * ```
   */
  static readonly hashResult: {
    /**
     * Data-first: the value, the digest, then the options.
     *
     * **Example** (Fingerprint a value)
     *
     * ```ts
     * import * as Result from "effect/Result"
     * import { JsoncCanonicalizeOptions, JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"
     *
     * const digest = (bytes: Uint8Array): Uint8Array => new Uint8Array(32).fill(bytes.length)
     *
     * Result.getOrThrow(JsoncFingerprint.hashResult({ a: 1 }, digest, JsoncCanonicalizeOptions.make({}))).length // => 64
     * ```
     */
    (
      value: unknown,
      digest: JsoncDigest,
      options?: JsoncCanonicalizeOptions
    ): Result.Result<string, JsoncCanonicalizeError>
    /**
     * Data-last: the digest and options first, for a pipe.
     *
     * **Example** (Fingerprint in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as Result from "effect/Result"
     * import { JsoncCanonicalizeOptions, JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"
     *
     * const digest = (bytes: Uint8Array): Uint8Array => new Uint8Array(32).fill(bytes.length)
     *
     * Result.getOrThrow(pipe([1, 2], JsoncFingerprint.hashResult(digest, JsoncCanonicalizeOptions.make({})))).length // => 64
     * ```
     */
    (
      digest: JsoncDigest,
      options?: JsoncCanonicalizeOptions
    ): (value: unknown) => Result.Result<string, JsoncCanonicalizeError>
  } = dual(
    isDataFirstSinceOnlyTheDigestFunctionCanSitSecond,
    (
      value: unknown,
      digest: JsoncDigest,
      options?: JsoncCanonicalizeOptions
    ): Result.Result<string, JsoncCanonicalizeError> =>
      Result.flatMap(
        O.fromUndefinedOr(options).pipe(
          O.match({
            onNone: () => JsoncFingerprint.canonicalizeResult(value),
            onSome: (stated) => JsoncFingerprint.canonicalizeResultWith(value, stated)
          })
        ),
        digestHexResult(digest)
      )
  )

  /**
   * The content fingerprint of a JSON value: the lowercase-hex SHA-256 of
   * the UTF-8 bytes of its RFC 8785 canonical serialization.
   *
   * **Details**
   *
   * Values that differ only in object key order fingerprint identically.
   * Requires core's `Digest.Digest` service. The output is exactly 64
   * lowercase hexadecimal characters with no algorithm prefix.
   *
   * **Example** (Fingerprint with a WebCrypto-backed service)
   *
   * ```ts
   * import * as Digest from "effect/crypto/Digest"
   * import * as Effect from "effect/Effect"
   * import { JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"
   *
   * const hex = await Effect.runPromise(JsoncFingerprint.hash({ b: 2, a: 1 }).pipe(Effect.provide(Digest.layerWebCrypto)))
   *
   * hex.length // => 64
   * ```
   */
  static readonly hash = Effect.fn("JsoncFingerprint.hash")(
    (value: unknown): Effect.Effect<string, JsoncCanonicalizeError, Digest.Digest> =>
      JsoncFingerprint.canonicalizeResult(value).pipe(Effect.fromResult, Effect.flatMap(digestHex))
  )

  /**
   * {@link JsoncFingerprint.hash} with its canonicalization options stated.
   *
   * **Details**
   *
   * The digest is SHA-256 of {@link JsoncFingerprint.canonicalizeResultWith},
   * hex-encoded, from the ambient `Digest` service.
   */
  static readonly hashWith: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Hash with undefined members omitted, data-last)
     *
     * ```ts
     * import * as Digest from "effect/crypto/Digest"
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import { JsoncCanonicalizeOptions, JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"
     *
     * const omitting = JsoncCanonicalizeOptions.make({ omitUndefinedMembers: true })
     * const hex = await pipe(
     *   { a: 1 },
     *   JsoncFingerprint.hashWith(omitting),
     *   Effect.provide(Digest.layerWebCrypto),
     *   Effect.runPromise
     * )
     * hex.length // => 64
     * ```
     */
    (
      options: JsoncCanonicalizeOptions
    ): (value: unknown) => Effect.Effect<string, JsoncCanonicalizeError, Digest.Digest>
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Hash with undefined members omitted)
     *
     * ```ts
     * import * as Digest from "effect/crypto/Digest"
     * import * as Effect from "effect/Effect"
     * import { JsoncCanonicalizeOptions, JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"
     *
     * const omitting = JsoncCanonicalizeOptions.make({ omitUndefinedMembers: true })
     * const hex = await Effect.runPromise(
     *   JsoncFingerprint.hashWith({ a: 1 }, omitting).pipe(Effect.provide(Digest.layerWebCrypto))
     * )
     * hex.length // => 64
     * ```
     */
    (value: unknown, options: JsoncCanonicalizeOptions): Effect.Effect<string, JsoncCanonicalizeError, Digest.Digest>
  } = dual(
    2,
    (value: unknown, options: JsoncCanonicalizeOptions): Effect.Effect<string, JsoncCanonicalizeError, Digest.Digest> =>
      JsoncFingerprint.canonicalizeResultWith(value, options).pipe(
        Effect.fromResult,
        Effect.flatMap(digestHex),
        Effect.withSpan("JsoncFingerprint.hashWith")
      )
  )

  /**
   * The content fingerprint of raw text, computed synchronously through a
   * caller-supplied digest, with the same opt-in line-ending normalization as
   * {@link JsoncFingerprint.hashText}.
   *
   * **Example** (Normalize before hashing)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { JsoncFingerprint, JsoncTextHashOptions } from "@beep/jsonc/JsoncFingerprint"
   *
   * const digest = (bytes: Uint8Array): Uint8Array => new Uint8Array(32).fill(bytes.length)
   * const options = JsoncTextHashOptions.make({ normalizeEol: true })
   *
   * const crlf = JsoncFingerprint.hashTextResult("a\r\nb", digest, options)
   * const lf = JsoncFingerprint.hashTextResult("a\nb", digest, options)
   *
   * Result.getOrThrow(crlf) === Result.getOrThrow(lf) // => true
   * ```
   */
  static readonly hashTextResult: {
    /**
     * Data-first: the text, the digest, then the options.
     *
     * **Example** (Fingerprint text)
     *
     * ```ts
     * import * as Result from "effect/Result"
     * import { JsoncFingerprint, JsoncTextHashOptions } from "@beep/jsonc/JsoncFingerprint"
     *
     * const digest = (bytes: Uint8Array): Uint8Array => new Uint8Array(32).fill(bytes.length)
     *
     * Result.getOrThrow(JsoncFingerprint.hashTextResult("a", digest, JsoncTextHashOptions.make({}))).length // => 64
     * ```
     */
    (text: string, digest: JsoncDigest, options?: JsoncTextHashOptions): Result.Result<string, JsoncCanonicalizeError>
    /**
     * Data-last: the digest and options first, for a pipe.
     *
     * **Example** (Fingerprint text in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as Result from "effect/Result"
     * import { JsoncFingerprint, JsoncTextHashOptions } from "@beep/jsonc/JsoncFingerprint"
     *
     * const digest = (bytes: Uint8Array): Uint8Array => new Uint8Array(32).fill(bytes.length)
     *
     * Result.getOrThrow(pipe("a", JsoncFingerprint.hashTextResult(digest, JsoncTextHashOptions.make({})))).length // => 64
     * ```
     */
    (
      digest: JsoncDigest,
      options?: JsoncTextHashOptions
    ): (text: string) => Result.Result<string, JsoncCanonicalizeError>
  } = dual(
    (args) => P.isString(args[0]),
    (
      text: string,
      digest: JsoncDigest,
      options?: JsoncTextHashOptions
    ): Result.Result<string, JsoncCanonicalizeError> => digestHexResult(prepareText(text, options), digest)
  )

  /**
   * The content fingerprint of raw text: the lowercase-hex SHA-256 of its
   * UTF-8 bytes, with opt-in line-ending normalization.
   *
   * **Details**
   *
   * Requires core's `Digest.Digest` service. The output is exactly 64
   * lowercase hexadecimal characters with no algorithm prefix.
   *
   * **Example** (Hash text with a WebCrypto-backed service)
   *
   * ```ts
   * import * as Digest from "effect/crypto/Digest"
   * import * as Effect from "effect/Effect"
   * import { JsoncFingerprint, JsoncTextHashOptions } from "@beep/jsonc/JsoncFingerprint"
   *
   * const program = JsoncFingerprint.hashText("line one\r\nline two", JsoncTextHashOptions.make({ normalizeEol: true }))
   * const hex = await Effect.runPromise(program.pipe(Effect.provide(Digest.layerWebCrypto)))
   *
   * hex.length // => 64
   * ```
   */
  static readonly hashText: {
    /**
     * Data-first: the text, then the options.
     *
     * **Example** (Hash text)
     *
     * ```ts
     * import * as Digest from "effect/crypto/Digest"
     * import * as Effect from "effect/Effect"
     * import { JsoncFingerprint, JsoncTextHashOptions } from "@beep/jsonc/JsoncFingerprint"
     *
     * const hex = await Effect.runPromise(
     *   JsoncFingerprint.hashText("a", JsoncTextHashOptions.make({})).pipe(Effect.provide(Digest.layerWebCrypto))
     * )
     * hex.length // => 64
     * ```
     */
    (text: string, options?: JsoncTextHashOptions): Effect.Effect<string, never, Digest.Digest>
    /**
     * Data-last: the options first, for a pipe.
     *
     * **Example** (Hash text in a pipe)
     *
     * ```ts
     * import * as Digest from "effect/crypto/Digest"
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import { JsoncFingerprint, JsoncTextHashOptions } from "@beep/jsonc/JsoncFingerprint"
     *
     * const hex = await Effect.runPromise(
     *   pipe("a", JsoncFingerprint.hashText(JsoncTextHashOptions.make({})), Effect.provide(Digest.layerWebCrypto))
     * )
     * hex.length // => 64
     * ```
     */
    (options?: JsoncTextHashOptions): (text: string) => Effect.Effect<string, never, Digest.Digest>
  } = dual(
    (args) => P.isString(args[0]),
    (text: string, options?: JsoncTextHashOptions): Effect.Effect<string, never, Digest.Digest> =>
      digestHex(prepareText(text, options)).pipe(Effect.withSpan("JsoncFingerprint.hashText"))
  )
}
