/**
 * Authenticated transport for one Durable Object snapshot in a time-bounded rehearsal.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Base64Url from "effect/encoding/Base64Url"

import { $I } from "./identity.ts"

/** A native model namespace supported by the restore rehearsal.
 * @category models
 */
export const RehearsalModel = S.Literals(["Catalog", "Usage"]).pipe(
  $I.annotate("RehearsalModel", { description: "A native model namespace supported by the restore rehearsal." })
)

/** The run and logical identity authenticated by both the permit and the envelope.
 * @category models
 */
export interface RehearsalScope {
  readonly runId: string
  readonly model: typeof RehearsalModel.Type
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

const utf8 = new TextEncoder()
const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false })
const snapshotJson = S.fromJsonString(S.Json)
const encodeJson = S.encodeResult(snapshotJson)
const decodeJson = S.decodeResult(snapshotJson)
const isModel = S.is(RehearsalModel)

/** The largest encoded plaintext snapshot this transport accepts.
 * @category constants
 */
export const rehearsalSnapshotByteLimit = 8 * 1024 * 1024

const nonceBytes = 12
const tagBytes = 16
const maxEnvelopeLength = Math.ceil(((rehearsalSnapshotByteLimit + nonceBytes + tagBytes) * 4) / 3)
const maxDepth = 100

class EnvelopeRefused extends S.TaggedError<EnvelopeRefused, { readonly brand: unique symbol }>(
  $I.id("RehearsalEnvelopeRefused")
)(
  "RehearsalEnvelopeRefused",
  { message: S.String.annotateKey({ description: "A refusal that names no permit, key or snapshot data." }) },
  { description: "The rehearsal transport refused a permit, a run configuration, an envelope or a snapshot value." }
) {}

const refuse = () =>
  EnvelopeRefused.make({ message: "The rehearsal permit, run configuration or envelope was refused." })
const unsupported = () =>
  EnvelopeRefused.make({ message: "The rehearsal snapshot contains a value the transport cannot preserve." })

const matches = (value: unknown, pattern: RegExp): value is string => P.isString(value) && pattern.test(value)

const validLogicalScope = (scope: RehearsalScope): boolean =>
  isModel(scope.model) &&
  P.isString(scope.logicalName) &&
  scope.logicalName.length > 0 &&
  scope.logicalName.length <= 2048

const active = (run: Omit<RehearsalAuthorizationRun, "authorizationSecret">, scope: RehearsalScope): boolean =>
  matches(run?.runId, /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/) &&
  scope?.runId === run.runId &&
  Number.isSafeInteger(run.expiresAt) &&
  DateTime.toEpochMillis(DateTime.nowUnsafe()) < run.expiresAt &&
  validLogicalScope(scope)

const envelopeWithinLimit = (envelope: unknown): envelope is string =>
  P.isString(envelope) && envelope.length <= maxEnvelopeLength

const decodeBytes = (input: unknown): Result.Result<Uint8Array<ArrayBuffer>, EnvelopeRefused> => {
  if (!P.isString(input)) return Result.fail(refuse())
  const decoded = Base64Url.decode(input)
  if (Result.isFailure(decoded) || Base64Url.encode(decoded.success) !== input) return Result.fail(refuse())
  return Result.succeed(new Uint8Array(decoded.success))
}

const keyBytes = (input: unknown): Effect.Effect<Uint8Array<ArrayBuffer>, EnvelopeRefused> =>
  Effect.fromResult(P.isString(input) && input.length === 43 ? decodeBytes(input) : Result.fail(refuse()))

const importAuthorizationKey = (input: string, usage: "sign" | "verify"): Effect.Effect<CryptoKey, EnvelopeRefused> =>
  keyBytes(input).pipe(
    Effect.flatMap((bytes) =>
      Effect.promise(() => crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: "SHA-256" }, false, [usage]))
    )
  )

const encryptionKey = (run: RehearsalRun, usage: "encrypt" | "decrypt"): Effect.Effect<CryptoKey, EnvelopeRefused> => {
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
}

// The tuple order and purpose strings are part of the v1 protocol.
const scopeFields = (run: Omit<RehearsalAuthorizationRun, "authorizationSecret">, scope: RehearsalScope) =>
  [run.runId, run.expiresAt, scope.model, scope.logicalName] as const

const jsonBytes = (value: S.Json): Effect.Effect<Uint8Array<ArrayBuffer>, EnvelopeRefused> =>
  encodeJson(value).pipe(
    Result.mapError(refuse),
    Effect.fromResult,
    Effect.map((json) => Uint8Array.from(utf8.encode(json)))
  )

const aad = (run: RehearsalRun, scope: RehearsalScope) =>
  jsonBytes(["inventory-rehearsal-envelope-v1", ...scopeFields(run, scope)])

const validBinding = (binding: RehearsalBinding): boolean =>
  matches(binding?.accountId, /^[a-f0-9]{32}$/) &&
  matches(binding.workerName, /^[a-z0-9][a-z0-9_-]{0,127}$/) &&
  matches(binding.objectId, /^[a-f0-9]{64}$/)

const restoreAuthorizationFields = Effect.fnUntraced(function* (
  authorization: Extract<RehearsalAuthorization, { operation: "restore" }>
): Effect.fn.Return<ReadonlyArray<string>, EnvelopeRefused> {
  const { schemaSha256, envelope } = authorization
  if (!matches(schemaSha256, /^[a-f0-9]{64}$/) || !envelopeWithinLimit(envelope)) return yield* refuse()
  const digest = yield* Effect.promise(() => crypto.subtle.digest("SHA-256", utf8.encode(envelope)))
  return [schemaSha256, Base64Url.encode(new Uint8Array(digest))]
})

const authorizationMessage = Effect.fnUntraced(function* (
  run: RehearsalAuthorizationRun,
  scope: RehearsalScope,
  authorization: RehearsalAuthorization
): Effect.fn.Return<Uint8Array<ArrayBuffer>, EnvelopeRefused> {
  if (!active(run, scope) || !validBinding(authorization?.binding)) return yield* refuse()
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

/** Mint an expiring permit for one operation on one physical and logical object.
 * @category converting
 */
export const signRehearsalRequest: {
  (
    scope: RehearsalScope,
    authorization: RehearsalAuthorization
  ): (run: RehearsalAuthorizationRun) => Effect.Effect<string, EnvelopeRefused>
  (
    run: RehearsalAuthorizationRun,
    scope: RehearsalScope,
    authorization: RehearsalAuthorization
  ): Effect.Effect<string, EnvelopeRefused>
} = dual(
  3,
  Effect.fn("Rehearsal.signRequest")(function* (
    run: RehearsalAuthorizationRun,
    scope: RehearsalScope,
    authorization: RehearsalAuthorization
  ): Effect.fn.Return<string, EnvelopeRefused> {
    const message = yield* authorizationMessage(run, scope, authorization)
    const key = yield* importAuthorizationKey(run.authorizationSecret, "sign")
    const token = yield* Effect.promise(() => crypto.subtle.sign("HMAC", key, message))
    if (!active(run, scope)) return yield* refuse()
    return Base64Url.encode(new Uint8Array(token))
  })
)

/** Check a role-local permit using the claimed operation and locally resolved object identity.
 * @category predicates
 */
export const verifyRehearsalRequest: {
  (
    scope: RehearsalScope,
    authorization: RehearsalAuthorization,
    token: string
  ): (run: RehearsalAuthorizationRun) => Effect.Effect<void, EnvelopeRefused>
  (
    run: RehearsalAuthorizationRun,
    scope: RehearsalScope,
    authorization: RehearsalAuthorization,
    token: string
  ): Effect.Effect<void, EnvelopeRefused>
} = dual(
  4,
  Effect.fn("Rehearsal.verifyRequest")(function* (
    run: RehearsalAuthorizationRun,
    scope: RehearsalScope,
    authorization: RehearsalAuthorization,
    token: string
  ): Effect.fn.Return<void, EnvelopeRefused> {
    if (!P.isString(token) || token.length !== 43) return yield* refuse()
    const decoded = yield* Effect.fromResult(decodeBytes(token))
    const message = yield* authorizationMessage(run, scope, authorization)
    const key = yield* importAuthorizationKey(run.authorizationSecret, "verify")
    const valid = yield* Effect.promise(() => crypto.subtle.verify("HMAC", key, decoded, message))
    if (!valid || !active(run, scope)) return yield* refuse()
  })
)

const isJsonScalar = (value: unknown): value is null | string | boolean =>
  value === null || P.isString(value) || P.isBoolean(value)

const encodeNumber = (number: number): S.Json => {
  if (Object.is(number, -0)) return ["number", "-0"]
  return Number.isFinite(number) ? number : ["number", number.toString()]
}

const encodePrimitive = (value: unknown): Result.Result<S.Json, EnvelopeRefused> => {
  if (isJsonScalar(value)) return Result.succeed(value)
  if (P.isNumber(value)) return Result.succeed(encodeNumber(value))
  if (value === undefined) return Result.succeed(["undefined"])
  if (P.isBigInt(value)) return Result.succeed(["bigint", value.toString()])
  return Result.fail(unsupported())
}

const encodeDate = (value: Date): Result.Result<S.Json, EnvelopeRefused> => {
  if (Object.getPrototypeOf(value) !== Date.prototype || Reflect.ownKeys(value).length !== 0) {
    return Result.fail(unsupported())
  }
  const millis = value.getTime()
  return Number.isFinite(millis) ? Result.succeed(["date", millis]) : Result.fail(unsupported())
}

const encodeBuffer = (value: ArrayBuffer): Result.Result<S.Json, EnvelopeRefused> => {
  if (Object.getPrototypeOf(value) !== ArrayBuffer.prototype || Reflect.ownKeys(value).length !== 0) {
    return Result.fail(unsupported())
  }
  return value.byteLength <= rehearsalSnapshotByteLimit && !value.resizable && !value.detached
    ? Result.succeed(["buffer", Base64Url.encode(new Uint8Array(value))])
    : Result.fail(unsupported())
}

const encodeOwnValue = (container: object, key: PropertyKey, seen: WeakSet<object>, depth: number) => {
  const entry = Object.getOwnPropertyDescriptor(container, key)
  if (entry?.enumerable !== true || !("value" in entry)) return Result.fail(unsupported())
  return encodeValue(entry.value, seen, depth + 1)
}

const encodeArray = (
  value: ReadonlyArray<unknown>,
  seen: WeakSet<object>,
  depth: number
): Result.Result<S.Json, EnvelopeRefused> => {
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

const encodeRecord = (value: object, seen: WeakSet<object>, depth: number): Result.Result<S.Json, EnvelopeRefused> => {
  if (Object.getPrototypeOf(value) !== Object.prototype) return Result.fail(unsupported())
  const entries: Array<S.Json> = []
  for (const key of Reflect.ownKeys(value)) {
    if (!P.isString(key)) return Result.fail(unsupported())
    const encoded = encodeOwnValue(value, key, seen, depth)
    if (Result.isFailure(encoded)) return encoded
    entries.push([key, encoded.success])
  }
  return Result.succeed(["object", entries])
}

const encodeValue = (value: unknown, seen: WeakSet<object>, depth: number): Result.Result<S.Json, EnvelopeRefused> => {
  if (depth > maxDepth) return Result.fail(unsupported())
  if (!P.isObjectOrArray(value)) return encodePrimitive(value)
  if (seen.has(value)) return Result.fail(unsupported())
  seen.add(value)
  if (value instanceof Date) return encodeDate(value)
  if (value instanceof ArrayBuffer) return encodeBuffer(value)
  if (A.isArray(value)) return encodeArray(value, seen, depth)
  return encodeRecord(value, seen, depth)
}

const specialNumbers = new Map([
  ["-0", -0],
  ["NaN", NaN],
  ["Infinity", Infinity],
  ["-Infinity", -Infinity]
])

const isJsonArray = (value: unknown): value is S.JsonArray => A.isArray(value)

const decodeNumber = (payload: S.Json): Result.Result<number, EnvelopeRefused> => {
  if (!P.isString(payload)) return Result.fail(unsupported())
  const number = specialNumbers.get(payload)
  return number === undefined ? Result.fail(unsupported()) : Result.succeed(number)
}

const decodeBigInt = (payload: S.Json): Result.Result<bigint, EnvelopeRefused> =>
  matches(payload, /^(0|-?[1-9][0-9]*)$/) ? Result.succeed(BigInt(payload)) : Result.fail(unsupported())

const decodeDate = (payload: S.Json): Result.Result<Date, EnvelopeRefused> =>
  P.isNumber(payload) && Number.isInteger(payload) && Math.abs(payload) <= 8.64e15
    ? DateTime.makeUnsafe(payload).pipe(DateTime.toDateUtc, Result.succeed)
    : Result.fail(unsupported())

const decodeBuffer = (payload: S.Json): Result.Result<ArrayBuffer, EnvelopeRefused> =>
  P.isString(payload) ? Result.map(decodeBytes(payload), (bytes) => bytes.buffer) : Result.fail(unsupported())

const decodeArray = (payload: S.Json, depth: number): Result.Result<Array<unknown>, EnvelopeRefused> =>
  isJsonArray(payload)
    ? Result.all(A.map(payload, (entry) => decodeValue(entry, depth + 1)))
    : Result.fail(unsupported())

const decodeEntry = (entry: S.Json, depth: number) => {
  if (!isJsonArray(entry) || entry.length !== 2) return Result.fail(unsupported())
  const [key, value] = entry
  if (!P.isString(key) || value === undefined) return Result.fail(unsupported())
  return Result.map(decodeValue(value, depth + 1), (decoded) => [key, decoded] as const)
}

const decodeRecord = (payload: S.Json, depth: number): Result.Result<Record<string, unknown>, EnvelopeRefused> => {
  if (!isJsonArray(payload)) return Result.fail(unsupported())
  const entries = new Map<string, unknown>()
  for (const entry of payload) {
    const decoded = decodeEntry(entry, depth)
    if (Result.isFailure(decoded)) return Result.fail(decoded.failure)
    const [key, value] = decoded.success
    if (entries.has(key)) return Result.fail(unsupported())
    entries.set(key, value)
  }
  return Result.succeed(R.fromEntries(entries))
}

const snapshotDecoders = new Map<string, (payload: S.Json, depth: number) => Result.Result<unknown, EnvelopeRefused>>([
  ["number", decodeNumber],
  ["bigint", decodeBigInt],
  ["date", decodeDate],
  ["buffer", decodeBuffer],
  ["array", decodeArray],
  ["object", decodeRecord]
])

const decodeTagged = (wire: S.JsonArray, depth: number): Result.Result<unknown, EnvelopeRefused> => {
  const [tag, payload] = wire
  if (tag === "undefined" && wire.length === 1) return Result.succeed(undefined)
  if (!P.isString(tag) || wire.length !== 2 || payload === undefined) return Result.fail(unsupported())
  return O.match(O.fromUndefinedOr(snapshotDecoders.get(tag)), {
    onNone: () => Result.fail(unsupported()),
    onSome: (decode) => decode(payload, depth)
  })
}

const decodeValue = (wire: S.Json, depth: number): Result.Result<unknown, EnvelopeRefused> => {
  if (depth > maxDepth) return Result.fail(unsupported())
  if (isJsonScalar(wire) || P.isNumber(wire)) return Result.succeed(wire)
  return isJsonArray(wire) ? decodeTagged(wire, depth) : Result.fail(unsupported())
}

/** Encode only snapshots whose values and property order can be recovered exactly.
 * @category converting
 */
export const encodeRehearsalSnapshot = (snapshot: unknown): Result.Result<string, EnvelopeRefused> =>
  encodeValue(snapshot, new WeakSet(), 0).pipe(
    Result.flatMap((value) => Result.mapError(encodeJson(value), unsupported)),
    Result.flatMap((json) =>
      utf8.encode(json).byteLength <= rehearsalSnapshotByteLimit ? Result.succeed(json) : Result.fail(unsupported())
    )
  )

/** Seal the snapshot with the run, model and logical object name as authenticated data.
 * @category converting
 */
export const sealRehearsalSnapshot: {
  (scope: RehearsalScope, snapshot: unknown): (run: RehearsalRun) => Effect.Effect<string, EnvelopeRefused>
  (run: RehearsalRun, scope: RehearsalScope, snapshot: unknown): Effect.Effect<string, EnvelopeRefused>
} = dual(
  3,
  Effect.fn("Rehearsal.sealSnapshot")(function* (
    run: RehearsalRun,
    scope: RehearsalScope,
    snapshot: unknown
  ): Effect.fn.Return<string, EnvelopeRefused> {
    if (!active(run, scope)) return yield* refuse()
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
    if (!active(run, scope)) return yield* refuse()
    return Base64Url.encode(envelope)
  })
)

const decodeEnvelope = (envelope: string): Result.Result<Uint8Array<ArrayBuffer>, EnvelopeRefused> => {
  if (!envelopeWithinLimit(envelope)) return Result.fail(refuse())
  const decoded = decodeBytes(envelope)
  if (Result.isFailure(decoded) || decoded.success.byteLength <= nonceBytes + tagBytes) return Result.fail(refuse())
  return decoded
}

const decodeSnapshot = (plaintext: ArrayBuffer): Result.Result<unknown, EnvelopeRefused> =>
  decodeJson(text.decode(plaintext)).pipe(
    Result.mapError(unsupported),
    Result.flatMap((parsed) => decodeValue(parsed, 0))
  )

/** Authenticate the full message before parsing any snapshot data.
 * @category converting
 */
export const openRehearsalSnapshot: {
  (scope: RehearsalScope, envelope: string): (run: RehearsalRun) => Effect.Effect<unknown, EnvelopeRefused>
  (run: RehearsalRun, scope: RehearsalScope, envelope: string): Effect.Effect<unknown, EnvelopeRefused>
} = dual(
  3,
  Effect.fn("Rehearsal.openSnapshot")(function* (
    run: RehearsalRun,
    scope: RehearsalScope,
    envelope: string
  ): Effect.fn.Return<unknown, EnvelopeRefused> {
    if (!active(run, scope)) return yield* refuse()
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
    if (!active(run, scope)) return yield* refuse()
    return yield* Effect.fromResult(decodeSnapshot(plaintext))
  })
)
