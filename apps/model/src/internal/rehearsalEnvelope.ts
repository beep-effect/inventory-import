/**
 * Authenticated transport for one Durable Object snapshot in a time-bounded rehearsal.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Base64Url from "effect/encoding/Base64Url"

import { withStatics } from "@beep/schema/SchemaUtils"
import { JsonValue } from "@beep/schema/Wire"
import * as Utf8 from "@beep/text/Utf8"

import { $I } from "./identity.ts"

/**
 * A native model namespace supported by the restore rehearsal.
 *
 * **Details**
 *
 * Its encoded side is the same word.
 *
 * @see {@link RehearsalModel.Encoded} for the input alternatives `"Catalog"` and `"Usage"`
 * @category models
 */
export const RehearsalModel = S.Literals(["Catalog", "Usage"]).pipe(
  $I.annotate("RehearsalModel", { description: "A native model namespace supported by the restore rehearsal." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

export type RehearsalModel = typeof RehearsalModel.Type

export declare namespace RehearsalModel {
  /**
   * The model namespace as it is sent: the same word.
   *
   * @see {@link RehearsalModel} for the schema that distinguishes the cases `"Catalog"` and `"Usage"`
   * @category models
   */
  export type Encoded = "Catalog" | "Usage"
}

/** The run and logical identity authenticated by both the permit and the envelope.
 * @category models
 */
export interface RehearsalScope {
  readonly runId: string
  readonly model: RehearsalModel
  readonly logicalName: string
}

/** The role-local signing configuration. The operator can sign without the encryption key.
 * @category models
 */
export interface RehearsalAuthorizationRun {
  readonly runId: string
  readonly expiresAt: number
  readonly authorizationSecret: string
}

/** The Worker configuration, including the encryption key shared with its peer.
 * @category models
 */
export interface RehearsalRun extends RehearsalAuthorizationRun {
  readonly secret: string
}

/** The physical namespace and object identity specific to the selected Worker.
 * @category models
 */
export interface RehearsalBinding {
  readonly accountId: string
  readonly workerName: string
  readonly objectId: string
}

/** A restore permit also binds the exact ciphertext and its approved schema fingerprint.
 * @category models
 */
export type RehearsalAuthorization =
  | { readonly operation: "capture"; readonly binding: RehearsalBinding }
  | {
      readonly operation: "restore"
      readonly binding: RehearsalBinding
      readonly schemaSha256: string
      readonly envelope: string
    }

/** The run's identity and expiry, without its key. */
type RunWindow = Omit<RehearsalAuthorizationRun, "authorizationSecret">

const utf8 = new TextEncoder()
const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false })
const isRunId = S.is(S.String.check(S.isPattern(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/)))
const isAccountId = S.is(S.String.check(S.isPattern(/^[a-f0-9]{32}$/)))
const isWorkerName = S.is(S.String.check(S.isPattern(/^[a-z0-9][a-z0-9_-]{0,127}$/)))
const isSha256Hex = S.is(S.String.check(S.isPattern(/^[a-f0-9]{64}$/)))
const isBigIntText = S.is(S.String.check(S.isPattern(/^(0|-?[1-9][0-9]*)$/)))

/** The largest encoded plaintext snapshot this transport accepts.
 * @category constants
 */
export const rehearsalSnapshotByteLimit = ByteSize.mebibytes(8)

const nonceBytes = 12
const tagBytes = 16
const snapshotLimitBytes = ByteSize.toNumberUnsafe(rehearsalSnapshotByteLimit)
const maxEnvelopeLength = Math.ceil(((snapshotLimitBytes + nonceBytes + tagBytes) * 4) / 3)
const maxDepth = 100

class RehearsalEnvelopeRefused extends S.TaggedError<RehearsalEnvelopeRefused, { readonly brand: unique symbol }>(
  $I.id("RehearsalEnvelopeRefused")
)(
  "RehearsalEnvelopeRefused",
  { message: S.String.annotateKey({ description: "A refusal that names no permit, key or snapshot data." }) },
  { description: "The rehearsal transport refused a permit, a run configuration, an envelope or a snapshot value." }
) {}

const refuse = () =>
  RehearsalEnvelopeRefused.make({ message: "The rehearsal permit, run configuration or envelope was refused." })
const unsupported = () =>
  RehearsalEnvelopeRefused.make({ message: "The rehearsal snapshot contains a value the transport cannot preserve." })

const validLogicalScope = (scope: RehearsalScope): boolean =>
  RehearsalModel.is(scope.model) &&
  P.isString(scope.logicalName) &&
  Str.isNonEmpty(scope.logicalName) &&
  scope.logicalName.length <= 2048

const active: {
  (scope: RehearsalScope): (run: RunWindow) => Effect.Effect<boolean>
  (run: RunWindow, scope: RehearsalScope): Effect.Effect<boolean>
} = dual(
  2,
  Effect.fnUntraced(function* (run: RunWindow, scope: RehearsalScope): Effect.fn.Return<boolean> {
    const now = yield* DateTime.now
    return (
      isRunId(run?.runId) &&
      scope?.runId === run.runId &&
      Number.isSafeInteger(run.expiresAt) &&
      DateTime.toEpochMillis(now) < run.expiresAt &&
      validLogicalScope(scope)
    )
  })
)

const envelopeWithinLimit = (envelope: unknown): envelope is string =>
  P.isString(envelope) && envelope.length <= maxEnvelopeLength

const decodeBytes = (input: unknown): Result.Result<Uint8Array<ArrayBuffer>, RehearsalEnvelopeRefused> => {
  if (!P.isString(input)) return Result.fail(refuse())
  const decoded = Base64Url.decode(input)
  if (Result.isFailure(decoded) || Base64Url.encode(decoded.success) !== input) return Result.fail(refuse())
  return Result.succeed(new Uint8Array(decoded.success))
}

const keyBytes = (input: unknown): Effect.Effect<Uint8Array<ArrayBuffer>, RehearsalEnvelopeRefused> =>
  Effect.fromResult(P.isString(input) && input.length === 43 ? decodeBytes(input) : Result.fail(refuse()))

const importAuthorizationKey: {
  (usage: "sign" | "verify"): (input: string) => Effect.Effect<CryptoKey, RehearsalEnvelopeRefused>
  (input: string, usage: "sign" | "verify"): Effect.Effect<CryptoKey, RehearsalEnvelopeRefused>
} = dual(2, (input: string, usage: "sign" | "verify"): Effect.Effect<CryptoKey, RehearsalEnvelopeRefused> =>
  keyBytes(input).pipe(
    Effect.flatMap((bytes) =>
      Effect.promise(() => crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: "SHA-256" }, false, [usage]))
    )
  )
)

const encryptionKey: {
  (usage: "encrypt" | "decrypt"): (run: RehearsalRun) => Effect.Effect<CryptoKey, RehearsalEnvelopeRefused>
  (run: RehearsalRun, usage: "encrypt" | "decrypt"): Effect.Effect<CryptoKey, RehearsalEnvelopeRefused>
} = dual(2, (run: RehearsalRun, usage: "encrypt" | "decrypt"): Effect.Effect<CryptoKey, RehearsalEnvelopeRefused> => {
  if (
    run.secret === run.authorizationSecret ||
    !P.isString(run.authorizationSecret) ||
    run.authorizationSecret.length !== 43
  ) {
    return Effect.fail(refuse())
  }
  return keyBytes(run.secret).pipe(
    Effect.flatMap((bytes) => Effect.promise(() => crypto.subtle.importKey("raw", bytes, "AES-GCM", false, [usage])))
  )
})

// The tuple order and purpose strings are part of the v1 protocol.
const scopeFields: {
  (scope: RehearsalScope): (run: RunWindow) => readonly [string, number, RehearsalModel, string]
  (run: RunWindow, scope: RehearsalScope): readonly [string, number, RehearsalModel, string]
} = dual(
  2,
  (run: RunWindow, scope: RehearsalScope): readonly [string, number, RehearsalModel, string] =>
    [run.runId, run.expiresAt, scope.model, scope.logicalName] as const
)

const jsonBytes = (value: S.Json): Effect.Effect<Uint8Array<ArrayBuffer>, RehearsalEnvelopeRefused> =>
  JsonValue.FromJson.encodeResult(value).pipe(
    Result.mapError(refuse),
    Effect.fromResult,
    Effect.map((json) => Uint8Array.from(utf8.encode(json)))
  )

const aad: {
  (scope: RehearsalScope): (run: RehearsalRun) => Effect.Effect<Uint8Array<ArrayBuffer>, RehearsalEnvelopeRefused>
  (run: RehearsalRun, scope: RehearsalScope): Effect.Effect<Uint8Array<ArrayBuffer>, RehearsalEnvelopeRefused>
} = dual(
  2,
  (run: RehearsalRun, scope: RehearsalScope): Effect.Effect<Uint8Array<ArrayBuffer>, RehearsalEnvelopeRefused> =>
    jsonBytes(["inventory-rehearsal-envelope-v1", ...scopeFields(run, scope)])
)

const validBinding = (binding: RehearsalBinding): boolean =>
  isAccountId(binding?.accountId) && isWorkerName(binding.workerName) && isSha256Hex(binding.objectId)

const restoreAuthorizationFields = Effect.fnUntraced(function* (
  authorization: Extract<RehearsalAuthorization, { readonly operation: "restore" }>
): Effect.fn.Return<ReadonlyArray<string>, RehearsalEnvelopeRefused> {
  const { schemaSha256, envelope } = authorization
  if (!isSha256Hex(schemaSha256) || !envelopeWithinLimit(envelope)) return yield* refuse()
  const digest = yield* Effect.promise(() => crypto.subtle.digest("SHA-256", utf8.encode(envelope)))
  return [schemaSha256, Base64Url.encode(new Uint8Array(digest))]
})

const authorizationMessage: {
  (
    scope: RehearsalScope,
    authorization: RehearsalAuthorization
  ): (run: RehearsalAuthorizationRun) => Effect.Effect<Uint8Array<ArrayBuffer>, RehearsalEnvelopeRefused>
  (
    run: RehearsalAuthorizationRun,
    scope: RehearsalScope,
    authorization: RehearsalAuthorization
  ): Effect.Effect<Uint8Array<ArrayBuffer>, RehearsalEnvelopeRefused>
} = dual(
  3,
  Effect.fnUntraced(function* (
    run: RehearsalAuthorizationRun,
    scope: RehearsalScope,
    authorization: RehearsalAuthorization
  ): Effect.fn.Return<Uint8Array<ArrayBuffer>, RehearsalEnvelopeRefused> {
    if (!(yield* active(run, scope)) || !validBinding(authorization?.binding)) return yield* refuse()
    const { accountId, workerName, objectId } = authorization.binding
    const fields = [
      "inventory-rehearsal-permit-v1",
      ...scopeFields(run, scope),
      authorization.operation,
      accountId,
      workerName,
      objectId
    ]
    if (authorization.operation === "capture") return yield* jsonBytes(fields)
    if (authorization.operation !== "restore") return yield* refuse()
    const restoreFields = yield* restoreAuthorizationFields(authorization)
    return yield* jsonBytes([...fields, ...restoreFields])
  })
)

/** Mint an expiring permit for one operation on one physical and logical object.
 * @category converting
 */
export const signRehearsalRequest: {
  /**
   * Data-last: the scope and the authorization first, then the run that signs.
   *
   * **Example** (Signing a capture permit with a run given later)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as Effect from "effect/Effect"
   *
   * import type { RehearsalAuthorization, RehearsalRun, RehearsalScope } from "./rehearsalEnvelope.ts"
   * import { signRehearsalRequest } from "./rehearsalEnvelope.ts"
   *
   * const now = DateTime.nowUnsafe()
   * const run: RehearsalRun = {
   *   runId: "example-run",
   *   expiresAt: DateTime.toEpochMillis(now) + 60_000,
   *   secret: "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE",
   *   authorizationSecret: "AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI"
   * }
   * const scope: RehearsalScope = { runId: "example-run", model: "Catalog", logicalName: "example-object" }
   * const capture: RehearsalAuthorization = {
   *   operation: "capture",
   *   binding: {
   *     accountId: "11111111111111111111111111111111",
   *     workerName: "example-source-worker",
   *     objectId: "2222222222222222222222222222222222222222222222222222222222222222"
   *   }
   * }
   * const signFor = signRehearsalRequest(scope, capture)
   * const signing = signFor(run)
   * const token = await Effect.runPromise(signing)
   * token.length
   * // => 43
   * ```
   */
  (
    scope: RehearsalScope,
    authorization: RehearsalAuthorization
  ): (run: RehearsalAuthorizationRun) => Effect.Effect<string, RehearsalEnvelopeRefused>
  /**
   * Data-first: the run, the scope and the authorization.
   *
   * **Example** (Signing a capture permit)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as Effect from "effect/Effect"
   *
   * import type { RehearsalAuthorization, RehearsalRun, RehearsalScope } from "./rehearsalEnvelope.ts"
   * import { signRehearsalRequest } from "./rehearsalEnvelope.ts"
   *
   * const now = DateTime.nowUnsafe()
   * const run: RehearsalRun = {
   *   runId: "example-run",
   *   expiresAt: DateTime.toEpochMillis(now) + 60_000,
   *   secret: "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE",
   *   authorizationSecret: "AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI"
   * }
   * const scope: RehearsalScope = { runId: "example-run", model: "Catalog", logicalName: "example-object" }
   * const capture: RehearsalAuthorization = {
   *   operation: "capture",
   *   binding: {
   *     accountId: "11111111111111111111111111111111",
   *     workerName: "example-source-worker",
   *     objectId: "2222222222222222222222222222222222222222222222222222222222222222"
   *   }
   * }
   * const signing = signRehearsalRequest(run, scope, capture)
   * const token = await Effect.runPromise(signing)
   * token.length
   * // => 43
   * ```
   */
  (
    run: RehearsalAuthorizationRun,
    scope: RehearsalScope,
    authorization: RehearsalAuthorization
  ): Effect.Effect<string, RehearsalEnvelopeRefused>
} = dual(
  3,
  Effect.fn("Rehearsal.signRequest")(function* (
    run: RehearsalAuthorizationRun,
    scope: RehearsalScope,
    authorization: RehearsalAuthorization
  ): Effect.fn.Return<string, RehearsalEnvelopeRefused> {
    const message = yield* authorizationMessage(run, scope, authorization)
    const key = yield* importAuthorizationKey(run.authorizationSecret, "sign")
    const token = yield* Effect.promise(() => crypto.subtle.sign("HMAC", key, message))
    if (!(yield* active(run, scope))) return yield* refuse()
    return Base64Url.encode(new Uint8Array(token))
  })
)

/** Check a role-local permit using the claimed operation and locally resolved object identity.
 * @category predicates
 */
export const verifyRehearsalRequest: {
  /**
   * Data-last: the scope, the authorization and the token first, then the run that checks.
   *
   * **Example** (Accepting a permit the run signed)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as Effect from "effect/Effect"
   * import * as Exit from "effect/Exit"
   *
   * import type { RehearsalAuthorization, RehearsalRun, RehearsalScope } from "./rehearsalEnvelope.ts"
   * import { signRehearsalRequest, verifyRehearsalRequest } from "./rehearsalEnvelope.ts"
   *
   * const now = DateTime.nowUnsafe()
   * const run: RehearsalRun = {
   *   runId: "example-run",
   *   expiresAt: DateTime.toEpochMillis(now) + 60_000,
   *   secret: "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE",
   *   authorizationSecret: "AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI"
   * }
   * const scope: RehearsalScope = { runId: "example-run", model: "Catalog", logicalName: "example-object" }
   * const capture: RehearsalAuthorization = {
   *   operation: "capture",
   *   binding: {
   *     accountId: "11111111111111111111111111111111",
   *     workerName: "example-source-worker",
   *     objectId: "2222222222222222222222222222222222222222222222222222222222222222"
   *   }
   * }
   * const signing = signRehearsalRequest(run, scope, capture)
   * const token = await Effect.runPromise(signing)
   * const verifyFor = verifyRehearsalRequest(scope, capture, token)
   * const verifying = verifyFor(run)
   * const checking = Effect.exit(verifying)
   * const verdict = await Effect.runPromise(checking)
   * Exit.isSuccess(verdict)
   * // => true
   * ```
   */
  (
    scope: RehearsalScope,
    authorization: RehearsalAuthorization,
    token: string
  ): (run: RehearsalAuthorizationRun) => Effect.Effect<void, RehearsalEnvelopeRefused>
  /**
   * Data-first: the run, the scope, the authorization and the token.
   *
   * **Example** (Refusing a token the run did not sign)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as Effect from "effect/Effect"
   * import * as Exit from "effect/Exit"
   *
   * import type { RehearsalAuthorization, RehearsalRun, RehearsalScope } from "./rehearsalEnvelope.ts"
   * import { verifyRehearsalRequest } from "./rehearsalEnvelope.ts"
   *
   * const now = DateTime.nowUnsafe()
   * const run: RehearsalRun = {
   *   runId: "example-run",
   *   expiresAt: DateTime.toEpochMillis(now) + 60_000,
   *   secret: "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE",
   *   authorizationSecret: "AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI"
   * }
   * const scope: RehearsalScope = { runId: "example-run", model: "Catalog", logicalName: "example-object" }
   * const capture: RehearsalAuthorization = {
   *   operation: "capture",
   *   binding: {
   *     accountId: "11111111111111111111111111111111",
   *     workerName: "example-source-worker",
   *     objectId: "2222222222222222222222222222222222222222222222222222222222222222"
   *   }
   * }
   * const unsigned = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
   * const verifying = verifyRehearsalRequest(run, scope, capture, unsigned)
   * const checking = Effect.exit(verifying)
   * const verdict = await Effect.runPromise(checking)
   * Exit.isFailure(verdict)
   * // => true
   * ```
   */
  (
    run: RehearsalAuthorizationRun,
    scope: RehearsalScope,
    authorization: RehearsalAuthorization,
    token: string
  ): Effect.Effect<void, RehearsalEnvelopeRefused>
} = dual(
  4,
  Effect.fn("Rehearsal.verifyRequest")(function* (
    run: RehearsalAuthorizationRun,
    scope: RehearsalScope,
    authorization: RehearsalAuthorization,
    token: string
  ): Effect.fn.Return<void, RehearsalEnvelopeRefused> {
    if (!P.isString(token) || token.length !== 43) return yield* refuse()
    const decoded = yield* Effect.fromResult(decodeBytes(token))
    const message = yield* authorizationMessage(run, scope, authorization)
    const key = yield* importAuthorizationKey(run.authorizationSecret, "verify")
    const valid = yield* Effect.promise(() => crypto.subtle.verify("HMAC", key, decoded, message))
    if (!valid || !(yield* active(run, scope))) return yield* refuse()
  })
)

const isJsonScalar = (value: unknown): value is null | string | boolean =>
  P.isNull(value) || P.isString(value) || P.isBoolean(value)

const encodeNumber = (number: number): S.Json => {
  if (Object.is(number, -0)) return ["number", "-0"]
  return Number.isFinite(number) ? number : ["number", number.toString()]
}

const encodePrimitive = (value: unknown): Result.Result<S.Json, RehearsalEnvelopeRefused> => {
  if (isJsonScalar(value)) return Result.succeed(value)
  if (P.isNumber(value)) return Result.succeed(encodeNumber(value))
  if (P.isUndefined(value)) return Result.succeed(["undefined"])
  if (P.isBigInt(value)) return Result.succeed(["bigint", value.toString()])
  return Result.fail(unsupported())
}

const encodeDate = (value: Date): Result.Result<S.Json, RehearsalEnvelopeRefused> => {
  if (Object.getPrototypeOf(value) !== Date.prototype || A.isReadonlyArrayNonEmpty(Reflect.ownKeys(value))) {
    return Result.fail(unsupported())
  }
  const millis = value.getTime()
  return Number.isFinite(millis) ? Result.succeed(["date", millis]) : Result.fail(unsupported())
}

const encodeBuffer = (value: ArrayBuffer): Result.Result<S.Json, RehearsalEnvelopeRefused> => {
  if (Object.getPrototypeOf(value) !== ArrayBuffer.prototype || A.isReadonlyArrayNonEmpty(Reflect.ownKeys(value))) {
    return Result.fail(unsupported())
  }
  return value.byteLength <= snapshotLimitBytes && !value.resizable && !value.detached
    ? Result.succeed(["buffer", Base64Url.encode(new Uint8Array(value))])
    : Result.fail(unsupported())
}

const encodeOwnValue: {
  (
    key: PropertyKey,
    seen: WeakSet<object>,
    depth: number
  ): (container: object) => Result.Result<S.Json, RehearsalEnvelopeRefused>
  (
    container: object,
    key: PropertyKey,
    seen: WeakSet<object>,
    depth: number
  ): Result.Result<S.Json, RehearsalEnvelopeRefused>
} = dual(
  4,
  (
    container: object,
    key: PropertyKey,
    seen: WeakSet<object>,
    depth: number
  ): Result.Result<S.Json, RehearsalEnvelopeRefused> => {
    const entry = Object.getOwnPropertyDescriptor(container, key)
    if (entry?.enumerable !== true || !("value" in entry)) return Result.fail(unsupported())
    return encodeValue(entry.value, seen, depth + 1)
  }
)

const encodeArray: {
  (
    seen: WeakSet<object>,
    depth: number
  ): (value: ReadonlyArray<unknown>) => Result.Result<S.Json, RehearsalEnvelopeRefused>
  (value: ReadonlyArray<unknown>, seen: WeakSet<object>, depth: number): Result.Result<S.Json, RehearsalEnvelopeRefused>
} = dual(
  3,
  (
    value: ReadonlyArray<unknown>,
    seen: WeakSet<object>,
    depth: number
  ): Result.Result<S.Json, RehearsalEnvelopeRefused> => {
    if (Object.getPrototypeOf(value) !== Array.prototype || Reflect.ownKeys(value).length !== value.length + 1) {
      return Result.fail(unsupported())
    }
    const elements: Array<S.Json> = []
    for (let index = 0; index < value.length; index++) {
      const encoded = encodeOwnValue(value, index, seen, depth)
      if (Result.isFailure(encoded)) return encoded
      elements.push(encoded.success)
    }
    return Result.succeed(["array", elements])
  }
)

const encodeRecord: {
  (seen: WeakSet<object>, depth: number): (value: object) => Result.Result<S.Json, RehearsalEnvelopeRefused>
  (value: object, seen: WeakSet<object>, depth: number): Result.Result<S.Json, RehearsalEnvelopeRefused>
} = dual(3, (value: object, seen: WeakSet<object>, depth: number): Result.Result<S.Json, RehearsalEnvelopeRefused> => {
  if (Object.getPrototypeOf(value) !== Object.prototype) return Result.fail(unsupported())
  const entries: Array<S.Json> = []
  for (const key of Reflect.ownKeys(value)) {
    if (!P.isString(key)) return Result.fail(unsupported())
    const encoded = encodeOwnValue(value, key, seen, depth)
    if (Result.isFailure(encoded)) return encoded
    entries.push([key, encoded.success])
  }
  return Result.succeed(["object", entries])
})

const encodeValue: {
  (seen: WeakSet<object>, depth: number): (value: unknown) => Result.Result<S.Json, RehearsalEnvelopeRefused>
  (value: unknown, seen: WeakSet<object>, depth: number): Result.Result<S.Json, RehearsalEnvelopeRefused>
} = dual(3, (value: unknown, seen: WeakSet<object>, depth: number): Result.Result<S.Json, RehearsalEnvelopeRefused> => {
  if (depth > maxDepth) return Result.fail(unsupported())
  if (!P.isObjectOrArray(value)) return encodePrimitive(value)
  if (seen.has(value)) return Result.fail(unsupported())
  seen.add(value)
  if (value instanceof Date) return encodeDate(value)
  if (value instanceof ArrayBuffer) return encodeBuffer(value)
  if (A.isArray(value)) return encodeArray(value, seen, depth)
  return encodeRecord(value, seen, depth)
})

const specialNumbers: R.ReadonlyRecord<string, number> = {
  "-0": -0,
  NaN: NaN,
  Infinity: Infinity,
  "-Infinity": -Infinity
}

const isJsonArray = (value: unknown): value is S.JsonArray => A.isArray(value)

const decodeNumber = (payload: S.Json): Result.Result<number, RehearsalEnvelopeRefused> => {
  if (!P.isString(payload)) return Result.fail(unsupported())
  return O.match(R.get(specialNumbers, payload), {
    onNone: () => Result.fail(unsupported()),
    onSome: Result.succeed
  })
}

const decodeBigInt = (payload: S.Json): Result.Result<bigint, RehearsalEnvelopeRefused> =>
  isBigIntText(payload) ? Result.succeed(BigInt(payload)) : Result.fail(unsupported())

const decodeDate = (payload: S.Json): Result.Result<Date, RehearsalEnvelopeRefused> =>
  P.isNumber(payload) && Number.isInteger(payload) && Math.abs(payload) <= 8.64e15
    ? DateTime.makeUnsafe(payload).pipe(DateTime.toDateUtc, Result.succeed)
    : Result.fail(unsupported())

const decodeBuffer = (payload: S.Json): Result.Result<ArrayBuffer, RehearsalEnvelopeRefused> =>
  P.isString(payload) ? Result.map(decodeBytes(payload), (bytes) => bytes.buffer) : Result.fail(unsupported())

const decodeArray: {
  (depth: number): (payload: S.Json) => Result.Result<Array<unknown>, RehearsalEnvelopeRefused>
  (payload: S.Json, depth: number): Result.Result<Array<unknown>, RehearsalEnvelopeRefused>
} = dual(2, (payload: S.Json, depth: number): Result.Result<Array<unknown>, RehearsalEnvelopeRefused> =>
  isJsonArray(payload)
    ? Result.all(A.map(payload, (entry) => decodeValue(entry, depth + 1)))
    : Result.fail(unsupported())
)

const decodeEntry: {
  (depth: number): (entry: S.Json) => Result.Result<readonly [string, unknown], RehearsalEnvelopeRefused>
  (entry: S.Json, depth: number): Result.Result<readonly [string, unknown], RehearsalEnvelopeRefused>
} = dual(2, (entry: S.Json, depth: number): Result.Result<readonly [string, unknown], RehearsalEnvelopeRefused> => {
  if (!isJsonArray(entry) || entry.length !== 2) return Result.fail(unsupported())
  const [key, value] = entry
  if (!P.isString(key) || P.isUndefined(value)) return Result.fail(unsupported())
  return Result.map(decodeValue(value, depth + 1), (decoded) => [key, decoded] as const)
})

const decodeRecord: {
  (depth: number): (payload: S.Json) => Result.Result<Record<string, unknown>, RehearsalEnvelopeRefused>
  (payload: S.Json, depth: number): Result.Result<Record<string, unknown>, RehearsalEnvelopeRefused>
} = dual(2, (payload: S.Json, depth: number): Result.Result<Record<string, unknown>, RehearsalEnvelopeRefused> => {
  if (!isJsonArray(payload)) return Result.fail(unsupported())
  const keys = MutableHashSet.empty<string>()
  const entries: Array<readonly [string, unknown]> = []
  for (const entry of payload) {
    const decoded = decodeEntry(entry, depth)
    if (Result.isFailure(decoded)) return Result.fail(decoded.failure)
    const [key] = decoded.success
    if (MutableHashSet.has(keys, key)) return Result.fail(unsupported())
    MutableHashSet.add(keys, key)
    entries.push(decoded.success)
  }
  return Result.succeed(R.fromEntries(entries))
})

const snapshotDecoders: R.ReadonlyRecord<
  string,
  (payload: S.Json, depth: number) => Result.Result<unknown, RehearsalEnvelopeRefused>
> = {
  number: decodeNumber,
  bigint: decodeBigInt,
  date: decodeDate,
  buffer: decodeBuffer,
  array: decodeArray,
  object: decodeRecord
}

const decodeTagged: {
  (depth: number): (wire: S.JsonArray) => Result.Result<unknown, RehearsalEnvelopeRefused>
  (wire: S.JsonArray, depth: number): Result.Result<unknown, RehearsalEnvelopeRefused>
} = dual(2, (wire: S.JsonArray, depth: number): Result.Result<unknown, RehearsalEnvelopeRefused> => {
  const [tag, payload] = wire
  if (tag === "undefined" && wire.length === 1) return Result.succeed(undefined)
  if (!P.isString(tag) || wire.length !== 2 || P.isUndefined(payload)) return Result.fail(unsupported())
  return O.match(R.get(snapshotDecoders, tag), {
    onNone: () => Result.fail(unsupported()),
    onSome: (decode) => decode(payload, depth)
  })
})

const decodeValue: {
  (depth: number): (wire: S.Json) => Result.Result<unknown, RehearsalEnvelopeRefused>
  (wire: S.Json, depth: number): Result.Result<unknown, RehearsalEnvelopeRefused>
} = dual(2, (wire: S.Json, depth: number): Result.Result<unknown, RehearsalEnvelopeRefused> => {
  if (depth > maxDepth) return Result.fail(unsupported())
  if (isJsonScalar(wire) || P.isNumber(wire)) return Result.succeed(wire)
  return isJsonArray(wire) ? decodeTagged(wire, depth) : Result.fail(unsupported())
})

/** Encode only snapshots whose values and property order can be recovered exactly.
 * @category converting
 */
export const encodeRehearsalSnapshot = (snapshot: unknown): Result.Result<string, RehearsalEnvelopeRefused> =>
  encodeValue(snapshot, new WeakSet(), 0).pipe(
    Result.flatMap((value) => Result.mapError(JsonValue.FromJson.encodeResult(value), unsupported)),
    Result.flatMap((json) =>
      ByteSize.isLessThanOrEqualTo(Utf8.size(json), rehearsalSnapshotByteLimit)
        ? Result.succeed(json)
        : Result.fail(unsupported())
    )
  )

/** Seal the snapshot with the run, model and logical object name as authenticated data.
 * @category converting
 */
export const sealRehearsalSnapshot: {
  /**
   * Data-last: the scope and the snapshot first, then the run that seals.
   *
   * **Example** (Sealing a snapshot with a run given later)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as Effect from "effect/Effect"
   * import * as Str from "effect/String"
   *
   * import type { RehearsalRun, RehearsalScope } from "./rehearsalEnvelope.ts"
   * import { sealRehearsalSnapshot } from "./rehearsalEnvelope.ts"
   *
   * const now = DateTime.nowUnsafe()
   * const run: RehearsalRun = {
   *   runId: "example-run",
   *   expiresAt: DateTime.toEpochMillis(now) + 60_000,
   *   secret: "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE",
   *   authorizationSecret: "AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI"
   * }
   * const scope: RehearsalScope = { runId: "example-run", model: "Catalog", logicalName: "example-object" }
   * const sealFor = sealRehearsalSnapshot(scope, { kv: [["greeting", "hello"]] })
   * const sealing = sealFor(run)
   * const envelope = await Effect.runPromise(sealing)
   * Str.includes("hello")(envelope)
   * // => false
   * ```
   */
  (scope: RehearsalScope, snapshot: unknown): (run: RehearsalRun) => Effect.Effect<string, RehearsalEnvelopeRefused>
  /**
   * Data-first: the run, the scope and the snapshot.
   *
   * **Example** (Sealing a snapshot and opening it again)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as Effect from "effect/Effect"
   *
   * import type { RehearsalRun, RehearsalScope } from "./rehearsalEnvelope.ts"
   * import { openRehearsalSnapshot, sealRehearsalSnapshot } from "./rehearsalEnvelope.ts"
   *
   * const now = DateTime.nowUnsafe()
   * const run: RehearsalRun = {
   *   runId: "example-run",
   *   expiresAt: DateTime.toEpochMillis(now) + 60_000,
   *   secret: "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE",
   *   authorizationSecret: "AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI"
   * }
   * const scope: RehearsalScope = { runId: "example-run", model: "Catalog", logicalName: "example-object" }
   * const sealing = sealRehearsalSnapshot(run, scope, { kv: [["greeting", "hello"]] })
   * const envelope = await Effect.runPromise(sealing)
   * const opening = openRehearsalSnapshot(run, scope, envelope)
   * const reopened = await Effect.runPromise(opening)
   * reopened
   * // => { kv: [["greeting", "hello"]] }
   * ```
   */
  (run: RehearsalRun, scope: RehearsalScope, snapshot: unknown): Effect.Effect<string, RehearsalEnvelopeRefused>
} = dual(
  3,
  Effect.fn("Rehearsal.sealSnapshot")(function* (
    run: RehearsalRun,
    scope: RehearsalScope,
    snapshot: unknown
  ): Effect.fn.Return<string, RehearsalEnvelopeRefused> {
    if (!(yield* active(run, scope))) return yield* refuse()
    const key = yield* encryptionKey(run, "encrypt")
    const encoded = yield* Effect.fromResult(encodeRehearsalSnapshot(snapshot))
    const iv = crypto.getRandomValues(new Uint8Array(nonceBytes))
    const additionalData = yield* aad(run, scope)
    const ciphertext = yield* Effect.promise(() =>
      crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData, tagLength: tagBytes * 8 }, key, utf8.encode(encoded))
    )
    const envelope = new Uint8Array(nonceBytes + ciphertext.byteLength)
    envelope.set(iv)
    envelope.set(new Uint8Array(ciphertext), nonceBytes)
    if (!(yield* active(run, scope))) return yield* refuse()
    return Base64Url.encode(envelope)
  })
)

const decodeEnvelope = (envelope: string): Result.Result<Uint8Array<ArrayBuffer>, RehearsalEnvelopeRefused> => {
  if (!envelopeWithinLimit(envelope)) return Result.fail(refuse())
  const decoded = decodeBytes(envelope)
  if (Result.isFailure(decoded) || decoded.success.byteLength <= nonceBytes + tagBytes) return Result.fail(refuse())
  return decoded
}

const decodeSnapshot = (plaintext: ArrayBuffer): Result.Result<unknown, RehearsalEnvelopeRefused> =>
  JsonValue.FromJson.decodeResult(text.decode(plaintext)).pipe(
    Result.mapError(unsupported),
    Result.flatMap((parsed) => decodeValue(parsed, 0))
  )

/** Authenticate the full message before parsing any snapshot data.
 * @category converting
 */
export const openRehearsalSnapshot: {
  /**
   * Data-last: the scope and the envelope first, then the run that opens.
   *
   * **Example** (Opening an envelope with a run given later)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as Effect from "effect/Effect"
   *
   * import type { RehearsalRun, RehearsalScope } from "./rehearsalEnvelope.ts"
   * import { openRehearsalSnapshot, sealRehearsalSnapshot } from "./rehearsalEnvelope.ts"
   *
   * const now = DateTime.nowUnsafe()
   * const run: RehearsalRun = {
   *   runId: "example-run",
   *   expiresAt: DateTime.toEpochMillis(now) + 60_000,
   *   secret: "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE",
   *   authorizationSecret: "AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI"
   * }
   * const scope: RehearsalScope = { runId: "example-run", model: "Catalog", logicalName: "example-object" }
   * const sealing = sealRehearsalSnapshot(run, scope, { rows: [1, 2, 3] })
   * const envelope = await Effect.runPromise(sealing)
   * const openFor = openRehearsalSnapshot(scope, envelope)
   * const opening = openFor(run)
   * const reopened = await Effect.runPromise(opening)
   * reopened
   * // => { rows: [1, 2, 3] }
   * ```
   */
  (scope: RehearsalScope, envelope: string): (run: RehearsalRun) => Effect.Effect<unknown, RehearsalEnvelopeRefused>
  /**
   * Data-first: the run, the scope and the envelope.
   *
   * **Example** (Refusing an envelope sealed for another object)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import * as Effect from "effect/Effect"
   * import * as Exit from "effect/Exit"
   *
   * import type { RehearsalRun, RehearsalScope } from "./rehearsalEnvelope.ts"
   * import { openRehearsalSnapshot, sealRehearsalSnapshot } from "./rehearsalEnvelope.ts"
   *
   * const now = DateTime.nowUnsafe()
   * const run: RehearsalRun = {
   *   runId: "example-run",
   *   expiresAt: DateTime.toEpochMillis(now) + 60_000,
   *   secret: "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE",
   *   authorizationSecret: "AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI"
   * }
   * const scope: RehearsalScope = { runId: "example-run", model: "Catalog", logicalName: "example-object" }
   * const sealing = sealRehearsalSnapshot(run, scope, { rows: [1, 2, 3] })
   * const envelope = await Effect.runPromise(sealing)
   * const otherScope: RehearsalScope = { ...scope, logicalName: "another-object" }
   * const opening = openRehearsalSnapshot(run, otherScope, envelope)
   * const checking = Effect.exit(opening)
   * const verdict = await Effect.runPromise(checking)
   * Exit.isFailure(verdict)
   * // => true
   * ```
   */
  (run: RehearsalRun, scope: RehearsalScope, envelope: string): Effect.Effect<unknown, RehearsalEnvelopeRefused>
} = dual(
  3,
  Effect.fn("Rehearsal.openSnapshot")(function* (
    run: RehearsalRun,
    scope: RehearsalScope,
    envelope: string
  ): Effect.fn.Return<unknown, RehearsalEnvelopeRefused> {
    if (!(yield* active(run, scope))) return yield* refuse()
    const decoded = yield* Effect.fromResult(decodeEnvelope(envelope))
    const key = yield* encryptionKey(run, "decrypt")
    const iv = decoded.subarray(0, nonceBytes)
    const additionalData = yield* aad(run, scope)
    const plaintext = yield* Effect.promise(() =>
      crypto.subtle.decrypt(
        { name: "AES-GCM", iv, additionalData, tagLength: tagBytes * 8 },
        key,
        decoded.subarray(nonceBytes)
      )
    )
    if (!(yield* active(run, scope))) return yield* refuse()
    return yield* Effect.fromResult(decodeSnapshot(plaintext))
  })
)
