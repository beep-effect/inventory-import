/**
 * The Remove dialog of an open import whose list is read again behind it: a count that lands tells of a later change,
 * and the person still answers for the import they were asked about.
 *
 * @packageDocumentation
 */

// @vitest-environment jsdom
import { RegistryContext, useAtomValue } from "@effect/atom-react"
import { describe, expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import * as React from "react"
import * as ReactDOM from "react-dom"
import * as ReactDOMClient from "react-dom/client"
import { afterAll, vi } from "vitest"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { OpenImports } from "@inventory/catalog-contract/Import/Import.read"
import { DraftMoved } from "@inventory/catalog-contract/Import/Import.rejection"
import type { RemoveRequest } from "@inventory/catalog-contract/Import/Press.payload"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import type { OpenImportLine } from "@inventory/catalog-contract/Import/values/OpenImportLine.value"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { openImports } from "@inventory/catalog-web/Import/Imports.atoms"
import { UploadOpenList } from "@inventory/catalog-web/Upload/UploadOpen.component"
import { settle } from "@inventory/client/TestWorld"

import { importNo, lineAt, registryOnTestClock, registryStart, viewAt } from "../support/catalog.ts"

vi.hoisted(() => {
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: false }))
  // What jsdom leaves out of a browser and a dialog that fades asks for.
  Object.assign(Element.prototype, { getAnimations: () => [] })
})
afterAll(() => vi.unstubAllGlobals())

const id = importNo(81)
const asListed = lineAt({ id, fileName: "stock.csv", rowCount: 200, change: 1 })
const batchId = ConfirmId.make("00000000-0000-4000-8000-000000000900")
const at = DateTime.makeUnsafe("2026-11-19T05:06:15.445Z")
const decided = lineAt({ id, fileName: "stock.csv", rowCount: 200, change: 2 })
/** The same import after a colleague confirmed it, took it back and reopened it. */
const reopened = lineAt({
  id,
  fileName: "stock.csv",
  rowCount: 200,
  change: 2,
  history: [
    ImportEvent.cases.Confirmed.make({ batchId, by: "Sam", at, created: 3, updated: 0, already: 0, notImported: 0 }),
    ImportEvent.cases.TakenBack.make({ batchId, by: "Sam", at, removed: 3, restored: 0, kept: 0 })
  ]
})

/** The list as the first screen draws it. */
const Listed = () =>
  React.createElement(UploadOpenList, {
    lines: useAtomValue(openImports).pipe(
      AsyncResult.value,
      O.match({ onNone: A.empty<OpenImportLine>, onSome: ({ imports }) => imports })
    ),
    older: O.none(),
    offered: false,
    canImport: true
  })

/** Longer than ui-sdk takes to close a dialog. */
const closed = 400
/** What the atoms told React is drawn, and a dialog that was closed has left. */
const drawn = Effect.sync(() => ReactDOM.flushSync(() => {})).pipe(
  Effect.andThen(Effect.promise(() => vi.advanceTimersByTimeAsync(closed)))
)
const press = Effect.fnUntraced(function* (words: string): Effect.fn.Return<void> {
  // The dialog's own Remove stands after the card's.
  const found = A.findLast(A.fromIterable(document.querySelectorAll("button")), (button) =>
    Str.startsWith(words)(button.textContent)
  )
  assertSome(O.as(found, words), words)
  O.map(found, (button) => ReactDOM.flushSync(() => button.click()))
  yield* settle
  yield* drawn
})
const asks = () => document.querySelector("[role=alertdialog]")?.textContent

/** The first screen with this import's count out. `lands` answers it, after the server's list has moved to `moved`. */
const opened = Effect.fnUntraced(function* (moved: OpenImportLine): Effect.fn.Return<
  {
    readonly lands: Effect.Effect<void>
    readonly seen: MutableRef.MutableRef<ReadonlyArray<number>>
    readonly lists: MutableRef.MutableRef<number>
  },
  never,
  Scope.Scope
> {
  const listed = MutableRef.make(asListed)
  const lists = MutableRef.make(0)
  const seen = MutableRef.make<ReadonlyArray<number>>([])
  const answer = yield* Deferred.make<ImportView>()
  const registry = yield* registryOnTestClock({
    ...registryStart,
    endpoints: {
      imports: {
        open: () =>
          Effect.sync(() => {
            MutableRef.increment(lists)
            return OpenImports.make({ imports: [MutableRef.get(listed)], older: 0 })
          }),
        get: () => Deferred.await(answer),
        remove: ({ payload }: { readonly payload: RemoveRequest }) =>
          Effect.suspend(() => {
            MutableRef.update(seen, A.append(payload.seen))
            return Effect.fail(
              DraftMoved.make({ change: 2, detail: ReviewFailure.cases.MovedRemove.make({ fileName: "stock.csv" }) })
            )
          })
      }
    }
  })
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
  const root = ReactDOMClient.createRoot(document.body.appendChild(document.createElement("div")))
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      ReactDOM.flushSync(() => root.unmount())
      document.body.replaceChildren()
      vi.useRealTimers()
    })
  )
  ReactDOM.flushSync(() =>
    root.render(React.createElement(RegistryContext.Provider, { value: registry }, React.createElement(Listed)))
  )
  yield* settle
  yield* drawn
  return {
    seen,
    lists,
    lands: Effect.sync(() => MutableRef.set(listed, moved)).pipe(
      Effect.andThen(Deferred.succeed(answer, viewAt({ id, fileName: "stock.csv", change: 2 }))),
      Effect.andThen(settle),
      Effect.andThen(drawn)
    )
  }
})

describe("a Remove dialog open while a count of a later change lands", () => {
  it.effect(
    "sends the change it was opened with, and the later one once it is opened again after the refusal",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* opened(decided)
      yield* press("Remove")
      yield* t.lands
      expect(MutableRef.get(t.lists)).toBe(2)
      yield* press("Remove")
      expect(MutableRef.get(t.seen)).toEqual([1])
      yield* press("Remove")
      yield* press("Remove")
      expect(MutableRef.get(t.seen)).toEqual([1, 2])
    })
  )

  it.effect(
    "keeps its words when a colleague confirmed, took back and reopened the import",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* opened(reopened)
      yield* press("Remove")
      const before = asks()
      expect(before).toContain("Remove stock.csv?")
      yield* t.lands
      expect(MutableRef.get(t.lists)).toBe(2)
      expect(asks()).toBe(before)
      yield* press("Remove")
      expect(MutableRef.get(t.seen)).toEqual([1])
      yield* press("Remove")
      expect(asks()).toContain("Remove stock.csv?")
      expect(asks()).not.toBe(before)
    })
  )
})
