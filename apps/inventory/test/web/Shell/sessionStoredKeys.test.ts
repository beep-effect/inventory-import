/**
 * What the app's session keeps in the browser, seen from a page of the app, with each key and each stored text written
 * out byte for byte. The rule that would hurt if wrong: a file moved or split with one of these changed makes the
 * browser forget it was signed in, take nobody back to where their session ended, or miss another tab's sign-in.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import { makeDemoBrowser, makeSessionBrowser } from "@beep/better-auth/Client"

import { OrganizationChoice } from "@inventory/access-contract/Session/values/OrganizationChoice.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import { QueuedReviewAct } from "@inventory/catalog-web/Draft/values/QueuedReviewAct.value"
import { ActSaved, ActSent } from "@inventory/catalog-web/Draft/values/ReviewActEntry.value"
import { StoredReviewQueue } from "@inventory/catalog-web/Draft/values/StoredReviewQueue.value"
import { MemberId, OrganizationId, RequestId } from "@inventory/kernel/Ids"
import { DisplayName } from "@inventory/kernel/Text"
import { progressKey } from "@inventory/review/SavedProgress/SavedProgress.rules"

import {
  answerAt,
  inNoOrganization,
  nobody,
  openPage,
  pageStart,
  signedInAs,
  signedInWithMemberships
} from "../support/page.ts"
import { openRoot, until } from "../support/root.ts"
import type { SessionFiles } from "../support/session.ts"
import { importSession } from "../support/session.ts"

// Better Auth agrees to every sign-out and sign-in.
vi.doMock("@beep/better-auth/Client", () => ({
  makeSessionBrowser,
  makeDemoBrowser,
  betterAuthClient: {
    currentUsername: Effect.succeedNone,
    claimUsername: () => Effect.void,
    signInUsername: () => Effect.void,
    signOut: Effect.void,
    signIn: () => Effect.void,
    setActiveOrganization: () => Effect.void
  }
}))

// The workspace's code, as the session starts it for a signed-in member (only the sign-in gate's module calls it).
const preload = vi.hoisted(() => vi.fn<() => void>())
vi.mock("../../../src/web/Shell/Preload.browser.ts", () => ({ preload }))

interface LoadedPage {
  readonly page: ReturnType<typeof openPage>
  readonly registry: AtomRegistry.AtomRegistry
  readonly session: SessionFiles
}

/** A page of the app with what the browser keeps, its modules loaded afresh, the session answered with `answer`. */
const loadAs: {
  (answer: string): (options: Parameters<typeof openPage>[0]) => Effect.Effect<LoadedPage, never, Scope.Scope>
  (options: Parameters<typeof openPage>[0], answer: string): Effect.Effect<LoadedPage, never, Scope.Scope>
} = dual(
  2,
  Effect.fnUntraced(function* (
    options: Parameters<typeof openPage>[0],
    answer: string
  ): Effect.fn.Return<LoadedPage, never, Scope.Scope> {
    const page = openPage(options)
    vi.resetModules()
    const [root, session] = yield* Effect.all(
      [Effect.promise(() => import("../../../src/web/Runtime/Page.runtime.ts")), importSession],
      { concurrency: "unbounded" }
    )
    const registry = yield* openRoot({ rootRegistry: root.rootRegistry, api: Layer.empty })
    yield* until(() => A.isReadonlyArrayNonEmpty(page.asked))
    answerAt(page, 0, answer, 200)
    yield* Effect.orDie(AtomRegistry.getResult(registry, session.session, { suspendOnWaiting: true }))
    return { page, registry, session }
  })
)

/** The session module of a fresh page whose browser keeps `kept` for every tab and `tab` for this one. */
const sessionOf = Effect.fnUntraced(function* (stores: {
  readonly kept: Record<string, string>
  readonly tab: Record<string, string>
}): Effect.fn.Return<SessionFiles> {
  openPage({ ...pageStart(), ...stores })
  vi.resetModules()
  return yield* importSession
})

/** The address the page is at. */
const here = () => `${window.location.pathname}${window.location.search}`

const dana = signedInAs({ who: "Dana", organization: "Prairie" })
const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe("signed-in, in the storage every tab shares", () => {
  it.live(
    "is written as yes when the session answers someone, and removed when it answers nobody",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      for (const answer of [dana, inNoOrganization]) {
        const t = yield* loadAs({ ...pageStart() }, answer)
        expect(t.page.kept).toEqual({ "signed-in": "yes" })
      }
      const t = yield* loadAs({ ...pageStart(), kept: { "signed-in": "yes" } }, nobody)
      expect(t.page.kept).toEqual({})
    }, Effect.scoped)
  )

  it.live(
    "is read as signed in last time only when it is yes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const read = yield* Effect.forEach(
        [{ "signed-in": "yes" }, { "signed-in": "true" }, { "inventory:signed-in": "yes" }],
        (kept) => Effect.map(sessionOf({ kept, tab: {} }), (session) => session.wasSignedIn()),
        { concurrency: 1 }
      )
      expect(read).toEqual([true, false, false])
    })
  )

  it.live.each([
    ["is yes", { "signed-in": "yes" }, 1],
    ["is not kept", {}, 0]
  ] as const)(
    "asks for the workspace's code as the sign-in gate's module loads only when it %s",
    Effect.fnUntraced(function* ([, kept, times]): Effect.fn.Return<void> {
      openPage({ ...pageStart(), kept })
      preload.mockClear()
      vi.resetModules()
      yield* Effect.promise(() => import("../../../src/web/Shell/SignedIn.component.tsx"))
      expect(preload).toHaveBeenCalledTimes(times)
    })
  )
})

describe("session-ended, in the tab's own storage", () => {
  it.live(
    "is written as the member and the address on two lines when the page is reloaded after it ended",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadAs({ ...pageStart(), at: "/items?search=oak" }, dana)
      t.registry.refresh(t.session.session)
      yield* until(() => t.page.asked.length === 2)
      answerAt(t.page, 1, nobody, 200)
      yield* until(() => O.isSome(t.registry.get(t.session.stalePage)))
      t.registry.set(t.session.reloadStalePage, undefined)
      expect(t.page.tab["session-ended"]).toBe("mem_dana/org_prairie\n/items?search=oak")
    }, Effect.scoped)
  )

  it.live(
    "is read after the reload: Dana is taken back to the address, and it is removed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadAs(
        { ...pageStart(), tab: { "session-ended": "mem_dana/org_prairie\n/items?search=oak" } },
        dana
      )
      expect([here(), R.has(t.page.tab, "session-ended")]).toEqual(["/items?search=oak", false])
    }, Effect.scoped)
  )

  it.live.each([
    ["another member", "mem_marcus/org_prairie\n/items"],
    ["another organization", "mem_dana/org_northline\n/items"],
    ["no member", "\n/items"],
    ["an address of another site", "mem_dana/org_prairie\n//elsewhere.example/items"],
    ["an address without its slash", "mem_dana/org_prairie\nitems"],
    ["no address", "mem_dana/org_prairie"]
  ] as const)(
    "is refused when it names %s: Dana stays on the first screen, and it is removed",
    Effect.fnUntraced(function* ([, text]): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadAs({ ...pageStart(), tab: { "session-ended": text } }, dana)
      expect([here(), R.has(t.page.tab, "session-ended")]).toEqual(["/", false])
    }, Effect.scoped)
  )
})

describe("signed-out-here, in the tab's own storage", () => {
  it.live(
    "is written as yes at a sign-out, which removes signed-in and says the change to the other tabs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadAs({ ...pageStart() }, dana)
      yield* Effect.orDie(t.session.signOut)
      expect(t.page.tab["signed-out-here"]).toBe("yes")
      expect(R.keys(t.page.kept)).toEqual(["inventory:signed-in-changed"])
      expect(t.page.kept["inventory:signed-in-changed"]).toMatch(uuidV4)
    }, Effect.scoped)
  )

  it.live(
    "is read as signed out here only when it is yes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const read = yield* Effect.forEach(
        [{ "signed-out-here": "yes" }, { "signed-out-here": "no" }, { "inventory:signed-out-here": "yes" }],
        (tab) => Effect.map(sessionOf({ kept: {}, tab }), (session) => session.signedOutHere()),
        { concurrency: 1 }
      )
      expect(read).toEqual([true, false, false])
    })
  )
})

describe("inventory:signed-in-changed, the storage event other tabs hear", () => {
  it.live(
    "asks who is signed in again for that key, and for no other",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadAs({ ...pageStart() }, dana)
      for (const key of ["signed-in", "theme", "signed-in-changed", "inventory:signed-in-changed "]) {
        window.dispatchEvent(Object.assign(new Event("storage"), { key }))
      }
      // Heard at once: another tab's change is asked about as the event comes.
      expect(t.page.asked.length).toBe(1)
      window.dispatchEvent(Object.assign(new Event("storage"), { key: "inventory:signed-in-changed" }))
      expect(t.page.asked.length).toBe(2)
    }, Effect.scoped)
  )
})

/** Answers the file-store operations used by sign-out, after the transaction commits. */
const indexedFiles = (files: Record<string, File>) => ({
  open: () => {
    const db = {
      close: () => undefined,
      transaction: () => {
        const tx = {
          oncomplete: () => {},
          objectStore: () => ({
            getAllKeys: () => ({ result: R.keys(files) }),
            delete: (key: string) => {
              delete files[key]
              return { result: undefined }
            }
          })
        }
        queueMicrotask(() => tx.oncomplete())
        return tx
      }
    }
    const request = { result: db, onsuccess: () => {} }
    queueMicrotask(() => request.onsuccess())
    return request
  }
})

it.live(
  "offers to stay signed in and erases only the departing account's progress when confirmed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const own = { organizationId: "org_prairie", memberId: "mem_dana" }
    const second = { organizationId: "org_northline", memberId: "mem_dana_northline" }
    const other = { organizationId: "org_prairie", memberId: "mem_marcus" }
    const upload = progressKey({ ...own, screen: "upload" })
    const otherUpload = progressKey({ ...other, screen: "upload" })
    const files = {
      [upload]: new File(["synthetic inventory"], "first.csv"),
      [otherUpload]: new File(["another synthetic inventory"], "second.csv")
    }
    vi.stubGlobal("indexedDB", indexedFiles(files))
    yield* Effect.addFinalizer(() => Effect.sync(() => vi.unstubAllGlobals()))
    const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")
    const queue = progressKey({ ...own, screen: `import:${importId}:acts:tab-one` })
    const otherTabQueue = progressKey({ ...own, screen: `import:${importId}:acts:tab-two` })
    const conversation = progressKey({ ...second, screen: "assistant:Items" })
    const undo = progressKey({ ...own, screen: `import:${importId}` })
    const waiting = progressKey({ ...own, screen: `import:${importId}:waiting:tab-one` })
    const dismissal = progressKey({ ...own, screen: `import:${importId}:takenBack` })
    const notices = progressKey({ ...own, screen: "notices:tab-one" })
    const entry = ActSent.make({
      act: QueuedReviewAct.make({
        commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61"),
        command: DecideRow.Command.make({
          importId,
          row: RowId.make("row-2"),
          step: "one-row",
          sawGroup: 0,
          covered: false,
          asItReads: false,
          opening: 1,
          saw: 3,
          sawUndone: 0,
          flags: '{"edits":{"name":"synthetic edit"},"stored":"Replace"}',
          madeOn: 2,
          label: "Replace"
        })
      })
    })
    // Breaks when a decision the server has is counted with those a person would lose, as text or as the tab holds it.
    const saved = ActSaved.make({
      act: QueuedReviewAct.make(
        Struct.assign(entry.act, { commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62") })
      ),
      change: 4
    })
    const savedText = yield* StoredReviewQueue.FromJson.encodeEffect(O.some([saved])).pipe(Effect.orDie)
    const savedQueue = progressKey({ ...own, screen: `import:${importId}:acts:tab-three` })
    const savedHere = progressKey({ ...own, screen: `import:${importId}:acts:tab-four` })
    const encoded = yield* StoredReviewQueue.FromJson.encodeEffect(O.some([entry])).pipe(Effect.orDie)
    const kept = {
      [upload]: "synthetic upload",
      [queue]: encoded,
      [otherTabQueue]: encoded,
      [savedQueue]: savedText,
      [savedHere]: savedText,
      [conversation]: "synthetic prompt",
      [undo]: "synthetic undo",
      [waiting]: "null",
      [dismissal]: "synthetic dismissal",
      [notices]: "synthetic notice",
      [otherUpload]: "another member's upload",
      theme: "dark"
    }
    const page = yield* loadAs(
      { ...pageStart(), kept },
      signedInWithMemberships({
        who: "Dana",
        organization: "Prairie",
        memberships: [
          OrganizationChoice.make({
            id: OrganizationId.make(second.organizationId),
            memberId: O.some(MemberId.make(second.memberId)),
            name: DisplayName.make("Northline")
          })
        ]
      })
    )
    const shell = yield* Effect.promise(() => import("../../../src/web/Shell/Shell.atoms.ts"))
    const { registry } = page
    const drafts = yield* Effect.promise(() => import("@inventory/catalog-web/Draft/Draft.atoms"))
    registry.set(drafts.tabQueueOf(savedHere), O.some([saved]))
    registry.mount(shell.signOutConfirmation)
    registry.set(shell.signOutSaid, undefined)
    yield* AtomRegistry.getResult(registry, shell.signOutSaid, { suspendOnWaiting: true })
    expect(O.map(registry.get(shell.signOutConfirmation), ({ unsent }) => unsent)).toEqual(
      O.some({ files: 1, decisions: 1, offline: 0, unavailable: false })
    )
    expect(page.page.left).toEqual([])
    registry.set(shell.confirmSignOut, false)
    yield* AtomRegistry.getResult(registry, shell.confirmSignOut, { suspendOnWaiting: true })
    expect(registry.get(shell.signOutConfirmation)).toEqual(O.none())
    expect(kept[queue]).toBe(encoded)
    expect(R.keys(files)).toEqual([upload, otherUpload])
    expect(page.page.left).toEqual([])
    registry.set(shell.signOutSaid, undefined)
    yield* AtomRegistry.getResult(registry, shell.signOutSaid, { suspendOnWaiting: true })
    registry.set(shell.confirmSignOut, true)
    yield* AtomRegistry.getResult(registry, shell.confirmSignOut, { suspendOnWaiting: true })
    expect(page.page.left).toEqual(["/"])
    expect(R.keys(files)).toEqual([otherUpload])
    expect(A.filter(R.keys(kept), (key) => key === "theme" || Str.startsWith("progress:")(key))).toEqual([
      otherUpload,
      "theme"
    ])
  }, Effect.scoped)
)

it.live(
  "opens the latest progress generation when a tab first signs in",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const t = yield* loadAs(pageStart(), nobody)
    yield* Effect.promise(() => import("../../../src/web/Runtime/Session.runtime.ts"))
    const { canWriteProgress } = yield* Effect.promise(
      () => import("@inventory/review/SavedProgress/ProgressWrites.browser")
    )
    expect(canWriteProgress()).toBe(true)
    t.page.kept["inventory:progress-generation"] = "synthetic-next-generation"
    expect(canWriteProgress()).toBe(false)
    t.registry.set(t.session.refreshSession, undefined)
    yield* until(() => A.length(t.page.asked) === 2)
    answerAt(t.page, 1, dana, 200)
    yield* Effect.orDie(AtomRegistry.getResult(t.registry, t.session.session, { suspendOnWaiting: true }))
    expect(canWriteProgress()).toBe(true)
  }, Effect.scoped)
)
