import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import type { TestFetch } from "./support/app.ts"
import { answerAs, browser, signInApp, signInStart } from "./support/app.ts"

// Closed sign-up end to end (decision "infra I8"), through the Worker's own composition on a real D1 database: a
// production build makes no account for anyone the owner has not named, by any route, and the person he names makes
// their account and is the admin of the organization they create.

// The sentence a refused person reads, as written in the access model.
const signUpClosedMessage =
  "New accounts are not open here. Ask the person who runs this app to add your email, then try again."

const person = (email: string) => ({ name: "Ada Park", email, password: "a long enough password" })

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
        expect(session.json).toMatchObject({ status: "signed-out", features: { signUp: "closed" } })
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
      expect(page.json).toMatchObject({ status: "signed-out", features: { signUp: "invited" } })
      // The emails themselves are not told to the browser.
      // Read as written, every key kept: the contract's schema would leave an extra one out.
      const sent = yield* answerAs(page, S.Struct({ features: S.Record(S.String, S.Unknown) }))
      expect(R.keys(sent.features)).toEqual(["testAccounts", "pwnedPasswordCheck", "signUp"])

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
