/**
 * The app's own root atoms and session: what the page holds from its start, and what it does when who is signed in is
 * asked again. The same member: everything stays, the page drawn with them all along. Anybody else, another
 * organization, nobody: the page is left with a full page load, never having been theirs. And what was typed, chosen or
 * open in it is one member's.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import type * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as TestClock from "effect/testing/TestClock"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { vi } from "vitest"

import { makeDemoBrowser, makeSessionBrowser } from "@beep/better-auth/Client"
import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"
import { readerTags } from "@beep/locale/LocaleTag"
import { browserTimeZone } from "@beep/locale/ReaderRequest"

import { Ready, SessionState, SignedOut } from "@inventory/access-contract/Session/SessionState.read"
import { DemoSession } from "@inventory/access-contract/Session/values/DemoSession.value"
import { demoPaths } from "@inventory/access-contract/Session/values/DemoTicket.value"
import { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { ColumnPick } from "@inventory/catalog-contract/Import/values/ColumnPick.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import * as MatchColumn from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
import { Event as ActCounted } from "@inventory/catalog-domain/Import/events/ActCounted.event"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import { suggestionPassTwins } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import type { ReviewActEntry } from "@inventory/catalog-web/Draft/values/ReviewActEntry.value"
import { ActWaiting } from "@inventory/catalog-web/Draft/values/ReviewActEntry.value"
import type { Query } from "@inventory/client/Api.runtime"
import type { NotSentElsewhere } from "@inventory/client/Member.runtime"
import type { NotSignedIn } from "@inventory/kernel/AccessError"
import { AccessReason } from "@inventory/kernel/AccessError"
import { Invariant } from "@inventory/kernel/Invariant"
import type { Member } from "@inventory/kernel/Member"
import { MemberKey } from "@inventory/kernel/Member"
import type { SessionVerdict } from "@inventory/kernel/SessionLookup"
import { KnowledgeModelStoresMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import type { HostedModelsShape } from "@inventory/model-app/Models"
import type { UsageMemberApi } from "@inventory/usage-domain/UsageMember.api"

import type { TestOrganization } from "../support/page.ts"
import {
  answerAt,
  failAt,
  inNoOrganization,
  inNoOrganizationAs,
  inNoOrganizationWithAuthenticator,
  nobody,
  openPage,
  organizationName,
  pageStart,
  signedInAs
} from "../support/page.ts"
import { openRoot, settle } from "../support/root.ts"
import type { SessionFiles } from "../support/session.ts"
import { importSession } from "../support/session.ts"

// Better Auth's client, as the app loads it: a switch of organization the server takes, or refuses.
// A switch the test holds (`hold`) is answered when the test says.
// Read when the app first loads the client, which a test does after this line has run.
const auth: {
  readonly refuses: MutableRef.MutableRef<boolean>
  readonly hold: MutableRef.MutableRef<O.Option<Deferred.Deferred<void>>>
} = { refuses: MutableRef.make(false), hold: MutableRef.make(O.none()) }
vi.doMock("@beep/better-auth/Client", () => ({
  makeSessionBrowser,
  makeDemoBrowser,
  memberPasskeys: {
    add: () => Effect.die(Invariant.make({ message: "Only a person can choose to register a passkey." }))
  },
  betterAuthClient: {
    currentUsername: Effect.succeedNone,
    claimUsername: () => Effect.void,
    signInUsername: () => Effect.void,
    // Read as the session's module loads; no test here signs in or out through Better Auth.
    signOut: Effect.void,
    signIn: () => Effect.void,
    setActiveOrganization: () =>
      Effect.suspend(() =>
        MutableRef.get(auth.refuses)
          ? Effect.fail(BetterAuthRefused.make({ status: O.some(403), sentence: O.some("Not a member.") }))
          : auth.hold.pipe(
              MutableRef.get,
              O.match({
                // Never within the press: Better Auth's answer comes over the network.
                onNone: () => Effect.callback((resume) => queueMicrotask(() => resume(Effect.void))),
                onSome: Deferred.await
              })
            )
      )
  }
}))

interface LoadedPage {
  readonly page: ReturnType<typeof openPage>
  readonly session: SessionFiles
  readonly member: typeof import("@inventory/client/Member.atoms")
  readonly registry: AtomRegistry.AtomRegistry
  readonly onPurpose: ReadonlyArray<string>
  readonly who: () => O.Option<MemberKey>
  readonly asked: () => boolean
  readonly ask: () => void
  readonly view: () => import("@inventory/access-web/Session/values/SessionView.value").SessionView
  readonly pick: (organization: string) => void
}

/** A member's key as the page holds it, from its text (`mem_dana/org_prairie`). */
const keyOf = (text: string): O.Option<MemberKey> => O.some(MemberKey.make(text))

/** A page of the app: its modules loaded afresh, its root registry made, and the session asked for the first time. */
const load = (options: Parameters<typeof openPage>[0]) =>
  Effect.suspend(() => {
    const page = openPage(options)
    vi.resetModules()
    return Effect.all(
      [
        Effect.promise(() => import("../../../src/web/Runtime/Page.runtime.ts")),
        importSession,
        Effect.promise(() => import("@inventory/client/Member.atoms")),
        Effect.promise(() => import("@inventory/client/Member.runtime")),
        Effect.promise(() => import("@inventory/ui/Route.data"))
      ],
      { concurrency: "unbounded" }
    ).pipe(
      Effect.map(([root, session, member, memberRuntime, route]) => ({
        page,
        root,
        session,
        member,
        memberRuntime,
        route
      }))
    )
  }).pipe(
    Effect.flatMap(
      Effect.fnUntraced(function* (loaded): Effect.fn.Return<LoadedPage, never, Scope.Scope> {
        const registry = yield* openRoot({ rootRegistry: loaded.root.rootRegistry, api: Layer.empty })
        withPerson({ registry, session: loaded.session })
        const onPurpose: Array<string> = []
        window.addEventListener(loaded.route.leavingApp, () => onPurpose.push("left on purpose"))
        const who = () => registry.get(loaded.member.memberKey)
        const asked = () => registry.get(loaded.member.whoIsSignedInAsked)
        const ask = () => loaded.memberRuntime.askWhoIsSignedIn(registry)
        const view = () => registry.get(loaded.session.sessionView)
        /** The person picks another organization in the sidebar. */
        const pick = (organization: string) => {
          registry.mount(loaded.session.switchOrganization)
          registry.set(loaded.session.switchOrganization, organization)
        }
        return {
          page: loaded.page,
          session: loaded.session,
          member: loaded.member,
          registry,
          onPurpose,
          who,
          asked,
          ask,
          view,
          pick
        }
      })
    ),
    Effect.tap(() => settle)
  )

/**
 * Whether the person presses Reload the moment the page says it is no longer theirs. True for the tests that hold
 * what a left page leaves behind; the stale page's own tests turn it off and press themselves.
 */
const pressesAtOnce = MutableRef.make(true)

/** The person at the page: Reload is pressed as soon as it is offered, while `pressesAtOnce` says so. */
const withPerson = (page: { readonly registry: AtomRegistry.AtomRegistry; readonly session: SessionFiles }): void => {
  page.registry.subscribe(page.session.stalePage, (stale) => {
    stale.pipe(
      O.filter(() => MutableRef.get(pressesAtOnce)),
      O.map(() => page.registry.set(page.session.reloadStalePage, undefined))
    )
  })
}

/** The same page, with its first answer given. */
const loadAs: {
  (answer: string): (options: Parameters<typeof openPage>[0]) => Effect.Effect<LoadedPage, never, Scope.Scope>
  (options: Parameters<typeof openPage>[0], answer: string): Effect.Effect<LoadedPage, never, Scope.Scope>
} = dual(
  2,
  Effect.fnUntraced(function* (
    options: Parameters<typeof openPage>[0],
    answer: string
  ): Effect.fn.Return<LoadedPage, never, Scope.Scope> {
    const t = yield* load(options)
    answerAt(t.page, 0, answer, 200)
    yield* AtomRegistry.getResult(t.registry, t.session.session, { suspendOnWaiting: true }).pipe(Effect.orDie)
    return t
  })
)

/** The address the page is at. */
const here = () => `${window.location.pathname}${window.location.search}`

describe("opening a private demo from an email", () => {
  const features = SignInFeatures.make({
    testAccounts: O.none(),
    pwnedPasswordCheck: false,
    signUp: "Closed",
    demoLinks: O.some(true),
    passkey: O.some(true)
  })
  const expected = "mem_dana/org_prairie"
  interface DemoVisit {
    readonly registry: AtomRegistry.AtomRegistry
    readonly entry: typeof import("../../../src/web/Shell/DemoEntry.atoms.ts")
    readonly sample: typeof import("@inventory/catalog-web/Upload/DemoSample.atoms")
  }
  const visit = Effect.fnUntraced(function* (input: {
    readonly firstUse: boolean
    readonly member: string
  }): Effect.fn.Return<DemoVisit, never, Scope.Scope> {
    const visitor = yield* SessionState.FromJson.encodeEffect(SignedOut.make({ features })).pipe(Effect.orDie)
    const t = yield* loadAs({ ...pageStart(), at: "/" + demoPaths.fragment + Str.repeat(32)("ab") }, visitor)
    const [entry, sample] = yield* Effect.all(
      [
        Effect.promise(() => import("../../../src/web/Shell/DemoEntry.atoms.ts")),
        Effect.promise(() => import("@inventory/catalog-web/Upload/DemoSample.atoms"))
      ],
      { concurrency: "unbounded" }
    )
    const receipt = yield* S.encodeEffect(S.fromJsonString(DemoSession))(
      DemoSession.make({ firstUse: input.firstUse, member: MemberKey.make(input.member) })
    ).pipe(Effect.orDie)
    const { registry } = t
    registry.subscribe(entry.demoReady, (ready) => registry.set(entry.enterDemo, ready), { immediate: true })
    const unmountButton = registry.mount(entry.openDemo)
    expect(window.location.hash).toBe("")
    registry.set(entry.openDemo, false)
    yield* settle
    expect(t.page.asked).toHaveLength(1)
    expect(registry.get(entry.demoRedemption)).toBe("Idle")

    registry.set(entry.openDemo, true)
    yield* settle
    const sent = () => A.map(t.page.asked, (request) => [request.method, request.path])
    const sessionRead = ["GET", "/api/v1/identity/session"]
    const redemption = ["POST", "/api/auth" + demoPaths.redeem]
    expect(registry.get(entry.demoRedemption)).toBe("Opening")
    expect(sent()).toEqual([sessionRead, redemption])
    // Opening replaces the button. The request stays active beyond the registry's 400 ms idle timeout.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    yield* Effect.sync(unmountButton).pipe(
      Effect.andThen(settle),
      Effect.andThen(
        Effect.sync(() => {
          vi.advanceTimersByTime(1000)
        })
      ),
      Effect.andThen(settle),
      Effect.ensuring(
        Effect.sync(() => {
          vi.useRealTimers()
        })
      )
    )
    expect(registry.get(entry.openDemo).waiting).toBe(true)
    answerAt(t.page, 1, receipt, 200)
    yield* AtomRegistry.getResult(registry, entry.openDemo, { suspendOnWaiting: true }).pipe(Effect.orDie)
    yield* settle
    expect(registry.get(entry.demoRedemption)).toBe("Opened")
    expect(sent()).toEqual([sessionRead, redemption, sessionRead])
    expect(registry.get(entry.demoEntered)).toBe(false)
    assertNone(registry.get(sample.demoSampleFor))
    const answer = yield* SessionState.FromJson.decodeEffect(signedInAs({ who: "Dana", organization: "Prairie" })).pipe(
      Effect.orDie
    )
    assertTrue(SessionState.guards.Ready(answer))
    const ready = Ready.make({
      actor: answer.actor,
      organizations: answer.organizations,
      email: answer.email,
      features
    })
    const body = yield* SessionState.FromJson.encodeEffect(ready).pipe(Effect.orDie)
    answerAt(t.page, 2, body, 200)
    yield* AtomRegistry.getResult(registry, t.session.session, { suspendOnWaiting: true }).pipe(Effect.orDie)
    yield* settle
    return { registry, entry, sample }
  })

  it.effect(
    "offers the sample once to the member who first opened the link, even if they skip the passkey",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { entry, sample, registry } = yield* visit({ firstUse: true, member: expected })
      expect(registry.get(entry.demoEntered)).toBe(true)
      expect(registry.get(entry.demoClosed)).toBe(false)
      registry.set(entry.dismissDemo, undefined)
      expect(registry.get(entry.demoClosed)).toBe(true)
      expect(registry.get(sample.demoSampleFor)).toEqual(keyOf(expected))
      expect(sample.claimDemoSample({ registry, member: MemberKey.make(expected) })).toBe(true)
      registry.set(entry.enterDemo, true)
      assertNone(registry.get(sample.demoSampleFor))
    })
  )

  it.effect(
    "leaves a returning member's existing workspace alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { entry, sample, registry } = yield* visit({ firstUse: false, member: expected })
      expect(registry.get(entry.demoClosed)).toBe(true)
      assertNone(registry.get(sample.demoSampleFor))
    })
  )

  it.effect(
    "starts nothing if the session answers for a different organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { entry, sample, registry } = yield* visit({ firstUse: true, member: "mem_dana/org_northline" })
      expect(registry.get(entry.demoEntered)).toBe(false)
      expect(registry.get(entry.demoClosed)).toBe(false)
      assertNone(registry.get(sample.demoSampleFor))
    })
  )
})

describe("the page's start", () => {
  it.effect(
    "leaves the session headers empty for preload reuse and sends the zone and selected preview on API reads",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadAs({ ...pageStart() }, nobody)
      const http = yield* Effect.promise(() => import("../../../src/web/Runtime/OfThisPage.rules.ts"))
      const request = yield* Effect.promise(() => import("effect/http/HttpClientRequest"))
      const headers = http.withReaderHeaders(request.get("/api/v1/imports/open")).pipe(
        Effect.provideService(AtomRegistry.AtomRegistry, t.registry),
        Effect.map((sent) => sent.headers)
      )
      expect(A.map(t.page.asked, (request) => request.headers)).toEqual([{}])
      t.registry.set(t.session.readerLanguage, readerTags.preview)
      const preview = yield* headers
      expect(preview["x-reader-time-zone"]).toBe(browserTimeZone())
      expect(preview["x-reader-preview"]).toBe(readerTags.preview)
      t.registry.set(t.session.readerLanguage, readerTags.spanish)
      expect((yield* headers)["x-reader-preview"]).toBeUndefined()
    })
  )

  it.effect(
    "keeps the current language when a session refresh omits Content-Language",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* load({ ...pageStart() })
      t.registry.set(t.session.readerLanguage, readerTags.spanish)
      answerAt(t.page, 0, nobody, 200)
      yield* AtomRegistry.getResult(t.registry, t.session.session).pipe(Effect.orDie)
      expect(t.registry.get(t.session.readerLanguage)).toBe(readerTags.spanish)
    })
  )
  it.effect(
    "holds this tab's lock with nobody signed in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadAs({ ...pageStart() }, nobody)
      expect(t.view().status).toBe("SignedOut")
      expect(A.map(t.page.locks, (name) => A.headNonEmpty(Str.split(name, ":")))).toEqual([
        "inventory-tab",
        "inventory-taking"
      ])
    })
  )

  it.effect(
    "asks the session once, and again when who is signed in is asked",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadAs({ ...pageStart() }, signedInAs({ who: "Dana", organization: "Prairie" }))
      expect([t.page.asked.length, t.who(), t.asked()]).toEqual([1, keyOf("mem_dana/org_prairie"), false])
      t.ask()
      yield* settle
      expect([t.page.asked.length, t.asked()]).toEqual([2, true])
    })
  )
})

describe("who is signed in, asked again", () => {
  it.effect(
    "the same member: they stay signed in and drawn all along, and nothing is left",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadAs({ ...pageStart() }, signedInAs({ who: "Dana", organization: "Prairie" }))
      const drawn: Array<string> = []
      const members: Array<O.Option<MemberKey>> = []
      t.registry.subscribe(t.session.sessionView, (view) => drawn.push(view.status))
      t.registry.subscribe(t.member.member, () => members.push(t.who()))
      t.ask()
      yield* settle
      expect([t.who(), t.view().status]).toEqual([keyOf("mem_dana/org_prairie"), "Ready"])
      answerAt(t.page, 1, signedInAs({ who: "Dana", organization: "Prairie" }), 200)
      yield* settle
      expect([t.who(), t.asked(), t.page.left]).toEqual([keyOf("mem_dana/org_prairie"), false, []])
      expect(A.filter(drawn, (status) => status !== "Ready")).toEqual([])
      expect(A.filter(members, (who) => !O.contains(who, MemberKey.make("mem_dana/org_prairie")))).toEqual([])
    })
  )

  it.effect(
    "anybody else, another organization, nobody or no organization: the page is left, and never theirs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      for (const answer of [
        signedInAs({ who: "Marcus", organization: "Prairie" }),
        signedInAs({ who: "Dana", organization: "Northline" }),
        nobody,
        inNoOrganization
      ]) {
        const t = yield* loadAs({ ...pageStart() }, signedInAs({ who: "Dana", organization: "Prairie" }))
        const members: Array<O.Option<MemberKey>> = []
        t.registry.subscribe(t.member.member, () => members.push(t.who()))
        t.ask()
        yield* settle
        answerAt(t.page, 1, answer, 200)
        yield* settle
        // Left on purpose (nothing asks first), and until it has gone: nobody else's, and nothing is sent.
        expect([t.page.left, t.onPurpose]).toEqual([["/"], ["left on purpose"]])
        expect([t.who(), t.asked(), t.view().status]).toEqual([keyOf("mem_dana/org_prairie"), true, "Ready"])
        expect(A.filter(members, (who) => !O.contains(who, MemberKey.make("mem_dana/org_prairie")))).toEqual([])
      }
    })
  )

  it.effect(
    "says so first, and is left only when the person presses Reload",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      MutableRef.set(pressesAtOnce, false)
      yield* Effect.addFinalizer(() => Effect.sync(() => MutableRef.set(pressesAtOnce, true)))
      const { sayError } = yield* Effect.promise(() => import("@inventory/client/SayError.rules"))
      const { NotSignedIn } = yield* Effect.promise(() => import("@inventory/kernel/AccessError"))
      for (const [answer, sentence] of [
        [
          signedInAs({ who: "Marcus", organization: "Prairie" }),
          "You are signed in as someone else in this browser. Reload to carry on as them."
        ],
        [nobody, "Reload the page. If it happens again, sign in again."]
      ] as const) {
        const t = yield* loadAs({ ...pageStart() }, signedInAs({ who: "Dana", organization: "Prairie" }))
        t.ask()
        yield* settle
        answerAt(t.page, 1, answer, 200)
        yield* settle
        const stale = t.registry.get(t.session.stalePage)
        assertTrue(O.isSome(stale))
        // Not left, still Dana's, and nothing is certain: nothing is written as whoever is signed in now.
        expect([t.page.left, t.who(), t.asked()]).toEqual([[], keyOf("mem_dana/org_prairie"), true])
        const said = sayError(
          NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}), cause: stale.value.cause }),
          {
            fields: {}
          }
        )
        expect([said.title, said.sentence]).toEqual(["We could not tell who you are", sentence])
        t.registry.set(t.session.reloadStalePage, undefined)
        yield* settle
        expect([t.page.left, t.onPurpose]).toEqual([["/"], ["left on purpose"]])
      }
    })
  )

  it.effect(
    "a page the browser brings back after it was left is loaded again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadAs({ ...pageStart() }, signedInAs({ who: "Dana", organization: "Prairie" }))
      t.ask()
      yield* settle
      answerAt(t.page, 1, nobody, 200)
      yield* settle
      window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }))
      expect(t.page.reloads.times).toBe(1)
    })
  )

  it.effect(
    "not answered: the member stays, nothing is certain, and it is asked again when the connection is back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadAs({ ...pageStart() }, signedInAs({ who: "Dana", organization: "Prairie" }))
      t.ask()
      yield* settle
      failAt(t.page, 1)
      yield* settle
      expect([t.who(), t.view().status, t.asked(), O.isNone(t.view().error)]).toEqual([
        keyOf("mem_dana/org_prairie"),
        "Ready",
        true,
        false
      ])
      window.dispatchEvent(new Event("online"))
      yield* settle
      answerAt(t.page, 2, signedInAs({ who: "Dana", organization: "Prairie" }), 200)
      yield* settle
      expect([t.page.asked.length, t.asked(), O.isNone(t.view().error), t.page.left]).toEqual([3, false, true, []])

      t.ask()
      yield* settle
      failAt(t.page, 3)
      yield* settle
      yield* TestClock.adjust("29999 millis")
      yield* settle
      expect(t.page.asked.length).toBe(4)
      yield* TestClock.adjust("1 millis")
      yield* settle
      expect([t.page.asked.length, t.asked()]).toEqual([5, true])
    })
  )

  it.effect(
    "asked by somebody signing in where nobody was: the page goes on, as theirs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadAs({ ...pageStart() }, nobody)
      t.registry.mount(t.session.refreshSession)
      t.registry.set(t.session.refreshSession, undefined)
      yield* settle
      expect(t.view().status).toBe("Loading")
      answerAt(t.page, 1, signedInAs({ who: "Marcus", organization: "Prairie" }), 200)
      yield* settle
      expect([t.who(), t.page.left]).toEqual([keyOf("mem_marcus/org_prairie"), []])
    })
  )
})

describe("the person's own switch of organization", () => {
  it.effect(
    "goes on without a page load, as the member there, and nothing is certain from the press until it has",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadAs({ ...pageStart() }, signedInAs({ who: "Dana", organization: "Prairie" }))
      t.pick("org_northline")
      expect([t.asked(), t.page.asked.length]).toEqual([true, 1])
      yield* settle
      answerAt(t.page, 1, signedInAs({ who: "Dana", organization: "Northline" }), 200)
      yield* settle
      expect([t.who(), t.asked(), t.page.left]).toEqual([keyOf("mem_dana/org_northline"), false, []])
    })
  )

  it.effect(
    "leaves what the address says of the organization behind: an import, a search, a filter",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      openPage({ ...pageStart() })
      const { addressInAnother } = yield* Effect.promise(() => import("../../../src/web/Shell/Shell.rules.ts"))
      const at: {
        (search: string): (pathname: string) => string
        (pathname: string, search: string): string
      } = dual(2, (pathname: string, search: string): string => addressInAnother({ pathname, search }))
      expect([at("/", "?import=5&step=review"), at("/items", "?search=oak&category=tools"), at("/people", "")]).toEqual(
        ["/", "/items", "/people"]
      )
    })
  )

  it.effect(
    "refused by the server: still the same member, and certain again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      MutableRef.set(auth.refuses, true)
      yield* Effect.addFinalizer(() => Effect.sync(() => MutableRef.set(auth.refuses, false)))
      const t = yield* loadAs({ ...pageStart() }, signedInAs({ who: "Dana", organization: "Prairie" }))
      t.pick("org_northline")
      yield* settle
      expect([t.who(), t.asked(), t.page.asked.length]).toEqual([keyOf("mem_dana/org_prairie"), false, 1])
    })
  )

  it.effect(
    "answered by somebody else's session in that organization: the page is left",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadAs({ ...pageStart() }, signedInAs({ who: "Dana", organization: "Prairie" }))
      t.pick("org_northline")
      yield* settle
      answerAt(t.page, 1, signedInAs({ who: "Marcus", organization: "Northline" }), 200)
      yield* settle
      expect([t.who(), t.page.left]).toEqual([keyOf("mem_dana/org_prairie"), ["/"]])
    })
  )
})

describe("a session found ended", () => {
  const ended = Effect.fnUntraced(function* (
    at: string
  ): Effect.fn.Return<ReturnType<typeof openPage>, never, Scope.Scope> {
    const t = yield* loadAs({ ...pageStart(), at }, signedInAs({ who: "Dana", organization: "Prairie" }))
    t.ask()
    yield* settle
    answerAt(t.page, 1, nobody, 200)
    yield* settle
    return t.page
  })

  it.effect(
    "takes its member back to where they were, once, and the sign-in page says they were signed out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const before = yield* ended("/?import=5&step=review")
      const t = yield* loadAs({ ...pageStart(), kept: before.kept, tab: before.tab }, nobody)
      expect(t.session.sessionEnded()).toBe(true)
      t.registry.mount(t.session.refreshSession)
      t.registry.set(t.session.refreshSession, undefined)
      yield* settle
      answerAt(t.page, 1, signedInAs({ who: "Dana", organization: "Prairie" }), 200)
      yield* settle
      expect([here(), t.session.sessionEnded()]).toEqual(["/?import=5&step=review", false])
    })
  )

  it.effect(
    "takes nobody else there: a search in the address is the person's own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const before = yield* ended("/items?search=oak")
      const t = yield* loadAs(
        {
          ...pageStart(),
          kept: before.kept,
          tab: before.tab
        },
        signedInAs({ who: "Marcus", organization: "Prairie" })
      )
      expect([here(), t.session.sessionEnded()]).toEqual(["/", false])
    })
  )
})

/** The members provided by `RowServer`. */
export interface RowServerShape {
  /** The rows read from the server. */
  readonly rows: Effect.Effect<string>
  /** The server's answer to a save. */
  readonly save: Effect.Effect<string>
}

/** What the rows read and the save reach in these tests. */
class RowServer extends Context.Service<RowServer, RowServerShape>()(
  "@inventory/app/test/web/Shell/session.test/RowServer"
) {}

/** The HTTP read and write used by both session fixtures. */
const rowServerLayer = ({
  client,
  HttpClientRequest
}: {
  readonly client: import("effect/http/HttpClient").HttpClient
  readonly HttpClientRequest: typeof import("effect/http/HttpClientRequest")
}): Layer.Layer<RowServer> =>
  Layer.sync(RowServer, () => {
    const rows: RowServerShape["rows"] = client.execute(HttpClientRequest.get("http://localhost/api/v1/items")).pipe(
      Effect.flatMap((response) => response.text),
      Effect.orDie
    )
    const save: RowServerShape["save"] = client
      .execute(HttpClientRequest.post("http://localhost/api/v1/items"))
      .pipe(Effect.as("saved"), Effect.orDie)
    return RowServer.of({ rows, save })
  })

describe("a write pressed on the page", () => {
  it.effect(
    "while who is signed in is asked again is never sent as somebody else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const page = openPage({ ...pageStart() })
      vi.resetModules()
      const [root, api, member, http, HttpClient, HttpClientRequest, HttpClientResponse] = yield* Effect.all(
        [
          Effect.promise(() => import("../../../src/web/Runtime/Page.runtime.ts")),
          Effect.promise(() => import("@inventory/client/Api.runtime")),
          Effect.promise(() => import("@inventory/client/Member.atoms")),
          Effect.promise(() => import("../../../src/web/Runtime/OfThisPage.rules.ts")),
          Effect.promise(() => import("effect/http/HttpClient")),
          Effect.promise(() => import("effect/http/HttpClientRequest")),
          Effect.promise(() => import("effect/http/HttpClientResponse"))
        ],
        { concurrency: "unbounded" }
      )
      const sent: Array<string> = []
      const answers = { status: 401 }
      const client = http.ofThisPage(
        HttpClient.make((request) =>
          Effect.sync(() => {
            sent.push(request.method)
            return HttpClientResponse.fromWeb(request, new Response(null, { status: answers.status }))
          })
        )
      )
      const layer = rowServerLayer({ client, HttpClientRequest })
      const save = api.makeApiAtoms(RowServer).write<void>()((one) => one.save, { reactivityKeys: O.none() })
      const registry = yield* openRoot({ rootRegistry: root.rootRegistry, api: layer })
      const sessionAtoms = yield* importSession
      withPerson({ registry, session: sessionAtoms })
      yield* settle
      answerAt(page, 0, signedInAs({ who: "Dana", organization: "Prairie" }), 200)
      yield* AtomRegistry.getResult(registry, sessionAtoms.session, { suspendOnWaiting: true }).pipe(Effect.orDie)
      registry.mount(save)
      // The server says nobody is signed in: who is signed in is asked again, once.
      registry.set(save, undefined)
      yield* settle
      expect([sent.length, page.asked.length, registry.get(member.whoIsSignedInAsked)]).toEqual([1, 2, true])
      answers.status = 200
      registry.set(save, undefined)
      yield* settle
      expect(sent.length).toBe(1)
      // Who is signed in cannot be read: still not sent. Any answer of the server's says it can be asked again.
      failAt(page, 1)
      yield* settle
      expect([sent.length, page.asked.length]).toEqual([1, 2])
      yield* client.execute(HttpClientRequest.get("http://localhost/api/v1/items")).pipe(Effect.orDie)
      yield* settle
      expect([sent.length, page.asked.length]).toEqual([2, 3])
      // Marcus: the page is left, and what Dana pressed was never sent.
      answerAt(page, 2, signedInAs({ who: "Marcus", organization: "Prairie" }), 200)
      yield* settle
      expect([sent, page.left]).toEqual([["POST", "GET"], ["/"]])
    })
  )
})

describe("what is typed, chosen or open", () => {
  it.effect(
    "is one member's: kept when the same member is asked again, and gone in another organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadAs({ ...pageStart() }, signedInAs({ who: "Dana", organization: "Prairie" }))
      const [addPerson, uploading, assistant, UploadState, progress] = yield* Effect.all(
        [
          Effect.promise(() => import("@inventory/access-web/People/People.atoms")),
          Effect.promise(() => import("@inventory/catalog-web/Upload/Upload.atoms")),
          Effect.promise(() => import("@inventory/catalog-web/Assistant/TableAssistant.atoms")),
          Effect.promise(() => import("@inventory/catalog-web/Upload/Upload.state")),
          Effect.promise(() => import("@inventory/catalog-web/Upload/UploadProgress.atoms"))
        ],
        { concurrency: "unbounded" }
      )
      const { registry } = t
      /** A state of a screen that is drawn: what the person put in it, and whether it is there. */
      const held: {
        <A>(value: A): (atom: Atom.Writable<A>) => () => boolean
        <A>(atom: Atom.Writable<A>, value: A): () => boolean
      } = dual(2, <A>(atom: Atom.Writable<A>, value: A): (() => boolean) => {
        registry.mount(atom)
        registry.set(atom, value)
        return () => registry.get(atom) === value
      })
      const states = [
        held(addPerson.addOpen, true),
        held(uploading.uploadProblem, O.some("items.csv is no longer kept in this browser.")),
        held(assistant.assistantOf("Items"), { open: true, prompt: "Only oak" }),
        held(
          progress.uploadState,
          UploadState.State.cases.Failed.make({ fileName: "items.csv", step: "Save", message: "The network." })
        )
      ]
      t.ask()
      yield* settle
      answerAt(t.page, 1, signedInAs({ who: "Dana", organization: "Prairie" }), 200)
      yield* settle
      expect(A.map(states, (there) => there())).toEqual(A.map(states, () => true))
      t.pick("org_northline")
      yield* settle
      answerAt(t.page, 2, signedInAs({ who: "Dana", organization: "Northline" }), 200)
      yield* settle
      expect([t.who(), A.map(states, (there) => there())]).toEqual([
        keyOf("mem_dana/org_northline"),
        A.map(states, () => false)
      ])
    })
  )
})

describe("the workspace", () => {
  /** What the sign-in gate draws: the workspace, with the key it is drawn under (if any), or none for anything else. */
  const gate = Effect.fnUntraced(function* (t: {
    readonly registry: AtomRegistry.AtomRegistry
  }): Effect.fn.Return<O.Option<O.Option<string>>, never> {
    const { SignedIn } = yield* Effect.promise(() => import("../../../src/web/Shell/SignedIn.component.tsx"))
    const seen = MutableRef.make<React.ReactNode>(undefined)
    // The gate's own element, read where its hooks run; it is drawn only when it is not the workspace's.
    const Probe = (): React.ReactNode => {
      MutableRef.set(seen, SignedIn({ title: "Inventory import", children: "WORKSPACE" }))
      return null
    }
    ReactDOMServer.renderToStaticMarkup(
      React.createElement(RegistryContext, { value: t.registry }, React.createElement(Probe))
    )
    const drawn = MutableRef.get(seen)
    return React.isValidElement<{ readonly children?: React.ReactNode }>(drawn) &&
      A.contains(React.Children.toArray(drawn.props.children), "WORKSPACE")
      ? O.some(O.fromNullOr(drawn.key))
      : O.none()
  })

  it.effect(
    "stays drawn, the same one, while who is signed in is asked again and when it could not be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* load({ ...pageStart() })
      const first = yield* gate(t)
      expect(first).toEqual(O.none())
      answerAt(t.page, 0, signedInAs({ who: "Dana", organization: "Prairie" }), 200)
      yield* AtomRegistry.getResult(t.registry, t.session.session, { suspendOnWaiting: true }).pipe(Effect.orDie)
      const answered = yield* gate(t)
      t.ask()
      yield* settle
      const asking = yield* gate(t)
      failAt(t.page, 1)
      yield* settle
      const unread = yield* gate(t)
      expect([answered, asking, unread]).toEqual(A.makeBy(3, () => O.some(O.some("mem_dana/org_prairie"))))
    })
  )

  it.effect(
    "is another one, with nothing typed or open in it, in another organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadAs({ ...pageStart() }, signedInAs({ who: "Dana", organization: "Prairie" }))
      t.pick("org_northline")
      yield* settle
      answerAt(t.page, 1, signedInAs({ who: "Dana", organization: "Northline" }), 200)
      yield* settle
      const there = yield* gate(t)
      expect(there).toEqual(O.some(O.some("mem_dana/org_northline")))
    })
  )
})

interface BrowserWithServer {
  readonly page: ReturnType<typeof openPage>
  readonly registry: AtomRegistry.AtomRegistry
  readonly server: Record<"cookie", string> & {
    readonly done: ReadonlyArray<string>
    readonly named: ReadonlyArray<string>
  }
  readonly rows: Query<string, never>
  readonly save: Atom.AtomResultFn<void, string, NotSentElsewhere>
  readonly drawn: () => string
  readonly marcusSignsInElsewhere: (said: boolean) => void
  readonly api: typeof import("@inventory/client/Api.runtime")
  readonly member: typeof import("@inventory/client/Member.atoms")
  readonly memberRuntime: typeof import("@inventory/client/Member.runtime")
  readonly session: SessionFiles
}

/**
 * A page of the app with the API's client as the app makes it, on a server that keeps one cookie for the browser (whose
 * session it is) and refuses a request named for another member than the cookie's, as the Worker does. `done` is every
 * write the server made, and as whom; the rows are those of whoever the cookie is.
 */
const browserWithServer = Effect.fnUntraced(function* (): Effect.fn.Return<BrowserWithServer, never, Scope.Scope> {
  const page = openPage({ ...pageStart() })
  vi.resetModules()
  const [root, api, member, memberRuntime, session, http, HttpClient, HttpClientRequest, HttpClientResponse, Headers] =
    yield* Effect.all(
      [
        Effect.promise(() => import("../../../src/web/Runtime/Page.runtime.ts")),
        Effect.promise(() => import("@inventory/client/Api.runtime")),
        Effect.promise(() => import("@inventory/client/Member.atoms")),
        Effect.promise(() => import("@inventory/client/Member.runtime")),
        importSession,
        Effect.promise(() => import("../../../src/web/Runtime/OfThisPage.rules.ts")),
        Effect.promise(() => import("effect/http/HttpClient")),
        Effect.promise(() => import("effect/http/HttpClientRequest")),
        Effect.promise(() => import("effect/http/HttpClientResponse")),
        Effect.promise(() => import("effect/http/Headers"))
      ],
      { concurrency: "unbounded" }
    )
  const server = { cookie: "mem_dana/org_prairie", done: A.empty<string>(), named: A.empty<string>() }
  const client = http.ofThisPage(
    HttpClient.make((request) =>
      Effect.sync(() => {
        const pageMember = Headers.get(request.headers, "x-page-member")
        server.named.push(
          O.match(pageMember, {
            onNone: () => `${request.method} for nobody`,
            onSome: (named) => `${request.method} for ${named}`
          })
        )
        if (O.exists(pageMember, (named) => Str.isNonEmpty(named) && named !== server.cookie)) {
          return HttpClientResponse.fromWeb(request, new Response(null, { status: 401 }))
        }
        if (request.method !== "GET") server.done.push(`${request.method} as ${server.cookie}`)
        return HttpClientResponse.fromWeb(request, new Response(`rows of ${server.cookie}`, { status: 200 }))
      })
    )
  )
  const layer = rowServerLayer({ client, HttpClientRequest })
  const atoms = api.makeApiAtoms(RowServer)
  const rows = atoms.query((one) => one.rows, { keep: "Unwatched", reactivityKeys: O.none() })
  const save = atoms.write<void>()((one) => one.save, { reactivityKeys: O.none() })
  const registry = yield* openRoot({ rootRegistry: root.rootRegistry, api: layer })
  // Release held reads before disposal runs their atom finalizers.
  yield* Effect.addFinalizer(() => Effect.sync(api.forgetReads))
  const sessionAtoms = yield* importSession
  withPerson({ registry, session: sessionAtoms })
  yield* settle
  answerAt(page, 0, signedInAs({ who: "Dana", organization: "Prairie" }), 200)
  yield* AtomRegistry.getResult(registry, sessionAtoms.session, { suspendOnWaiting: true }).pipe(Effect.orDie)
  registry.mount(rows)
  registry.mount(save)
  yield* settle
  /** What the page draws of the rows. */
  const drawn = () => {
    const answer = AsyncResult.value(registry.get(rows))
    assertSome(answer, "rows of mem_dana/org_prairie")
    return answer.value
  }
  /** Another tab of the browser signs in as Marcus: the cookie is his, and that tab says so. */
  const marcusSignsInElsewhere = (said: boolean) => {
    server.cookie = "mem_marcus/org_prairie"
    page.kept[session.changedKey] = "another tab"
    if (said) window.dispatchEvent(Object.assign(new Event("storage"), { key: session.changedKey }))
  }
  return { page, registry, server, rows, save, drawn, marcusSignsInElsewhere, api, member, memberRuntime, session }
})

describe("the member a page names on its calls", () => {
  it.effect(
    "is nobody before anyone is signed in, and nobody where the page has no registry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      openPage({ ...pageStart() })
      vi.resetModules()
      const [root, http] = yield* Effect.all(
        [
          Effect.promise(() => import("../../../src/web/Runtime/Page.runtime.ts")),
          Effect.promise(() => import("../../../src/web/Runtime/OfThisPage.rules.ts"))
        ],
        { concurrency: "unbounded" }
      )
      const registry = yield* openRoot({ rootRegistry: root.rootRegistry, api: Layer.empty })
      // The session has not answered: the page is for nobody yet, so no member is named, not even an empty one.
      const forNobodyYet = yield* Effect.provideService(http.pageMemberNow, AtomRegistry.AtomRegistry, registry)
      assertNone(forNobodyYet)
      const withNoRegistry = yield* http.pageMemberNow
      assertNone(withNoRegistry)
    })
  )
})

describe("somebody else signed in in another tab of the browser", () => {
  it.effect(
    "is asked at once: what Dana presses is never sent as Marcus, and nothing of his is drawn as hers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* browserWithServer()
      expect(t.drawn()).toBe("rows of mem_dana/org_prairie")
      t.marcusSignsInElsewhere(true)
      expect([t.page.asked.length, t.registry.get(t.member.whoIsSignedInAsked)]).toEqual([2, true])
      // She presses Save, and the rows are read again, while who is signed in is asked.
      t.registry.set(t.save, undefined)
      t.registry.refresh(t.rows)
      yield* settle
      answerAt(t.page, 1, signedInAs({ who: "Marcus", organization: "Prairie" }), 200)
      yield* settle
      expect(t.page.left).toEqual(["/"])
      expect([t.server.done, t.drawn(), t.registry.get(t.member.memberKey)]).toEqual([
        [],
        "rows of mem_dana/org_prairie",
        keyOf("mem_dana/org_prairie")
      ])
    })
  )

  it.effect(
    "before this tab has heard of it: the server refuses what is named for Dana, and nothing is taken",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* browserWithServer()
      t.marcusSignsInElsewhere(false)
      t.registry.set(t.save, undefined)
      t.registry.refresh(t.rows)
      yield* settle
      // Both went named for Dana, were refused, and wait for who is signed in, which is asked once.
      expect([A.takeRight(t.server.named, 2), t.page.asked.length]).toEqual([
        ["POST for mem_dana/org_prairie", "GET for mem_dana/org_prairie"],
        2
      ])
      // Neither is said as failed meanwhile: the save is on its way, and the rows are Dana's, being read.
      expect([t.registry.get(t.save).waiting, AsyncResult.isFailure(t.registry.get(t.rows))]).toEqual([true, false])
      answerAt(t.page, 1, signedInAs({ who: "Marcus", organization: "Prairie" }), 200)
      yield* settle
      expect([t.page.left, t.server.done, t.drawn()]).toEqual([["/"], [], "rows of mem_dana/org_prairie"])
    })
  )

  it.effect(
    "as Dana again (the cookie changed back): what she pressed is sent once more, as her",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* browserWithServer()
      t.marcusSignsInElsewhere(false)
      t.registry.set(t.save, undefined)
      yield* settle
      t.server.cookie = "mem_dana/org_prairie"
      answerAt(t.page, 1, signedInAs({ who: "Dana", organization: "Prairie" }), 200)
      yield* settle
      expect([t.page.left, t.server.done]).toEqual([[], ["POST as mem_dana/org_prairie"]])
    })
  )

  it.effect(
    "is asked again when this tab is shown, or gains focus, after it was hidden",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadAs({ ...pageStart() }, signedInAs({ who: "Dana", organization: "Prairie" }))
      window.dispatchEvent(new Event("focus"))
      document.dispatchEvent(new Event("visibilitychange"))
      expect(t.page.asked.length).toBe(1)
      Object.assign(document, { visibilityState: "hidden" })
      document.dispatchEvent(new Event("visibilitychange"))
      Object.assign(document, { visibilityState: "visible" })
      document.dispatchEvent(new Event("visibilitychange"))
      expect(t.page.asked.length).toBe(2)
      Object.assign(document, { visibilityState: "hidden" })
      document.dispatchEvent(new Event("visibilitychange"))
      window.dispatchEvent(new Event("focus"))
      expect(t.page.asked.length).toBe(3)
      // Another key of the browser's storage is nobody's sign-in.
      window.dispatchEvent(Object.assign(new Event("storage"), { key: "theme" }))
      expect(t.page.asked.length).toBe(3)
    })
  )

  it.effect(
    "is told by this tab at its own switch, and when it finds the session ended",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadAs({ ...pageStart() }, signedInAs({ who: "Dana", organization: "Prairie" }))
      const said = () => t.page.kept[t.session.changedKey]
      expect(said()).toBeUndefined()
      t.pick("org_northline")
      yield* settle
      const atSwitch = said()
      answerAt(t.page, 1, signedInAs({ who: "Dana", organization: "Northline" }), 200)
      yield* settle
      t.ask()
      yield* settle
      answerAt(t.page, 2, nobody, 200)
      yield* settle
      expect(atSwitch).toBeDefined()
      expect([said() === atSwitch, t.page.left]).toEqual([false, ["/"]])
    })
  )
})

describe("the person's own switch, pressed while who is signed in is already asked", () => {
  it.effect(
    "is hers when that ask answers in the organization she chose: nothing is left, and nothing reloaded",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const held = yield* Deferred.make<void>()
      MutableRef.set(auth.hold, O.some(held))
      yield* Effect.addFinalizer(() => Effect.sync(() => MutableRef.set(auth.hold, O.none())))
      const t = yield* loadAs({ ...pageStart() }, signedInAs({ who: "Dana", organization: "Prairie" }))
      t.ask()
      yield* settle
      t.pick("org_northline")
      yield* settle
      // The server took the switch before the earlier ask: it answers her, in Northline, before the switch has.
      answerAt(t.page, 1, signedInAs({ who: "Dana", organization: "Northline" }), 200)
      yield* settle
      expect([t.page.left, t.who()]).toEqual([[], keyOf("mem_dana/org_northline")])
      yield* Deferred.succeed(held, undefined)
      MutableRef.set(auth.hold, O.none())
      yield* settle
      answerAt(t.page, 2, signedInAs({ who: "Dana", organization: "Northline" }), 200)
      yield* settle
      expect([t.page.left, t.who(), t.asked()]).toEqual([[], keyOf("mem_dana/org_northline"), false])
    })
  )

  it.effect(
    "answered there for somebody else's account: the page is left",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const held = yield* Deferred.make<void>()
      MutableRef.set(auth.hold, O.some(held))
      yield* Effect.addFinalizer(() => Effect.sync(() => MutableRef.set(auth.hold, O.none())))
      const t = yield* loadAs({ ...pageStart() }, signedInAs({ who: "Dana", organization: "Prairie" }))
      t.ask()
      yield* settle
      t.pick("org_northline")
      yield* settle
      answerAt(t.page, 1, signedInAs({ who: "Marcus", organization: "Northline" }), 200)
      yield* settle
      expect(t.page.left).toEqual(["/"])
      yield* Deferred.succeed(held, undefined)
      MutableRef.set(auth.hold, O.none())
    })
  )

  it.effect(
    "a write she pressed for the organization she left is said as not sent, in words",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const held = yield* Deferred.make<void>()
      MutableRef.set(auth.hold, O.some(held))
      yield* Effect.addFinalizer(() => Effect.sync(() => MutableRef.set(auth.hold, O.none())))
      const t = yield* browserWithServer()
      const { failureOf, sayError } = yield* Effect.promise(() => import("@inventory/client/SayError.rules"))
      const pick = () => {
        t.registry.mount(t.session.switchOrganization)
        t.registry.set(t.session.switchOrganization, "org_northline")
      }
      pick()
      yield* settle
      t.registry.set(t.save, undefined)
      yield* settle
      t.server.cookie = "mem_dana/org_northline"
      yield* Deferred.succeed(held, undefined)
      MutableRef.set(auth.hold, O.none())
      yield* settle
      answerAt(t.page, 1, signedInAs({ who: "Dana", organization: "Northline" }), 200)
      yield* settle
      const result = t.registry.get(t.save)
      expect(t.server.done).toEqual([])
      assertTrue(AsyncResult.isFailure(result))
      assertSome(O.map(failureOf(result.cause), sayError({ fields: {} })), {
        title: "That did not work",
        sentence:
          "You opened another organization before it was saved, so nothing was changed. Switch back to do it there.",
        problems: [],
        reference: O.none()
      })
    })
  )
})

describe("a read refused while the person switches organization", () => {
  it.effect(
    "is not taken where she went, and is read again when she is back: never left as being read for good",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* browserWithServer()
      const go = Effect.fnUntraced(function* (organization: TestOrganization): Effect.fn.Return<void, never> {
        t.registry.mount(t.session.switchOrganization)
        t.registry.set(t.session.switchOrganization, `org_${organizationName[organization]}`)
        t.server.cookie = `mem_dana/org_${organizationName[organization]}`
        // A read of the organization she is leaving goes out before the switch's own answer is back.
        t.registry.refresh(t.rows)
        yield* settle
        answerAt(t.page, t.page.asked.length - 1, signedInAs({ who: "Dana", organization }), 200)
        yield* settle
      })
      yield* go("Northline")
      expect([t.registry.get(t.member.memberKey), t.page.left]).toEqual([keyOf("mem_dana/org_northline"), []])
      const before = t.server.named.length
      yield* go("Prairie")
      expect(t.registry.get(t.member.memberKey)).toEqual(keyOf("mem_dana/org_prairie"))
      expect(A.contains(A.drop(t.server.named, before), "GET for mem_dana/org_prairie")).toBe(true)
      expect([t.drawn(), t.registry.get(t.rows).waiting]).toEqual(["rows of mem_dana/org_prairie", false])
    })
  )
})

describe("leaving the page", () => {
  it.effect(
    "lets every read the person held go from memory",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* browserWithServer()
      expect(t.api.heldReadMembers()).toEqual([keyOf("mem_dana/org_prairie")])
      t.memberRuntime.askWhoIsSignedIn(t.registry)
      yield* settle
      answerAt(t.page, 1, signedInAs({ who: "Marcus", organization: "Prairie" }), 200)
      yield* settle
      expect([t.page.left, t.api.heldReadMembers()]).toEqual([["/"], []])
    })
  )
})

describe("the screen of an account in no organization", () => {
  const otherAccount = inNoOrganizationAs("ada@example.com")

  it.effect(
    "is one account's: another account, or nobody, leaves it, so nobody waits under another's account",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      for (const answer of [otherAccount, nobody, signedInAs({ who: "Marcus", organization: "Prairie" })]) {
        const t = yield* loadAs({ ...pageStart() }, inNoOrganization)
        t.ask()
        yield* settle
        answerAt(t.page, 1, answer, 200)
        yield* settle
        expect(t.page.left).toEqual(["/"])
      }
      // The same account, once it is added to an organization: it goes on, as its member.
      const t = yield* loadAs({ ...pageStart() }, inNoOrganization)
      t.ask()
      yield* settle
      answerAt(t.page, 1, signedInAs({ who: "Dana", organization: "Prairie" }), 200)
      yield* settle
      expect([t.page.left, t.who()]).toEqual([[], keyOf("mem_dana/org_prairie")])
    })
  )

  const drawNoOrganization = Effect.fnUntraced(function* (
    answer: string
  ): Effect.fn.Return<string, never, Scope.Scope> {
    const t = yield* loadAs({ ...pageStart() }, answer)
    const { SignedIn } = yield* Effect.promise(() => import("../../../src/web/Shell/SignedIn.component.tsx"))
    const shell = yield* Effect.promise(() => import("../../../src/web/Shell/Shell.atoms.ts"))
    yield* AtomRegistry.getResult(t.registry, shell.developmentSignIn, { suspendOnWaiting: true }).pipe(Effect.orDie)
    yield* settle
    return ReactDOMServer.renderToStaticMarkup(
      React.createElement(
        RegistryContext,
        { value: t.registry },
        React.createElement(SignedIn, { title: "Inventory import", children: "WORKSPACE" })
      )
    )
  })

  it.effect(
    "says who adds the person to an organization and links to account settings, on both kinds of stage",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const withoutAuthenticator = yield* drawNoOrganization(inNoOrganization)
      expect(withoutAuthenticator).toContain("An operator or an admin adds you to an organization")
      expect(withoutAuthenticator).not.toContain("Create your organization")
      expect(withoutAuthenticator).toContain('href="/settings/profile">Settings</a>')

      const withAuthenticator = yield* drawNoOrganization(inNoOrganizationWithAuthenticator("operator@example.com"))
      expect(withAuthenticator).toContain("An operator or an admin adds you to an organization")
      expect(withAuthenticator).not.toContain("Create your organization")
      expect(withAuthenticator).toContain('href="/settings/profile">Settings</a>')
    })
  )
})

type CountRead = ReturnType<(typeof UsageMemberApi.Client)["Service"]["AllowanceToday"]["get"]>

interface BrowserWithModel {
  readonly catalogContext: HostedModelsShape["catalog"]
  readonly session: SessionFiles
  readonly page: ReturnType<typeof openPage>
  readonly registry: AtomRegistry.AtomRegistry
  readonly server: Record<"cookie", string> & {
    readonly named: ReadonlyArray<string>
    readonly readAs: ReadonlyArray<string>
  }
  readonly count: Query<Effect.Success<CountRead>, Effect.Error<CountRead>>
  readonly drawn: () => O.Option<Effect.Success<CountRead>>
  readonly marcusSignsInElsewhere: () => void
  readonly member: typeof import("@inventory/client/Member.atoms")
  readonly memberRuntime: typeof import("@inventory/client/Member.runtime")
}

/**
 * A page of the app with the usage model's member client as the page builds it (`usageClientOver`: the session's
 * client half included), over the protocol in process instead of the socket, to the usage model hosted in memory
 * behind the model Worker's own session (`modelsOn`). Its session lookup keeps one cookie for the browser and refuses
 * a call named for another member than the cookie's, as the one session lookup does. `named` is the page-member
 * header of every call the model was sent, and `readAs` the cookie of every call it let in.
 */
const browserWithModel = Effect.fnUntraced(function* (): Effect.fn.Return<BrowserWithModel, never, Scope.Scope> {
  const page = openPage({ ...pageStart() })
  vi.resetModules()
  const [
    root,
    api,
    member,
    memberRuntime,
    session,
    models,
    modelApp,
    lookups,
    errors,
    members,
    ids,
    memberApi,
    access,
    Domain,
    Headers,
    draftTwin,
    itemTwin,
    heldTwin
  ] = yield* Effect.all(
    [
      Effect.promise(() => import("../../../src/web/Runtime/Page.runtime.ts")),
      Effect.promise(() => import("@inventory/client/Api.runtime")),
      Effect.promise(() => import("@inventory/client/Member.atoms")),
      Effect.promise(() => import("@inventory/client/Member.runtime")),
      importSession,
      Effect.promise(() => import("../../../src/web/Runtime/Models.runtime.ts")),
      Effect.promise(() => import("@inventory/model-app/Models")),
      Effect.promise(() => import("@inventory/kernel/SessionLookup")),
      Effect.promise(() => import("@inventory/kernel/AccessError")),
      Effect.promise(() => import("@inventory/kernel/Member")),
      Effect.promise(() => import("@inventory/kernel/Ids")),
      Effect.promise(() => import("@inventory/usage-domain/UsageMember.api")),
      Effect.promise(() => import("@inventory/access-contract/Access.contract")),
      Effect.promise(() => import("@alchemy.run/domain")),
      Effect.promise(() => import("effect/http/Headers")),
      Effect.promise(() => import("@inventory/catalog-domain/Draft/DraftStore.memory")),
      Effect.promise(() => import("@inventory/catalog-domain/Item/ItemRowStore.memory")),
      Effect.promise(() => import("@inventory/catalog-domain/Item/HeldItems.memory"))
    ],
    { concurrency: "unbounded" }
  )
  const server = { cookie: "mem_dana/org_prairie", named: A.empty<string>(), readAs: A.empty<string>() }
  /** Who signs in on this browser, each by the cookie that is theirs ("mem_dana/org_prairie"). */
  const personOf = (id: string) =>
    members.Member.make({
      id: ids.MemberId.make(id),
      name: id,
      role: "admin",
      organizationId: ids.OrganizationId.make("org_prairie"),
      organizationName: "prairie"
    })
  const people = R.fromEntries([
    ["mem_dana/org_prairie", personOf("mem_dana")],
    ["mem_marcus/org_prairie", personOf("mem_marcus")]
  ])
  const memberOfCookie = (cookie: string) => R.get(people, cookie)
  const lookup = lookups.SessionLookup.of({
    verdictOf: Effect.fn("SessionLookup.verdictOf")(function* (headers): Effect.fn.Return<SessionVerdict, NotSignedIn> {
      const named = Headers.get(headers, access.pageMemberHeader)
      server.named.push(O.match(named, { onNone: () => "nobody", onSome: (page) => page }))
      const signedIn = yield* Effect.fromOption(memberOfCookie(server.cookie)).pipe(
        Effect.mapError(() => errors.NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
      )
      if (O.exists(named, (page) => page !== server.cookie)) {
        return yield* errors.NotSignedIn.make({
          detail: AccessReason.cases.AnotherMember.make({})
        })
      }
      server.readAs.push(server.cookie)
      const at = yield* DateTime.now
      return lookups.SessionVerdict.judged({
        member: signedIn,
        at,
        sessionEnds: O.none(),
        operator: false,
        impersonator: O.none()
      })
    }),
    memberNow: Effect.fn("SessionLookup.memberNow")(function* (asked): Effect.fn.Return<O.Option<Member>, never> {
      return yield* Effect.succeed(memberOfCookie(`${asked.id}/${asked.organizationId}`))
    }),
    operatorOf: lookups.noOperator
  })
  const built = yield* Layer.build(
    modelApp.modelsOn({
      platform: Domain.InMemory,
      sessions: Layer.succeed(lookups.SessionLookup, lookup),
      catalogStores: Layer.mergeAll(
        draftTwin.draftRowsMemory,
        suggestionPassTwins,
        Layer.provideMerge(heldTwin.HeldItemsMemory, itemTwin.itemRowsMemory),
        Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)
      ),
      accessStores: AccessModelStoresMemory,
      knowledgeStores: KnowledgeModelStoresMemory,
      receipts: modelApp.processReceiptKey
    })
  )
  const hosted = yield* modelApp.HostedModels.pipe(Effect.service, Effect.provideContext(built))
  const usage = models
    .usageClientOver(Domain.protocolInProcess(memberApi.UsageMemberApi))
    .pipe(Layer.provide(Layer.succeedContext(hosted.usage)))
  const { CatalogMemberApi } = yield* Effect.promise(() => import("@inventory/catalog-domain/CatalogMember.api"))
  const catalog = models
    .catalogClientOver(Domain.protocolInProcess(CatalogMemberApi))
    .pipe(Layer.provide(Layer.succeedContext(hosted.catalog)))
  const count = models.usageAtoms.query((usage) => usage.AllowanceToday.get(ids.OrganizationId.make("org_prairie")), {
    keep: "Unwatched",
    reactivityKeys: O.none()
  })
  const registry = yield* openRoot({ rootRegistry: root.rootRegistry, api: Layer.merge(usage, catalog) })
  // Release held reads before disposal runs their atom finalizers.
  yield* Effect.addFinalizer(() => Effect.sync(api.forgetReads))
  const sessionAtoms = yield* importSession
  withPerson({ registry, session: sessionAtoms })
  yield* settle
  answerAt(page, 0, signedInAs({ who: "Dana", organization: "Prairie" }), 200)
  yield* AtomRegistry.getResult(registry, sessionAtoms.session, { suspendOnWaiting: true }).pipe(Effect.orDie)
  registry.mount(count)
  yield* settle
  /** The day's count the page shows: none taken yet (no state), Dana's read and never anybody else's. */
  const drawn = () => AsyncResult.value(registry.get(count))
  /** Another tab of the browser signs in as Marcus: the cookie is his, and this tab has not heard of it. */
  const marcusSignsInElsewhere = () => {
    server.cookie = "mem_marcus/org_prairie"
    page.kept[session.changedKey] = "another tab"
  }
  return {
    page,
    registry,
    server,
    count,
    drawn,
    marcusSignsInElsewhere,
    member,
    memberRuntime,
    session,
    catalogContext: hosted.catalog
  }
})

/** A staged import on the same model host used by the page's member client. */
const stagedCatalog = Effect.gen(function* () {
  const browser = yield* browserWithModel()
  const { CatalogServerApi } = yield* Effect.promise(() => import("@inventory/catalog-domain/CatalogServer.api"))
  const { catalogModel } = yield* Effect.promise(() => import("@inventory/catalog-web/Catalog.runtime"))
  const server = yield* CatalogServerApi.clientInProcess.pipe(Effect.provideContext(browser.catalogContext))
  const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c63")
  const initial = A.map(fields, (field) => ColumnMatch.cases.None.make({ field }))
  const before = yield* ColumnsText.encodeEffect(fieldColumnsOf(initial))
  yield* server.BeginUpload({ uploadId: importId, rows: 3, pieces: 1 }, { consistency: "strong" })
  yield* server.StageImport({ importId, fileName: "items.csv", rows: 3, columns: before }, { consistency: "strong" })
  return { browser, catalogModel, importId, initial }
})

it.live(
  "a Catalog atom records a match and reads it through the member client",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
    const { browser: t, catalogModel, importId, initial } = yield* stagedCatalog
    const sku = ColumnMatch.cases.Person.make({
      field: "sku",
      column: O.some(ColumnPick.make({ index: 0, header: "Item code", examples: ["ABC"] }))
    })
    const columns = yield* ColumnsText.encodeEffect(fieldColumnsOf([...initial, sku]))
    const match = catalogModel.command<MatchColumn.Command>()(
      (client, input, sent) => client.MatchColumn(input, Struct.assign(sent, { consistency: "strong" } as const)),
      { reactivityKeys: O.none(), shows: O.none() }
    )
    t.registry.mount(match)
    t.registry.set(match, MatchColumn.Command.make({ importId, columns, saw: 0, opening: 0 }))
    const receipt = yield* AtomRegistry.getResult(t.registry, match, { suspendOnWaiting: true })
    const status = catalogModel.query((client) => client.ImportStatus.get(importId, { atLeast: [receipt] }), {
      keep: "Unwatched",
      reactivityKeys: O.none()
    })
    const read = yield* AtomRegistry.getResult(t.registry, status, { suspendOnWaiting: true })
    expect(read).toMatchObject({ status: "Open", changes: 1, matching: 1, columns })
    expect(A.takeRight(t.server.named, 2)).toEqual(["mem_dana/org_prairie", "mem_dana/org_prairie"])
  }, Effect.scoped)
)

/** A Catalog edit sent from the page, with a read of the model's recorded acts for assertions. */
const catalogEdit = Effect.gen(function* () {
  const { browser, catalogModel, importId } = yield* stagedCatalog
  const { CatalogMemberApi } = yield* Effect.promise(() => import("@inventory/catalog-domain/CatalogMember.api"))
  const reader = yield* CatalogMemberApi.clientInProcess.pipe(Effect.provideContext(browser.catalogContext))
  const edit = catalogModel.command<DecideRow.Command>()(
    (client, input, sent) => client.DecideRow(input, Struct.assign(sent, { consistency: "strong" } as const)),
    { reactivityKeys: O.none(), shows: O.none() }
  )
  browser.registry.mount(edit)
  const press = () =>
    browser.registry.set(
      edit,
      DecideRow.Command.make({
        importId,
        row: RowId.make("row-2"),
        step: "session-edit",
        sawGroup: 0,
        covered: false,
        asItReads: false,
        opening: 0,
        saw: 0,
        sawUndone: 0,
        flags: '{"out":true}',
        madeOn: 0,
        label: "Decide"
      })
    )
  return { ...browser, edit, press, importId, acts: reader.ImportActs }
})

/** A Review press and its saved place in this member's tab, independent of the current organization. */
const reviewPress = Effect.fnUntraced(function* (
  t: Effect.Success<typeof catalogEdit>
): Effect.fn.Return<
  { readonly press: () => void; readonly saved: () => O.Option<ReadonlyArray<ReviewActEntry>> },
  never
> {
  const { importReviewOf } = yield* Effect.promise(() => import("@inventory/catalog-web/Import/Imports.atoms"))
  const { liveReviewPressOf } = yield* Effect.promise(() => import("@inventory/catalog-web/Review/LiveReview.atoms"))
  const { pendingReviewActs, reviewQueueKey } = yield* Effect.promise(
    () => import("@inventory/catalog-web/Draft/ReviewActStorage.rules")
  )
  const { thisTab } = yield* Effect.promise(() => import("@inventory/client/Tab.atoms"))
  const { Act } = yield* Effect.promise(() => import("@inventory/review/Draft/values/Act.value"))
  const { ReviewDecision } = yield* Effect.promise(() => import("@inventory/review/Draft/values/ReviewDecision.value"))
  t.registry.mount(thisTab)
  const read = importReviewOf(t.importId)
  t.registry.mount(read)
  yield* AtomRegistry.getResult(t.registry, read, { suspendOnWaiting: true }).pipe(Effect.orDie)
  const tab = yield* Effect.fromOption(t.registry.get(thisTab)).pipe(Effect.orDie)
  const key = reviewQueueKey({ organizationId: "org_prairie", memberId: "mem_dana", importId: t.importId, tab })
  return {
    press: () =>
      t.registry.set(
        liveReviewPressOf(t.importId),
        Act.cases.Row.make({
          type: "Row",
          step: "queued-edit",
          row: "row-2",
          label: "Leave out row 2",
          decision: ReviewDecision.make({ place: { kind: "LeftOut", wasKept: false } })
        })
      ),
    saved: () => O.flatMap(R.get(t.page.kept, key), pendingReviewActs)
  }
})

describe("Catalog commands use the pressing member's session", () => {
  it.live(
    "holds a decision while the session is asked, then records it as the pressing member",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const t = yield* catalogEdit
      const before = t.server.named.length
      t.memberRuntime.askWhoIsSignedIn(t.registry)
      yield* settle
      t.press()
      yield* settle
      expect([t.server.named.length, t.registry.get(t.edit).waiting]).toEqual([before, true])
      answerAt(t.page, 1, signedInAs({ who: "Dana", organization: "Prairie" }), 200)
      const receipt = yield* AtomRegistry.getResult(t.registry, t.edit, { suspendOnWaiting: true })
      const history = yield* t.acts.list(t.importId, { atLeast: [receipt] })
      const acts = A.map(history.entries, (entry) => entry.event)
      expect(acts).toHaveLength(1)
      expect(A.map(A.filter(acts, ActCounted.is), (act) => act.by)).toEqual(["mem_dana"])
    }, Effect.scoped)
  )

  it.live(
    "asks once after a refusal and never records Dana's decision as Marcus",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const t = yield* catalogEdit
      const before = t.server.named.length
      t.marcusSignsInElsewhere()
      t.press()
      yield* settle
      expect([A.drop(t.server.named, before), t.page.asked.length]).toEqual([["mem_dana/org_prairie"], 2])
      answerAt(t.page, 1, signedInAs({ who: "Marcus", organization: "Prairie" }), 200)
      yield* settle
      expect([t.page.asked.length, t.page.left]).toEqual([2, ["/"]])
      t.server.cookie = "mem_dana/org_prairie"
      const history = yield* t.acts.list(t.importId)
      expect(history.entries).toEqual([])
    }, Effect.scoped)
  )

  it.live(
    "says a decision was not sent when the person switches organizations while it waits",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const t = yield* catalogEdit
      const review = yield* reviewPress(t)
      const { resumeActs } = yield* Effect.promise(() => import("@inventory/catalog-web/Draft/ReviewActQueue.rules"))
      const { sayError } = yield* Effect.promise(() => import("@inventory/client/SayError.rules"))
      const held = yield* Deferred.make<void>()
      MutableRef.set(auth.hold, O.some(held))
      yield* Effect.addFinalizer(() =>
        Deferred.succeed(held, undefined).pipe(Effect.andThen(Effect.sync(() => MutableRef.set(auth.hold, O.none()))))
      )
      t.registry.mount(t.session.switchOrganization)
      t.registry.set(t.session.switchOrganization, "org_northline")
      yield* settle
      t.press()
      review.press()
      yield* settle
      const saved = yield* review.saved().pipe(O.flatMap(A.head), Effect.fromOption)
      expect(saved.state).toBe("Sent")
      t.server.cookie = "mem_dana/org_northline"
      yield* Deferred.succeed(held, undefined)
      yield* settle
      answerAt(t.page, 1, signedInAs({ who: "Dana", organization: "Northline" }), 200)
      const refused = yield* Effect.flip(AtomRegistry.getResult(t.registry, t.edit, { suspendOnWaiting: true }))
      expect(sayError(refused, { fields: {} }).sentence).toBe(
        "You opened another organization before it was saved, so nothing was changed. Switch back to do it there."
      )
      t.server.cookie = "mem_dana/org_prairie"
      const history = yield* t.acts.list(t.importId)
      expect(history.entries).toEqual([])
      const kept = yield* Effect.fromOption(review.saved())
      expect(resumeActs(kept)).toEqual([ActWaiting.make({ act: saved.act })])
    }, Effect.scoped)
  )
})

/** Opens a Catalog watch whose cookie is no longer accepted and waits for the page to ask the session. */
const refusedCatalogWatch = Effect.gen(function* () {
  const { browser: t, catalogModel, importId } = yield* stagedCatalog
  const { CatalogClient, configureCatalog } = yield* Effect.promise(
    () => import("@inventory/catalog-web/Catalog.runtime")
  )
  const { makeApi } = yield* Effect.promise(() => import("@inventory/client/Call.runtime"))
  const { appRuntime } = yield* Effect.promise(() => import("../../../src/web/Runtime/Api.runtime.ts"))
  const { catalogClientOver } = yield* Effect.promise(() => import("../../../src/web/Runtime/Models.runtime.ts"))
  const { CatalogMemberApi } = yield* Effect.promise(() => import("@inventory/catalog-domain/CatalogMember.api"))
  const { protocolInProcess } = yield* Effect.promise(() => import("@alchemy.run/domain"))
  const client = catalogClientOver(protocolInProcess(CatalogMemberApi)).pipe(
    Layer.provide(Layer.succeedContext(t.catalogContext))
  )
  configureCatalog({
    ...makeApi(appRuntime, CatalogClient),
    runtime: appRuntime,
    apiPrefix: "/api/v1",
    model: O.some({ liveClient: () => client })
  })
  t.server.cookie = ""
  const watched = catalogModel.watched((api, key: ImportId) => api.ImportStatus.watch(key))(importId)
  const release = t.registry.mount(watched)
  yield* Effect.addFinalizer(() => Effect.sync(release))
  yield* settle
  expect(t.page.asked.length).toBe(2)
  return { t, watched }
})

it.live(
  "a refused Catalog watch asks once and leaves the page when the session ended",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
    const { t } = yield* refusedCatalogWatch
    answerAt(t.page, 1, nobody, 200)
    yield* settle
    expect([t.page.asked.length, t.page.left]).toEqual([2, ["/"]])
  }, Effect.scoped)
)

it.live(
  "a refused Catalog watch reopens once when the session answers for the same member",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
    const { t, watched } = yield* refusedCatalogWatch
    t.server.cookie = "mem_dana/org_prairie"
    answerAt(t.page, 1, signedInAs({ who: "Dana", organization: "Prairie" }), 200)
    const snapshot = yield* AtomRegistry.getResult(t.registry, watched)
    expect([snapshot.state?.status, t.page.asked.length, t.page.left]).toEqual(["Open", 2, []])
  }, Effect.scoped)
)

describe("a call to the usage model, sent through the page's client", () => {
  it.effect(
    "names the member the page is for, as every request of the HTTP client does",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* browserWithModel()
      expect([t.server.named, t.server.readAs, t.drawn()]).toEqual([
        ["mem_dana/org_prairie"],
        ["mem_dana/org_prairie"],
        O.some(null)
      ])
    })
  )

  it.effect(
    "refused for want of a member, asks who is signed in once, and is never read as the one signed in now",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* browserWithModel()
      t.marcusSignsInElsewhere()
      t.registry.refresh(t.count)
      yield* settle
      // Named for Dana, refused by the model's session; who is signed in is asked once, and the read is not said as
      // failed meanwhile: it waits for the answer.
      expect([t.server.named, t.page.asked.length, t.registry.get(t.member.whoIsSignedInAsked)]).toEqual([
        ["mem_dana/org_prairie", "mem_dana/org_prairie"],
        2,
        true
      ])
      expect([t.registry.get(t.count).waiting, AsyncResult.isFailure(t.registry.get(t.count))]).toEqual([true, false])
      answerAt(t.page, 1, signedInAs({ who: "Marcus", organization: "Prairie" }), 200)
      yield* settle
      // Marcus: the page is left, and nothing was read as him or sent again.
      expect([t.page.left, t.server.readAs, t.server.named.length, t.drawn()]).toEqual([
        ["/"],
        ["mem_dana/org_prairie"],
        2,
        O.some(null)
      ])
    })
  )

  it.effect(
    "refused, then answered as Dana again (the cookie changed back): sent once more, as her",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* browserWithModel()
      t.marcusSignsInElsewhere()
      t.registry.refresh(t.count)
      yield* settle
      t.server.cookie = "mem_dana/org_prairie"
      answerAt(t.page, 1, signedInAs({ who: "Dana", organization: "Prairie" }), 200)
      yield* settle
      expect([t.page.left, t.server.named, t.server.readAs, t.registry.get(t.count).waiting]).toEqual([
        [],
        ["mem_dana/org_prairie", "mem_dana/org_prairie", "mem_dana/org_prairie"],
        ["mem_dana/org_prairie", "mem_dana/org_prairie"],
        false
      ])
    })
  )
})
