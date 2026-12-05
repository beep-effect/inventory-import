/**
 * Shared-browser sign-out through Inventory's session and password endpoints.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { applySetCookies } from "better-auth/cookies"

import { testAccountPassword } from "@inventory/access-host/TestAccounts"

import type { TestFetch } from "./support/app.ts"
import { answerAs, browser, signInApp, signInStart } from "./support/app.ts"

const identity = "/api/v1/identity/session"
const read = { method: "GET", body: O.none(), extra: {} } as const

layer(signInApp(signInStart), { timeout: "60 seconds" })("shared-browser sign-out", (it) => {
  it.effect(
    "switches between organizations, refuses a stale tab, and ends the selected inactive session",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const shared = browser("10.0.3.3")
      const jar = new Headers()
      const cookies = () => R.fromEntries(jar)
      const post = (body: unknown) => ({ method: "POST", body: O.some(body), extra: cookies() }) as const
      const list = "/api/auth/browser-accounts/list"
      const current = S.Struct({ current: S.NonEmptyString })
      const dana = yield* shared.signIn("dana@example-works.test")
      expect(dana.status).toBe(200)
      applySetCookies(jar, dana.headers.getSetCookie())
      const first = yield* shared.send(list, { ...read, extra: cookies() }).pipe(Effect.flatMap(answerAs(current)))
      const elena = yield* shared.send(
        "/api/auth/sign-in/email",
        post({ email: "elena@sample-supply.test", password: testAccountPassword })
      )
      expect(elena.status).toBe(200)
      applySetCookies(jar, elena.headers.getSetCookie())
      const both = yield* shared.send(list, { ...read, extra: cookies() })
      const second = yield* answerAs(both, current)
      expect(both.json).toEqual({
        current: second.current,
        accounts: expect.arrayContaining([
          { id: first.current, name: expect.any(String), email: "dana@example-works.test" },
          { id: second.current, name: expect.any(String), email: "elena@sample-supply.test" }
        ])
      })
      const select = "/api/auth/browser-accounts/select"
      const stale = yield* shared.send(select, post({ current: first.current, account: second.current }))
      expect(stale.status).toBe(409)
      const chosen = yield* shared.send(select, post({ current: second.current, account: first.current }))
      expect(chosen.json).toEqual({ status: true })
      applySetCookies(jar, chosen.headers.getSetCookie())
      const afterSwitch = yield* shared.send(identity, { ...read, extra: cookies() })
      expect(afterSwitch.json).toMatchObject({
        status: "Ready",
        actor: { id: "mem_dana", organizationId: "org_prairie" }
      })
      const removed = yield* shared.send(
        "/api/auth/browser-accounts/remove",
        post({ current: first.current, account: second.current })
      )
      expect(removed.json).toEqual({ status: true })
      applySetCookies(jar, removed.headers.getSetCookie())
      const ended = yield* shared.send(select, post({ current: first.current, account: second.current }))
      expect(ended.status).toBe(409)
      const untouched = yield* shared.send(identity, { ...read, extra: cookies() })
      expect(untouched.json).toEqual(afterSwitch.json)
    })
  )
  it.effect(
    "ends both accounts on the shared browser while Dana's independent browser stays signed in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const shared = browser("10.0.3.1")
      const other = browser("10.0.3.2")
      const jar = new Headers()
      const dana = yield* shared.signIn("dana@example-works.test")
      expect(dana.status).toBe(200)
      applySetCookies(jar, dana.headers.getSetCookie())
      const danaTab = R.fromEntries(jar)
      const independent = yield* other.signIn("dana@example-works.test")
      expect(independent.status).toBe(200)
      const marcus = yield* shared.send("/api/auth/sign-in/email", {
        method: "POST",
        body: O.some({ email: "marcus@example-works.test", password: testAccountPassword }),
        extra: danaTab
      })
      expect(marcus.status).toBe(200)
      applySetCookies(jar, marcus.headers.getSetCookie())
      const marcusTab = R.fromEntries(jar)
      const ended = yield* shared.send("/api/auth/sign-out", { method: "POST", body: O.some({}), extra: marcusTab })
      expect(ended.status).toBe(200)
      const formerDana = yield* shared.send(identity, { ...read, extra: danaTab })
      const formerMarcus = yield* shared.send(identity, { ...read, extra: marcusTab })
      expect(formerDana.json).toMatchObject({ status: "SignedOut" })
      expect(formerMarcus.json).toMatchObject({ status: "SignedOut" })
      const independentDana = yield* other.send(identity, read)
      expect(independentDana.json).toMatchObject({ status: "Ready" })
    })
  )
})
