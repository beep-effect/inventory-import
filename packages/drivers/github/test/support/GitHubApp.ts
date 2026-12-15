/**
 * What the GitHubApp suites share: credentials signed with a key made in memory, a scripted mint reply, the bodies a
 * scripted fetch was sent, and a suite over the app layer.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import type * as CryptoError from "effect/crypto/CryptoError"
import * as Digest from "effect/crypto/Digest"
import * as KeyFormat from "effect/crypto/KeyFormat"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Signature from "effect/crypto/Signature"
import * as Base64 from "effect/encoding/Base64"

import type {
  AppCredentials,
  GitHubAppError,
  GitHubAppOptions,
  GitHubAppShape,
  TokenRequest
} from "@beep/github/GitHubApp"
import { GitHubApp } from "@beep/github/GitHubApp"
import type { GitHubClient } from "@beep/github/GitHubClient"
import { RetryPolicy } from "@beep/github/Resilience"
import { UnknownValue } from "@beep/schema/Wire"

import type { Reply, ScriptedFetch } from "./fixtures.ts"

const cryptoLayer = Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto))

// GitHub signs app JWTs with RS256, so the key is a 2048-bit RSASSA-PKCS1-v1_5 key over SHA-256.
const appKeyAlgorithm = Signature.rsaPkcs1v15({ hash: Digest.sha256, modulusLength: 2048 })

// The banner is assembled rather than written out, so no literal key header sits in source for the secret scanners
// to stop on, and none of them has to be told to skip a line that holds key material.
const pemBanner = (edge: "BEGIN" | "END"): string => `-----${edge} PRIVATE KEY-----`

/**
 * App credentials signed with an RSA key made in memory, and the same credentials naming installation 42.
 *
 * @category models
 */
export interface AppKeys {
  readonly credentials: AppCredentials.Encoded
  readonly installation: TokenRequest.Encoded
}

/**
 * Make a fresh RSA key in memory and the app credentials it signs: `Iv1.test`, its key as a PKCS#8 PEM.
 *
 * @category constructors
 */
export const appKeys: Effect.Effect<AppKeys, CryptoError.CryptoError> = Effect.scoped(
  Effect.gen(function* () {
    const services = yield* Layer.build(cryptoLayer)
    const pair = yield* Context.get(services, Signature.Signature).generateKeyPair(appKeyAlgorithm)
    const der = yield* KeyFormat.encode(KeyFormat.pkcs8, pair.privateKey)
    const credentials: AppCredentials.Encoded = {
      appId: "Iv1.test",
      privateKey: Redacted.make(`${pemBanner("BEGIN")}\n${Base64.encode(der)}\n${pemBanner("END")}`)
    }
    return { credentials, installation: Struct.assign(credentials, { installationId: 42 }) }
  })
)

/**
 * The installation client layer for installation 42, on credentials made by {@link appKeys}.
 *
 * @category layers
 */
export const installationClientLayer = (
  options: GitHubAppOptions.Encoded
): Layer.Layer<GitHubClient, GitHubAppError | CryptoError.CryptoError> =>
  Layer.unwrap(appKeys.pipe(Effect.map((keys) => GitHubApp.clientLayer(keys.installation, options))))

/**
 * What a scripted mint reply carries, when it is not the default.
 *
 * @category models
 */
export interface MintedToken {
  readonly expiresAt?: string
  readonly token?: string
}

/**
 * A `201` mint reply: `ghs_installation` until 2099 unless `minted` says otherwise, granting `contents:write` and
 * `metadata:read`.
 *
 * @category constructors
 */
export const tokenReply = (minted?: MintedToken): Reply => {
  const given: MintedToken = P.isUndefined(minted) ? {} : minted
  return {
    status: 201,
    body: {
      token: P.isUndefined(given.token) ? "ghs_installation" : given.token,
      expires_at: P.isUndefined(given.expiresAt) ? "2099-01-01T00:00:00Z" : given.expiresAt,
      permissions: { contents: "write", metadata: "read" }
    }
  }
}

/**
 * The JSON body of every call `script` recorded, in order; a call that sent none reads `undefined`.
 *
 * @category getters
 */
export const sentBodies = (script: ScriptedFetch): Effect.Effect<ReadonlyArray<unknown>, S.SchemaError> =>
  Effect.forEach(
    script.calls,
    (call) => (P.isUndefined(call.body) ? Effect.undefined : UnknownValue.FromJson.decodeEffect(call.body)),
    { concurrency: 1 }
  )

/**
 * One test over the app layer, its transport answering from `script` without retries.
 *
 * @category models
 */
export interface AppCase<E> {
  readonly name: string
  readonly script: ScriptedFetch
  readonly use: (app: GitHubAppShape) => Effect.Effect<void, E, Scope.Scope>
}

/**
 * Register `test.use` as a test over `GitHubApp.layerWith` on the case's scripted fetch.
 *
 * @category constructors
 */
export const withApp = <E>(test: AppCase<E>): void => {
  it.layer(GitHubApp.layerWith({ fetch: test.script.fetch, retry: RetryPolicy.none }), { timeout: "30 seconds" })(
    (it) => {
      it.effect(test.name, () => Effect.flatMap(GitHubApp, test.use))
    }
  )
}
