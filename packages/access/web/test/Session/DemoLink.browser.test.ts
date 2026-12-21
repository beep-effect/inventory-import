/**
 * Tests {@link captureDemoFragment} and the private, deliberately invoked auth requests {@link redeemDemoLink}
 * and {@link requestDemoLink} without a live auth handler.
 *
 * @packageDocumentation
 */

// @vitest-environment jsdom
import { describe, expect, it } from "@effect/vitest"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { afterEach, vi } from "vitest"

import { DemoMailbox } from "@inventory/access-contract/Session/values/DemoMailbox.value"
import { demoPaths } from "@inventory/access-contract/Session/values/DemoTicket.value"
import { captureDemoFragment } from "@inventory/access-web/Session/DemoFragment.browser"
import { redeemDemoLink, requestDemoLink } from "@inventory/access-web/Session/DemoLink.browser"

const proof = Str.repeat(32)("ab")
const member = "mem_demo/org_demo"
const address = (fragment: string) => ({
  location: window.location,
  history: window.history,
  href: "/?agent=1" + fragment
})

describe("demo link entry", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    window.history.replaceState(null, "", "/")
  })

  it.effect(
    "scrubs a valid link in place, preserves the path and query, and keeps proof redacted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError> {
      const start = address(demoPaths.fragment + proof)
      window.history.replaceState({ page: true }, "", start.href)
      const length = window.history.length
      const entry = yield* captureDemoFragment(start).pipe(O.flatten, Effect.fromOption)
      expect(Redacted.isRedacted(entry.ticket)).toBe(true)
      expect(window.location.hash).toBe("")
      expect(window.location.search).toBe("?agent=1")
      expect(window.history.state).toEqual({ page: true })
      expect(window.history.length).toBe(length)
    })
  )

  it("scrubs a malformed demo fragment and leaves unrelated fragments alone", () => {
    const broken = address(demoPaths.fragment + "cut-short")
    window.history.replaceState(null, "", broken.href)
    expect(captureDemoFragment(broken)).toEqual(O.some(O.none()))
    expect(window.location.hash).toBe("")
    window.history.replaceState(null, "", "/#help")
    expect(captureDemoFragment(broken)).toEqual(O.none())
    expect(window.location.hash).toBe("#help")
  })

  it.effect(
    "starts no request at capture, then sends only the proof",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const post = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(Response.json({ firstUse: true, member }))
        .mockResolvedValueOnce(Response.json({ firstUse: false, member }))
      vi.stubGlobal("fetch", post)
      const start = address(demoPaths.fragment + proof)
      window.history.replaceState(null, "", start.href)
      const entry = yield* captureDemoFragment(start).pipe(O.flatten, Effect.fromOption)
      const redeem = redeemDemoLink(entry)
      expect(post).not.toHaveBeenCalled()
      const first = yield* redeem
      const returning = yield* redeem
      expect(first).toMatchObject({ firstUse: true, member })
      expect(returning).toMatchObject({ firstUse: false, member })
      expect(post).toHaveBeenCalledTimes(2)
      expect(post).toHaveBeenNthCalledWith(
        1,
        new URL("/api/auth" + demoPaths.redeem, window.location.origin),
        expect.objectContaining({
          method: "POST",
          credentials: "same-origin",
          redirect: "error",
          cache: "no-store",
          body: `{"ticket":"${proof}"}`
        })
      )
    })
  )

  it.effect(
    "refuses a missing member, a spent link, and a browser with an active session",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const post = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(Response.json({ firstUse: true }))
        .mockResolvedValueOnce(new Response("expired", { status: 400 }))
        .mockResolvedValueOnce(new Response("already signed in", { status: 409 }))
      vi.stubGlobal("fetch", post)
      const start = address(demoPaths.fragment + proof)
      window.history.replaceState(null, "", start.href)
      const entry = yield* captureDemoFragment(start).pipe(O.flatten, Effect.fromOption)
      const redeem = Effect.result(redeemDemoLink(entry))
      const missing = yield* redeem
      const expired = yield* redeem
      const signedIn = yield* redeem
      expect(missing).toEqual(Result.fail("Unavailable"))
      expect(expired).toEqual(Result.fail("InvalidLink"))
      expect(signedIn).toEqual(Result.fail("AccountOpen"))
    })
  )

  it.effect(
    "requires a 200 receipt and keeps throttling distinct from unreadable answers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError> {
      const post = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(Response.json({ status: true }, { status: 201 }))
        .mockResolvedValueOnce(new Response("private refusal", { status: 429 }))
        .mockResolvedValueOnce(new Response("not JSON"))
      vi.stubGlobal("fetch", post)
      const mailbox = yield* Effect.fromOption(DemoMailbox.decodeUnknownOption({ email: "member@example.test" }))
      const send = Effect.result(requestDemoLink(mailbox))
      const unexpected = yield* send
      const throttled = yield* send
      const unreadable = yield* send
      expect(unexpected).toEqual(Result.fail("Unavailable"))
      expect(throttled).toEqual(Result.fail("SlowDown"))
      expect(unreadable).toEqual(Result.fail("Unavailable"))
    })
  )

  it.effect(
    "requests an email with only the address and accepts the generic response",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const post = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ status: true }))
      vi.stubGlobal("fetch", post)
      const email = "invitee@example.test"
      const mailbox = yield* Effect.fromOption(DemoMailbox.decodeUnknownOption({ email }))
      yield* requestDemoLink(mailbox)
      expect(post).toHaveBeenCalledOnce()
      expect(post).toHaveBeenCalledWith(
        new URL("/api/auth" + demoPaths.request, window.location.origin),
        expect.objectContaining({ method: "POST", body: `{"email":"${email}"}` })
      )
    })
  )
})
