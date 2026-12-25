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
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Base64Url from "effect/encoding/Base64Url"
import * as HttpClientError from "effect/http/HttpClientError"
import * as RpcClientError from "effect/rpc/RpcClientError"

import { base64 } from "@better-auth/utils/base64"
import { verifyAuthenticationResponse } from "@simplewebauthn/server"
import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { hashPassword } from "better-auth/crypto"

import { withStatics } from "@beep/schema/SchemaUtils"

import { demoPaths } from "@inventory/access-contract/Session/values/DemoTicket.value"
import { DemoEntryRefused } from "@inventory/access-domain/Session/DemoInvitations.port"
import { DemoGrant } from "@inventory/access-domain/Session/values/DemoGrant.value"
import type { UsernameClient } from "@inventory/access-domain/Username/UsernameDirectory.port"
import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authOptions } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"
import type { WorkspaceLinks } from "@inventory/access-host/WorkspaceLinks"
import { RequestId, UserId } from "@inventory/kernel/Ids"

import { $I } from "../src/internal/identity.ts"
import type { AuthCallFailed } from "./support/authOptions.ts"
import { choices, readJson, rejectedAuthCall, secret } from "./support/authOptions.ts"
import type { AssertionAnswer, SoftPasskey } from "./support/softAuthenticator.ts"
import { ClientDataJson, makeSoftPasskey, rulingChallenge } from "./support/softAuthenticator.ts"

const origin = new URL("https://inventory-trial.example.test")
const previewOrigin = "https://inventory-website-pr-999.example.test"
const optionsPath = "/api/auth/passkey/generate-authenticate-options"
const registerPath = "/api/auth/passkey/generate-register-options"
const at = (millis: number) => DateTime.makeUnsafe(millis).pipe(DateTime.toDateUtc)
const reviewer = { id: "user_reviewer", email: "reviewer@example.test", password: "reviewer-long-password" }
const colleague = { id: "user_colleague", email: "colleague@example.test", password: reviewer.password }

type Store = Parameters<typeof memoryAdapter>[0]

const makeStore = Effect.fnUntraced(function* (): Effect.fn.Return<Store, AuthCallFailed> {
  const hash = yield* Effect.tryPromise({ try: () => hashPassword(reviewer.password), catch: rejectedAuthCall })
  return {
    user: A.map([reviewer, colleague], (person) => ({
      id: person.id,
      name: person.email,
      email: person.email,
      emailVerified: true,
      createdAt: at(0),
      updatedAt: at(0)
    })),
    account: A.map([reviewer, colleague], (person) => ({
      id: "acct_" + person.id,
      userId: person.id,
      accountId: person.id,
      providerId: "credential",
      password: hash,
      createdAt: at(0),
      updatedAt: at(0)
    })),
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

const makeHandler = ({
  store,
  authStore,
  demo,
  usernames
}: {
  readonly store: Store
  readonly authStore: AuthStore
  readonly demo: O.Option<WorkspaceLinks>
  readonly usernames?: UsernameClient
}) =>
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
        passkeySite: AuthStore.is.Postgres(authStore) ? O.some(origin) : O.as(demo, origin),
        demo,
        operators: [reviewer.email],
        challenge: O.none(),
        usernames: O.fromUndefinedOr(usernames),
        signInCodes: O.none(),
        directory: O.none()
      })
    })
  ).handler

const handler = (authStore: AuthStore) =>
  makeHandler({
    authStore,
    demo: O.none(),
    store: { verification: [], passkey: [], session: [], user: [], account: [] }
  })

const JsonRecord = S.fromJsonString(S.Record(S.String, S.Unknown)).pipe(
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
  readonly freshFor?: string
  readonly body: Record<string, unknown>
}): Effect.fn.Return<
  { readonly status: number; readonly text: string; readonly cookieHeader: string },
  AuthCallFailed
> {
  const headers = new Headers({ "content-type": "application/json", origin: input.originHeader })
  O.fromUndefinedOr(input.freshFor).pipe(
    O.toArray,
    A.forEach((account) => headers.set("x-inventory-fresh-account", account))
  )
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
    const app = makeHandler({ store, authStore: AuthStore.Enum.Postgres, demo: O.none() })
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
      origin: previewOrigin,
      crossOrigin: false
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
      origin: previewOrigin,
      crossOrigin: false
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

const privateEmail = "review-fixture@example.test"
const proof = Str.repeat(64)("b")
const claimed = DemoGrant.make({
  invitationId: RequestId.make("6c9fd2ae-ac31-4f31-9a88-8be0e479e12c"),
  issuerId: UserId.make(reviewer.id),
  userId: UserId.make("user_review_fixture")
})

const demoSite = Effect.gen(function* () {
  const store = yield* makeStore()
  const users = store["user"]
  assertDefined(users)
  users.push({
    id: claimed.userId,
    name: "Review Fixture",
    email: privateEmail,
    emailVerified: true,
    createdAt: at(0),
    updatedAt: at(0)
  })
  const issued: Array<string> = []
  const revoked: Array<string> = []
  const founded: Array<DemoGrant> = []
  const requested: Array<string> = []
  const spent = MutableRef.make(false)
  const links: WorkspaceLinks = {
    site: origin,
    allows: (address) => Redacted.value(address) === privateEmail,
    invitations: {
      issue: ({ issuerId }) =>
        Effect.sync(() => {
          issued.push(issuerId)
        }),
      revoke: (email) =>
        Effect.sync(() => {
          revoked.push(Redacted.value(email))
        }),
      request: (email) =>
        Effect.sync(() => {
          requested.push(Redacted.value(email))
        }),
      redeemAccount: () => Effect.succeedNone,
      withWorkspace: ({ run }) => run,
      redeem: (ticket) =>
        Effect.suspend(() => {
          if (Redacted.value(ticket) !== proof || MutableRef.get(spent)) return Effect.fail(DemoEntryRefused.make({}))
          MutableRef.set(spent, true)
          return Effect.succeed({ grant: claimed, firstUse: true })
        })
    },
    founding: {
      found: (grant) =>
        Effect.sync(() => {
          founded.push(grant)
        })
    }
  }
  const app = makeHandler({ store, authStore: AuthStore.Enum.D1, demo: O.some(links) })
  const post = (input: { readonly path: string; readonly body: Record<string, unknown>; readonly cookie?: string }) =>
    callAuth({ ...input, app, path: "/api/auth" + input.path, originHeader: origin.origin })
  return { app, issued, revoked, requested, founded, post, store, spent }
})

it.effect(
  "keeps the issuing and revoking actions with a verified operator and the return answer neutral",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
    const { post, issued, requested, revoked, spent } = yield* demoSite
    const body = { email: privateEmail }
    const anonymous = yield* post({ path: demoPaths.issue, body })
    const cannotRevoke = yield* post({ path: demoPaths.revoke, body })
    expect(anonymous.status).toBe(401)
    expect(cannotRevoke.status).toBe(401)
    expect(issued).toHaveLength(0)
    expect(revoked).toHaveLength(0)
    const sent = yield* post({ path: demoPaths.request, body })
    const unknown = yield* post({ path: demoPaths.request, body: { email: "other@example.test" } })
    expect(sent.status).toBe(200)
    expect(sent.text).toBe(unknown.text)
    expect(sent.text).not.toContain(privateEmail)
    expect(requested).toEqual([privateEmail])

    const signedIn = yield* post({
      path: "/sign-in/email",
      body: { email: reviewer.email, password: reviewer.password }
    })
    expect(signedIn.status).toBe(200)
    const cookie = signedIn.cookieHeader
    const issuedOk = yield* post({ path: demoPaths.issue, body, cookie })
    const wrong = yield* post({ path: demoPaths.issue, body: { email: "other@example.test" }, cookie })
    const busy = yield* post({ path: demoPaths.redeem, body: { ticket: proof }, cookie })
    const revokedOk = yield* post({ path: demoPaths.revoke, body, cookie })
    expect(issuedOk.status).toBe(200)
    expect(issuedOk.text).not.toContain(proof)
    expect(wrong.status).toBe(400)
    expect(busy.status).toBe(409)
    expect(MutableRef.get(spent)).toBe(false)
    expect(revokedOk.status).toBe(200)
    expect(issued).toEqual([reviewer.id])
    expect(revoked).toEqual([privateEmail])
  })
)

it.effect(
  "opens one regular session after founding, then permits optional passkey registration",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
    const { app, founded, store, spent, post } = yield* demoSite
    const url = new URL("/api/auth" + demoPaths.redeem, origin)
    const prefetch = yield* Effect.promise(() => app(new Request(url)))
    expect(prefetch.status).toBeGreaterThanOrEqual(400)
    const crossSite = yield* callAuth({
      path: url.pathname,
      app,
      originHeader: previewOrigin,
      body: { ticket: proof }
    })
    expect(crossSite.status).toBe(403)
    expect(MutableRef.get(spent)).toBe(false)
    const opened = yield* post({ path: demoPaths.redeem, body: { ticket: proof } })
    expect(opened.status).toBe(200)
    expect(opened.text).toContain('"firstUse":true')
    expect(opened.text).not.toContain(privateEmail)
    expect(opened.text).not.toContain(proof)
    expect(opened.cookieHeader).toContain("session_token=")
    expect(founded).toEqual([claimed])
    const replay = yield* post({ path: demoPaths.redeem, body: { ticket: proof } })
    expect(replay.status).toBe(400)
    expect(replay.cookieHeader).not.toContain("session_token=")
    expect(store["session"]).toMatchObject([
      { userId: claimed.userId, activeOrganizationId: DemoGrant.workspace(claimed).organizationId }
    ])
    const register = new Request(new URL("/api/auth/passkey/generate-register-options", origin), {
      headers: { cookie: opened.cookieHeader, origin: origin.origin }
    })
    const options = yield* Effect.promise(() => app(register))
    expect(options.status).toBe(200)
    const body = yield* Effect.promise(() => options.json())
    expect(body).toMatchObject({ rp: { id: origin.hostname }, user: { name: privateEmail } })
    expect(store["passkey"]).toHaveLength(0)
  })
)

class StoredPasskey extends S.Opaque<StoredPasskey, { readonly brand: unique symbol }>()(
  S.Struct({
    credentialID: S.String.pipe(S.annotateKey({ description: "The credential ID, base64url" })),
    publicKey: S.String.pipe(S.annotateKey({ description: "The COSE public key, base64" })),
    counter: S.Finite.pipe(S.annotateKey({ description: "The signature counter last seen" }))
  }).pipe($I.annotate("StoredPasskey", { description: "A passkey row as the passkey plugin stores it" }))
) {}

const StoredPasskeys = S.Array(StoredPasskey).pipe(
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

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
    const app = makeHandler({ store, authStore: AuthStore.Enum.Postgres, demo: O.none() })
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

    const signedRuling = yield* verifiesRuling({ key: secondRow, answer: signed, challenge: accept })
    const otherRuling = yield* verifiesRuling({ key: secondRow, answer: signed, challenge: reject })
    const otherKey = yield* verifiesRuling({ key: firstRow, answer: signed, challenge: accept })
    expect(signedRuling).toBe(true)
    expect(otherRuling).toBe(false)
    expect(otherKey).toBe(false)
  })
)

it.effect(
  "fresh proof, organization restoration and retries must keep the original account",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed | S.SchemaError> {
    const store = yield* makeStore()
    const organizationId = "org_inventory"
    store["organization"] = [{ id: organizationId, name: "Inventory", slug: "inventory", createdAt: at(0) }]
    store["member"] = A.map([reviewer, colleague], (person) => ({
      id: "member_" + person.id,
      userId: person.id,
      organizationId,
      role: "viewer",
      createdAt: at(0)
    }))
    const usernames: UsernameClient = Effect.succeed({
      UsernameOwner: ({ username }) =>
        Effect.succeed(UserId.make(username === "reviewer" ? reviewer.id : colleague.id)),
      CurrentUsername: () => Effect.succeed(null),
      ClaimUsername: () => Effect.never,
      ReplaceUsername: () => Effect.never
    })
    const app = makeHandler({ store, authStore: AuthStore.Enum.Postgres, demo: O.none(), usernames })
    const post = (input: Omit<Parameters<typeof callAuth>[0], "app" | "originHeader">) =>
      callAuth({ app, originHeader: origin.origin, ...input })
    const passwordPath = "/api/auth/sign-in/email"
    const signedIn = yield* post({ path: passwordPath, body: reviewer })
    const other = yield* post({ path: passwordPath, body: colleague })
    expect(signedIn.status).toBe(200)
    expect(other.status).toBe(200)

    const get = (input: { readonly path: string; readonly cookie: string; readonly freshFor: string }) =>
      Effect.promise(() =>
        app(
          new Request(new URL(input.path, origin), {
            headers: { origin: origin.origin, cookie: input.cookie, "x-inventory-fresh-account": input.freshFor }
          })
        )
      )

    for (const path of [optionsPath, registerPath, "/api/auth/passkey/list-user-passkeys", "/api/auth/list-sessions"]) {
      const refused = yield* get({ path, cookie: other.cookieHeader, freshFor: reviewer.id })
      expect(refused.status).toBe(409)
      expect(refused.headers.getSetCookie()).toEqual([])
      const error = yield* Effect.promise(() => refused.json())
      expect(error).toMatchObject({ code: "FRESH_ACCOUNT_CHANGED" })
    }
    const wrongPasswordOwner = yield* post({
      path: passwordPath,
      cookie: signedIn.cookieHeader,
      freshFor: reviewer.id,
      body: colleague
    })
    expect(wrongPasswordOwner).toMatchObject({ status: 409, cookieHeader: "" })
    const wrongPasswordSession = yield* post({
      path: passwordPath,
      cookie: other.cookieHeader,
      freshFor: reviewer.id,
      body: reviewer
    })
    expect(wrongPasswordSession).toMatchObject({ status: 409, cookieHeader: "" })
    const wrongUsernameOwner = yield* post({
      path: "/api/auth/sign-in/username",
      cookie: signedIn.cookieHeader,
      freshFor: reviewer.id,
      body: { username: "colleague", password: colleague.password }
    })
    expect(wrongUsernameOwner).toMatchObject({ status: 409, cookieHeader: "" })
    expect(store["session"]).toHaveLength(2)

    const wrongOrganizationOwner = yield* post({
      path: "/api/auth/organization/set-active",
      cookie: other.cookieHeader,
      freshFor: reviewer.id,
      body: { organizationId: null }
    })
    expect(wrongOrganizationOwner).toMatchObject({ status: 409, cookieHeader: "" })
    expect(store["session"]).toContainEqual(
      expect.objectContaining({ userId: colleague.id, activeOrganizationId: organizationId })
    )
    const restore = yield* post({
      path: "/api/auth/organization/set-active",
      cookie: signedIn.cookieHeader,
      freshFor: reviewer.id,
      body: { organizationId: null }
    })
    expect(restore.status).toBe(200)
    expect(store["session"]).toContainEqual(
      expect.objectContaining({ userId: reviewer.id, activeOrganizationId: null })
    )

    const key = yield* makeSoftPasskey({ site: origin, credential: Uint8Array.from(A.makeBy(16, () => 3)) })
    const registration = yield* get({ path: registerPath, cookie: other.cookieHeader, freshFor: colleague.id })
    expect(registration.status).toBe(200)
    const { challenge: registerChallenge } = yield* readJson(ChallengeReply)(registration)
    const attestation = yield* key.register(registerChallenge)
    const registrationCookie = other.cookieHeader + "; " + cookieHeaderOf(registration.headers.getSetCookie())
    const registrationRequest = {
      path: "/api/auth/passkey/verify-registration",
      cookie: registrationCookie,
      body: { response: attestation }
    }
    const wrongRegistrationOwner = yield* post({ ...registrationRequest, freshFor: reviewer.id })
    expect(wrongRegistrationOwner).toMatchObject({ status: 409, cookieHeader: "" })
    expect(store["passkey"]).toEqual([])
    const registered = yield* post({ ...registrationRequest, freshFor: colleague.id })
    expect(registered.status).toBe(200)

    const authenticate = Effect.fnUntraced(function* (input: {
      readonly cookie: string
      readonly freshFor: string
    }): Effect.fn.Return<Parameters<typeof post>[0], AuthCallFailed> {
      const options = yield* get({ path: optionsPath, ...input })
      expect(options.status).toBe(200)
      const { challenge } = yield* readJson(ChallengeReply)(options)
      const answer = yield* key.assert(challenge)
      return {
        path: "/api/auth/passkey/verify-authentication",
        cookie: input.cookie + "; " + cookieHeaderOf(options.headers.getSetCookie()),
        freshFor: input.freshFor,
        body: { response: answer }
      }
    })

    const wrongProof = yield* authenticate({ cookie: signedIn.cookieHeader, freshFor: reviewer.id })
    const wrongProofOwner = yield* post(wrongProof)
    expect(wrongProofOwner).toMatchObject({ status: 409, cookieHeader: "" })
    expect(wrongProofOwner.text).toContain("FRESH_ACCOUNT_CHANGED")
    expect(store["passkey"]).toEqual([expect.objectContaining({ userId: colleague.id, counter: 0 })])
    expect(store["session"]).toHaveLength(2)

    const rightProof = yield* authenticate({ cookie: other.cookieHeader, freshFor: colleague.id })
    const accepted = yield* post(rightProof)
    expect(accepted.status).toBe(200)
    expect(accepted.cookieHeader).toContain("session_token=")
    const sessions = yield* get({
      path: "/api/auth/list-sessions",
      cookie: accepted.cookieHeader,
      freshFor: colleague.id
    })
    expect(sessions.status).toBe(200)
    const fresh = yield* post({
      path: passwordPath,
      cookie: signedIn.cookieHeader,
      freshFor: reviewer.id,
      body: { email: reviewer.email, password: reviewer.password }
    })
    expect(fresh.status).toBe(200)
    const username = yield* post({
      path: "/api/auth/sign-in/username",
      cookie: fresh.cookieHeader,
      freshFor: reviewer.id,
      body: { username: "reviewer", password: reviewer.password }
    })
    expect(username.status).toBe(200)
  })
)

it.effect(
  "reopens the username client after a transport failure and bounds retries on a persistent outage",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
    const store = yield* makeStore()
    const opened = MutableRef.make(0)
    const unavailable = RpcClientError.RpcClientError.make({
      reason: HttpClientError.HttpClientErrorSchema.make({ kind: "TransportError" })
    })
    const usernames: UsernameClient = Effect.sync(() => {
      const attempt = MutableRef.incrementAndGet(opened)
      return {
        UsernameOwner: () => Effect.never,
        CurrentUsername: () => (attempt === 2 ? Effect.succeed(null) : Effect.fail(unavailable)),
        ClaimUsername: () => Effect.never,
        ReplaceUsername: () => Effect.never
      }
    })
    const app = makeHandler({ store, authStore: AuthStore.Enum.Postgres, demo: O.none(), usernames })
    const signedIn = yield* callAuth({
      app,
      originHeader: origin.origin,
      path: "/api/auth/sign-in/email",
      body: reviewer
    })
    const read = Effect.promise(() =>
      app(
        new Request(new URL("/api/auth/username/current", origin), {
          headers: { origin: origin.origin, cookie: signedIn.cookieHeader }
        })
      )
    )
    expect((yield* read).status).toBe(200)
    expect(MutableRef.get(opened)).toBe(2)
    expect((yield* read).status).toBe(503)
    expect(MutableRef.get(opened)).toBe(5)
  })
)
