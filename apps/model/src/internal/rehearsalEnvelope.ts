/**
 * Authenticated transport for one Durable Object snapshot in a time-bounded rehearsal.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Base64Url from "effect/encoding/Base64Url"

import { $I } from "./identity.ts"

const RehearsalModel = S.Literals(["Catalog", "Usage"]).pipe(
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
const text = new TextDecoder("utf-8", { fatal: true })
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

const refuse = () => new Error("The rehearsal permit, run configuration or envelope was refused.")
const unsupported = () => new Error("The rehearsal snapshot contains a value the transport cannot preserve.")

const active = (run: Omit<RehearsalAuthorizationRun, "authorizationSecret">, scope: RehearsalScope): boolean =>
  P.isString(run?.runId) &&
  /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(run.runId) &&
  scope?.runId === run.runId &&
  Number.isSafeInteger(run.expiresAt) &&
  DateTime.toEpochMillis(DateTime.nowUnsafe()) < run.expiresAt &&
  isModel(scope.model) &&
  P.isString(scope.logicalName) &&
  scope.logicalName.length > 0 &&
  scope.logicalName.length <= 2048

const decodeBytes = (input: unknown): Result.Result<Uint8Array<ArrayBuffer>, Error> => {
  if (!P.isString(input)) return Result.fail(refuse())
  const decoded = Base64Url.decode(input)
  if (Result.isFailure(decoded) || Base64Url.encode(decoded.success) !== input) return Result.fail(refuse())
  return Result.succeed(new Uint8Array(decoded.success))
}

const keyBytes = (input: unknown): Promise<Uint8Array<ArrayBuffer>> => {
  const decoded = P.isString(input) && input.length === 43 ? decodeBytes(input) : Result.fail(refuse())
  return Result.isSuccess(decoded) ? Promise.resolve(decoded.success) : Promise.reject(refuse())
}

const importAuthorizationKey = (input: string, usage: "sign" | "verify") =>
  keyBytes(input).then((bytes) =>
    crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: "SHA-256" }, false, [usage])
  )

const encryptionKey = (run: RehearsalRun, usage: "encrypt" | "decrypt") => {
  if (
    run.secret === run.authorizationSecret ||
    !P.isString(run.authorizationSecret) ||
    run.authorizationSecret.length !== 43
  ) {
    return Promise.reject(refuse())
  }
  return keyBytes(run.secret).then((bytes) => crypto.subtle.importKey("raw", bytes, "AES-GCM", false, [usage]))
}

// The tuple order and purpose strings are part of the v1 protocol.
const scopeFields = (run: Omit<RehearsalAuthorizationRun, "authorizationSecret">, scope: RehearsalScope) =>
  [run.runId, run.expiresAt, scope.model, scope.logicalName] as const

const aad = (run: RehearsalRun, scope: RehearsalScope) =>
  utf8.encode(JSON.stringify(["inventory-rehearsal-envelope-v1", ...scopeFields(run, scope)]))

const authorizationMessage = async (
  run: RehearsalAuthorizationRun,
  scope: RehearsalScope,
  authorization: RehearsalAuthorization
) => {
  const { accountId, workerName, objectId } = authorization.binding
  if (
    !active(run, scope) ||
    !P.isString(accountId) ||
    !/^[a-f0-9]{32}$/.test(accountId) ||
    !P.isString(workerName) ||
    !/^[a-z0-9][a-z0-9_-]{0,127}$/.test(workerName) ||
    !P.isString(objectId) ||
    !/^[a-f0-9]{64}$/.test(objectId)
  ) {
    return Promise.reject(refuse())
  }
  const fields = [
    "inventory-rehearsal-permit-v1",
    ...scopeFields(run, scope),
    authorization.operation,
    accountId,
    workerName,
    objectId
  ]
  if (authorization.operation === "capture") return utf8.encode(JSON.stringify(fields))
  if (
    authorization.operation !== "restore" ||
    !P.isString(authorization.schemaSha256) ||
    !/^[a-f0-9]{64}$/.test(authorization.schemaSha256) ||
    !P.isString(authorization.envelope) ||
    authorization.envelope.length > maxEnvelopeLength
  ) {
    return Promise.reject(refuse())
  }
  const digest = await crypto.subtle.digest("SHA-256", utf8.encode(authorization.envelope))
  return utf8.encode(JSON.stringify([...fields, authorization.schemaSha256, Base64Url.encode(new Uint8Array(digest))]))
}

/** Mint an expiring permit for one operation on one physical and logical object.
 * @category converting
 */
export const signRehearsalRequest = async (
  run: RehearsalAuthorizationRun,
  scope: RehearsalScope,
  authorization: RehearsalAuthorization
): Promise<string> => {
  const message = await authorizationMessage(run, scope, authorization)
  const key = await importAuthorizationKey(run.authorizationSecret, "sign")
  const token = await crypto.subtle.sign("HMAC", key, message)
  return active(run, scope) ? Base64Url.encode(new Uint8Array(token)) : Promise.reject(refuse())
}

/** Check a role-local permit using the claimed operation and locally resolved object identity.
 * @category predicates
 */
export const verifyRehearsalRequest = async (
  run: RehearsalAuthorizationRun,
  scope: RehearsalScope,
  authorization: RehearsalAuthorization,
  token: string
): Promise<void> => {
  if (!P.isString(token) || token.length !== 43) return Promise.reject(refuse())
  const decoded = decodeBytes(token)
  if (Result.isFailure(decoded)) return Promise.reject(refuse())
  const message = await authorizationMessage(run, scope, authorization)
  const key = await importAuthorizationKey(run.authorizationSecret, "verify")
  const valid = await crypto.subtle.verify("HMAC", key, decoded.success, message)
  if (!valid || !active(run, scope)) return Promise.reject(refuse())
}

const encodeValue = (value: unknown, seen: WeakSet<object>, depth: number): Result.Result<S.Json, Error> => {
  if (depth > maxDepth) return Result.fail(unsupported())
  if (value === null || P.isString(value) || P.isBoolean(value)) return Result.succeed(value)
  if (P.isNumber(value)) {
    if (Object.is(value, -0)) return Result.succeed(["number", "-0"])
    return Result.succeed(Number.isFinite(value) ? value : ["number", value.toString()])
  }
  if (value === undefined) return Result.succeed(["undefined"])
  if (P.isBigInt(value)) return Result.succeed(["bigint", value.toString()])
  if (!P.isObjectOrArray(value) || seen.has(value)) return Result.fail(unsupported())
  seen.add(value)
  const prototype: unknown = Object.getPrototypeOf(value)
  if (value instanceof Date && prototype === Date.prototype && Reflect.ownKeys(value).length === 0) {
    const millis = value.getTime()
    return Number.isFinite(millis) ? Result.succeed(["date", millis]) : Result.fail(unsupported())
  }
  if (value instanceof ArrayBuffer && prototype === ArrayBuffer.prototype && Reflect.ownKeys(value).length === 0) {
    return value.byteLength <= rehearsalSnapshotByteLimit && !value.resizable && !value.detached
      ? Result.succeed(["buffer", Base64Url.encode(new Uint8Array(value))])
      : Result.fail(unsupported())
  }
  if (Array.isArray(value) && prototype === Array.prototype) {
    if (Reflect.ownKeys(value).length !== value.length + 1) return Result.fail(unsupported())
    const elements: Array<S.Json> = []
    for (let index = 0; index < value.length; index++) {
      const entry = Object.getOwnPropertyDescriptor(value, index)
      if (!entry?.enumerable || !("value" in entry)) return Result.fail(unsupported())
      const encoded = encodeValue(entry.value, seen, depth + 1)
      if (Result.isFailure(encoded)) return encoded
      elements.push(encoded.success)
    }
    return Result.succeed(["array", elements])
  }
  if (prototype !== Object.prototype) return Result.fail(unsupported())
  const entries: Array<S.Json> = []
  for (const key of Reflect.ownKeys(value)) {
    const entry = Object.getOwnPropertyDescriptor(value, key)
    if (!P.isString(key) || !entry?.enumerable || !("value" in entry)) return Result.fail(unsupported())
    const encoded = encodeValue(entry.value, seen, depth + 1)
    if (Result.isFailure(encoded)) return encoded
    entries.push([key, encoded.success])
  }
  return Result.succeed(["object", entries])
}

const specialNumbers = new Map([
  ["-0", -0],
  ["NaN", NaN],
  ["Infinity", Infinity],
  ["-Infinity", -Infinity]
])

const isJsonArray = (value: unknown): value is S.JsonArray => Array.isArray(value)

const decodeValue = (wire: S.Json, depth: number): Result.Result<unknown, Error> => {
  if (depth > maxDepth) return Result.fail(unsupported())
  if (wire === null || P.isString(wire) || P.isNumber(wire) || P.isBoolean(wire)) return Result.succeed(wire)
  if (!isJsonArray(wire)) return Result.fail(unsupported())
  const [tag, payload] = wire
  if (tag === "undefined" && wire.length === 1) return Result.succeed(undefined)
  if (wire.length !== 2) return Result.fail(unsupported())
  if (tag === "number" && P.isString(payload)) {
    const number = specialNumbers.get(payload)
    return number === undefined ? Result.fail(unsupported()) : Result.succeed(number)
  }
  if (tag === "bigint" && P.isString(payload) && /^(0|-?[1-9][0-9]*)$/.test(payload)) {
    return Result.succeed(BigInt(payload))
  }
  if (tag === "date" && P.isNumber(payload) && Number.isInteger(payload) && Math.abs(payload) <= 8.64e15) {
    return Result.succeed(new Date(payload))
  }
  if (tag === "buffer" && P.isString(payload)) return Result.map(decodeBytes(payload), (bytes) => bytes.buffer)
  if (tag === "array" && isJsonArray(payload)) {
    return Result.all(payload.map((entry) => decodeValue(entry, depth + 1)))
  }
  if (tag === "object" && isJsonArray(payload)) {
    const entries = new Map<string, unknown>()
    for (const entry of payload) {
      if (!isJsonArray(entry) || entry.length !== 2) return Result.fail(unsupported())
      const [key, value] = entry
      if (!P.isString(key) || value === undefined || entries.has(key)) return Result.fail(unsupported())
      const decoded = decodeValue(value, depth + 1)
      if (Result.isFailure(decoded)) return decoded
      entries.set(key, decoded.success)
    }
    return Result.succeed(Object.fromEntries(entries))
  }
  return Result.fail(unsupported())
}

/** Encode only snapshots whose values and property order can be recovered exactly.
 * @category converting
 */
export const encodeRehearsalSnapshot = (snapshot: unknown): Result.Result<string, Error> =>
  encodeValue(snapshot, new WeakSet(), 0).pipe(
    Result.flatMap((value) => Result.mapError(encodeJson(value), unsupported)),
    Result.flatMap((json) =>
      utf8.encode(json).byteLength <= rehearsalSnapshotByteLimit ? Result.succeed(json) : Result.fail(unsupported())
    )
  )

/** Seal the snapshot with the run, model and logical object name as authenticated data.
 * @category converting
 */
export const sealRehearsalSnapshot = async (
  run: RehearsalRun,
  scope: RehearsalScope,
  snapshot: unknown
): Promise<string> => {
  if (!active(run, scope)) return Promise.reject(refuse())
  const key = await encryptionKey(run, "encrypt")
  const encoded = encodeRehearsalSnapshot(snapshot)
  if (Result.isFailure(encoded)) return Promise.reject(encoded.failure)
  const iv = crypto.getRandomValues(new Uint8Array(nonceBytes))
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad(run, scope), tagLength: tagBytes * 8 },
    key,
    utf8.encode(encoded.success)
  )
  const envelope = new Uint8Array(nonceBytes + ciphertext.byteLength)
  envelope.set(iv)
  envelope.set(new Uint8Array(ciphertext), nonceBytes)
  return active(run, scope) ? Base64Url.encode(envelope) : Promise.reject(refuse())
}

/** Authenticate the full message before parsing any snapshot data.
 * @category converting
 */
export const openRehearsalSnapshot = async (
  run: RehearsalRun,
  scope: RehearsalScope,
  envelope: string
): Promise<unknown> => {
  if (!active(run, scope) || !P.isString(envelope) || envelope.length > maxEnvelopeLength) {
    return Promise.reject(refuse())
  }
  const decoded = decodeBytes(envelope)
  if (Result.isFailure(decoded) || decoded.success.byteLength <= nonceBytes + tagBytes) {
    return Promise.reject(refuse())
  }
  const key = await encryptionKey(run, "decrypt")
  const iv = decoded.success.subarray(0, nonceBytes)
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv, additionalData: aad(run, scope), tagLength: tagBytes * 8 },
    key,
    decoded.success.subarray(nonceBytes)
  )
  if (!active(run, scope)) return Promise.reject(refuse())
  const parsed = decodeJson(text.decode(plaintext))
  if (Result.isFailure(parsed)) return Promise.reject(unsupported())
  const snapshot = decodeValue(parsed.success, 0)
  return Result.isSuccess(snapshot) ? snapshot.success : Promise.reject(snapshot.failure)
}
