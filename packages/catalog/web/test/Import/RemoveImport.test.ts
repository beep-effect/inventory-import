import { describe, expect, it } from "@effect/vitest"
import { assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import type * as Layer from "effect/Layer"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import { OpenImports } from "@inventory/catalog-contract/Import/Import.read"
import { AlreadyImported, DraftMoved, ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import type { RemoveRequest } from "@inventory/catalog-contract/Import/Press.payload"
import { PressPicture } from "@inventory/catalog-contract/Import/Press.payload"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { SheetChoice } from "@inventory/catalog-domain/Reading/values/SheetChoice.value"
import { confirmedImports } from "@inventory/catalog-web/Activity/PastImports.atoms"
import { importTableOf, openWorkbookOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { openImports, removeImportOf } from "@inventory/catalog-web/Import/Imports.atoms"
import { OpenWorkbook } from "@inventory/catalog-web/Import/values/OpenWorkbook.value"
import { settle, testTime } from "@inventory/client/TestWorld"
// Removing an open import. The rules that hurt when wrong: a card for an import that no longer exists must not stay
// on the first screen (after a refusal the list is asked again), an import somebody already removed counts as removed,
// and nothing of a removed import is kept in the tab, its staged rows least of all.
import { OrganizationId } from "@inventory/kernel/Ids"

import { emptyTable } from "../support/catalog.ts"
import { importNo, registryOnTime, registryStart, viewAt } from "../support/catalog.ts"

// Removing reads the browser's address (it leaves one that names the import: `RemoveImportAddress.test.ts`); here it
// names none.
vi.hoisted(() => {
  Object.assign(globalThis, { window: { location: { pathname: "/", search: "" } } })
})

/** What the server answers a removal with. */
type Remove = (request: {
  readonly params: { readonly id: ImportId }
  readonly payload: RemoveRequest
}) => Effect.Effect<void, ImportNotFound | AlreadyImported | DraftMoved>

/** A server with two open imports; `remove` answers as the test says, on `time` (the test's clock). */
const worldOn = (options: { readonly remove: Remove; readonly time: Layer.Layer<never> }) => {
  const { remove, time } = options
  const first = viewAt({
    id: importNo(21),
    change: 1,
    fileName: "a.csv",
    press: O.some(PressPicture.make({ seen: 4, shown: "" }))
  })
  const second = viewAt({ id: importNo(22), change: 1, fileName: "b.csv" })
  // An import removed, or found already gone, is no longer in the list the server answers (`gone`).
  const asked = { open: 0, past: 0, table: 0, gone: MutableHashSet.empty<ImportId>() }
  return registryOnTime({
    ...registryStart,
    time,
    endpoints: {
      imports: {
        open: () =>
          Effect.sync(() => {
            asked.open++
            return OpenImports.make({
              views: A.filter([first, second], (view) => !MutableHashSet.has(asked.gone, view.id)),
              older: 0
            })
          }),
        confirmed: () =>
          Effect.sync(() => {
            asked.past++
            return []
          }),
        table: () =>
          Effect.sync(() => {
            asked.table++
            return Struct.assign(emptyTable, { fileName: `items-${asked.table}.csv` })
          }),
        remove: (request: Parameters<Remove>[0]) =>
          remove(request).pipe(
            Effect.tap(() => Effect.sync(() => MutableHashSet.add(asked.gone, request.params.id))),
            Effect.tapError((error) =>
              Effect.sync(() => {
                if (ImportNotFound.is(error)) MutableHashSet.add(asked.gone, request.params.id)
              })
            )
          )
      }
    }
  }).pipe(
    Effect.map((registry) => {
      registry.mount(openImports)
      const listed = () =>
        registry.get(openImports).pipe(
          AsyncResult.value,
          O.map((list) => A.map(list.views, (view) => view.fileName))
        )
      const press = (view: typeof first) => {
        registry.mount(removeImportOf(view.id))
        registry.set(removeImportOf(view.id), view)
        return Effect.exit(AtomRegistry.getResult(registry, removeImportOf(view.id)))
      }
      return { registry, first, second, asked, listed, press }
    })
  )
}

/** The server, on the clock of the `it.effect` test that asks for it. */
const world = (remove: Remove): ReturnType<typeof worldOn> =>
  Effect.flatMap(testTime, (time) => worldOn({ remove, time }))

describe("removing an open import", () => {
  it.effect(
    "is sent as the browser keeps it when the page is left, so a person who leaves right after pressing still has it removed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const kept: Array<boolean> = []
      const t = yield* world(() =>
        FetchHttpClient.RequestInit.pipe(
          Effect.serviceOption,
          Effect.flatMap((init) => Effect.sync(() => kept.push(O.exists(init, (given) => given.keepalive === true))))
        )
      )
      yield* settle
      yield* t.press(t.first)
      expect(kept).toEqual([true])
    })
  )

  it.effect(
    "that is already gone counts as removed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world(() =>
        Effect.fail(
          ImportNotFound.make({
            detail: ReviewFailure.cases.MissingImport.make({}),
            organizationId: OrganizationId.make("org_prairie")
          })
        )
      )
      yield* settle
      const exit = yield* t.press(t.first)
      assertTrue(Exit.isSuccess(exit))
      // Its card leaves the open imports at once, as for one this press removed, and the list read again agrees.
      assertSome(t.listed(), ["b.csv"])
      yield* settle
      assertSome(t.listed(), ["b.csv"])
    })
  )

  it.effect(
    "that the server refuses puts the card back and asks for the list again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world(() =>
        Effect.fail(
          AlreadyImported.make({ detail: ReviewFailure.cases.AlreadyImported.make({ fileName: "items.csv" }) })
        )
      )
      yield* settle
      expect(t.asked.open).toBe(1)
      const exit = yield* t.press(t.first)
      yield* settle
      expect(exit).toEqual(
        Exit.fail(AlreadyImported.make({ detail: ReviewFailure.cases.AlreadyImported.make({ fileName: "items.csv" }) }))
      )
      assertSome(t.listed(), ["a.csv", "b.csv"])
      expect(t.asked.open).toBe(2)
    })
  )

  it.effect(
    "the card returns with the stale removal reason when another page has changed the import",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const answer = yield* Deferred.make<void, DraftMoved>()
      const seen: Array<number> = []
      const t = yield* world(({ payload }) =>
        Effect.suspend(() => {
          seen.push(payload.seen)
          return Deferred.await(answer)
        })
      )
      yield* settle
      const removal = removeImportOf(t.first.id)
      t.registry.mount(removal)
      t.registry.set(removal, t.first)
      yield* settle
      expect(seen).toEqual([4])
      assertSome(t.listed(), ["b.csv"])
      const moved = DraftMoved.make({
        detail: ReviewFailure.cases.MovedRemove.make({ fileName: t.first.fileName }),
        change: 5
      })
      yield* Deferred.fail(answer, moved)
      yield* settle
      const exit = yield* Effect.exit(AtomRegistry.getResult(t.registry, removal))
      expect(exit).toEqual(Exit.fail(moved))
      assertSome(t.listed(), ["a.csv", "b.csv"])
      expect(t.asked.open).toBe(2)
    })
  )

  it.effect(
    "asks for the past imports again, where one that was taken back is listed until it is removed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world(() => Effect.void)
      t.registry.mount(confirmedImports)
      yield* settle
      expect(t.asked).toMatchObject({ open: 1, past: 1 })
      yield* t.press(t.first)
      yield* settle
      expect(t.asked).toMatchObject({ open: 2, past: 2 })
    })
  )

  it.effect(
    "lets its staged rows go: nothing of it is kept in the tab",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world(() => Effect.void)
      yield* settle
      // The review of the file was open: its rows are kept for the page.
      const leave = t.registry.mount(importTableOf(t.first.id))
      yield* settle
      leave()
      expect(t.asked.table).toBe(1)
      yield* t.press(t.first)
      yield* settle
      // A look at them now asks the server: the kept answer is gone.
      t.registry.mount(importTableOf(t.first.id))
      yield* settle
      expect(t.asked.table).toBe(2)
    })
  )

  it.effect(
    "forgets the workbook it was read from, and leaves the other import's alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world(() => Effect.void)
      yield* settle
      // The workbook each import was read from is in the tab.
      const book = O.some(
        OpenWorkbook.make({
          file: new File([], "a.xlsx"),
          sheets: [],
          chosen: SheetChoice.make({
            name: "Items",
            position: 1,
            sheetCount: 1,
            reason: "ChosenByPerson",
            explanation: "Chosen sheet"
          })
        })
      )
      for (const view of [t.first, t.second]) {
        t.registry.set(openWorkbookOf(view.id), book)
      }
      yield* t.press(t.first)
      yield* settle
      expect([
        t.registry.get(openWorkbookOf(t.first.id)),
        O.isSome(t.registry.get(openWorkbookOf(t.second.id)))
      ]).toEqual([O.none(), true])
    })
  )

  it.effect(
    "leaves the other imports' removal alone while one is on its way",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const requested: Array<ImportId> = []
      const answer = yield* Deferred.make<void>()
      const t = yield* world(({ params }) =>
        Effect.suspend(() => {
          requested.push(params.id)
          return Deferred.await(answer)
        })
      )
      yield* settle
      t.registry.mount(removeImportOf(t.first.id))
      t.registry.mount(removeImportOf(t.second.id))
      t.registry.set(removeImportOf(t.first.id), t.first)
      yield* settle
      expect(requested).toEqual([t.first.id])
      expect(t.registry.get(removeImportOf(t.first.id)).waiting).toBe(true)
      expect(t.registry.get(removeImportOf(t.second.id)).waiting).toBe(false)
      yield* Deferred.succeed(answer, undefined)
      yield* settle
      const removed = t.registry.get(removeImportOf(t.first.id))
      expect(AsyncResult.isSuccess(removed)).toBe(true)
      expect(removed.waiting).toBe(false)
    })
  )
})
