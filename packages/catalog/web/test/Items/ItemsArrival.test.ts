/**
 * When the Items page is asked once more after a confirm or a take-back made in this tab: when the import's status
 * says the confirm's items are all written (`itemsArrived`), or the take-back's all gone (`itemsLeft`), and only then.
 * An import staged before the model is not followed.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type * as Read from "@alchemy.run/domain/Read"
import { vi } from "vitest"

import { ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import { putConfirmed } from "@inventory/catalog-web/Import/Imports.runtime"
import { itemsPage } from "@inventory/catalog-web/Items/Items.atoms"
import { followItemsLeaving } from "@inventory/catalog-web/Items/ItemsArrival.atoms"
import { itemsArrived, itemsLeft } from "@inventory/catalog-web/Items/ItemsArrival.rules"
import { settle } from "@inventory/client/TestWorld"

import {
  importNo,
  itemsModelStart,
  itemsModelWith,
  registryOnTestClock,
  registryStart,
  viewAt
} from "../support/catalog.ts"

vi.hoisted(() => {
  Object.assign(globalThis, {
    window: Object.assign(new EventTarget(), {
      location: { pathname: "/items", search: "" },
      history: { replaceState: () => undefined }
    })
  })
})

/** An open import of three rows, never confirmed. */
const open = ImportState.Open.make({ organizationId: "org-1", rows: 3, columns: "sku=A" })

/** Confirmed at change 2, its items still being written. */
const confirmed = ImportState.Open.make(Struct.assign(open, { changes: 2, confirmedAt: 2 }))
/** Confirmed at change 2, and `ItemsWritten` moved `writtenAt` to it. */
const written = ImportState.Open.make(Struct.assign(open, { changes: 2, confirmedAt: 2, writtenAt: 2 }))
/** Taken back at change 3, its items still being walked. */
const tookBack = ImportState.Open.make(Struct.assign(open, { changes: 3, tookBackAt: 3 }))
/** Taken back at change 3, and `ItemsTakenBack` recorded its walk. */
const walked = ImportState.Open.make(Struct.assign(open, { changes: 3, tookBackAt: 3, walkedAt: 3 }))

describe("whether an import's items have arrived or left", () => {
  it("a confirm whose items are not all written: not arrived", () => {
    expect([itemsArrived(confirmed), itemsLeft(confirmed)]).toEqual([false, false])
  })

  it("a confirm whose items are all written: arrived", () => {
    expect([itemsArrived(written), itemsLeft(written)]).toEqual([true, false])
  })

  it("a take-back whose walk is not recorded: not left", () => {
    expect([itemsArrived(tookBack), itemsLeft(tookBack)]).toEqual([false, false])
  })

  it("a take-back whose walk is recorded: left", () => {
    expect([itemsArrived(walked), itemsLeft(walked)]).toEqual([false, true])
  })

  it("an import never confirmed: neither", () => {
    expect([itemsArrived(open), itemsLeft(open)]).toEqual([false, false])
  })
})

/** A frame of the import's status as its watch pushes it. */
const frame = (state: ImportState.State): Read.ViewSnapshot<ImportState.State | null> => ({
  state,
  cursor: 1,
  position: null
})

/**
 * The Items page on screen, with the catalog's model answering it and counting each time it is asked, and the
 * import's status pushed by the test, frame by frame; `opened` counts the watches of the status.
 */
const itemsOnScreen = Effect.fnUntraced(function* (): Effect.fn.Return<
  {
    readonly registry: AtomRegistry.AtomRegistry
    readonly reads: MutableRef.MutableRef<number>
    readonly opened: MutableRef.MutableRef<number>
    readonly push: (state: ImportState.State) => Effect.Effect<void>
  },
  never,
  Scope.Scope
> {
  const reads = MutableRef.make(0)
  const opened = MutableRef.make(0)
  const statuses = yield* Queue.unbounded<Read.ViewSnapshot<ImportState.State | null>>()
  const model = yield* itemsModelWith({
    ...itemsModelStart,
    page: () =>
      Effect.sync(() => {
        MutableRef.update(reads, Num.increment)
        return ItemPage.make({ data: [], pageCount: 0, total: 0 })
      }),
    status: () => {
      MutableRef.update(opened, Num.increment)
      return Stream.fromQueue(statuses)
    }
  })
  const registry = yield* registryOnTestClock({
    ...registryStart,
    endpoints: {},
    model: O.some(model),
    watchedOn: O.some(model)
  })
  registry.mount(itemsPage)
  yield* settle
  return {
    registry,
    reads,
    opened,
    push: (state) => Effect.asVoid(Queue.offer(statuses, frame(state)))
  }
})

describe("the Items page after a confirm made in this tab", () => {
  it.effect(
    "is asked once more when the import's status says its items are written, and not before or after",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* itemsOnScreen()
      expect(MutableRef.get(t.reads)).toBe(1)
      putConfirmed({ registry: t.registry, view: viewAt({ id: importNo(81), revision: 11, status: "Imported" }) })
      yield* settle
      // The confirm's own answer asks the page again, and the import's status is followed.
      expect(MutableRef.get(t.reads)).toBe(2)
      expect(MutableRef.get(t.opened)).toBeGreaterThan(0)
      yield* t.push(confirmed)
      yield* settle
      expect(MutableRef.get(t.reads)).toBe(2)
      yield* t.push(written)
      yield* settle
      expect(MutableRef.get(t.reads)).toBe(3)
      // Settled once: a later frame asks nothing more.
      yield* t.push(written)
      yield* settle
      expect(MutableRef.get(t.reads)).toBe(3)
    })
  )

  it.effect(
    "follows a second confirmation of the same import after its take-back has finished",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* itemsOnScreen()
      const id = importNo(84)
      const registry = t.registry
      putConfirmed({ registry, view: viewAt({ id, revision: 11, status: "Imported" }) })
      yield* t.push(written)
      yield* settle
      expect(MutableRef.get(t.reads)).toBe(3)
      followItemsLeaving({ registry, view: viewAt({ id, revision: 12, status: "TakenBack" }) })
      yield* t.push(walked)
      yield* settle
      expect(MutableRef.get(t.reads)).toBe(4)

      putConfirmed({ registry, view: viewAt({ id, revision: 14, status: "Imported" }) })
      yield* t.push(ImportState.Open.make(Struct.assign(open, { changes: 5, confirmedAt: 5 })))
      yield* settle
      expect(MutableRef.get(t.reads)).toBe(5)
      yield* t.push(ImportState.Open.make(Struct.assign(open, { changes: 5, confirmedAt: 5, writtenAt: 5 })))
      yield* settle
      expect(MutableRef.get(t.reads)).toBe(6)
    })
  )

  it.effect(
    "of an import staged before the model, follows no status",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* itemsOnScreen()
      putConfirmed({
        registry: t.registry,
        view: viewAt({ id: importNo(82), revision: 11, status: "Imported", legacyReview: true })
      })
      yield* settle
      expect([MutableRef.get(t.reads), MutableRef.get(t.opened)]).toEqual([2, 0])
    })
  )
})

describe("the Items page after a take-back made in this tab", () => {
  it.effect(
    "is asked once more when the import's status says the take-back's walk is recorded",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* itemsOnScreen()
      const view = viewAt({ id: importNo(83), revision: 12, status: "TakenBack" })
      followItemsLeaving({ registry: t.registry, view })
      yield* settle
      expect(MutableRef.get(t.reads)).toBe(1)
      expect(MutableRef.get(t.opened)).toBeGreaterThan(0)
      yield* t.push(tookBack)
      yield* settle
      expect(MutableRef.get(t.reads)).toBe(1)
      yield* t.push(walked)
      yield* settle
      expect(MutableRef.get(t.reads)).toBe(2)
    })
  )
})
