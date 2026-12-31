/**
 * The queue that counts the rows left to decide of each open import on the first screen. The server is the test's own:
 * each count stays out until the test answers it, so what was asked, in what order and beside what is seen as it
 * happens.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { OpenImports } from "@inventory/catalog-contract/Import/Import.read"
import { DraftMoved, ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import type { RemoveRequest } from "@inventory/catalog-contract/Import/Press.payload"
import type { OpenImportLine } from "@inventory/catalog-contract/Import/values/OpenImportLine.value"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemsSettledState } from "@inventory/catalog-domain/Import/ItemsSettled.view"
import { catalogKeys } from "@inventory/catalog-web/Catalog.data"
import { importViewOf, importViewShownOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { lineHeldOf, openImports, removeImportOf } from "@inventory/catalog-web/Import/Imports.atoms"
import { countLanded, leaveFailedCount, openCountSaidOf } from "@inventory/catalog-web/Upload/OpenCounts.atoms"
import * as UploadState from "@inventory/catalog-web/Upload/Upload.state"
import { uploadState } from "@inventory/catalog-web/Upload/UploadProgress.atoms"
import { invalidate } from "@inventory/client/Api.runtime"
import { settle } from "@inventory/client/TestWorld"
import { OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import {
  importNo,
  itemsModelStart,
  itemsModelWith,
  lineAt,
  registryOnTestClock,
  registryStart,
  viewAt
} from "../support/catalog.ts"
import { memberOf, memberStart } from "../support/session.ts"

vi.hoisted(() => {
  Object.assign(globalThis, {
    document: Object.assign(new EventTarget(), { cookie: "", visibilityState: "visible", querySelector: () => null }),
    window: Object.assign(new EventTarget(), {
      location: { pathname: "/", search: "" },
      history: { replaceState: () => undefined }
    })
  })
})

type Refusal = ImportNotFound | StorageUnavailable
type Asked = { readonly id: ImportId; readonly answer: Deferred.Deferred<ImportView, Refusal> }

const a = importNo(61)
const b = importNo(62)
const c = importNo(63)
const names: ReadonlyArray<{ readonly id: ImportId; readonly name: string }> = [
  { id: a, name: "a" },
  { id: b, name: "b" },
  { id: c, name: "c" }
]
const nameOf = (id: ImportId): string =>
  A.findFirst(names, (entry) => entry.id === id).pipe(O.match({ onNone: () => "another", onSome: ({ name }) => name }))
const lines = A.map(names, ({ id, name }) => lineAt({ id, fileName: `${name}.csv`, change: 1, rowCount: 200 }))

/** The view of import `id` with `decision` of its 200 rows left to decide, at change `change`. */
const counted = (input: { readonly id: ImportId; readonly decision: number; readonly change: number }): ImportView =>
  viewAt({
    id: input.id,
    fileName: `${nameOf(input.id)}.csv`,
    change: input.change,
    progress: {
      needsAtStart: input.decision,
      needs: input.decision,
      decision: input.decision,
      cannot: 0,
      ready: 200 - input.decision,
      fixedRows: 0,
      fixedCells: 0,
      rows: 200
    }
  })
const storageDown = StorageUnavailable.make({ during: "Read" })

/** What the server does as the test goes: the list it answers, and what a removal comes to. */
type Server = {
  readonly listed: MutableRef.MutableRef<ReadonlyArray<OpenImportLine>>
  readonly lists: MutableRef.MutableRef<number>
  readonly asked: MutableRef.MutableRef<ReadonlyArray<Asked>>
  readonly out: MutableRef.MutableRef<ReadonlyArray<string>>
  readonly most: MutableRef.MutableRef<number>
  readonly removals: MutableRef.MutableRef<ReadonlyArray<number>>
}

const serverOf = (listed: ReadonlyArray<OpenImportLine>): Server => ({
  listed: MutableRef.make(listed),
  lists: MutableRef.make(0),
  asked: MutableRef.make<ReadonlyArray<Asked>>([]),
  out: MutableRef.make<ReadonlyArray<string>>([]),
  most: MutableRef.make(0),
  removals: MutableRef.make<ReadonlyArray<number>>([])
})

const endpointsOf = (server: Server) => ({
  imports: {
    open: () =>
      Effect.sync(() => {
        MutableRef.update(server.lists, Num.increment)
        return OpenImports.make({ imports: MutableRef.get(server.listed), older: 0 })
      }),
    get: Effect.fnUntraced(function* ({
      params: { id }
    }: {
      readonly params: { readonly id: ImportId }
    }): Effect.fn.Return<ImportView, Refusal> {
      const answer = yield* Deferred.make<ImportView, Refusal>()
      MutableRef.update(server.asked, A.append({ id, answer }))
      const out = MutableRef.updateAndGet(server.out, A.append(nameOf(id)))
      MutableRef.update(server.most, (most) => Num.max(most, out.length))
      // Answered or ended by the page: one request of this import fewer is out.
      const ends = Effect.sync(() => {
        MutableRef.update(server.out, (now) =>
          A.findFirstIndex(now, (name) => name === nameOf(id)).pipe(
            O.match({ onNone: () => now, onSome: (index) => A.remove(now, index) })
          )
        )
      })
      return yield* Deferred.await(answer).pipe(Effect.ensuring(ends))
    }),
    remove: ({ payload }: { readonly payload: RemoveRequest }) =>
      Effect.suspend(() => {
        MutableRef.update(server.removals, A.append(payload.seen))
        return Effect.fail(
          DraftMoved.make({ change: 9, detail: ReviewFailure.cases.MovedRemove.make({ fileName: "a.csv" }) })
        )
      })
  }
})

/**
 * The first screen on this server: its list and each card's sentence, looked at as the screen looks at them. `leaves`
 * goes to another page, `returns` comes back.
 */
const firstScreen = Effect.fnUntraced(function* (listed: ReadonlyArray<OpenImportLine>): Effect.fn.Return<
  {
    readonly registry: AtomRegistry.AtomRegistry
    readonly server: Server
    readonly session: Atom.Writable<ReturnType<typeof memberOf>>
    /** Each count asked for so far, by its file. */
    readonly asked: () => ReadonlyArray<string>
    readonly said: (id: ImportId) => string
    readonly answers: (view: ImportView) => Effect.Effect<void>
    readonly fails: (input: { readonly id: ImportId; readonly why: Refusal }) => Effect.Effect<void>
    readonly settles: (finished: number) => Effect.Effect<void>
    readonly leaves: () => void
    readonly returns: () => void
  },
  never,
  Scope.Scope
> {
  const server = serverOf(listed)
  const finished = yield* Queue.unbounded<number>()
  const model = yield* itemsModelWith({
    ...itemsModelStart,
    settled: () =>
      Stream.fromQueue(finished).pipe(
        Stream.map((settled) => ({ state: ItemsSettledState.make({ settled }), cursor: settled, position: null }))
      )
  })
  const session = Atom.make(memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" })).pipe(Atom.keepAlive)
  const registry = yield* registryOnTestClock({
    ...registryStart,
    endpoints: endpointsOf(server),
    signedIn: O.some(session),
    model: O.some(model),
    watchedOn: O.some(model)
  })
  const show = () => {
    const looks = [
      registry.mount(openImports),
      registry.mount(countLanded),
      ...A.map(listed, ({ id }) => registry.mount(openCountSaidOf(id)))
    ]
    return () => A.forEach(looks, (stop) => stop())
  }
  const shown = MutableRef.make(show())
  yield* settle
  const latest = (id: ImportId) =>
    server.asked.pipe(
      MutableRef.get,
      A.findLast((entry) => entry.id === id),
      O.getOrThrow
    )
  return {
    registry,
    server,
    session,
    asked: () =>
      server.asked.pipe(
        MutableRef.get,
        A.map(({ id }) => nameOf(id))
      ),
    said: (id) => registry.get(openCountSaidOf(id)),
    answers: (view) => Deferred.succeed(latest(view.id).answer, view).pipe(Effect.andThen(settle)),
    fails: ({ id, why }) => Deferred.fail(latest(id).answer, why).pipe(Effect.andThen(settle)),
    settles: (count) => Queue.offer(finished, count).pipe(Effect.andThen(settle)),
    leaves: () => MutableRef.get(shown)(),
    returns: () => {
      MutableRef.set(shown, show())
    }
  }
})

const comesBackToTheTab = Effect.sync(() => window.dispatchEvent(new Event("visibilitychange"))).pipe(
  Effect.andThen(settle)
)

describe("counting the open imports of the first screen", () => {
  it.effect(
    "asks for one at a time, in the list's order, and says what each card waits for",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* firstScreen(lines)
      expect(t.asked()).toEqual(["a"])
      expect(A.map([a, b, c], t.said)).toEqual([
        "Counting the rows left to decide",
        "Not counted yet",
        "Not counted yet"
      ])
      yield* t.answers(counted({ id: a, decision: 24, change: 1 }))
      expect(t.asked()).toEqual(["a", "b"])
      expect(t.said(a)).toBe("24 of 200 rows need a decision")
      expect(t.registry.get(countLanded)).toBe("a.csv: 24 of 200 rows need a decision")
      yield* t.answers(counted({ id: b, decision: 0, change: 1 }))
      yield* t.answers(counted({ id: c, decision: 1, change: 1 }))
      expect(A.map([a, b, c], t.said)).toEqual([
        "24 of 200 rows need a decision",
        "Nothing left to decide",
        "1 of 200 rows needs a decision"
      ])
      expect(t.asked()).toEqual(["a", "b", "c"])
      expect(MutableRef.get(t.server.most)).toBe(1)
      expect(MutableRef.get(t.server.lists)).toBe(1)
    })
  )

  it.effect(
    "goes on after a count that failed, says so on its card, and does not ask for it again by itself",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* firstScreen(lines)
      yield* t.fails({ id: a, why: storageDown })
      expect(t.said(a)).toBe("The rows left to decide could not be counted")
      expect(t.asked()).toEqual(["a", "b"])
      yield* t.answers(counted({ id: b, decision: 2, change: 1 }))
      yield* t.answers(counted({ id: c, decision: 3, change: 1 }))
      expect(t.asked()).toEqual(["a", "b", "c"])
    })
  )

  it.effect(
    "goes on after an import removed elsewhere, and reads the list again once, though the list still names it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* firstScreen(lines)
      const gone = ImportNotFound.make({
        detail: ReviewFailure.cases.MissingImport.make({}),
        organizationId: OrganizationId.make("org_prairie")
      })
      yield* t.fails({ id: a, why: gone })
      expect(MutableRef.get(t.server.lists)).toBe(2)
      expect(t.asked()).toEqual(["a", "b"])
      yield* Effect.sync(() => invalidate(catalogKeys.import(a)))
      yield* t.answers(counted({ id: b, decision: 2, change: 1 }))
      yield* t.fails({ id: a, why: gone })
      expect(t.asked()).toEqual(["a", "b", "a", "c"])
      expect(MutableRef.get(t.server.lists)).toBe(2)
    })
  )

  it.effect(
    "reads the list again once when a count shows the import was confirmed elsewhere",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* firstScreen(lines)
      MutableRef.set(t.server.listed, A.drop(lines, 1))
      yield* t.answers(Struct.assign(counted({ id: a, decision: 0, change: 1 }), { status: "Imported" as const }))
      expect(MutableRef.get(t.server.lists)).toBe(2)
      expect(t.asked()).toEqual(["a", "b"])
    })
  )

  it.effect(
    "reads the list again once when a count is of a later change than the card's line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* firstScreen(lines)
      yield* t.answers(counted({ id: a, decision: 5, change: 2 }))
      expect(MutableRef.get(t.server.lists)).toBe(2)
      yield* t.answers(counted({ id: b, decision: 5, change: 1 }))
      yield* t.answers(counted({ id: c, decision: 5, change: 1 }))
      expect(MutableRef.get(t.server.lists)).toBe(2)
      expect(t.asked()).toEqual(["a", "b", "c"])
    })
  )

  it.effect(
    "goes on when the card being counted leaves the list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* firstScreen(lines)
      MutableRef.set(t.server.listed, A.drop(lines, 1))
      yield* Effect.sync(() => invalidate(catalogKeys.openImports))
      yield* settle
      expect(t.asked()).toEqual(["a", "b"])
    })
  )
})

describe("an import that changes while the first screen is open", () => {
  it.effect(
    "is counted again by itself, its count said as an old one until then",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* firstScreen(lines)
      yield* t.answers(counted({ id: a, decision: 24, change: 1 }))
      yield* t.answers(counted({ id: b, decision: 2, change: 1 }))
      yield* Effect.sync(() => invalidate(catalogKeys.import(a)))
      yield* settle
      // The request that is out lands first.
      expect(t.asked()).toEqual(["a", "b", "c"])
      expect(t.said(a)).toBe("24 of 200 rows needed a decision. Not counted again yet.")
      yield* t.answers(counted({ id: c, decision: 3, change: 1 }))
      expect(t.asked()).toEqual(["a", "b", "c", "a"])
      expect(t.said(a)).toBe("24 of 200 rows needed a decision. Counting again.")
      yield* t.answers(counted({ id: a, decision: 23, change: 1 }))
      expect(t.said(a)).toBe("23 of 200 rows need a decision")
      expect(t.asked()).toEqual(["a", "b", "c", "a"])
      expect(MutableRef.get(t.server.most)).toBe(1)
    })
  )

  it.effect(
    "changed while its own count was out, is counted again: that answer is said as an old one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* firstScreen(A.take(lines, 1))
      yield* Effect.sync(() => invalidate(catalogKeys.import(a)))
      yield* settle
      expect(t.asked()).toEqual(["a"])
      yield* t.answers(counted({ id: a, decision: 24, change: 1 }))
      expect(t.asked()).toEqual(["a", "a"])
      expect(t.said(a)).toBe("24 of 200 rows needed a decision. Counting again.")
      yield* t.answers(counted({ id: a, decision: 20, change: 1 }))
      expect(t.said(a)).toBe("20 of 200 rows need a decision")
    })
  )

  it.effect(
    "and that the list names at a later change than its count's answer, is counted again, once for that change",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* firstScreen(A.take(lines, 1))
      MutableRef.set(t.server.listed, [lineAt({ id: a, fileName: "a.csv", change: 5, rowCount: 200 })])
      yield* Effect.sync(() => invalidate(catalogKeys.openImports))
      yield* settle
      expect(t.asked()).toEqual(["a"])
      yield* t.answers(counted({ id: a, decision: 24, change: 4 }))
      expect(t.said(a)).toBe("24 of 200 rows needed a decision. Counting again.")
      expect(t.asked()).toEqual(["a", "a"])
      // A server that goes on answering from an older read is not asked for ever.
      yield* t.answers(counted({ id: a, decision: 24, change: 4 }))
      expect(t.said(a)).toBe("24 of 200 rows need a decision")
      expect(t.asked()).toEqual(["a", "a"])
    })
  )

  it.effect(
    "counts every import again, and reads the list again, when an import or a take-back finished",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* firstScreen(A.take(lines, 2))
      yield* t.settles(4)
      yield* t.answers(counted({ id: a, decision: 24, change: 1 }))
      yield* t.answers(counted({ id: b, decision: 2, change: 1 }))
      expect(t.asked()).toEqual(["a", "b"])
      yield* t.settles(5)
      expect(MutableRef.get(t.server.lists)).toBe(2)
      expect(t.said(b)).toBe("2 of 200 rows needed a decision. Not counted again yet.")
      yield* t.answers(counted({ id: a, decision: 20, change: 1 }))
      yield* t.answers(counted({ id: b, decision: 1, change: 1 }))
      expect(t.asked()).toEqual(["a", "b", "a", "b"])
      expect(MutableRef.get(t.server.most)).toBe(1)
    })
  )
})

describe("a visit after another page", () => {
  it.effect(
    "says the count it had as an old one, and counts again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* firstScreen(A.take(lines, 2))
      yield* t.answers(counted({ id: a, decision: 24, change: 1 }))
      yield* t.answers(counted({ id: b, decision: 2, change: 1 }))
      t.leaves()
      yield* settle
      t.returns()
      yield* settle
      expect(t.asked()).toEqual(["a", "b", "a"])
      expect(A.map([a, b], t.said)).toEqual([
        "24 of 200 rows needed a decision. Counting again.",
        "2 of 200 rows needed a decision. Not counted again yet."
      ])
      yield* t.answers(counted({ id: a, decision: 24, change: 1 }))
      expect(t.said(a)).toBe("24 of 200 rows need a decision")
    })
  )

  it.effect(
    "says the server's count, not the one of a view another screen gave meanwhile",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* firstScreen(A.take(lines, 1))
      yield* t.answers(counted({ id: a, decision: 24, change: 1 }))
      t.leaves()
      yield* settle
      // What a reopened import's own answer puts in place.
      yield* Effect.sync(() => t.registry.set(importViewOf(a), counted({ id: a, decision: 30, change: 1 })))
      t.returns()
      yield* settle
      expect(t.said(a)).toBe("30 of 200 rows needed a decision. Counting again.")
      yield* t.answers(counted({ id: a, decision: 7, change: 1 }))
      expect(t.said(a)).toBe("7 of 200 rows need a decision")
      expect(t.asked()).toEqual(["a", "a"])
    })
  )

  it.effect(
    "starts no count once the first screen is left",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* firstScreen(lines)
      t.leaves()
      yield* t.answers(counted({ id: a, decision: 24, change: 1 }))
      expect(t.asked()).toEqual(["a"])
    })
  )

  it.effect(
    "shows nothing of the counts of the organization the person was in before",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* firstScreen(A.take(lines, 1))
      yield* t.answers(counted({ id: a, decision: 24, change: 1 }))
      yield* Effect.sync(() =>
        t.registry.set(t.session, memberOf({ organization: "org_river", account: "mem_dana", id: "mem_dana_river" }))
      )
      yield* settle
      expect(t.said(a)).toBe("Counting the rows left to decide")
      expect(t.asked()).toEqual(["a", "a"])
    })
  )
})

describe("the file an import's page names from the list", () => {
  it.effect(
    "is none once the person is in another organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* firstScreen(A.take(lines, 1))
      t.registry.mount(lineHeldOf(a))
      expect(O.map(t.registry.get(lineHeldOf(a)), ({ fileName }) => fileName)).toEqual(O.some("a.csv"))
      MutableRef.set(t.server.listed, [])
      yield* Effect.sync(() =>
        t.registry.set(t.session, memberOf({ organization: "org_river", account: "mem_dana", id: "mem_dana_river" }))
      )
      yield* settle
      expect(t.registry.get(lineHeldOf(a))).toEqual(O.none())
    })
  )
})

describe("the sentence said to a reader who does not see the cards", () => {
  const landed = "a.csv: 24 of 200 rows need a decision"

  it.effect(
    "is empty once its import has left the list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* firstScreen(A.take(lines, 1))
      yield* t.answers(counted({ id: a, decision: 24, change: 1 }))
      expect(t.registry.get(countLanded)).toBe(landed)
      MutableRef.set(t.server.listed, [])
      yield* Effect.sync(() => invalidate(catalogKeys.openImports))
      yield* settle
      expect(t.registry.get(countLanded)).toBe("")
    })
  )

  it.effect(
    "is empty while its import is owed another count",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* firstScreen(A.take(lines, 1))
      yield* t.answers(counted({ id: a, decision: 24, change: 1 }))
      expect(t.registry.get(countLanded)).toBe(landed)
      yield* Effect.sync(() => invalidate(catalogKeys.import(a)))
      yield* settle
      expect(t.registry.get(countLanded)).toBe("")
      yield* t.answers(counted({ id: a, decision: 23, change: 1 }))
      expect(t.registry.get(countLanded)).toBe("a.csv: 23 of 200 rows need a decision")
    })
  )

  it.effect(
    "is empty for an import that its count shows confirmed elsewhere",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* firstScreen(A.take(lines, 1))
      yield* t.answers(counted({ id: a, decision: 24, change: 1 }))
      yield* Effect.sync(() => invalidate(catalogKeys.import(a)))
      yield* settle
      yield* t.answers(Struct.assign(counted({ id: a, decision: 0, change: 1 }), { status: "Imported" as const }))
      // The list still names it: the card is there, and nothing is said of it.
      expect(t.said(a)).toBe("Nothing left to decide")
      expect(t.registry.get(countLanded)).toBe("")
    })
  )
})

describe("counting while this tab uploads a file", () => {
  const reading = UploadState.State.cases.Reading.make({ fileName: "new.csv", rowsRead: 0, rows: { kind: "Unknown" } })
  const failed = UploadState.State.cases.Failed.make({
    fileName: "new.csv",
    step: "Save",
    message: "The connection was lost."
  })
  const ends: ReadonlyArray<{ readonly how: string; readonly state: UploadState.State }> = [
    { how: "failed", state: failed },
    { how: "was cancelled", state: UploadState.initial }
  ]
  it.effect.each(ends)(
    "waits for the upload, says so, and goes on after one that $how",
    Effect.fnUntraced(function* ({ state }): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* firstScreen(A.take(lines, 2))
      yield* Effect.sync(() => t.registry.set(uploadState, reading))
      yield* t.answers(counted({ id: a, decision: 24, change: 1 }))
      expect(t.asked()).toEqual(["a"])
      expect(t.said(b)).toBe("Counted after the upload")
      yield* Effect.sync(() => t.registry.set(uploadState, state))
      yield* settle
      expect(t.asked()).toEqual(["a", "b"])
      expect(t.said(b)).toBe("Counting the rows left to decide")
    })
  )
})

describe("Continue on a card", () => {
  it.effect(
    "during its count waits for that request, however often the person looks away and back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* firstScreen(A.take(lines, 1))
      yield* Effect.sync(() => leaveFailedCount({ registry: t.registry, id: a }))
      t.registry.mount(importViewShownOf(a))
      t.leaves()
      yield* settle
      yield* comesBackToTheTab
      yield* comesBackToTheTab
      expect(t.asked()).toEqual(["a"])
      expect(MutableRef.get(t.server.out)).toEqual(["a"])
      yield* t.answers(counted({ id: a, decision: 24, change: 1 }))
      expect(AsyncResult.isSuccess(t.registry.get(importViewShownOf(a)))).toBe(true)
      // Once it has an answer, coming back asks for what others did meanwhile.
      yield* comesBackToTheTab
      expect(t.asked()).toEqual(["a", "a"])
    })
  )

  it.effect(
    "after its count failed asks again at once and shows that it is reading, not the failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* firstScreen(A.take(lines, 1))
      yield* t.fails({ id: a, why: storageDown })
      yield* Effect.sync(() => leaveFailedCount({ registry: t.registry, id: a }))
      t.leaves()
      t.registry.mount(importViewShownOf(a))
      yield* settle
      expect(AsyncResult.isInitial(t.registry.get(importViewShownOf(a)))).toBe(true)
      expect(MutableRef.get(t.server.out)).toEqual(["a"])
    })
  )
})

describe("Remove on a card whose import a colleague confirmed, took back and reopened", () => {
  it.effect(
    "names the change the list gave, is refused, puts the card back and reads the list again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const only = A.take(lines, 1)
      const t = yield* firstScreen(only)
      yield* t.answers(counted({ id: a, decision: 24, change: 9 }))
      const before = MutableRef.get(t.server.lists)
      t.registry.mount(removeImportOf(a))
      yield* Effect.sync(() => A.forEach(only, (line) => t.registry.set(removeImportOf(a), line)))
      yield* settle
      expect(MutableRef.get(t.server.removals)).toEqual([1])
      expect(MutableRef.get(t.server.lists)).toBe(before + 1)
      expect(
        t.registry.get(openImports).pipe(
          AsyncResult.value,
          O.map(({ imports }) => imports.length)
        )
      ).toEqual(O.some(1))
    })
  )
})
