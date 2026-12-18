/**
 * A software passkey for the ruling tests: a P-256 key that answers a registration with a "none" attestation and
 * signs an assertion over any challenge, built byte by byte as a platform authenticator would.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Base64Url from "effect/encoding/Base64Url"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { AuthCallFailed } from "./authOptions.ts"
import { rejectedAuthCall } from "./authOptions.ts"

/** The client data a browser signs over, as JSON text. */
export const ClientDataJson = S.fromJsonString(
  S.Struct({ type: S.String, challenge: S.String, origin: S.String, crossOrigin: S.Boolean })
).pipe(withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) })))

const signing = { name: "ECDSA", namedCurve: "P-256" } as const

/** The bytes of several parts, one after another. */
const joined = (parts: ReadonlyArray<Uint8Array>): Uint8Array => Uint8Array.from(A.flatMap(parts, A.fromIterable))

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text)

const sha256 = (bytes: Uint8Array): Effect.Effect<Uint8Array, AuthCallFailed> =>
  Effect.tryPromise({ try: () => crypto.subtle.digest("SHA-256", bytes), catch: rejectedAuthCall }).pipe(
    Effect.map((digest) => new Uint8Array(digest))
  )

/** A ruling digest as a WebAuthn challenge carries it: SHA-256 over the ruling's text, base64url. */
export const rulingChallenge = (ruling: string): Effect.Effect<string, AuthCallFailed> =>
  sha256(utf8(ruling)).pipe(Effect.map(Base64Url.encode))

/** A CBOR byte string of at most 255 bytes: major type 2 with a one-byte length. */
const cborBytes = (bytes: Uint8Array): Uint8Array => joined([Uint8Array.of(0x58, bytes.length), bytes])

/** A CBOR text string of at most 23 bytes: major type 3 with the length in the head. */
const cborText = (text: string): Uint8Array => joined([Uint8Array.of(0x60 + text.length), utf8(text)])

/** One DER INTEGER from an unsigned big-endian value: leading zeros dropped, a zero added when the top bit is set. */
const derInteger = (value: Uint8Array): Uint8Array => {
  const trimmed = A.dropWhile(A.fromIterable(value), (byte) => byte === 0)
  const body = A.match(trimmed, {
    onEmpty: () => [0],
    onNonEmpty: (bytes) => (A.headNonEmpty(bytes) >= 0x80 ? A.prepend(bytes, 0) : bytes)
  })
  return Uint8Array.of(0x02, body.length, ...body)
}

/** WebAuthn carries an ECDSA signature as DER; Web Crypto returns r and s side by side. */
const derSignature = (raw: Uint8Array): Uint8Array => {
  const body = joined([derInteger(raw.subarray(0, 32)), derInteger(raw.subarray(32, 64))])
  return joined([Uint8Array.of(0x30, body.length), body])
}

/** A browser's registration answer, as the passkey plugin's verify-registration route reads it. */
export interface RegistrationAnswer {
  readonly id: string
  readonly rawId: string
  readonly type: "public-key"
  readonly clientExtensionResults: Record<string, never>
  readonly response: {
    readonly clientDataJSON: string
    readonly attestationObject: string
    readonly transports: ReadonlyArray<string>
  }
}

/** A browser's assertion, as `verifyAuthenticationResponse` reads it. */
export interface AssertionAnswer {
  readonly id: string
  readonly rawId: string
  readonly type: "public-key"
  readonly clientExtensionResults: Record<string, never>
  readonly response: {
    readonly clientDataJSON: string
    readonly authenticatorData: string
    readonly signature: string
  }
}

/** One software passkey created by {@link makeSoftPasskey} for a single relying party and origin. */
export interface SoftPasskey {
  readonly credentialId: string
  readonly register: (challenge: string) => Effect.Effect<RegistrationAnswer, AuthCallFailed>
  readonly assert: (challenge: string) => Effect.Effect<AssertionAnswer, AuthCallFailed>
}

/** A fresh {@link SoftPasskey} whose credential ID is the sixteen bytes given, answering for `site`. */
export const makeSoftPasskey = Effect.fnUntraced(function* (input: {
  readonly site: URL
  readonly credential: Uint8Array
}): Effect.fn.Return<SoftPasskey, AuthCallFailed> {
  const keys = yield* Effect.tryPromise({
    try: () => crypto.subtle.generateKey(signing, true, ["sign", "verify"]),
    catch: rejectedAuthCall
  })
  const point = yield* Effect.tryPromise({
    try: () => crypto.subtle.exportKey("raw", keys.publicKey),
    catch: rejectedAuthCall
  }).pipe(Effect.map((raw) => new Uint8Array(raw)))
  const rpIdHash = yield* sha256(utf8(input.site.hostname))
  const credentialId = Base64Url.encode(input.credential)

  // COSE EC2 key {1: 2, 3: -7, -1: 1, -2: x, -3: y}: ES256 on P-256.
  const coseKey = joined([
    Uint8Array.of(0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 0x20),
    point.subarray(1, 33),
    Uint8Array.of(0x22, 0x58, 0x20),
    point.subarray(33, 65)
  ])

  const clientData = (part: {
    readonly type: string
    readonly challenge: string
  }): Effect.Effect<Uint8Array, AuthCallFailed> =>
    ClientDataJson.encodeEffect({ ...part, origin: input.site.origin, crossOrigin: false }).pipe(
      Effect.mapBoth({ onFailure: rejectedAuthCall, onSuccess: utf8 })
    )

  const register = Effect.fnUntraced(function* (
    challenge: string
  ): Effect.fn.Return<RegistrationAnswer, AuthCallFailed> {
    // Flags: user present, user verified, attested credential data; the counter starts at zero; AAGUID all zero.
    const authData = joined([
      rpIdHash,
      Uint8Array.of(0x45, 0, 0, 0, 0),
      new Uint8Array(16),
      Uint8Array.of(0, input.credential.length),
      input.credential,
      coseKey
    ])
    const attestation = joined([
      Uint8Array.of(0xa3),
      cborText("fmt"),
      cborText("none"),
      cborText("attStmt"),
      Uint8Array.of(0xa0),
      cborText("authData"),
      cborBytes(authData)
    ])
    const data = yield* clientData({ type: "webauthn.create", challenge })
    return {
      id: credentialId,
      rawId: credentialId,
      type: "public-key",
      clientExtensionResults: {},
      response: {
        clientDataJSON: Base64Url.encode(data),
        attestationObject: Base64Url.encode(attestation),
        transports: ["internal"]
      }
    }
  })

  const assert = Effect.fnUntraced(function* (challenge: string): Effect.fn.Return<AssertionAnswer, AuthCallFailed> {
    // Flags: user present and user verified; the counter moves to one.
    const authData = joined([rpIdHash, Uint8Array.of(0x05, 0, 0, 0, 1)])
    const data = yield* clientData({ type: "webauthn.get", challenge })
    const dataHash = yield* sha256(data)
    const signed = joined([authData, dataHash])
    const raw = yield* Effect.tryPromise({
      try: () => crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, keys.privateKey, signed),
      catch: rejectedAuthCall
    })
    return {
      id: credentialId,
      rawId: credentialId,
      type: "public-key",
      clientExtensionResults: {},
      response: {
        clientDataJSON: Base64Url.encode(data),
        authenticatorData: Base64Url.encode(authData),
        signature: Base64Url.encode(derSignature(new Uint8Array(raw)))
      }
    }
  })

  return { credentialId, register, assert }
})
