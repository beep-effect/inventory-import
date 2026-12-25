/**
 * Take back follows the live model even when the stored Result already offers an item to remove.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Cause from "effect/Cause"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { readerTags } from "@beep/locale/LocaleTag"

import { DraftBusy, DraftMoved } from "@inventory/catalog-contract/Import/Import.rejection"
import { PressPicture } from "@inventory/catalog-contract/Import/Press.payload"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { TakeBackState } from "@inventory/catalog-contract/Import/values/TakeBackState.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportTakenBack from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import { importRefusalFor } from "@inventory/catalog-web/Import/ImportWords.rules"
import { takeBackAvailability } from "@inventory/catalog-web/Result/ResultStep.rules"
import { readerLanguage, readerWording } from "@inventory/client/Reader.atoms"
import { sayCause } from "@inventory/client/SayError.rules"
import { settle } from "@inventory/client/TestWorld"

import { viewAt } from "../support/catalog.ts"

const plan = ConfirmId.make("00000000-0000-4000-8000-000000000010")
const nextPlan = ConfirmId.make("00000000-0000-4000-8000-000000000011")
const writing = ImportConfirmed.evolve(
  ImportState.Open.make({ organizationId: "org-1", rows: 1, columns: "{}" }),
  ImportConfirmed.Event.make({ change: 4, plan, created: 1, updated: 0, already: 0, notImported: 0, by: "ana" })
)
const written = ItemsWritten.evolve(writing, ItemsWritten.Event.make({ plan, created: 1, updated: 0, skipped: [] }))
const liveSnapshot = (state: ImportState.State | null) => ({ state, cursor: 6, position: null })
const snapshot = (state: ImportState.State | null) => AsyncResult.success(liveSnapshot(state))
const view = viewAt({
  revision: 1,
  status: "Imported",
  press: O.some(PressPicture.make({ seen: 4, shown: "same" })),
  takeBack: TakeBackState.make({
    confirms: [plan],
    removable: 1,
    restorable: 0,
    changed: [],
    changedCount: 0,
    kept: [],
    keptCount: 0
  })
})

describe("taking back from the Result", () => {
  it("waits for ItemsWritten even when the same Result already shows removable items", () => {
    expect(takeBackAvailability({ view, status: AsyncResult.initial() })).toBe("Checking")
    expect(takeBackAvailability({ view, status: snapshot(writing) })).toBe("Writing")
    expect(takeBackAvailability({ view, status: snapshot(written) })).toBe("Ready")
    expect(takeBackAvailability({ view, status: snapshot(null) })).toBe("Unavailable")
    expect(
      takeBackAvailability({
        view,
        status: AsyncResult.failure(Cause.fail("disconnected"), { previousSuccess: O.some(snapshot(written)) })
      })
    ).toBe("Unavailable")
  })

  it.effect(
    "uses the initial snapshot and later updates while the watch stays open",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const registry = yield* Effect.acquireRelease(
        Effect.sync(() => AtomRegistry.make()),
        (registry) => Effect.sync(() => registry.dispose())
      )
      const first = yield* Deferred.make<ReturnType<typeof liveSnapshot>>()
      const next = yield* Deferred.make<ReturnType<typeof liveSnapshot>>()
      const snapshots = first.pipe(
        Deferred.await,
        Stream.fromEffect,
        Stream.concat(next.pipe(Deferred.await, Stream.fromEffect)),
        Stream.concat(Stream.never)
      )
      const watch = Atom.make(snapshots)
      registry.mount(watch)
      const statusOf = () => {
        const status = registry.get(watch)
        return [status.waiting, takeBackAvailability({ view, status })]
      }
      expect(statusOf()).toEqual([true, "Checking"])
      yield* Deferred.succeed(first, liveSnapshot(writing))
      yield* settle
      expect(statusOf()).toEqual([true, "Writing"])
      yield* Deferred.succeed(next, liveSnapshot(written))
      yield* settle
      expect(statusOf()).toEqual([true, "Ready"])

      // A Result opened after the writes finished can receive the settled state as its first snapshot.
      const alreadyWritten = Atom.make(Stream.concat(Stream.make(liveSnapshot(written)), Stream.never))
      registry.mount(alreadyWritten)
      yield* settle
      const status = registry.get(alreadyWritten)
      expect([status.waiting, takeBackAvailability({ view, status })]).toEqual([true, "Ready"])
    })
  )

  it("waits for a fresh press and rejects a finished snapshot from an earlier confirm", () => {
    const stale = viewAt(Struct.assign(view, { press: O.some(PressPicture.make({ seen: 3, shown: "old" })) }))
    const reconfirmed = viewAt(
      Struct.assign(view, {
        takeBack: TakeBackState.make(Struct.assign(view.takeBack, { confirms: [plan, nextPlan] }))
      })
    )
    expect(takeBackAvailability({ view: stale, status: snapshot(written) })).toBe("Refresh")
    expect(takeBackAvailability({ view: reconfirmed, status: snapshot(written) })).toBe("Refresh")
    expect(takeBackAvailability({ view, status: snapshot(written) })).toBe("Ready")
  })

  it("keeps the legacy D1 path and the retry after the model already accepted take-back", () => {
    const legacy = viewAt(Struct.assign(view, { legacyReview: true, press: O.none() }))
    const takenBack = ImportTakenBack.evolve(
      written,
      ImportTakenBack.Event.make({ change: 5, removed: 1, kept: 0, restored: 0, keptReplaced: 0, by: "ana" })
    )
    const retry = viewAt(Struct.assign(view, { press: O.some(PressPicture.make({ seen: 5, shown: "new" })) }))
    expect(takeBackAvailability({ view: legacy, status: AsyncResult.initial() })).toBe("Ready")
    expect(takeBackAvailability({ view, status: snapshot(takenBack) })).toBe("Refresh")
    expect(takeBackAvailability({ view: retry, status: snapshot(takenBack) })).toBe("Ready")
  })

  it("uses the server's specific refusal in the reader's language", () => {
    const stillWriting = DraftBusy.make({ detail: ReviewFailure.cases.StillWriting.make({ fileName: "items.csv" }) })
    const moved = DraftMoved.make({
      detail: ReviewFailure.cases.MovedTakeBack.make({ fileName: "items.csv" }),
      change: 5,
      revision: 2
    })
    const registry = AtomRegistry.make()
    registry.set(readerLanguage, readerTags.english)
    const english = registry.get(readerWording)
    registry.set(readerLanguage, readerTags.mexicanSpanish)
    const spanish = registry.get(readerWording)
    registry.dispose()
    expect(
      sayCause(Cause.fail(stillWriting), { fields: {}, reader: english, refusal: importRefusalFor(english) })
    ).toMatchObject({
      value: {
        sentence:
          "The items of items.csv are still being written, so nothing was taken back. Take it back again in a moment."
      }
    })
    expect(
      sayCause(Cause.fail(stillWriting), { fields: {}, reader: spanish, refusal: importRefusalFor(spanish) })
    ).toMatchObject({
      value: {
        sentence:
          "Los artículos de items.csv todavía se están escribiendo, así que no se retiró nada. Vuelve a intentar retirarlo en un momento."
      }
    })
    expect(
      sayCause(Cause.fail(moved), { fields: {}, reader: english, refusal: importRefusalFor(english) })
    ).toMatchObject({
      value: {
        sentence:
          "items.csv changed since your screen read it, so nothing was taken back. Look at it again, then take it back."
      }
    })
  })
})
