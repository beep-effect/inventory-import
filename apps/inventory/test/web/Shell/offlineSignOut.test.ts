/**
 * What signing out does with the files of offline import, seen from the ordinary app. The rule that would hurt if
 * wrong: a person leaves a shared computer and their files stay readable on it, or loses them without having been asked.
 *
 * @packageDocumentation
 */

import { afterEach, describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { vi } from "vitest"

import { makeDemoBrowser, makeSessionBrowser } from "@beep/better-auth/Client"
import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"
import { throwInTest } from "@beep/test-throw"

import { Enrollment } from "@inventory/catalog-local/Draft"
import { MemberKey } from "@inventory/kernel/Member"

import { indexKey } from "../../../src/web/Offline/Index.data.ts"
import { OfflineIndex } from "../../../src/web/Offline/values/OfflineIndex.value.ts"
import { Prepared } from "../../../src/web/Offline/values/Prepared.value.ts"
import type { offlineCleanup, signOutSaid } from "../../../src/web/Shell/Shell.atoms.ts"
import type { Page } from "../support/page.ts"
import { answerAt, nobody, openPage, pageStart, signedInAs } from "../support/page.ts"
import { preparedRow, recordOf } from "../support/preparedRecord.ts"
import { openRoot, settle, until } from "../support/root.ts"
import { importSession } from "../support/session.ts"

// What Better Auth makes of the next sign-out, and how often it was asked for one.
const leaves = MutableRef.make<Effect.Effect<void, BetterAuthRefused>>(Effect.void)
const requests = MutableRef.make(0)
vi.doMock("@beep/better-auth/Client", () => ({
  makeSessionBrowser,
  makeDemoBrowser,
  betterAuthClient: {
    currentUsername: Effect.succeedNone,
    claimUsername: () => Effect.void,
    signInUsername: () => Effect.void,
    signOut: Effect.suspend(() => {
      MutableRef.update(requests, Num.increment)
      return MutableRef.get(leaves)
    }),
    signIn: () => Effect.void,
    setActiveOrganization: () => Effect.void
  }
}))

// Counts the pages that loaded the code which reads and erases offline files. A mock is made once for each time it is
// asked for, so each page asks again.
const loaded = vi.fn(() => vi.importActual("../../../src/web/Offline/Cleanup.browser.ts"))
const countLoads = () => vi.doMock("../../../src/web/Offline/Cleanup.browser.ts", loaded)

vi.mock("../../../src/web/Shell/Preload.browser.ts", () => ({ preload: () => undefined }))

afterEach(() => {
  MutableRef.set(leaves, Effect.void)
  MutableRef.set(requests, 0)
  loaded.mockClear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** A browser database that opens empty and tells which databases were deleted. */
const databases = () => {
  const deleted: Array<string> = []
  const answer = <T>(result: T) => {
    const request = { result, onsuccess: () => {} }
    queueMicrotask(() => request.onsuccess())
    return request
  }
  const transaction = () => {
    const tx = {
      oncomplete: () => {},
      objectStore: () => ({ getAllKeys: () => ({ result: [] }), delete: () => ({ result: undefined }) })
    }
    queueMicrotask(() => tx.oncomplete())
    return tx
  }
  vi.stubGlobal("indexedDB", {
    open: () => answer({ close: () => undefined, transaction }),
    deleteDatabase: (name: string) => {
      deleted.push(name)
      return answer(undefined)
    }
  })
  return deleted
}

type Unsent = O.Option<{
  readonly files: number
  readonly decisions: number
  readonly offline: number
  readonly unavailable: boolean
}>

/** What a sign-out wrote on a row: that one may be under way, or that the row must go. */
type Marks = Pick<Prepared, "clearing" | "signingOut">
const unmarked: Marks = { clearing: false, signingOut: false }
const leaving: Marks = { clearing: false, signingOut: true }

interface Opened {
  readonly page: Page
  readonly deleted: ReadonlyArray<string>
  readonly kept: Record<string, string>
  readonly registry: AtomRegistry.AtomRegistry
  readonly cleanup: typeof offlineCleanup
  /** What every button that signs out presses, also on the page without an organization. */
  readonly leave: typeof signOutSaid
  /** Presses Sign out and gives what the page asks about, if anything. */
  readonly presses: Effect.Effect<Unsent>
  /** The title and the sentence of that question as the person reads them. */
  readonly reads: () => { readonly title: O.Option<string>; readonly says: O.Option<string> }
  /** Answers that question with a yes. */
  readonly confirms: Effect.Effect<void>
  /** The marks of each row the browser still keeps. */
  readonly marks: () => O.Option<ReadonlyArray<Marks>>
  /** Opens the shell's own look at what an earlier sign-out left, and waits for its end. */
  readonly cleans: Effect.Effect<void>
}

/** The words of one part of a drawn dialog. */
const textOf = ({ html, slot }: { readonly html: string; readonly slot: string }) =>
  Str.match(new RegExp(`data-slot="${slot}"[^>]*>([^<]*)<`, "u"))(html).pipe(O.flatMap(A.get(1)))

/** A page of the app that is signed in, or not, as `answer` says, in a browser that keeps `record`. */
const opened = Effect.fnUntraced(function* (input: {
  readonly answer: string
  readonly record: O.Option<string>
}): Effect.fn.Return<Opened, never, Scope.Scope> {
  const kept: Record<string, string> = O.match(input.record, {
    onNone: () => ({}),
    onSome: (record) => ({ [indexKey]: record })
  })
  const page = openPage({ ...pageStart(), kept })
  const deleted = databases()
  countLoads()
  vi.resetModules()
  const [root, session, shell, atomReact, dialog] = yield* Effect.all(
    [
      Effect.promise(() => import("../../../src/web/Runtime/Page.runtime.ts")),
      importSession,
      Effect.promise(() => import("../../../src/web/Shell/Shell.atoms.ts")),
      Effect.promise(() => import("@effect/atom-react")),
      Effect.promise(() => import("../../../src/web/Shell/SignOutConfirmation.component.tsx"))
    ],
    { concurrency: "unbounded" }
  )
  const registry = yield* openRoot({ rootRegistry: root.rootRegistry, api: Layer.empty })
  yield* until(() => A.isReadonlyArrayNonEmpty(page.asked))
  answerAt(page, 0, input.answer, 200)
  yield* Effect.orDie(AtomRegistry.getResult(registry, session.session, { suspendOnWaiting: true }))
  registry.mount(shell.signOutConfirmation)
  const asks = () => O.map(registry.get(shell.signOutConfirmation), ({ unsent }) => unsent)
  const presses = Effect.gen(function* () {
    registry.set(shell.signOutSaid, undefined)
    yield* AtomRegistry.getResult(registry, shell.signOutSaid, { suspendOnWaiting: true })
    return asks()
  }).pipe(Effect.orDie)
  const reads = () => {
    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(
        atomReact.RegistryContext,
        { value: registry },
        React.createElement(dialog.SignOutConfirmation)
      )
    )
    return {
      title: textOf({ html, slot: "alert-dialog-title" }),
      says: textOf({ html, slot: "alert-dialog-description" })
    }
  }
  const confirms = Effect.gen(function* () {
    registry.set(shell.confirmSignOut, true)
    yield* AtomRegistry.getResult(registry, shell.confirmSignOut, { suspendOnWaiting: true })
  }).pipe(Effect.orDie)
  const marks = () =>
    O.fromUndefinedOr(kept[indexKey]).pipe(
      O.flatMap(OfflineIndex.Text.decodeOption),
      O.map(({ entries }) => A.map(entries, Struct.pick(["clearing", "signingOut"])))
    )
  const cleans = Effect.suspend(() => {
    registry.mount(shell.offlineCleanup)
    return until(() => {
      const result = registry.get(shell.offlineCleanup)
      return AsyncResult.isSuccess(result) && !result.waiting
    })
  })
  return {
    cleans,
    cleanup: shell.offlineCleanup,
    confirms,
    deleted,
    kept,
    marks,
    page,
    presses,
    reads,
    registry,
    leave: shell.signOutSaid
  }
})

const dana = signedInAs({ who: "Dana", organization: "Prairie" })
const marcus = signedInAs({ who: "Marcus", organization: "Prairie" })
const { scope } = preparedRow.enrollment
const databasesOf = (of: string) => ["/pglite/private-csv-" + of, Enrollment.reserve(of)]
const asked = { files: 1, decisions: 2, offline: 3, unavailable: false }
const reading = ({ title, says }: { readonly title: string; readonly says: string }) => ({
  title: O.some(title),
  says: O.some(says)
})
const counted = "1 file not uploaded, 2 decisions not saved"
const discards = "Sign out and discard unsaved work?"
const stays = "Offline files on this device could not be locked or removed. They will stay after you sign out."
const empty = Prepared.make(Struct.assign(preparedRow, { file: O.none(), revision: O.none(), pending: 0 }))
const marked = Prepared.make(Struct.assign(preparedRow, { clearing: true, locked: true }))
const marcusRow = Prepared.make(
  Struct.assign(preparedRow, {
    enrollment: Enrollment.make({ scope: Str.repeat("d", 64), grant: SecureRandom.uuidV4Unsafe() }),
    member: MemberKey.make("mem_marcus/org_prairie")
  })
)

/** The same page after a confirmed sign-out that got no answer, while it asks the server who is signed in. */
const refused = Effect.fnUntraced(function* (
  rows: ReadonlyArray<Prepared>
): Effect.fn.Return<Opened, never, Scope.Scope> {
  MutableRef.set(leaves, Effect.fail(BetterAuthRefused.unanswered()))
  const record = yield* recordOf(rows)
  const t = yield* opened({ answer: dana, record: O.some(record) })
  yield* t.presses
  yield* t.confirms
  yield* until(() => t.page.asked.length === 2)
  return t
})

describe("a sign-out in a prepared browser", () => {
  // Breaks when a row is found by the address alone: the stored digest is that of the address Dana had before.
  it.live(
    "asks about the work of a member whose address changed since, erases it and leaves another member's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const record = yield* recordOf([preparedRow, marcusRow])
      const t = yield* opened({ answer: dana, record: O.some(record) })
      const before = yield* t.presses
      expect([before, t.page.left, t.deleted]).toEqual([O.some(asked), [], []])
      yield* t.confirms
      expect(t.page.left).toEqual(["/"])
      expect(t.deleted).toEqual(databasesOf(scope))
      expect(t.marks()).toEqual(O.some([unmarked]))
    }, Effect.scoped)
  )

  // Breaks when the record is looked for once, as the page or its code for signing out loads.
  it.live(
    "sees a record that another tab made after this page was opened",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      MutableRef.set(leaves, Effect.fail(BetterAuthRefused.unanswered()))
      const t = yield* opened({ answer: dana, record: O.none() })
      const nothing = yield* t.presses
      expect(nothing).toEqual(O.none())
      yield* until(() => t.page.asked.length === 2)
      answerAt(t.page, 1, dana, 200)
      t.kept[indexKey] = yield* recordOf([preparedRow])
      const asks = yield* t.presses
      expect(asks).toEqual(O.some(asked))
    }, Effect.scoped)
  )

  // Breaks when a refused sign-out marks the file for removal: the next offline page would erase the only copy of it.
  it.live(
    "marks nothing for removal where signing out was refused, and forgets it once the same person is still signed in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* refused([preparedRow])
      expect(t.marks()).toEqual(O.some([leaving]))
      answerAt(t.page, 1, dana, 200)
      yield* until(() => O.exists(t.marks(), ([first]) => first?.signingOut === false))
      expect([t.marks(), t.page.left, t.deleted]).toEqual([O.some([unmarked]), [], []])
    }, Effect.scoped)
  )

  // Breaks when a refused sign-out takes back a removal that something else asked for before it.
  it.live(
    "leaves a file marked that was to be removed before a refused sign-out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* refused([marked])
      answerAt(t.page, 1, dana, 200)
      yield* until(() => O.exists(t.marks(), ([first]) => first?.signingOut === false))
      expect(t.marks()).toEqual(O.some([{ clearing: true, signingOut: false }]))
    }, Effect.scoped)
  )

  // Breaks when an answer that got lost is taken for a refusal: this page still shows the person who is gone, and would
  // forget their sign-out before the next one can finish it.
  it.live.each([
    ["to have ended", nobody],
    ["to be somebody else's", marcus]
  ] as const)(
    "does not forget the sign-out where the session turns out %s",
    Effect.fnUntraced(function* ([, answer]): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* refused([preparedRow])
      yield* t.cleans
      answerAt(t.page, 1, answer, 200)
      yield* Effect.replicateEffect(settle, 20, { discard: true })
      yield* t.cleans
      expect([t.marks(), t.deleted]).toEqual([O.some([leaving]), []])
    }, Effect.scoped)
  )

  // Breaks when a second press cuts off the first: its session ends, and nobody erases the files.
  it.live(
    "does nothing on a second press while the server has not answered the first",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const answered = yield* Deferred.make<void>()
      MutableRef.set(leaves, Deferred.await(answered))
      const record = yield* recordOf([preparedRow])
      const t = yield* opened({ answer: dana, record: O.some(record) })
      yield* t.presses
      const first = yield* Effect.forkChild(t.confirms)
      yield* until(() => MutableRef.get(requests) === 1)
      const second = yield* t.presses
      expect([second, MutableRef.get(requests), t.marks()]).toEqual([O.none(), 1, O.some([leaving])])
      yield* Deferred.succeed(answered, undefined)
      yield* Fiber.join(first)
      expect([MutableRef.get(requests), t.page.left, t.deleted]).toEqual([1, ["/"], databasesOf(scope)])
    }, Effect.scoped)
  )

  // Breaks when the button waits for the server without a word: the person presses again, or walks away.
  it.live(
    "says that it is signing out until the server answers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const answered = yield* Deferred.make<void>()
      MutableRef.set(leaves, Deferred.await(answered))
      const t = yield* opened({ answer: dana, record: O.none() })
      const { toast } = yield* Effect.promise(() => import("@inventory/ui/components/toast"))
      const says = vi.spyOn(toast, "loading").mockReturnValue("leaving")
      const ends = vi.spyOn(toast, "dismiss")
      t.registry.mount(t.leave)
      t.registry.set(t.leave, undefined)
      yield* until(() => MutableRef.get(requests) === 1)
      expect([says.mock.calls, ends.mock.calls]).toEqual([[["Signing out"]], []])
      yield* Deferred.succeed(answered, undefined)
      yield* until(() => A.isReadonlyArrayNonEmpty(t.page.left))
      yield* until(() => A.isReadonlyArrayNonEmpty(ends.mock.calls))
      expect(ends.mock.calls).toEqual([["leaving"]])
    }, Effect.scoped)
  )

  // Breaks when the button only logs a refusal: the person leaves the computer and thinks they are signed out.
  it.live(
    "says that the person is still signed in after a refusal",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      MutableRef.set(leaves, Effect.fail(BetterAuthRefused.unanswered()))
      const t = yield* opened({ answer: dana, record: O.none() })
      const { toast } = yield* Effect.promise(() => import("@inventory/ui/components/toast"))
      const says = vi.spyOn(toast, "error")
      t.registry.mount(t.leave)
      t.registry.set(t.leave, undefined)
      yield* until(() => t.page.asked.length === 2)
      answerAt(t.page, 1, dana, 200)
      yield* until(() => A.isReadonlyArrayNonEmpty(says.mock.calls))
      expect(says.mock.calls).toEqual([
        [
          "That did not work",
          expect.objectContaining({ description: expect.stringMatching(/^You are still signed in\./u) })
        ]
      ])
      expect(t.page.left).toEqual([])
    }, Effect.scoped)
  )

  // Breaks when the late word that the first attempt was refused keeps the files after a second one that worked.
  it.live(
    "erases the files after a second attempt, also where the first one's session answer comes during it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* refused([preparedRow])
      const answered = yield* Deferred.make<void>()
      MutableRef.set(leaves, Deferred.await(answered))
      yield* t.presses
      const second = yield* Effect.forkChild(t.confirms)
      yield* until(() => MutableRef.get(requests) === 2)
      answerAt(t.page, 1, dana, 200)
      yield* Effect.replicateEffect(settle, 20, { discard: true })
      expect(t.marks()).toEqual(O.some([leaving]))
      yield* Deferred.succeed(answered, undefined)
      yield* Fiber.join(second)
      expect([t.page.left, t.deleted]).toEqual([["/"], databasesOf(scope)])
    }, Effect.scoped)
  )

  // Breaks when a damaged record keeps the person signed in for ever, or lets them go without a word.
  it.live(
    "warns that files may stay where the record cannot be read, and signs out all the same",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* opened({ answer: dana, record: O.some("not a record") })
      const before = yield* t.presses
      expect([before, t.page.left]).toEqual([O.some({ files: 0, decisions: 0, offline: 0, unavailable: true }), []])
      yield* t.confirms
      expect(t.page.left).toEqual(["/"])
      expect(t.kept[indexKey]).toBe("not a record")
    }, Effect.scoped)
  )

  // Breaks when the session ends although nothing could be marked for removal, and nobody is told. Or when a record that
  // was read is said to be unchecked, or when work that stays on the device is said to be discarded.
  it.live(
    "says that the files stay where the mark cannot be saved, and goes on once that was read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const record = yield* recordOf([preparedRow])
      const t = yield* opened({ answer: dana, record: O.some(record) })
      Object.defineProperty(t.kept, indexKey, { value: record, writable: false })
      const before = yield* t.presses
      expect(before).toEqual(O.some(asked))
      expect(t.reads()).toEqual(reading({ title: discards, says: `${counted}.` }))
      yield* t.confirms
      expect(t.page.left).toEqual([])
      expect(t.reads()).toEqual(reading({ title: "Sign out?", says: `${counted}. ${stays}` }))
      yield* t.confirms
      expect(t.page.left).toEqual(["/"])
    }, Effect.scoped)
  )

  // Breaks when a prepared browser without a file is let go in silence: what is on the device could not be locked.
  it.live(
    "says so too where no work was counted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const record = yield* recordOf([empty])
      const t = yield* opened({ answer: dana, record: O.some(record) })
      Object.defineProperty(t.kept, indexKey, { value: record, writable: false })
      yield* t.presses
      expect([t.reads(), t.page.left]).toEqual([reading({ title: "Sign out?", says: stays }), []])
    }, Effect.scoped)
  )
})

// Breaks when a refused read is taken for a browser without a record: one that was prepared, and refuses its storage
// since, would leave a readable file behind without a word. Nor may such a browser keep the person signed in for ever. The
// page's own cleanup needs the record, so it asks for no code where it cannot have it.
it.live(
  "warns that files may stay where the browser refuses the read, and signs out all the same",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const t = yield* opened({ answer: dana, record: O.none() })
    const refuse = () => throwInTest(new DOMException("The operation is insecure.", "SecurityError"))
    Object.defineProperty(t.kept, indexKey, { get: refuse })
    t.registry.mount(t.cleanup)
    yield* Effect.replicateEffect(settle, 20, { discard: true })
    expect(loaded).not.toHaveBeenCalled()
    const before = yield* t.presses
    expect([before, t.page.left]).toEqual([O.some({ files: 0, decisions: 0, offline: 0, unavailable: true }), []])
    yield* t.confirms
    expect([t.page.left, t.deleted]).toEqual([["/"], []])
  }, Effect.scoped)
)

// Breaks when the ordinary app fetches the code of offline import for somebody who never used it.
it.live(
  "loads nothing of offline import in a browser that was never prepared",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const t = yield* opened({ answer: dana, record: O.none() })
    t.registry.mount(t.cleanup)
    yield* Effect.replicateEffect(settle, 20, { discard: true })
    const asks = yield* t.presses
    expect([asks, t.page.left]).toEqual([O.none(), ["/"]])
    expect(loaded).not.toHaveBeenCalled()
  }, Effect.scoped)
)

const interrupted = Prepared.make(Struct.assign(preparedRow, { locked: true, signingOut: true }))
const removing: Marks = { clearing: true, signingOut: false }

describe("the next page after a sign-out that was cut off", () => {
  // Breaks when marked files wait for their owner to come back, when a person's own marks are finished behind their
  // back, or when a sign-out that may have been refused costs somebody a file.
  it.live.each([
    ["erases a marked file once nobody is signed in", marked, nobody, [], databasesOf(scope)],
    ["erases a marked file once somebody else is signed in", marked, marcus, [], databasesOf(scope)],
    ["leaves a marked file to the person who is signed in", marked, dana, [removing], []],
    [
      "erases the files of an unfinished sign-out once nobody is signed in",
      interrupted,
      nobody,
      [],
      databasesOf(scope)
    ],
    ["keeps them, locked, while somebody else is signed in", interrupted, marcus, [leaving], []],
    ["forgets the sign-out where the same person is signed in", interrupted, dana, [unmarked], []]
  ] as const)(
    "%s",
    Effect.fnUntraced(function* ([, row, answer, left, deleted]): Effect.fn.Return<void, never, Scope.Scope> {
      const record = yield* recordOf([row])
      const t = yield* opened({ answer, record: O.some(record) })
      yield* t.cleans
      expect([t.marks(), t.deleted]).toEqual([O.some(left), deleted])
    }, Effect.scoped)
  )
})
