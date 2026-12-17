/**
 * Exercise the WebAuthn options the Inventory authentication handler sends to the browser.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Base64Url from "effect/encoding/Base64Url"

import { base64 } from "@better-auth/utils/base64"
import { verifyAuthenticationResponse } from "@simplewebauthn/server"
import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { hashPassword } from "better-auth/crypto"

import { withStatics } from "@beep/schema/SchemaUtils"

import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authOptions } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"

import { $I } from "../src/internal/identity.ts"
import type { AuthCallFailed } from "./support/authOptions.ts"
import { choices, readJson, rejectedAuthCall, secret } from "./support/authOptions.ts"
import type { AssertionAnswer, SoftPasskey } from "./support/softAuthenticator.ts"
import { makeSoftPasskey } from "./support/softAuthenticator.ts"

const origin = new URL("https://inventory-trial.example.test")
const previewOrigin = "https://inventory-website-pr-999.example.test"
const optionsPath = "/api/auth/passkey/generate-authenticate-options"
const at = (millis: number) => DateTime.makeUnsafe(millis).pipe(DateTime.toDateUtc)
const reviewer = { id: "user_reviewer", email: "reviewer@example.test", password: "reviewer-long-password" }

type Store = Parameters<typeof memoryAdapter>[0]

const makeStore = Effect.fnUntraced(function* (): Effect.fn.Return<Store, AuthCallFailed> {
  const hash = yield* Effect.tryPromise({ try: () => hashPassword(reviewer.password), catch: rejectedAuthCall })
  return {
    user: [
      {
        id: reviewer.id,
        name: "Reviewer",
        email: reviewer.email,
        emailVerified: true,
        createdAt: at(0),
        updatedAt: at(0)
      }
    ],
    account: [
      {
        id: "acct_reviewer",
        userId: reviewer.id,
        accountId: reviewer.id,
        providerId: "credential",
        password: hash,
        createdAt: at(0),
        updatedAt: at(0)
      }
    ],
    session: [],
    verification: [],
    passkey: [],
    member: [],
    organization: [],
    invitation: [],
    organizationRole: [],
    team: [],
    teamMember: []
  }
})

const makeHandler = ({ store, authStore }: { readonly store: Store; readonly authStore: AuthStore }) =>
  betterAuth(
    composeAuth({
      rules: authOptions({
        ...choices,
        secret,
        baseURL: O.some(origin.origin),
        rateLimit: false,
        database: memoryAdapter(store)
      }),
      store: authStore,
      declared: authPlugins({
        passkeySite: O.some(origin),
        challenge: O.none(),
        usernames: O.none(),
        signInCodes: O.none(),
        directory: O.none()
      })
    })
  ).handler

const handler = (authStore: AuthStore) =>
  makeHandler({
    authStore,
    store: { verification: [], passkey: [], session: [], user: [], account: [] }
  })

const JsonRecord = S.fromJsonString(S.Record(S.String, S.Unknown)).pipe(
  withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
)

const ClientDataJson = S.fromJsonString(S.Struct({ type: S.String, challenge: S.String, origin: S.String })).pipe(
  withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
)

class ChallengeReply extends S.Opaque<ChallengeReply, { readonly brand: unique symbol }>()(
  S.Struct({ challenge: S.String.pipe(S.annotateKey({ description: "The issued WebAuthn challenge" })) }).pipe(
    $I.annotate("ChallengeReply", { description: "The WebAuthn options challenge returned by Better Auth" })
  )
) {}

const cookieHeaderOf = (cookies: ReadonlyArray<string>): string =>
  A.join(
    A.map(cookies, (line) => A.headNonEmpty(Str.split(line, ";"))),
    "; "
  )

const callAuth = Effect.fnUntraced(function* (input: {
  readonly app: ReturnType<typeof handler>
  readonly path: string
  readonly originHeader: string
  readonly cookie?: string
  readonly body: Record<string, unknown>
}): Effect.fn.Return<
  { readonly status: number; readonly text: string; readonly cookieHeader: string },
  AuthCallFailed
> {
  const headers = new Headers({ "content-type": "application/json", origin: input.originHeader })
  O.fromNullishOr(input.cookie).pipe(
    O.filter(Str.isNonEmpty),
    O.toArray,
    A.forEach((value) => headers.set("cookie", value))
  )
  const body = yield* JsonRecord.encodeEffect(input.body).pipe(Effect.mapError(rejectedAuthCall))
  const request = new Request(new URL(input.path, origin), { method: "POST", headers, body })
  const response = yield* Effect.tryPromise({ try: () => input.app(request), catch: rejectedAuthCall })
  const text = yield* Effect.tryPromise({ try: () => response.text(), catch: rejectedAuthCall })
  return { status: response.status, text, cookieHeader: cookieHeaderOf(response.headers.getSetCookie()) }
})

it.effect(
  "the trial issues a user-verified passkey challenge only for its own relying-party ID",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const trial = handler(AuthStore.Enum.Postgres)
    const answer = yield* Effect.promise(() => trial(new Request(new URL(optionsPath, origin))))
    expect(answer.status).toBe(200)
    const options = yield* Effect.promise(() => answer.json())
    expect(options).toMatchObject({
      rpId: origin.hostname,
      userVerification: "required",
      challenge: expect.any(String)
    })
    const registration = yield* Effect.promise(() =>
      trial(new Request(new URL("/api/auth/passkey/generate-register-options", origin)))
    )
    expect(registration.status).toBe(401)
    const ordinary = handler(AuthStore.Enum.D1)
    const absent = yield* Effect.promise(() => ordinary(new Request(new URL(optionsPath, origin))))
    expect(absent.status).toBe(404)
  })
)

it.effect(
  "refuses preview origins on verify-registration, verify-authentication, and clientDataJSON origin",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
    const store = yield* makeStore()
    const app = makeHandler({ store, authStore: AuthStore.Enum.Postgres })
    const signedIn = yield* callAuth({
      app,
      path: "/api/auth/sign-in/email",
      originHeader: origin.origin,
      body: { email: reviewer.email, password: reviewer.password }
    })
    expect(signedIn.status).toBe(200)
    expect(signedIn.cookieHeader).toContain("session_token=")

    const regOpts = yield* Effect.tryPromise({
      try: () =>
        app(
          new Request(new URL("/api/auth/passkey/generate-register-options", origin), {
            headers: { origin: origin.origin, cookie: signedIn.cookieHeader }
          })
        ),
      catch: rejectedAuthCall
    })
    expect(regOpts.status).toBe(200)
    const regCookie = `${signedIn.cookieHeader}; ${cookieHeaderOf(regOpts.headers.getSetCookie())}`
    const { challenge: regChallenge } = yield* readJson(ChallengeReply)(regOpts)
    const previewRegClientData = yield* ClientDataJson.encodeEffect({
      type: "webauthn.create",
      challenge: regChallenge,
      origin: previewOrigin
    }).pipe(Effect.mapBoth({ onFailure: rejectedAuthCall, onSuccess: Base64Url.encode }))
    const previewRegBody = {
      name: "Preview key",
      response: {
        id: "cred_preview",
        rawId: "cred_preview",
        type: "public-key",
        clientExtensionResults: {},
        response: {
          clientDataJSON: previewRegClientData,
          attestationObject: Base64Url.encode("preview-attestation")
        }
      }
    }
    const crossSiteReg = yield* callAuth({
      app,
      path: "/api/auth/passkey/verify-registration",
      originHeader: previewOrigin,
      cookie: regCookie,
      body: previewRegBody
    })
    expect(crossSiteReg.status).toBe(403)
    expect(crossSiteReg.text).toContain("INVALID_ORIGIN")
    const forgedReg = yield* callAuth({
      app,
      path: "/api/auth/passkey/verify-registration",
      originHeader: origin.origin,
      cookie: regCookie,
      body: previewRegBody
    })
    expect(forgedReg.status).toBe(400)
    expect(forgedReg.text).toContain("FAILED_TO_VERIFY_REGISTRATION")
    expect(store["passkey"]).toEqual([])

    const authOpts = yield* Effect.tryPromise({
      try: () => app(new Request(new URL(optionsPath, origin), { headers: R.singleton("origin", origin.origin) })),
      catch: rejectedAuthCall
    })
    expect(authOpts.status).toBe(200)
    const authCookie = cookieHeaderOf(authOpts.headers.getSetCookie())
    const { challenge: authChallenge } = yield* readJson(ChallengeReply)(authOpts)
    const previewAuthClientData = yield* ClientDataJson.encodeEffect({
      type: "webauthn.get",
      challenge: authChallenge,
      origin: previewOrigin
    }).pipe(Effect.mapBoth({ onFailure: rejectedAuthCall, onSuccess: Base64Url.encode }))
    const crossSiteAuth = yield* callAuth({
      app,
      path: "/api/auth/passkey/verify-authentication",
      originHeader: previewOrigin,
      cookie: authCookie,
      body: {
        response: {
          id: "cred_preview",
          rawId: "cred_preview",
          type: "public-key",
          clientExtensionResults: {},
          response: {
            clientDataJSON: previewAuthClientData,
            authenticatorData: Base64Url.encode("auth-data"),
            signature: Base64Url.encode("sig")
          }
        }
      }
    })
    expect(crossSiteAuth.status).toBe(403)
    expect(crossSiteAuth.text).toContain("INVALID_ORIGIN")
    expect(crossSiteAuth.cookieHeader).not.toContain("session_token=")
    const sessions = store["session"]
    assertDefined(sessions)
    expect(sessions).toHaveLength(1)
  })
)

class StoredPasskey extends S.Opaque<StoredPasskey, { readonly brand: unique symbol }>()(
  S.Struct({
    credentialID: S.String.pipe(S.annotateKey({ description: "The credential ID, base64url" })),
    publicKey: S.String.pipe(S.annotateKey({ description: "The COSE public key, base64" })),
    counter: S.Number.pipe(S.annotateKey({ description: "The signature counter last seen" }))
  }).pipe($I.annotate("StoredPasskey", { description: "A passkey row as the passkey plugin stores it" }))
) {}

const StoredPasskeys = S.Array(StoredPasskey).pipe(
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

/** A stand-in ruling digest: SHA-256 over a ruling's fields, base64url, as a WebAuthn challenge carries it. */
const rulingChallenge = (ruling: string): Effect.Effect<string, AuthCallFailed> =>
  Effect.tryPromise({
    try: () => crypto.subtle.digest("SHA-256", new TextEncoder().encode(ruling)),
    catch: rejectedAuthCall
  }).pipe(Effect.map((digest) => Base64Url.encode(new Uint8Array(digest))))

/** Whether the server accepts `answer` as signed by the stored `key` over `challenge`; any refusal reads false. */
const verifiesRuling = (input: {
  readonly key: StoredPasskey
  readonly answer: AssertionAnswer
  readonly challenge: string
}): Effect.Effect<boolean> =>
  Effect.tryPromise({
    try: () =>
      verifyAuthenticationResponse({
        response: input.answer,
        expectedChallenge: input.challenge,
        expectedOrigin: origin.origin,
        expectedRPID: origin.hostname,
        credential: {
          id: input.key.credentialID,
          publicKey: base64.decode(input.key.publicKey),
          counter: input.key.counter
        },
        requireUserVerification: true
      }),
    catch: rejectedAuthCall
  }).pipe(Effect.match({ onFailure: () => false, onSuccess: (result) => result.verified }))

it.effect(
  "a passkey registered on the Postgres store signs a ruling digest, verified for that digest and that key only",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed | S.SchemaError> {
    const store = yield* makeStore()
    const app = makeHandler({ store, authStore: AuthStore.Enum.Postgres })
    const signedIn = yield* callAuth({
      app,
      path: "/api/auth/sign-in/email",
      originHeader: origin.origin,
      body: { email: reviewer.email, password: reviewer.password }
    })
    expect(signedIn.status).toBe(200)

    const register = Effect.fnUntraced(function* (key: SoftPasskey): Effect.fn.Return<void, AuthCallFailed> {
      const options = yield* Effect.tryPromise({
        try: () =>
          app(
            new Request(new URL("/api/auth/passkey/generate-register-options", origin), {
              headers: { origin: origin.origin, cookie: signedIn.cookieHeader }
            })
          ),
        catch: rejectedAuthCall
      })
      expect(options.status).toBe(200)
      const { challenge } = yield* readJson(ChallengeReply)(options)
      const answer = yield* key.register(challenge)
      const registered = yield* callAuth({
        app,
        path: "/api/auth/passkey/verify-registration",
        originHeader: origin.origin,
        cookie: `${signedIn.cookieHeader}; ${cookieHeaderOf(options.headers.getSetCookie())}`,
        body: { name: key.credentialId, response: answer }
      })
      expect(registered.status).toBe(200)
    })

    // Two passkeys from the start: the ruling is signed with the second.
    const first = yield* makeSoftPasskey({ site: origin, credential: Uint8Array.from(A.makeBy(16, () => 1)) })
    const second = yield* makeSoftPasskey({ site: origin, credential: Uint8Array.from(A.makeBy(16, () => 2)) })
    yield* register(first)
    yield* register(second)
    const stored = yield* StoredPasskeys.decodeUnknownEffect(store["passkey"])
    expect(A.map(stored, (row) => row.credentialID)).toEqual([first.credentialId, second.credentialId])
    const [firstRow, secondRow] = stored
    assertDefined(firstRow)
    assertDefined(secondRow)

    const accept = yield* rulingChallenge("org_1 proposal_1 head_3 Accept command_1")
    const reject = yield* rulingChallenge("org_1 proposal_1 head_3 Reject command_1")
    const signed = yield* second.assert(accept)

    expect(yield* verifiesRuling({ key: secondRow, answer: signed, challenge: accept })).toBe(true)
    expect(yield* verifiesRuling({ key: secondRow, answer: signed, challenge: reject })).toBe(false)
    expect(yield* verifiesRuling({ key: firstRow, answer: signed, challenge: accept })).toBe(false)
  })
)
