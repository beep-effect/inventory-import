/**
 * The names the session keeps things under in the browser, and the text kept there, written out byte for byte. The
 * rule that would hurt if wrong: a file moved or split with one of these changed makes the browser forget it was
 * signed in or out, or other tabs miss that who is signed in changed ({@link changedKey}).
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertExitFailure, assertFailure, assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Console from "effect/Console"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Filter from "effect/Filter"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as References from "effect/References"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Tracer from "effect/Tracer"
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as TestConsole from "effect/testing/TestConsole"

import { afterEach, vi } from "vitest"

import type { BetterAuthClient } from "@beep/better-auth/Client"
import { BetterAuthRefused, Credentials, SignInOutcome } from "@beep/better-auth/ClientSchema"
import { installPageRuntime, pageRuntime } from "@beep/browser/PageRuntime"

import { NoOrganization, Ready, SessionState, SignedOut } from "@inventory/access-contract/Session/SessionState.read"
import { OrganizationChoice } from "@inventory/access-contract/Session/values/OrganizationChoice.value"
import { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import {
  SwitchRefused,
  accountChangeCompleted,
  askedWhenChangedElsewhere,
  changedAccountHere,
  confirmingAccount,
  refreshSession,
  reloadStalePage,
  session,
  sessionView,
  signedInAsked,
  stalePage,
  switchOrganization,
  switching
} from "@inventory/access-web/Session/Session.atoms"
import {
  sessionEnded,
  signInAs,
  signInWithPassword,
  signOut,
  signedOutHere,
  wasSignedIn
} from "@inventory/access-web/Session/Session.browser"
import { changedKey } from "@inventory/access-web/Session/Session.data"
import type { SessionFailure } from "@inventory/access-web/Session/Session.runtime"
import { SessionUnreadable } from "@inventory/access-web/Session/Session.runtime"
import { SessionRefused } from "@inventory/access-web/Session/values/SessionRefused.value"
import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { beforeOwnSwitch } from "@inventory/client/Member.atoms"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"
import { StorageTwin } from "@inventory/ui/StorageTwin"

import { makeRegistry } from "../Fixtures.ts"

const auth = vi.hoisted(() => ({
  calls: Array<string>(),
  credentials: Array<Credentials>(),
  switches: Array<string>(),
  switchGate: Array<Deferred.Deferred<void>>(),
  refuseSwitch: false,
  refuseSignOut: false,
  refuseSignIn: false,
  challenge: false,
  wrongPassword: false
}))
const refused = BetterAuthRefused.make({ status: O.none(), sentence: O.some("Refused") })
/** Better Auth's answer ({@link BetterAuthRefused}) to a wrong email or password, with its own text, which the app never shows. */
const wrongPassword = BetterAuthRefused.make({
  status: O.some(401),
  code: O.some("INVALID_EMAIL_OR_PASSWORD"),
  sentence: O.some("Invalid email or password")
})
/** What the app says of {@link refused}, which came with no answer: never Better Auth's "Refused". */
const unreached = "The server could not be reached. Check the connection and try again."
vi.mock("@beep/better-auth/Client", () => ({
  betterAuthClient: {
    preload: Effect.void,
    setActiveOrganization: (id) =>
      Effect.suspend(() => {
        auth.switches.push(id)
        return O.match(A.head(auth.switchGate), { onNone: () => Effect.void, onSome: Deferred.await }).pipe(
          Effect.andThen(auth.refuseSwitch ? Effect.fail(refused) : Effect.void)
        )
      }),
    signOut: Effect.suspend(() => {
      auth.calls.push("SignOut")
      return auth.refuseSignOut ? Effect.fail(refused) : Effect.void
    }),
    currentUsername: Effect.succeedNone,
    claimUsername: () => Effect.void,
    signInUsername: () => Effect.succeed(SignInOutcome.cases.SignedIn.make({})),
    verifySecondFactor: () => Effect.void,
    requestCode: () => Effect.void,
    redeemCode: () => Effect.succeed(SignInOutcome.cases.SignedIn.make({})),
    requestVerification: () => Effect.void,
    verifyEmail: () => Effect.void,
    requestPasswordReset: () => Effect.void,
    resetPassword: () => Effect.void,
    requestEmailChange: () => Effect.void,
    changeEmail: () => Effect.void,
    signIn: (credentials) =>
      Effect.suspend((): Effect.Effect<SignInOutcome, BetterAuthRefused> => {
        auth.calls.push("SignIn")
        auth.credentials.push(credentials)
        if (auth.challenge) return Effect.succeed(SignInOutcome.cases.SecondFactorAsked.make({ methods: ["totp"] }))
        return auth.refuseSignIn
          ? Effect.fail(auth.wrongPassword ? wrongPassword : refused)
          : Effect.succeed(SignInOutcome.cases.SignedIn.make({}))
      }),
    signUp: () => Effect.void,
    createOrganization: () => Effect.void
  } satisfies BetterAuthClient
}))
const route = vi.hoisted(() => ({ to: Array<string>(), exits: Array<string>() }))
vi.mock("@inventory/ui/Route.browser", () => ({
  leaveApp: (at: string) => route.exits.push(at),
  navigate: (at: string) => route.to.push(at)
}))
const server = vi.hoisted(() => ({
  answer: "",
  pending: Array<Deferred.Deferred<Response, HttpClientError.HttpClientError>>(),
  asked: Array<RequestInfo | URL>()
}))
vi.mock("@inventory/client/Http.browser", () => ({
  request: (input: RequestInfo | URL) =>
    Effect.suspend(() => {
      server.asked.push(input)
      return O.match(A.head(server.pending), {
        onNone: () => Effect.sync(() => new Response(server.answer)),
        onSome: Deferred.await
      })
    })
}))

/** A page where {@link StorageTwin} writes to `shared` for every tab and `tab` for this one. */
const openPage = (page: { readonly shared: Record<string, string>; readonly tab: Record<string, string> }) => {
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), {
      localStorage: StorageTwin.storageOf(page.shared),
      sessionStorage: StorageTwin.storageOf(page.tab)
    })
  )
}

const features = SignInFeatures.make({ testAccounts: O.none(), pwnedPasswordCheck: false })
const email = Result.getOrThrow(AccountEmail.decodeResult("dana@example.com"))
const organizationId = OrganizationId.make("org_prairie")
const dana = Ready.make({
  email,
  features,
  actor: Member.make({
    id: MemberId.make("mem_dana"),
    name: DisplayName.make("dana"),
    role: "admin",
    organizationId,
    organizationName: DisplayName.make("prairie")
  }),
  organizations: [
    OrganizationChoice.make({ id: organizationId, memberId: O.none(), name: DisplayName.make("Prairie") })
  ]
})
const nobody = SignedOut.make({ features })
const inNoOrganization = NoOrganization.make({ email, organizations: [], features })

const settled = AtomRegistry.getResult(session, { suspendOnWaiting: true })

/** The {@link session} on a fresh page, optionally listening for changes through {@link askedWhenChangedElsewhere}. */
const askedOnce = Effect.fnUntraced(function* (input: {
  readonly answer: SessionState
  readonly heard: boolean
}): Effect.fn.Return<AtomRegistry.AtomRegistry, S.SchemaError | SessionFailure, Scope.Scope> {
  server.answer = yield* SessionState.FromJson.encodeEffect(input.answer)
  const registry = yield* makeRegistry()
  yield* AtomRegistry.mount(registry, session)
  if (input.heard) yield* AtomRegistry.mount(registry, askedWhenChangedElsewhere)
  yield* settled(registry)
  return registry
})

const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

afterEach(() => {
  vi.unstubAllGlobals()
  server.asked.length = 0
  route.to.length = 0
  route.exits.length = 0
  auth.calls.length = 0
  auth.credentials.length = 0
  auth.switches.length = 0
  auth.switchGate.length = 0
  auth.refuseSwitch = false
  auth.refuseSignOut = false
  auth.refuseSignIn = false
  auth.challenge = false
  auth.wrongPassword = false
  server.pending.length = 0
  vi.restoreAllMocks()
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
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SessionFailure, Scope.Scope> {
      const shared: Record<string, string> = R.empty<string, string>()
      openPage({ shared, tab: {} })
      const noOrganization = yield* askedOnce({ answer: inNoOrganization, heard: false }).pipe(
        Effect.map((registry) => registry.get(sessionView)),
        Effect.scoped
      )
      expect(noOrganization.status).toBe("NoOrganization")
      assertSome(noOrganization.email, email)
      assertNone(noOrganization.actor)
      expect(shared).toEqual({ "signed-in": "yes" })
      const signedOut = yield* askedOnce({ answer: nobody, heard: false }).pipe(
        Effect.map((registry) => registry.get(sessionView)),
        Effect.scoped
      )
      expect(signedOut.status).toBe("SignedOut")
      assertNone(signedOut.email)
      assertNone(signedOut.actor)
      expect(shared).toEqual({})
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
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SessionFailure, Scope.Scope> {
      const tab: Record<string, string> = R.empty<string, string>()
      openPage({ shared: {}, tab })
      vi.stubGlobal("window", Object.assign(window, { location: { pathname: "/items", search: "?search=oak" } }))
      const registry = yield* askedOnce({ answer: dana, heard: false })
      server.answer = yield* SessionState.FromJson.encodeEffect(nobody)
      const subscribe = registry.subscribe.bind(registry)
      const unsubscribe = vi.fn()
      vi.spyOn(registry, "subscribe").mockImplementation((atom, listener, options) => {
        const stop = subscribe(atom, listener, options)
        return () => {
          stop()
          if (atom === stalePage) unsubscribe()
        }
      })
      registry.refresh(session)
      const stale = yield* AtomRegistry.toStream(registry, stalePage).pipe(
        Stream.filterMap(Filter.fromPredicateOption((stale) => stale)),
        Stream.runHead
      )
      expect(unsubscribe).toHaveBeenCalledTimes(1)
      expect(O.map(stale, ({ ended }) => ended)).toEqual(O.some(true))
      registry.set(reloadStalePage, undefined)
      expect(tab).toEqual({ "session-ended": "mem_dana/org_prairie\n/items?search=oak" })
      expect(route.exits).toEqual(["/"])
    })
  )

  it.live(
    "keeps settings mounted while refreshing an account without an organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SessionFailure, Scope.Scope> {
      openPage({ shared: {}, tab: {} })
      const registry = yield* askedOnce({ answer: inNoOrganization, heard: false })
      registry.set(refreshSession, undefined)
      expect(registry.get(session).waiting).toBe(true)
      const current = registry.get(sessionView)
      expect(current.status).toBe("NoOrganization")
      assertSome(current.email, email)
      const refreshed = yield* settled(registry)
      expect(refreshed).toEqual(inNoOrganization)
    })
  )

  it.live(
    "keeps an empty member line when the account had no organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SessionFailure, Scope.Scope> {
      const tab: Record<string, string> = R.empty<string, string>()
      openPage({ shared: {}, tab })
      vi.stubGlobal("window", Object.assign(window, { location: { pathname: "/items", search: "?search=oak" } }))
      const registry = yield* askedOnce({ answer: inNoOrganization, heard: false })
      server.answer = yield* SessionState.FromJson.encodeEffect(nobody)
      registry.refresh(session)
      yield* Effect.repeat(Effect.yieldNow, { until: () => A.isReadonlyArrayNonEmpty(route.exits) })
      expect(tab).toEqual({ "session-ended": "\n/items?search=oak" })
      expect(sessionEnded()).toBe(true)
      expect(route.exits).toEqual(["/"])
    })
  )

  it.live.each([
    ["mem_dana/org_prairie\n/items?search=oak", ["/items?search=oak"]],
    ["mem_dana/org_prairie\n/items?search=oak\nextra", ["/items?search=oak"]],
    ["mem_marcus/org_prairie\n/items?search=oak", []],
    ["mem_dana/org_northline\n/items", []],
    ["mem_dana/org_prairie\n//elsewhere.example/items", []],
    ["mem_dana/org_prairie\nitems", []],
    ["mem_dana/org_prairie", []],
    ["/items", []]
  ] as const)(
    "is read as %j by Dana in Prairie: the page is taken to %j, and it is forgotten",
    Effect.fnUntraced(function* ([text, to]: readonly [string, ReadonlyArray<string>]): Effect.fn.Return<
      void,
      S.SchemaError | SessionFailure,
      Scope.Scope
    > {
      const tab: Record<string, string> = R.singleton("session-ended", text)
      openPage({ shared: {}, tab })
      yield* askedOnce({ answer: dana, heard: false })
      expect(route.to).toEqual(to)
      expect(tab).toEqual({})
    })
  )
})

describe("who is signed in changed, said under inventory:signed-in-changed in the storage every tab shares", () => {
  it("is named inventory:signed-in-changed, the key of the storage event other tabs hear", () => {
    expect(changedKey).toBe("inventory:signed-in-changed")
  })

  it.live(
    "is heard from another tab as a storage event of that key, and the session is asked again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SessionFailure, Scope.Scope> {
      openPage({ shared: {}, tab: {} })
      vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }))
      const registry = yield* askedOnce({ answer: nobody, heard: true })
      const pending = yield* Deferred.make<Response, HttpClientError.HttpClientError>()
      server.pending.push(pending)
      window.dispatchEvent(Object.assign(new Event("storage"), { key: "signed-in" }))
      expect(server.asked.length).toBe(1)
      window.dispatchEvent(Object.assign(new Event("storage"), { key: "inventory:signed-in-changed" }))
      yield* Effect.repeat(Effect.yieldNow, { until: () => server.asked.length === 2 })
      const response = yield* SessionState.FromJson.encodeEffect(inNoOrganization)
      yield* Deferred.succeed(pending, new Response(response))
      const answer = yield* settled(registry)
      expect(answer).toEqual(inNoOrganization)
      expect(server.asked.length).toBe(2)
    })
  )

  it.effect(
    "a sign-out forgets signed-in, keeps signed-out-here as yes, and says a new UUID v4 as plain text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SessionRefused | ChunkNotLoaded> {
      const shared: Record<string, string> = R.singleton("signed-in", "yes")
      const tab: Record<string, string> = R.empty<string, string>()
      openPage({ shared, tab })
      yield* signOut
      expect(R.keys(shared)).toEqual(["inventory:signed-in-changed"])
      expect(shared["inventory:signed-in-changed"]).toMatch(uuidV4)
      expect(tab).toEqual({ "signed-out-here": "yes" })
      expect(route.exits).toEqual(["/"])
    })
  )

  it.effect(
    "signing in as another account forgets signed-out-here, and says a new value each time",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SessionRefused | ChunkNotLoaded> {
      const shared: Record<string, string> = R.empty<string, string>()
      const tab: Record<string, string> = R.singleton("signed-out-here", "yes")
      openPage({ shared, tab })
      yield* signInAs({ email, password: Redacted.make("a password"), forgetProgress: Effect.void })
      const first = shared["inventory:signed-in-changed"]
      yield* signInAs({ email, password: Redacted.make("a password"), forgetProgress: Effect.void })
      expect(tab).toEqual({})
      expect(first).toMatch(uuidV4)
      expect(shared["inventory:signed-in-changed"]).toMatch(uuidV4)
      expect(shared["inventory:signed-in-changed"]).not.toBe(first)
      expect(route.exits).toEqual(["/", "/"])
    })
  )
})

it.live(
  "preserves a return path when storage refuses to forget it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SessionFailure, Scope.Scope> {
    const tab = Object.freeze({ "session-ended": "mem_dana/org_prairie\n/items" })
    openPage({ shared: {}, tab })
    expect(sessionEnded()).toBe(true)
    yield* askedOnce({ answer: dana, heard: false })
    expect(route.to).toEqual([])
    expect(tab["session-ended"]).toBe("mem_dana/org_prairie\n/items")
  })
)

/**
 * A browser that refuses every write to both storages (a full disk, blocked site data): a frozen record refuses each
 * `setItem` and `removeItem` by throwing, as the browser does. What the session keeps there is a hint, so a refusal
 * changes nothing the person sees: who is signed in is still read, and signing out ({@link signOut}) or signing in
 * as another account ({@link signInAs}) still leaves the page.
 */
describe("a browser that refuses every write to its storage", () => {
  it.live(
    "still reads who is signed in, and nobody, when it cannot keep either",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SessionFailure, Scope.Scope> {
      const shared = Object.freeze({})
      openPage({ shared, tab: Object.freeze({}) })
      const signedIn = yield* askedOnce({ answer: dana, heard: false }).pipe(
        Effect.map((registry) => registry.get(sessionView)),
        Effect.scoped
      )
      expect(signedIn.status).toBe("Ready")
      expect(shared).toEqual({})
      const kept = Object.freeze({ "signed-in": "yes" })
      openPage({ shared: kept, tab: Object.freeze({}) })
      const signedOut = yield* askedOnce({ answer: nobody, heard: false }).pipe(
        Effect.map((registry) => registry.get(sessionView)),
        Effect.scoped
      )
      expect(signedOut.status).toBe("SignedOut")
      expect(kept).toEqual({ "signed-in": "yes" })
    })
  )

  it.effect(
    "a sign-out still leaves the page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SessionRefused | ChunkNotLoaded> {
      const shared = Object.freeze({ "signed-in": "yes" })
      const tab = Object.freeze({})
      openPage({ shared, tab })
      yield* signOut
      expect(route.exits).toEqual(["/"])
      expect(shared).toEqual({ "signed-in": "yes" })
      expect(tab).toEqual({})
    })
  )

  it.effect(
    "signing in as another account still leaves the page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SessionRefused | ChunkNotLoaded> {
      const shared = Object.freeze({})
      const tab = Object.freeze({ "signed-out-here": "yes" })
      openPage({ shared, tab })
      yield* signInAs({ email, password: Redacted.make("a password"), forgetProgress: Effect.void })
      expect(auth.calls).toEqual(["SignOut", "SignIn"])
      expect(route.exits).toEqual(["/"])
      expect(shared).toEqual({})
      expect(tab).toEqual({ "signed-out-here": "yes" })
    })
  )

  it.live(
    "a deliberate account change locks the previous member without a stale-page notice",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SessionFailure, Scope.Scope> {
      openPage({ shared: {}, tab: {} })
      const registry = yield* askedOnce({ answer: dana, heard: false })
      registry.set(accountChangeCompleted, undefined)
      expect(registry.get(changedAccountHere)).toBe(true)
      expect(registry.get(signedInAsked)).toBe(true)
      assertNone(registry.get(stalePage))
      expect(route.exits).toEqual([])
    })
  )

  it.live(
    "discards an in-flight signed-out answer during proof and accepts the restored member",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SessionFailure, Scope.Scope> {
      openPage({ shared: {}, tab: {} })
      const registry = yield* askedOnce({ answer: dana, heard: false })
      const pending = yield* Deferred.make<Response, HttpClientError.HttpClientError>()
      server.pending.push(pending)
      registry.refresh(session)
      yield* Effect.repeat(Effect.yieldNow, { until: () => server.asked.length === 2 })
      registry.set(confirmingAccount, true)
      const signedOut = yield* SessionState.FromJson.encodeEffect(nobody)
      yield* Deferred.succeed(pending, new Response(signedOut))
      const duringProof = yield* settled(registry)
      expect(duringProof).toEqual(dana)
      assertNone(registry.get(stalePage))
      expect(route.exits).toEqual([])
      server.pending.length = 0
      registry.set(confirmingAccount, false)
      registry.set(refreshSession, undefined)
      const afterProof = yield* settled(registry)
      expect(afterProof).toEqual(dana)
      assertNone(registry.get(stalePage))
      expect(server.asked.length).toBe(3)
    })
  )

  it.effect(
    "opens the verifier before announcing a completed test-account switch",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SessionRefused | ChunkNotLoaded> {
      const shared: Record<string, string> = {}
      openPage({ shared, tab: {} })
      auth.challenge = true
      const forget = vi.fn()
      yield* signInAs({
        email,
        password: Redacted.make("fixture"),
        forgetProgress: Effect.sync(() => {
          forget()
        })
      })
      expect(forget).not.toHaveBeenCalled()
      expect(route.exits).toEqual(["/sign-in/second-factor"])
      expect(shared[changedKey]).toBeUndefined()
      expect(signedOutHere()).toBe(true)
    })
  )

  it.live(
    "a page whose session ended is still reloaded when where it was cannot be kept",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SessionFailure, Scope.Scope> {
      const tab = Object.freeze({})
      openPage({ shared: Object.freeze({}), tab })
      vi.stubGlobal("window", Object.assign(window, { location: { pathname: "/items", search: "?search=oak" } }))
      const registry = yield* askedOnce({ answer: dana, heard: false })
      server.answer = yield* SessionState.FromJson.encodeEffect(nobody)
      registry.refresh(session)
      const stale = yield* AtomRegistry.toStream(registry, stalePage).pipe(
        Stream.filterMap(Filter.fromPredicateOption((stale) => stale)),
        Stream.runHead
      )
      expect(O.map(stale, ({ ended }) => ended)).toEqual(O.some(true))
      registry.set(reloadStalePage, undefined)
      expect(route.exits).toEqual(["/"])
      expect(tab).toEqual({})
    })
  )
})

it.live(
  "releases the registry and browser listener on a failed fixture exit",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    openPage({ shared: {}, tab: {} })
    vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }))
    const removed = vi.spyOn(window, "removeEventListener")
    const started = yield* Deferred.make<AtomRegistry.AtomRegistry>()
    const cleaning = Effect.gen(function* () {
      const registry = yield* askedOnce({ answer: nobody, heard: true })
      yield* Deferred.succeed(started, registry)
      return yield* refused
    }).pipe(Effect.scoped, Effect.exit)
    const exit = yield* cleaning
    assertExitFailure(exit, Cause.fail(refused))
    const registry = yield* Deferred.await(started)
    expect(registry.getNodes().size).toBe(0)
    expect(removed.mock.calls).toContainEqual(["storage", expect.any(Function)])
  })
)

it.effect(
  "mounts the cross-tab atom without browser globals",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const registry = yield* makeRegistry()
    yield* AtomRegistry.mount(registry, askedWhenChangedElsewhere)
    expect(server.asked).toEqual([])
    assertNone(registry.get(stalePage))
  })
)

it.effect(
  "replaces the account even when the preliminary sign-out is refused",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthRefused | SessionRefused | ChunkNotLoaded> {
    openPage({ shared: {}, tab: { "signed-out-here": "yes" } })
    auth.refuseSignOut = true
    const account = { email, password: Redacted.make("a password") }
    yield* signInAs({ ...account, forgetProgress: Effect.void })
    expect(auth.calls).toEqual(["SignOut", "SignIn"])
    expect(Eq.equals(A.head(auth.credentials), O.some(Credentials.make(account)))).toBe(true)
    expect(route.exits).toEqual(["/"])
    yield* signInWithPassword(account)
    expect(auth.calls).toEqual(["SignOut", "SignIn", "SignIn"])
    expect(Eq.equals(A.get(auth.credentials, 1), O.some(Credentials.make(account)))).toBe(true)
  })
)

it.effect.each(["replacement sign-in", "SignOut"])(
  "a refused %s keeps the page and stored keys",
  Effect.fnUntraced(function* (action: string): Effect.fn.Return<void> {
    const shared = { "signed-in": "yes" }
    const tab = { "signed-out-here": "yes" }
    openPage({ shared, tab })
    auth.refuseSignIn = true
    auth.refuseSignOut = true
    const result = yield* Effect.result(
      action === "SignOut"
        ? signOut
        : signInAs({ email, password: Redacted.make("a password"), forgetProgress: Effect.void })
    )
    assertFailure(result, SessionRefused.make({ reason: unreached }))
    expect(auth.calls).toEqual(action === "SignOut" ? ["SignOut"] : ["SignOut", "SignIn"])
    expect(shared).toEqual({ "signed-in": "yes" })
    expect(tab).toEqual({ "signed-out-here": "yes" })
    expect(route.exits).toEqual([])
  })
)

it.effect(
  "a test account the menu could not sign in as is said in its own sentence, never the sign-in page's",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    openPage({ shared: { "signed-in": "yes" }, tab: {} })
    auth.refuseSignOut = true
    auth.refuseSignIn = true
    auth.wrongPassword = true
    const result = yield* Effect.result(
      signInAs({
        email: Result.getOrThrow(AccountEmail.decodeResult("marcus@example-works.test")),
        password: Redacted.make("a password"),
        forgetProgress: Effect.void
      })
    )
    assertFailure(
      result,
      SessionRefused.make({
        reason: "That account could not be signed in. Try again, or sign out and sign in with its email."
      })
    )
    expect(route.exits).toEqual([])
  })
)

it.effect(
  "a sign-in as another account refused after the sign-out went through lands signed out, and says so to the other tabs",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, SessionRefused | ChunkNotLoaded> {
    const shared: Record<string, string> = R.singleton("signed-in", "yes")
    const tab: Record<string, string> = R.empty<string, string>()
    openPage({ shared, tab })
    auth.refuseSignIn = true
    yield* signInAs({ email, password: Redacted.make("a password"), forgetProgress: Effect.void })
    expect(auth.calls).toEqual(["SignOut", "SignIn"])
    expect(R.keys(shared)).toEqual(["inventory:signed-in-changed"])
    expect(shared["inventory:signed-in-changed"]).toMatch(uuidV4)
    expect(tab).toEqual({ "signed-out-here": "yes" })
    expect(route.exits).toEqual(["/"])
  })
)

describe("a switch of organization locks until the session answers", () => {
  const north = OrganizationId.make("org_north")
  const inNorth = Ready.make(
    Struct.assign(dana, { actor: Member.make(Struct.assign(dana.actor, { organizationId: north })) })
  )
  /**
   * A page signed in as Dana, with {@link switchOrganization}, {@link switching} and {@link signedInAsked} mounted
   * and Better Auth holding its answer.
   */
  const heldSwitch = Effect.fnUntraced(function* (): Effect.fn.Return<
    { readonly registry: AtomRegistry.AtomRegistry; readonly gate: Deferred.Deferred<void> },
    S.SchemaError | SessionFailure,
    Scope.Scope
  > {
    openPage({ shared: {}, tab: {} })
    const registry = yield* askedOnce({ answer: dana, heard: false })
    yield* AtomRegistry.mount(registry, signedInAsked)
    yield* AtomRegistry.mount(registry, switching)
    yield* AtomRegistry.mount(registry, switchOrganization)
    const gate = yield* Deferred.make<void>()
    auth.switchGate.push(gate)
    registry.set(switchOrganization, north)
    yield* Effect.repeat(Effect.yieldNow, { until: () => auth.switches.length === 1 })
    return { registry, gate }
  })

  it.live(
    "keeps writes held when a session read settles as the original member while Better Auth has not answered",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | SessionFailure | SwitchRefused,
      Scope.Scope
    > {
      const { gate, registry } = yield* heldSwitch()
      expect([registry.get(switching), registry.get(signedInAsked)]).toEqual([true, true])
      registry.refresh(session)
      const before = yield* settled(registry)
      expect(before).toEqual(dana)
      expect([registry.get(switching), registry.get(signedInAsked)]).toEqual([true, true])
      server.answer = yield* SessionState.FromJson.encodeEffect(inNorth)
      yield* Deferred.succeed(gate, undefined)
      yield* AtomRegistry.getResult(registry, switchOrganization, { suspendOnWaiting: true })
      const after = yield* settled(registry)
      expect(after).toEqual(inNorth)
      expect([registry.get(switching), registry.get(signedInAsked)]).toEqual([false, false])
    })
  )

  it.live(
    "waits for the switch under way when another organization is picked meanwhile, and asks Better Auth once",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | SessionFailure | SwitchRefused,
      Scope.Scope
    > {
      const { gate, registry } = yield* heldSwitch()
      registry.set(switchOrganization, OrganizationId.make("org_east"))
      yield* Effect.yieldNow
      expect(auth.switches).toEqual([north])
      server.answer = yield* SessionState.FromJson.encodeEffect(inNorth)
      yield* Deferred.succeed(gate, undefined)
      yield* AtomRegistry.getResult(registry, switchOrganization, { suspendOnWaiting: true })
      const after = yield* settled(registry)
      expect(auth.switches).toEqual([north])
      expect(after).toEqual(inNorth)
      expect(registry.get(switching)).toBe(false)
    })
  )

  it.live(
    "opens the picker again when Better Auth refuses the switch",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SessionFailure, Scope.Scope> {
      auth.refuseSwitch = true
      const { gate, registry } = yield* heldSwitch()
      yield* Deferred.succeed(gate, undefined)
      const result = yield* Effect.result(
        AtomRegistry.getResult(registry, switchOrganization, { suspendOnWaiting: true })
      )
      assertFailure(result, SwitchRefused.make({ reason: unreached }))
      expect([registry.get(switching), registry.get(signedInAsked)]).toEqual([false, false])
    })
  )
})

const pendingSession = Effect.fnUntraced(function* (): Effect.fn.Return<
  {
    readonly pending: Deferred.Deferred<Response, HttpClientError.HttpClientError>
    readonly registry: AtomRegistry.AtomRegistry
  },
  never,
  Scope.Scope
> {
  const pending = yield* Deferred.make<Response, HttpClientError.HttpClientError>()
  server.pending.push(pending)
  const registry = yield* makeRegistry()
  yield* AtomRegistry.mount(registry, session)
  return { pending, registry }
})

it.live(
  "cancels the old successful body and releases its lock when the session is refreshed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SessionFailure, Scope.Scope> {
    openPage({ shared: {}, tab: {} })
    const { pending, registry } = yield* pendingSession()
    const reading = yield* Deferred.make<void>()
    const cancelling = yield* Deferred.make<void>()
    const gate = new TransformStream<Uint8Array, Uint8Array>()
    const reader = yield* Effect.acquireRelease(
      Effect.sync(() => gate.readable.getReader()),
      (held) => Effect.sync(() => held.releaseLock())
    )
    const writer = yield* Effect.acquireRelease(
      Effect.sync(() => gate.writable.getWriter()),
      (held) => Effect.sync(() => held.releaseLock())
    )
    const finishCancel = yield* Effect.cached(Effect.promise(() => writer.close()))
    yield* Effect.addFinalizer(() => finishCancel)
    const cancel = vi.fn(() => {
      Deferred.doneUnsafe(cancelling, Effect.void)
      return reader.closed
    })
    const stream = new ReadableStream<Uint8Array>(
      {
        pull: () => {
          Deferred.doneUnsafe(reading, Effect.void)
        },
        cancel
      },
      { highWaterMark: 0 }
    )
    yield* Deferred.succeed(pending, new Response(stream))
    yield* Deferred.await(reading)

    server.pending.length = 0
    server.answer = yield* SessionState.FromJson.encodeEffect(dana)
    registry.set(refreshSession, undefined)
    yield* Deferred.await(cancelling)
    expect(cancel).toHaveBeenCalledTimes(1)
    expect(stream.locked).toBe(false)
    yield* finishCancel
    const replacement = yield* settled(registry)
    expect(replacement).toEqual(dana)
    expect(stream.locked).toBe(false)
  })
)

it.live(
  "ends an interrupted read whose body's cancel never settles, and the refreshed session answers",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SessionFailure, Scope.Scope> {
    const logged: Array<string> = []
    const previous = pageRuntime()
    const runtime = ManagedRuntime.make(
      Layer.mergeAll(
        Logger.layer([Logger.make(({ message }) => logged.push(String(message)))]),
        Layer.succeed(References.MinimumLogLevel, "Debug")
      )
    )
    installPageRuntime(runtime)
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => installPageRuntime(previous)).pipe(Effect.andThen(runtime.disposeEffect))
    )
    openPage({ shared: {}, tab: {} })
    const { pending, registry } = yield* pendingSession()
    const reading = yield* Deferred.make<void>()
    const cancels: Array<"cancel"> = []
    const stream = new ReadableStream<Uint8Array>(
      {
        pull: () => {
          Deferred.doneUnsafe(reading, Effect.void)
        },
        // The end of a stream nobody closes: it never comes, so this cancel never finishes.
        cancel: () => {
          cancels.push("cancel")
          return new TransformStream<Uint8Array, Uint8Array>().readable.getReader().closed
        }
      },
      { highWaterMark: 0 }
    )
    yield* Deferred.succeed(pending, new Response(stream))
    yield* Deferred.await(reading)
    server.pending.length = 0
    server.answer = yield* SessionState.FromJson.encodeEffect(dana)
    registry.set(refreshSession, undefined)
    const replacement = yield* settled(registry)
    expect(replacement).toEqual(dana)
    expect(cancels).toEqual(["cancel"])
    expect(stream.locked).toBe(false)
    // The old read ends once the bound has passed: its cancellation is said at Debug, and it waits no longer.
    const ended = () => A.some(logged, Str.includes("could not be cancelled in time"))
    yield* Effect.repeat(Effect.yieldNow, { until: ended }).pipe(Effect.timeout("3 seconds"), Effect.orDie)
  })
)

it.live(
  "says an unreadable session within the bound when the HTTP error body's cancel never settles",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { pending, registry } = yield* pendingSession()
    // The end of a stream nobody closes: it never comes, so this cancel never finishes.
    const stream = new ReadableStream({ cancel: () => new TransformStream().readable.getReader().closed })
    yield* Deferred.succeed(pending, new Response(stream, { status: 403 }))
    const result = yield* Effect.result(settled(registry)).pipe(Effect.timeout("3 seconds"), Effect.orDie)
    assertFailure(result, SessionUnreadable.make({}))
  })
)

it.live(
  "keeps the actor's display name when its UTF-8 bytes cross chunks",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SessionFailure, Scope.Scope> {
    openPage({ shared: {}, tab: {} })
    const { pending, registry } = yield* pendingSession()
    const name = DisplayName.make("Dána")
    const answer = Ready.make(Struct.assign(dana, { actor: Member.make(Struct.assign(dana.actor, { name })) }))
    const json = yield* SessionState.FromJson.encodeEffect(answer)
    const encoder = new TextEncoder()
    const bytes = encoder.encode(json)
    const leadingByte = A.findFirstIndex(bytes, (byte) => byte === 0xc3)
    const split = O.getOrThrow(leadingByte) + 1
    expect(bytes[split]).toBe(0xa1)
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.subarray(0, split))
        controller.enqueue(bytes.subarray(split))
        controller.close()
      }
    })
    yield* Deferred.succeed(pending, new Response(stream))
    const settledAnswer = yield* settled(registry)
    assertSome(
      O.map(SessionState.actorOf(settledAnswer), (actor) => actor.name),
      name
    )
    expect(stream.locked).toBe(false)
  })
)

it.live(
  "keeps a ready view while refreshing and shows the failure beside the retained answer",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SessionFailure, Scope.Scope> {
    openPage({ shared: {}, tab: {} })
    const registry = yield* askedOnce({ answer: dana, heard: false })
    const pending = yield* Deferred.make<Response, HttpClientError.HttpClientError>()
    server.pending.push(pending)
    registry.refresh(session)
    const shown = registry.get(sessionView)
    expect(shown.status).toBe("Ready")
    assertSome(shown.actor, dana.actor)
    assertNone(shown.error)
    yield* Deferred.succeed(pending, new Response(null, { status: 500 }))
    const result = yield* Effect.result(settled(registry))
    assertFailure(result, SessionUnreadable.make({}))
    const failed = registry.get(sessionView)
    expect(failed.status).toBe("Ready")
    assertSome(failed.actor, dana.actor)
    expect(O.isSome(failed.error)).toBe(true)
  })
)

it.live(
  "waits for the original member's work before asking Better Auth to switch",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SessionFailure | SwitchRefused, Scope.Scope> {
    openPage({ shared: {}, tab: {} })
    const registry = yield* askedOnce({ answer: dana, heard: false })
    const cleaning = yield* Deferred.make<void>()
    const cleaned = yield* Deferred.make<void>()
    registry.set(beforeOwnSwitch, [Deferred.succeed(cleaning, undefined).pipe(Effect.andThen(Deferred.await(cleaned)))])
    const answer = yield* Deferred.make<Response, HttpClientError.HttpClientError>()
    server.pending.push(answer)
    const chosen = OrganizationId.make("org_north")
    const switched = Ready.make(
      Struct.assign(dana, { actor: Member.make(Struct.assign(dana.actor, { organizationId: chosen })) })
    )
    const json = yield* SessionState.FromJson.encodeEffect(switched)
    yield* AtomRegistry.mount(registry, switchOrganization)
    registry.set(switchOrganization, chosen)

    yield* Deferred.await(cleaning)
    expect(auth.switches).toEqual([])
    expect(server.asked).toHaveLength(1)
    yield* Deferred.succeed(cleaned, undefined)
    yield* Effect.repeat(Effect.yieldNow, { until: () => server.asked.length === 2 })
    expect(auth.switches).toEqual([chosen])
    yield* Deferred.succeed(answer, new Response(json))
    yield* AtomRegistry.getResult(registry, switchOrganization, { suspendOnWaiting: true })
    const replacement = yield* settled(registry)
    expect(replacement).toEqual(switched)
  })
)

it.live.each(["malformed JSON", "wrong shape", "transport failure"])(
  "keeps the existing failure for %s",
  Effect.fnUntraced(function* (defect: string): Effect.fn.Return<void, never, Scope.Scope> {
    const { pending, registry } = yield* pendingSession()
    const offline = new HttpClientError.HttpClientError({
      reason: new HttpClientError.TransportError({
        request: HttpClientRequest.get("http://localhost/api/v1/identity/session"),
        cause: "offline"
      })
    })
    if (defect === "transport failure") yield* Deferred.fail(pending, offline)
    else yield* Deferred.succeed(pending, new Response(defect === "malformed JSON" ? "{" : "{}"))
    const result = yield* Effect.result(settled(registry))
    assertFailure(result, defect === "transport failure" ? offline : SessionUnreadable.make({}))
  })
)

it.live.each(["absent", "cancelled", "cannot cancel"])(
  "keeps an unreadable session failure when the HTTP error body is %s",
  Effect.fnUntraced(function* (body: string): Effect.fn.Return<void, never, Scope.Scope> {
    const { pending, registry } = yield* pendingSession()
    const cancel = vi.fn()
    if (body === "cannot cancel") cancel.mockRejectedValue("cancel refused")
    const stream = new ReadableStream({ cancel })
    yield* Deferred.succeed(pending, new Response(body === "absent" ? null : stream, { status: 403 }))
    const result = yield* Effect.result(settled(registry))
    assertFailure(result, SessionUnreadable.make({}))
    expect(cancel).toHaveBeenCalledTimes(body === "absent" ? 0 : 1)
  })
)

it.effect(
  "starts one decoder on the installed runtime before a held answer and logs a failed switch read there",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SessionFailure | SwitchRefused, Scope.Scope> {
    const spans: Array<string> = []
    const console = yield* Console.Console
    const previous = pageRuntime()
    const runtime = ManagedRuntime.make(
      Layer.mergeAll(
        Layer.succeed(
          Tracer.Tracer,
          Tracer.make({
            span: (options) => {
              spans.push(options.name)
              return Tracer.nativeTracer.span(options)
            }
          })
        ),
        Logger.layer([Logger.consoleLogFmt]),
        Layer.succeed(Console.Console, console),
        Layer.succeed(References.MinimumLogLevel, "Debug")
      )
    )
    installPageRuntime(runtime)
    yield* Effect.addFinalizer(() =>
      Effect.sync(() => installPageRuntime(previous)).pipe(Effect.andThen(runtime.disposeEffect))
    )
    // Re-evaluate the module exactly as a fresh page does.
    vi.resetModules()
    const fresh = yield* Effect.tryPromise({
      try: () => import("@inventory/access-web/Session/Session.atoms"),
      catch: () => SessionUnreadable.make({})
    })
    const page = yield* Effect.tryPromise({
      try: () => import("@beep/browser/PageRuntime"),
      catch: () => SessionUnreadable.make({})
    })
    const previousFresh = page.pageRuntime()
    page.installPageRuntime(runtime)
    yield* Effect.addFinalizer(() => Effect.sync(() => page.installPageRuntime(previousFresh)))
    openPage({ shared: {}, tab: {} })
    const held = yield* Deferred.make<Response, HttpClientError.HttpClientError>()
    server.pending.push(held)
    const registry = yield* makeRegistry()
    yield* AtomRegistry.mount(registry, fresh.session)
    yield* Effect.repeat(Effect.yieldNow, {
      until: () => A.contains(spans, "Session.loadDecoder") && server.asked.length === 1
    })
    expect(spans).toEqual(["Session.loadDecoder"])
    const answered = yield* Deferred.isDone(held)
    expect(answered).toBe(false)
    const json = yield* SessionState.FromJson.encodeEffect(dana)
    yield* Deferred.succeed(held, new Response(json))
    const answer = yield* AtomRegistry.getResult(registry, fresh.session, { suspendOnWaiting: true })
    expect(answer).toEqual(dana)
    const refusedAnswer = yield* Deferred.make<Response, HttpClientError.HttpClientError>()
    server.pending.splice(0, 1, refusedAnswer)
    yield* Deferred.succeed(refusedAnswer, new Response(null, { status: 503 }))
    yield* AtomRegistry.mount(registry, fresh.switchOrganization)
    registry.set(fresh.switchOrganization, organizationId)
    yield* AtomRegistry.getResult(registry, fresh.switchOrganization, { suspendOnWaiting: true })
    expect(spans).toEqual(["Session.loadDecoder"])
    const lines = yield* TestConsole.logLines
    expect(lines).toContainEqual(
      expect.stringContaining("The session could not be read after a switch; it is asked again")
    )
  })
)
