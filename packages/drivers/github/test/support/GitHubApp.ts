/**
 * What the GitHubApp suites share: credentials signed with a key made in memory, a scripted mint reply, the bodies a
 * scripted fetch was sent, and a suite over the app layer.
 *
 * @packageDocumentation
 */

import { generateKeyPairSync } from "node:crypto"

import { it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Base64 from "effect/encoding/Base64"

import type { AppCredentials, GitHubAppShape } from "@beep/github/GitHubApp"
import { GitHubApp } from "@beep/github/GitHubApp"
import { RetryPolicy } from "@beep/github/Resilience"
import { UnknownValue } from "@beep/schema/Wire"

import type { Reply, ScriptedFetch } from "./fixtures.ts"

const keyPair = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "der" },
  privateKeyEncoding: { type: "pkcs8", format: "der" }
})

// The banner is assembled rather than written out, so no literal key header sits in source for the secret scanners
// to stop on, and none of them has to be told to skip a line that holds key material.
const pemBanner = (edge: "BEGIN" | "END"): string => `-----${edge} PRIVATE KEY-----`

/**
 * App credentials signed with an RSA key made in memory for this run.
 *
 * @category constants
 */
export const CREDENTIALS: AppCredentials.Encoded = {
  appId: "Iv1.test",
  privateKey: Redacted.make(`${pemBanner("BEGIN")}\n${Base64.encode(keyPair.privateKey)}\n${pemBanner("END")}`)
}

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
    (call) => (P.isUndefined(call.body) ? Effect.succeed(undefined) : UnknownValue.FromJson.decodeEffect(call.body)),
    { concurrency: 1 }
  )

/**
 * One test over the app layer, its transport answering from `script` without retries.
 *
 * @category models
 */
export interface AppCase {
  readonly name: string
  readonly script: ScriptedFetch
  readonly use: (app: GitHubAppShape) => Effect.Effect<void, unknown, Scope.Scope>
}

/**
 * Register `test.use` as a test over `GitHubApp.layerWith` on the case's scripted fetch.
 *
 * @category constructors
 */
export const withApp = (test: AppCase): void => {
  it.layer(GitHubApp.layerWith({ fetch: test.script.fetch, retry: RetryPolicy.none }), { timeout: "30 seconds" })(
    (it) => {
      it.effect(test.name, () => Effect.flatMap(GitHubApp, test.use))
    }
  )
}
