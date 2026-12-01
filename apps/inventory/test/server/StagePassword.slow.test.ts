import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { SessionState } from "@inventory/access-contract/Session/SessionState.read"
import { testAccountPassword } from "@inventory/access-host/TestAccounts"

import type { TestFetch } from "./support/app.ts"
import { answerAs, browser, signInApp, signInStart } from "./support/app.ts"

// The test accounts on a deployed test or preview stage (decision "infra, the test accounts' password"), through the
// Worker's own composition on a real D1 database seeded the way such a stage is: the stage's own password opens them,
// the one written in the repository opens nothing, nobody can sign up, and the page is told to offer no account.

const stagePassword = "9c41d0aa72e6b3f5d2a17c08"
const dana = "dana@example-works.test"

layer(signInApp({ ...signInStart, production: true, settings: { TEST_ACCOUNT_PASSWORD: stagePassword } }), {
  timeout: "60 seconds"
})("a production build with a preview stage's settings", (it) => {
  it.effect(
    "signs a test account in with the stage's password and not with the repository's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const stranger = browser("10.0.3.1")
      const known = yield* stranger.send("/api/auth/sign-in/email", {
        method: "POST",
        body: O.some({
          email: dana,
          password: testAccountPassword
        }),
        extra: {}
      })
      expect(known.status).toBe(401)

      const reviewer = browser("10.0.3.2")
      const minted = yield* reviewer.send("/api/auth/sign-in/email", {
        method: "POST",
        body: O.some({ email: dana, password: stagePassword }),
        extra: {}
      })
      expect(minted.status).toBe(200)
      const me = yield* reviewer.send("/api/v1/identity/me", { method: "GET", body: O.none(), extra: {} })
      expect(me.json).toMatchObject({ role: "admin", organizationName: "Example Works (test)" })
    })
  )

  it.effect(
    "makes no account for anyone, and tells the page to offer no test account and no sign-up",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const stranger = browser("10.0.3.3")
      const refused = yield* stranger.send("/api/auth/sign-up/email", {
        method: "POST",
        body: O.some({
          name: "Ada Park",
          email: "ada@example.test",
          password: "a long enough password"
        }),
        extra: {}
      })
      expect(refused.status).toBe(403)
      const page = yield* stranger.send("/api/v1/identity/session", { method: "GET", body: O.none(), extra: {} })
      expect(page.json).toMatchObject({ status: "signed-out", features: { signUp: "closed" } })
      expect((yield* answerAs(page, SessionState)).features.testAccounts).toBeNull()
      // Not even when the setting that offers them is on: the page would have to hand out the password.
    })
  )
})

layer(
  signInApp({
    ...signInStart,
    production: true,
    settings: { TEST_ACCOUNT_PASSWORD: stagePassword, TEST_ACCOUNTS: "true" }
  }),
  {
    timeout: "60 seconds"
  }
)("a stage with its own password and TEST_ACCOUNTS on", (it) => {
  it.effect(
    "still offers no test account in one click",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const page = yield* browser("10.0.3.4").send("/api/v1/identity/session", {
        method: "GET",
        body: O.none(),
        extra: {}
      })
      expect((yield* answerAs(page, SessionState)).features.testAccounts).toBeNull()
    })
  )
})

layer(signInApp({ ...signInStart, production: true }), { timeout: "60 seconds" })(
  "a build with no stage password, as on a developer's machine",
  (it) => {
    it.effect(
      "signs a test account in with the repository's password, as before",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
        const signIn = yield* browser("10.0.3.5").send("/api/auth/sign-in/email", {
          method: "POST",
          body: O.some({
            email: dana,
            password: testAccountPassword
          }),
          extra: {}
        })
        expect(signIn.status).toBe(200)
      })
    )
  }
)
