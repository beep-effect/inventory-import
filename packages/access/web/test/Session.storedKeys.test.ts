/**
 * The names the session keeps things under in the browser, and the text kept there, written out byte for byte. The
 * rule that would hurt if wrong: a file moved or split with one of these changed makes the browser forget it was
 * signed in or out, or other tabs miss that who is signed in changed.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { afterEach, vi } from "vitest"

import type { BetterAuthRefused } from "@beep/better-auth/ClientSchema"

import {
  askedWhenChangedElsewhere,
  changedKey,
  reloadStalePage,
  session,
  sessionEnded,
  signInAs,
  signOut,
  signedOutHere,
  stalePage,
  wasSignedIn
} from "@inventory/access-web/Session"

// Better Auth agrees to every sign-out and sign-in, and the page is never left.
vi.mock("@beep/better-auth/Client", () => ({
  betterAuthClient: { signOut: Effect.void, signIn: () => Effect.void }
}))
// Where the page is sent is recorded.
const route = vi.hoisted(() => ({ to: Array<string>() }))
vi.mock("@inventory/ui/Route", () => ({
  leaveApp: () => undefined,
  navigate: (at: string) => {
    route.to.push(at)
  }
}))
// The server answers every ask of the session with `answer`, and each ask is counted.
const server = vi.hoisted(() => ({ answer: "", asked: Array<RequestInfo | URL>() }))
vi.mock("@inventory/client/Http", () => ({
  request: (input: RequestInfo | URL) =>
    Effect.sync(() => {
      server.asked.push(input)
      return new Response(server.answer, { status: 200 })
    })
}))

/** A storage that keeps what it is given in `kept`, as the browser's does. */
const storageOf = (kept: Record<string, string>): Storage => ({
  getItem: (key: string) => O.match(R.get(kept, key), { onNone: () => null, onSome: (value) => value }),
  setItem: (key: string, value: string) => {
    kept[key] = value
  },
  removeItem: (key: string) => {
    delete kept[key]
  },
  key: (index: number) => O.match(A.get(R.keys(kept), index), { onNone: () => null, onSome: (key) => key }),
  get length() {
    return R.size(kept)
  },
  clear: () => undefined
})

/** A page whose browser keeps `shared` for every tab and `tab` for this one. */
const openPage = (page: { readonly shared: Record<string, string>; readonly tab: Record<string, string> }) => {
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { localStorage: storageOf(page.shared), sessionStorage: storageOf(page.tab) })
  )
}

/** The session's answers, as the server writes them. */
const nobody = `{"status":"signed-out","features":{"testAccounts":null,"pwnedPasswordCheck":false,"signUp":"closed"}}`
const inNoOrganization =
  `{"status":"no-organization","email":"dana@example.com","organizations":[],` +
  `"features":{"testAccounts":null,"pwnedPasswordCheck":false,"signUp":"closed"}}`
const danaInPrairie =
  `{"status":"ready","email":"dana@example.com","actor":{"id":"mem_dana","name":"dana","role":"admin",` +
  `"organizationId":"org_prairie","organizationName":"prairie"},"organizations":[{"id":"org_prairie","name":"Prairie"}],` +
  `"features":{"testAccounts":null,"pwnedPasswordCheck":false,"signUp":"closed"}}`

// No real wait: the fibers are given turns until what was asked for has happened (no more than a thousand, so a
// wait that never ends fails on the line below it), and a fixed number of turns where the test says that nothing
// happens.
const until = (done: () => boolean): Effect.Effect<void> => Effect.repeat(Effect.yieldNow, { until: done, times: 1000 })
const settle = Effect.repeat(Effect.yieldNow, { times: 50 })

/** The session asked on a fresh page, answered with `answer`, and the atoms that are mounted with it. */
const askedOnce = Effect.fnUntraced(function* (input: {
  readonly answer: string
  readonly heard: boolean
}): Effect.fn.Return<AtomRegistry.AtomRegistry> {
  server.answer = input.answer
  const registry = AtomRegistry.make()
  registry.mount(session)
  if (input.heard) registry.mount(askedWhenChangedElsewhere)
  yield* until(() => A.isReadonlyArrayNonEmpty(server.asked))
  yield* settle
  return registry
})

const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

afterEach(() => {
  vi.unstubAllGlobals()
  server.asked.length = 0
  route.to.length = 0
})

describe("signed in last time, kept under signed-in in the storage every tab shares", () => {
  it.each([
    ["yes", true],
    ["true", false],
    ["", false]
  ] as const)("reads %j as %s", (text, signedIn) => {
    openPage({ shared: { "signed-in": text }, tab: {} })
    expect(wasSignedIn()).toBe(signedIn)
  })

  it("reads nothing kept as not signed in", () => {
    openPage({ shared: {}, tab: {} })
    expect(wasSignedIn()).toBe(false)
  })

  it.live(
    "is written as yes when the session answers someone, and forgotten when it answers nobody",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const shared: Record<string, string> = {}
      openPage({ shared, tab: {} })
      const someone = yield* askedOnce({ answer: inNoOrganization, heard: false })
      expect(shared).toEqual({ "signed-in": "yes" })
      someone.dispose()
      const left = yield* askedOnce({ answer: nobody, heard: false })
      expect(shared).toEqual({})
      left.dispose()
    })
  )
})

describe("signed out in this tab, kept under signed-out-here in the tab's own storage", () => {
  it.each([
    ["yes", true],
    ["no", false]
  ] as const)("reads %j as %s", (text, signedOut) => {
    openPage({ shared: {}, tab: { "signed-out-here": text } })
    expect(signedOutHere()).toBe(signedOut)
  })

  it("reads nothing kept as not signed out", () => {
    openPage({ shared: {}, tab: {} })
    expect(signedOutHere()).toBe(false)
  })
})

describe("a session found ended, kept under session-ended in the tab's own storage", () => {
  it("reads any text kept there as ended, and nothing as not", () => {
    openPage({ shared: {}, tab: { "session-ended": "mem_dana/org_prairie\n/items?search=oak" } })
    expect(sessionEnded()).toBe(true)
    openPage({ shared: {}, tab: {} })
    expect(sessionEnded()).toBe(false)
  })

  it.live(
    "is written as the member and the address, on two lines, when the page is reloaded after it ended",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const tab: Record<string, string> = {}
      openPage({ shared: {}, tab })
      vi.stubGlobal("window", Object.assign(window, { location: { pathname: "/items", search: "?search=oak" } }))
      const registry = yield* askedOnce({ answer: danaInPrairie, heard: false })
      server.answer = nobody
      registry.refresh(session)
      yield* settle
      expect(O.map(registry.get(stalePage), (stale) => stale.ended)).toEqual(O.some(true))
      registry.set(reloadStalePage, undefined)
      expect(tab).toEqual({ "session-ended": "mem_dana/org_prairie\n/items?search=oak" })
      registry.dispose()
    })
  )

  it.live.each([
    ["mem_dana/org_prairie\n/items?search=oak", ["/items?search=oak"]],
    ["mem_marcus/org_prairie\n/items?search=oak", []],
    ["mem_dana/org_northline\n/items", []],
    ["mem_dana/org_prairie\n//elsewhere.example/items", []],
    ["mem_dana/org_prairie\nitems", []],
    ["mem_dana/org_prairie", []],
    ["/items", []]
  ] as const)(
    "is read as %j by Dana in Prairie: the page is taken to %j, and it is forgotten",
    Effect.fnUntraced(function* ([text, to]): Effect.fn.Return<void> {
      const tab: Record<string, string> = { "session-ended": text }
      openPage({ shared: {}, tab })
      const registry = yield* askedOnce({ answer: danaInPrairie, heard: false })
      expect(route.to).toEqual(to)
      expect(tab).toEqual({})
      registry.dispose()
    })
  )
})

describe("who is signed in changed, said under inventory:signed-in-changed in the storage every tab shares", () => {
  it("is named inventory:signed-in-changed, the key of the storage event other tabs hear", () => {
    expect(changedKey).toBe("inventory:signed-in-changed")
  })

  it.live(
    "is heard from another tab as a storage event of that key, and the session is asked again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      openPage({ shared: {}, tab: {} })
      vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }))
      const registry = yield* askedOnce({ answer: inNoOrganization, heard: true })
      expect(server.asked.length).toBe(1)
      window.dispatchEvent(Object.assign(new Event("storage"), { key: "signed-in" }))
      yield* settle
      expect(server.asked.length).toBe(1)
      window.dispatchEvent(Object.assign(new Event("storage"), { key: "inventory:signed-in-changed" }))
      yield* until(() => server.asked.length === 2)
      expect(server.asked.length).toBe(2)
      registry.dispose()
    })
  )

  it.effect(
    "a sign-out forgets signed-in, keeps signed-out-here as yes, and says a new UUID v4 as plain text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthRefused> {
      const shared: Record<string, string> = { "signed-in": "yes" }
      const tab: Record<string, string> = {}
      openPage({ shared, tab })
      yield* signOut
      expect(R.keys(shared)).toEqual(["inventory:signed-in-changed"])
      expect(shared["inventory:signed-in-changed"]).toMatch(uuidV4)
      expect(tab).toEqual({ "signed-out-here": "yes" })
    })
  )

  it.effect(
    "signing in as another account forgets signed-out-here, and says a new value each time",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthRefused> {
      const shared: Record<string, string> = {}
      const tab: Record<string, string> = { "signed-out-here": "yes" }
      openPage({ shared, tab })
      yield* signInAs({ email: "dana@example.com", password: "a password" })
      const first = shared["inventory:signed-in-changed"]
      yield* signInAs({ email: "dana@example.com", password: "a password" })
      expect(tab).toEqual({})
      expect(first).toMatch(uuidV4)
      expect(shared["inventory:signed-in-changed"]).toMatch(uuidV4)
      expect(shared["inventory:signed-in-changed"]).not.toBe(first)
    })
  )
})
