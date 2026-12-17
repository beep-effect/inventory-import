/**
 * Account binding, private bodies and strict receipts on the browser's Better Auth extension routes.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { vi } from "vitest"

import { withFreshAccount } from "@beep/better-auth/Client"
import type { BetterAuthRefused } from "@beep/better-auth/ClientSchema"
import { makeSessionBrowser } from "@beep/better-auth/SessionBrowser"

const setup = (reply: () => Response) => {
  const request = vi.fn((_path: string, _init: RequestInit) => Effect.sync(reply))
  return {
    request,
    browser: makeSessionBrowser({
      request: (init) => (path) => request(path, init),
      userId: S.NonEmptyString,
      email: S.RedactedFromValue(S.String)
    })
  }
}

it.effect(
  "binds cookie writes to the displayed account and preserves both selection IDs",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthRefused> {
    const { request, browser } = setup(() => Response.json({ status: true }))
    const change = browser.select({ current: "first", account: "second" })
    expect(request).not.toHaveBeenCalled()
    yield* change.pipe(withFreshAccount("first"))
    expect(request).toHaveBeenCalledWith("/api/auth/browser-accounts/select", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "same-origin",
      headers: { "content-type": "application/json", "x-inventory-fresh-account": "first" },
      body: '{"current":"first","account":"second"}'
    })
    yield* browser.continue({ account: "second" })
    expect(request).toHaveBeenLastCalledWith(
      "/api/auth/browser-accounts/continue",
      expect.objectContaining({
        headers: { "content-type": "application/json" },
        body: '{"account":"second"}'
      })
    )
  })
)

it.effect(
  "redacts the issued code and refuses an unconfirmed redemption",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthRefused> {
    const { request, browser } = setup(() => Response.json({ token: "private-proof", status: false }))
    const token = yield* browser.startHandoff
    expect(Redacted.isRedacted(token)).toBe(true)
    expect(request).toHaveBeenCalledWith("/api/auth/browser-handoff/start", expect.objectContaining({ body: "{}" }))
    const error = yield* browser.redeemHandoff({ token }).pipe(Effect.flip, Effect.orDie)
    expect(request).toHaveBeenLastCalledWith(
      "/api/auth/browser-handoff/redeem",
      expect.objectContaining({ body: '{"token":"private-proof"}' })
    )
    expect(String(error)).not.toContain("private-proof")
    expect(error.status).toEqual(O.none())
  })
)

it.effect(
  "keeps review addresses private and escapes a recovery target as one query value",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthRefused> {
    const email = "member@example.test"
    const { request, browser } = setup(() =>
      Response.json({ id: "a&b", name: "Member", email, factorId: null, entries: [], canReview: true })
    )
    const account = yield* browser.review({ email: Redacted.make(email) })
    expect(Redacted.isRedacted(account.email)).toBe(true)
    expect(account.factorId).toEqual(O.none())
    yield* browser.recoveryFor(account.id)
    expect(request).toHaveBeenLastCalledWith(
      "/api/auth/account-recovery/activity?target=a%26b",
      expect.objectContaining({ method: "GET" })
    )
  })
)

it.effect(
  "discards error bodies even when they look like successful replies",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const { browser } = setup(() => Response.json({ status: true, message: "private-proof" }, { status: 409 }))
    const error = yield* browser.remember({ current: "first" }).pipe(Effect.flip, Effect.orDie)
    expect(error.status).toEqual(O.some(409))
    expect(error.sentence).toEqual(O.none())
  })
)
