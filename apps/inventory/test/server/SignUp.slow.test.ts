import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { SessionState } from "@inventory/access-contract/Session/SessionState.read"

import type { TestFetch } from "./support/app.ts"
import { answerAs, browser, signInApp, signInStart } from "./support/app.ts"

// Closed sign-up end to end (decision "infra I8"), through the Worker's own composition on a real D1 database: a
// production build makes no account for anyone the owner has not named, by any route, and the person he names makes
// their account and is the admin of the organization they create.

// The sentence a refused person reads, as written in the access model.
const signUpClosedMessage =
  "New accounts are not open here. Ask the person who runs this app to add your email, then try again."

const person = (email: string) => ({ name: "Ada Park", email, password: "a long enough password" })
const sessionFeatureKeys = [
  "testAccounts",
  "discord",
  "linkedAccounts",
  "connectedApps",
  "pwnedPasswordCheck",
  "canCreateOrganization",
  "signUp"
]
/** The session answer read as written, every key of its features kept. */
const featuresSent = (response: Parameters<typeof answerAs>[0]) =>
  answerAs(response, S.Struct({ features: S.Record(S.String, S.Unknown) }))

layer(signInApp({ ...signInStart, production: true }), { timeout: "60 seconds" })(
  "a production build with no SIGN_UP setting",
  (it) => {
    it.effect(
      "refuses a sign-up, says why, makes no account, and tells the page not to offer one",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
        const ada = browser("10.0.1.1")
        const refused = yield* ada.send("/api/auth/sign-up/email", {
          method: "POST",
          body: O.some(person("ada@example.test")),
          extra: {}
        })
        expect(refused.status).toBe(403)
        expect(refused.json).toMatchObject({ message: signUpClosedMessage })
        const signIn = yield* ada.send("/api/auth/sign-in/email", {
          method: "POST",
          body: O.some({
            email: "ada@example.test",
            password: "a long enough password"
          }),
          extra: {}
        })
        expect(signIn.status).toBe(401)
        const session = yield* ada.send("/api/v1/identity/session", { method: "GET", body: O.none(), extra: {} })
        expect(session.json).toMatchObject({ status: "SignedOut", features: { signUp: "Closed" } })
      })
    )
  }
)

layer(
  signInApp({ ...signInStart, production: true, settings: { SIGN_UP: "Owner@Example.test, second@example.test" } }),
  { timeout: "60 seconds" }
)("a production build whose owner named two emails", (it) => {
  it.effect(
    "makes the first admin of an organization from a named email, and refuses any other",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const stranger = browser("10.0.2.1")
      const refused = yield* stranger.send("/api/auth/sign-up/email", {
        method: "POST",
        body: O.some(person("stranger@example.test")),
        extra: {}
      })
      expect(refused.status).toBe(403)
      expect(refused.json).toMatchObject({ message: signUpClosedMessage })
      const page = yield* stranger.send("/api/v1/identity/session", { method: "GET", body: O.none(), extra: {} })
      expect(page.json).toMatchObject({
        status: "SignedOut",
        features: { signUp: "Invited", canCreateOrganization: true }
      })
      // The emails themselves are not told to the browser.
      // Read as written, every key kept: the contract's schema would leave an extra one out.
      const sent = yield* featuresSent(page)
      expect(R.keys(sent.features)).toEqual(sessionFeatureKeys)

      const owner = browser("10.0.2.2")
      const made = yield* owner.send("/api/auth/sign-up/email", {
        method: "POST",
        body: O.some(person("owner@example.test")),
        extra: {}
      })
      expect(made.status).toBe(200)
      const created = yield* owner.send("/api/auth/organization/create", {
        method: "POST",
        body: O.some({
          name: "Owner Works",
          slug: "owner-works"
        }),
        extra: {}
      })
      expect(created.status).toBe(200)
      const me = yield* owner.send("/api/v1/identity/me", { method: "GET", body: O.none(), extra: {} })
      expect(me.json).toMatchObject({ role: "admin", organizationName: "Owner Works" })
    })
  )
})

layer(
  signInApp({
    ...signInStart,
    production: true,
    settings: { SIGN_UP: "owner@example.test", AUTH_OPERATOR_EMAILS: "priya@example-works.test" }
  }),
  { timeout: "60 seconds" }
)("a hosted D1 stage with a named operator", (it) => {
  it.effect(
    "makes the invited account and reports that its organization must be added",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const owner = browser("10.0.3.1")
      const made = yield* owner.send("/api/auth/sign-up/email", {
        method: "POST",
        body: O.some(person("owner@example.test")),
        extra: {}
      })
      expect(made.status).toBe(200)
      const blocked = yield* owner.send("/api/auth/organization/create", {
        method: "POST",
        body: O.some({ name: "Owner Works", slug: "owner-works" }),
        extra: {}
      })
      expect(blocked.status).toBe(404)
      const response = yield* owner.send("/api/v1/identity/session", { method: "GET", body: O.none(), extra: {} })
      expect(response.status).toBe(200)
      const session = yield* answerAs(response, SessionState)
      expect(session).toMatchObject({
        status: "NoOrganization",
        features: { canCreateOrganization: false, signUp: "Invited" }
      })
      const sent = yield* featuresSent(response)
      expect(R.keys(sent.features)).toEqual(sessionFeatureKeys)
    })
  )

  it.effect(
    "still lets the named operator found a seeded organization through the model route",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const operator = browser("10.0.3.2")
      const signedIn = yield* operator.signIn("priya@example-works.test")
      expect(signedIn.status).toBe(200)
      const founded = yield* operator.send("/api/model/access/admin", {
        method: "POST",
        body: O.some({ organizationId: "org_prairie", idempotencyKey: "0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62" }),
        extra: {}
      })
      expect(founded.status).toBe(201)
      expect(founded.json).toEqual({ organizationId: "org_prairie", memberId: "mem_dana" })
    })
  )
})
