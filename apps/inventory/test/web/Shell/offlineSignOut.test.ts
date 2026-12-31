/**
 * What signing out does with the files of offline import, seen from the ordinary app. The rule that would hurt if
 * wrong: a person leaves a shared computer and their files stay readable on it, or loses them without having been asked.
 *
 * @packageDocumentation
 */

import { afterEach, describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import { makeDemoBrowser, makeSessionBrowser } from "@beep/better-auth/Client"
import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"

import { Enrollment } from "@inventory/catalog-local/Draft"
import { MemberKey } from "@inventory/kernel/Member"

import { indexKey } from "../../../src/web/Offline/Index.data.ts"
import { OfflineIndex } from "../../../src/web/Offline/values/OfflineIndex.value.ts"
import { Prepared } from "../../../src/web/Offline/values/Prepared.value.ts"
import type { offlineCleanup } from "../../../src/web/Shell/Shell.atoms.ts"
import type { Page } from "../support/page.ts"
import { answerAt, nobody, openPage, pageStart, signedInAs } from "../support/page.ts"
import { preparedRow, recordOf } from "../support/preparedRecord.ts"
import { openRoot, settle, until } from "../support/root.ts"
import { importSession } from "../support/session.ts"

// What Better Auth makes of the next sign-out.
const leaves = MutableRef.make<Effect.Effect<void, BetterAuthRefused>>(Effect.void)
vi.doMock("@beep/better-auth/Client", () => ({
  makeSessionBrowser,
  makeDemoBrowser,
  betterAuthClient: {
    currentUsername: Effect.succeedNone,
    claimUsername: () => Effect.void,
    signInUsername: () => Effect.void,
    signOut: Effect.suspend(() => MutableRef.get(leaves)),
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
  loaded.mockClear()
  vi.unstubAllGlobals()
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

type Unsent = O.Option<{ readonly files: number; readonly decisions: number; readonly unavailable: boolean }>

interface Opened {
  readonly page: Page
  readonly deleted: ReadonlyArray<string>
  readonly kept: Record<string, string>
  readonly registry: AtomRegistry.AtomRegistry
  readonly cleanup: typeof offlineCleanup
  /** Presses Sign out and gives what the page asks about, if anything. */
  readonly presses: Effect.Effect<Unsent>
  /** Answers that question with a yes. */
  readonly confirms: Effect.Effect<void>
  /** Whether each row the browser still keeps is marked for removal. */
  readonly marks: () => O.Option<ReadonlyArray<boolean>>
}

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
  const [root, session, shell] = yield* Effect.all(
    [
      Effect.promise(() => import("../../../src/web/Runtime/Page.runtime.ts")),
      importSession,
      Effect.promise(() => import("../../../src/web/Shell/Shell.atoms.ts"))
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
  const confirms = Effect.gen(function* () {
    registry.set(shell.confirmSignOut, true)
    yield* AtomRegistry.getResult(registry, shell.confirmSignOut, { suspendOnWaiting: true })
  }).pipe(Effect.orDie)
  const marks = () =>
    O.fromUndefinedOr(kept[indexKey]).pipe(
      O.flatMap(OfflineIndex.Text.decodeOption),
      O.map(({ entries }) => A.map(entries, ({ clearing }) => clearing))
    )
  return { cleanup: shell.offlineCleanup, confirms, deleted, kept, marks, page, presses, registry }
})

const dana = signedInAs({ who: "Dana", organization: "Prairie" })
const marcus = signedInAs({ who: "Marcus", organization: "Prairie" })
const { scope } = preparedRow.enrollment
const databasesOf = (of: string) => ["/pglite/private-csv-" + of, Enrollment.reserve(of)]
const asked = { files: 1, decisions: 2, unavailable: false }
const empty = Prepared.make(Struct.assign(preparedRow, { file: O.none(), revision: O.none(), pending: 0 }))
const marked = Prepared.make(Struct.assign(preparedRow, { clearing: true, locked: true }))
const marcusRow = Prepared.make(
  Struct.assign(preparedRow, {
    enrollment: Enrollment.make({ scope: Str.repeat("d", 64), grant: SecureRandom.uuidV4Unsafe() }),
    member: MemberKey.make("mem_marcus/org_prairie")
  })
)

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
      expect(t.marks()).toEqual(O.some([false]))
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

  // Breaks when a sign-out that never happened leaves the mark: the next page would erase work of a signed-in person.
  it.live(
    "takes the mark back where signing out was refused and the same person is still signed in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      MutableRef.set(leaves, Effect.fail(BetterAuthRefused.unanswered()))
      const record = yield* recordOf([preparedRow])
      const t = yield* opened({ answer: dana, record: O.some(record) })
      yield* t.presses
      yield* t.confirms
      yield* until(() => t.page.asked.length === 2)
      expect(t.marks()).toEqual(O.some([true]))
      answerAt(t.page, 1, dana, 200)
      yield* until(() => O.exists(t.marks(), ([clearing]) => clearing === false))
      expect([t.page.left, t.deleted]).toEqual([[], []])
    }, Effect.scoped)
  )

  // Breaks when an answer that got lost is taken for a refusal: the files would stay after a sign-out that worked.
  it.live.each([
    ["to have ended", nobody],
    ["to be somebody else's", marcus]
  ] as const)(
    "keeps the mark where the session turns out %s",
    Effect.fnUntraced(function* ([, answer]): Effect.fn.Return<void, never, Scope.Scope> {
      MutableRef.set(leaves, Effect.fail(BetterAuthRefused.unanswered()))
      const record = yield* recordOf([preparedRow])
      const t = yield* opened({ answer: dana, record: O.some(record) })
      yield* t.presses
      yield* t.confirms
      yield* until(() => t.page.asked.length === 2)
      answerAt(t.page, 1, answer, 200)
      yield* Effect.replicateEffect(settle, 20, { discard: true })
      expect(t.marks()).toEqual(O.some([true]))
    }, Effect.scoped)
  )

  // Breaks when a damaged record keeps the person signed in for ever, or lets them go without a word.
  it.live(
    "warns that files may stay where the record cannot be read, and signs out all the same",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* opened({ answer: dana, record: O.some("not a record") })
      const before = yield* t.presses
      expect([before, t.page.left]).toEqual([O.some({ files: 0, decisions: 0, unavailable: true }), []])
      yield* t.confirms
      expect(t.page.left).toEqual(["/"])
      expect(t.kept[indexKey]).toBe("not a record")
    }, Effect.scoped)
  )

  // Breaks when the session ends although nothing could be marked for removal, and nobody is told.
  it.live(
    "warns before it goes on where the mark cannot be saved",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const record = yield* recordOf([empty])
      const t = yield* opened({ answer: dana, record: O.some(record) })
      Object.defineProperty(t.kept, indexKey, { value: record, writable: false })
      const before = yield* t.presses
      expect([before, t.page.left]).toEqual([O.some({ files: 0, decisions: 0, unavailable: true }), []])
      yield* t.confirms
      expect(t.page.left).toEqual(["/"])
    }, Effect.scoped)
  )
})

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

describe("the next page after a sign-out that was cut off", () => {
  // Breaks when marked files wait for their owner to come back, or a person's own marks are finished behind their back.
  it.live.each([
    ["nobody is signed in", nobody, [], databasesOf(scope)],
    ["somebody else is signed in", marcus, [], databasesOf(scope)],
    ["the same person is signed in", dana, [true], []]
  ] as const)(
    "erases what was marked unless it is that person's own: %s",
    Effect.fnUntraced(function* ([, answer, left, deleted]): Effect.fn.Return<void, never, Scope.Scope> {
      const record = yield* recordOf([marked])
      const t = yield* opened({ answer, record: O.some(record) })
      t.registry.mount(t.cleanup)
      yield* until(() => {
        const result = t.registry.get(t.cleanup)
        return AsyncResult.isSuccess(result) && !result.waiting
      })
      expect([t.marks(), t.deleted]).toEqual([O.some(left), deleted])
    }, Effect.scoped)
  )
})
