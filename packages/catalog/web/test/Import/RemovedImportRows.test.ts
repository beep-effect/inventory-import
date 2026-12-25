/**
 * The rows a person decided and had not saved, on an open import page whose import the server no longer finds: where
 * the server looked in the organization the rows belong to, they are let go and named in a notice, and those of another
 * import stay; where it looked in another organization, they stay as they were kept and nothing is said, and who is
 * signed in is asked again once, however often the Review step is drawn over that answer.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { notThere } from "@inventory/catalog-domain/Import/ImportReader.rules"
import { waitingAtOf } from "@inventory/catalog-web/Draft/Draft.atoms"
import { toStored } from "@inventory/catalog-web/Draft/StoredWaiting.rules"
import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
import { Waiting } from "@inventory/catalog-web/Draft/values/Waiting.value"
import { followRemovalOf } from "@inventory/catalog-web/Import/ImportPage.atoms"
import { importPageViewOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { importReviewOf } from "@inventory/catalog-web/Import/Imports.atoms"
import { notices } from "@inventory/catalog-web/Notices/Notices.atoms"
import { Notice } from "@inventory/catalog-web/Notices/values/Notice.value"
import { confirmOnScreenOf } from "@inventory/catalog-web/Review/ReviewConfirm.atoms"
import { settle } from "@inventory/client/TestWorld"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { progressKey } from "@inventory/review/SavedProgress/SavedProgress.rules"

import { importNo, itemsModelStart, itemsModelWith, registryOnTestClock, registryStart } from "../support/catalog.ts"
import { memberOf, memberStart, sessionStandIn } from "../support/session.ts"
import { installTabStorage } from "../support/tabStorage.ts"

const id = importNo(97)
/** Another import of the same organization, which the server still has. */
const otherId = importNo(98)
const dana = memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" })
const tab = "0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f"
const out = RowDecision.fromFlags({ out: true })

/** Where this tab keeps Dana's waiting rows of one import, in Prairie. */
const keyOf = (importId: ImportId) =>
  progressKey({
    organizationId: OrganizationId.make("org_prairie"),
    memberId: MemberId.make("mem_dana"),
    screen: `import:${importId}:waiting:${tab}`
  })
const key = keyOf(id)
const otherKey = keyOf(otherId)

/** One row of a file left out, and not saved yet. */
const leftOut = ({ fileName, row }: { readonly row: string; readonly fileName: string }) =>
  toStored(
    O.some(
      Waiting.make({
        rows: {
          [row]: Side.make({ decision: O.some(out), madeOn: 4, here: true, overtaken: false, refused: O.none() })
        },
        lines: {},
        confirms: O.none(),
        leftOver: O.none()
      })
    ),
    O.some(fileName)
  )
const kept = leftOut({ row: "row-4", fileName: "items.csv" })
const otherKept = leftOut({ row: "row-7", fileName: "fasteners.csv" })

/**
 * Dana's page, signed in to Prairie, with row 4 of the import and row 7 of another kept by this tab. It opens the first
 * import, and the server answers that `lookedIn` has no such import; the model's read of its review finds none either.
 * The import's live status is refused too where `statusRefused`, which asks who is signed in by itself. Otherwise it
 * stays open and says nothing, as one opened before the session was switched does.
 */
const openedWhereGone = Effect.fnUntraced(function* (input: {
  readonly lookedIn: string
  readonly statusRefused: boolean
}): Effect.fn.Return<
  {
    /** The rows' text in this browser before the page asked, and now. */
    readonly before: string | null
    readonly now: () => string | null
    /** Whether the page has read the server's refusal. */
    readonly refused: () => boolean
    readonly rows: () => typeof kept
    /** The other import's rows and their text: as kept before the page asked, and now. */
    readonly otherBefore: string | null
    readonly other: () => { readonly rows: typeof kept; readonly text: string | null }
    readonly said: () => ReadonlyArray<unknown>
    /** The Review step drawn over the import, and taken away again once everything asked has been answered. */
    readonly stepDrawn: Effect.Effect<void>
    /** Whether the model's read of the review was refused. */
    readonly reviewRefused: () => boolean
    /** Who is signed in: how often it was asked again, how often the page was left for it, and Dana again. */
    readonly asks: () => { readonly times: number; readonly left: number }
    readonly stillDana: Effect.Effect<void>
  },
  never,
  Scope.Scope
> {
  const { storage } = yield* installTabStorage()
  storage.setItem("inventory:tab", tab)
  // Nobody staged a file on this model, so its live status is refused.
  const unstaged = yield* itemsModelWith(itemsModelStart)
  const saysNothing = () => Stream.never
  const stillOpen = Struct.assign(unstaged, {
    ImportStatus: Struct.assign(unstaged.ImportStatus, { watch: saysNothing, events: saysNothing })
  })
  const session = sessionStandIn(dana)
  const registry = yield* registryOnTestClock({
    ...registryStart,
    endpoints: {
      imports: {
        get: () =>
          Effect.fail(
            ImportNotFound.make({
              detail: ReviewFailure.cases.MissingImport.make({}),
              organizationId: OrganizationId.make(input.lookedIn)
            })
          )
      }
    },
    signedIn: O.some(session.signedIn),
    asked: O.some(session.asked),
    model: O.some({ ...unstaged, ImportReview: () => Effect.fail(notThere) }),
    watchedOn: O.some(input.statusRefused ? unstaged : stillOpen)
  })
  registry.set(waitingAtOf(key), kept)
  registry.set(waitingAtOf(otherKey), otherKept)
  const before = storage.getItem(key)
  const otherBefore = storage.getItem(otherKey)
  registry.mount(importPageViewOf(id))
  registry.mount(followRemovalOf(id))
  yield* settle
  const drawn = Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const takeReview = registry.mount(importReviewOf(id))
    const takeStep = registry.mount(confirmOnScreenOf(id))
    yield* settle
    takeStep()
    takeReview()
    yield* settle
  })
  return {
    before,
    now: () => storage.getItem(key),
    refused: () => AsyncResult.isFailure(registry.get(importPageViewOf(id))),
    rows: () => registry.get(waitingAtOf(key)),
    otherBefore,
    other: () => ({ rows: registry.get(waitingAtOf(otherKey)), text: storage.getItem(otherKey) }),
    said: () =>
      A.map(registry.get(notices), (notice) => ({
        removed: Notice.guards.Removed(notice),
        fileName: notice.fileName,
        importId: notice.importId,
        rows: notice.rows
      })),
    stepDrawn: drawn(),
    reviewRefused: () => AsyncResult.isFailure(registry.get(importReviewOf(id))),
    asks: () => ({ times: session.times(), left: session.left.times }),
    stillDana: Effect.suspend(() => session.answer(dana)).pipe(Effect.andThen(settle))
  }
})

describe("an import found gone while this tab keeps rows for it", () => {
  it.effect(
    "in the rows' own organization: the rows are let go and named with their file, and another import's stay",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* openedWhereGone({ lookedIn: "org_prairie", statusRefused: true })
      expect([t.before, t.refused()]).toEqual([expect.stringContaining("row-4"), true])
      expect(t.rows()).toEqual(O.none())
      expect(t.now()).not.toEqual(expect.stringContaining("row-4"))
      expect(t.otherBefore).toEqual(expect.stringContaining("row-7"))
      expect(t.other()).toEqual({ rows: otherKept, text: t.otherBefore })
      expect(t.said()).toEqual([
        { removed: true, fileName: O.some("items.csv"), importId: id, rows: { "row-4": O.some(out) } }
      ])
    })
  )

  it.effect(
    "in another organization: the rows stay as they were kept, and nothing is said",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* openedWhereGone({ lookedIn: "org_northline", statusRefused: true })
      expect([t.before, t.refused()]).toEqual([expect.stringContaining("row-4"), true])
      expect(t.rows()).toEqual(kept)
      expect(t.now()).toBe(t.before)
      expect(t.said()).toEqual([])
    })
  )

  it.effect(
    "in another organization, the Review step drawn again and again asks who is signed in once, and the rows stay",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* openedWhereGone({ lookedIn: "org_northline", statusRefused: false })
      expect(t.asks()).toEqual({ times: 0, left: 0 })
      yield* t.stepDrawn
      expect([t.refused(), t.reviewRefused(), t.asks()]).toEqual([true, true, { times: 1, left: 0 }])
      // Dana still, in Prairie: the page stays hers, and the same answer is no reason to ask again.
      yield* t.stillDana
      yield* t.stepDrawn
      yield* t.stepDrawn
      expect([t.refused(), t.reviewRefused(), t.asks()]).toEqual([true, true, { times: 1, left: 0 }])
      expect(t.rows()).toEqual(kept)
      expect(t.now()).toBe(t.before)
      expect(t.said()).toEqual([])
    })
  )

  it.effect(
    "in another organization, with the import's live status refused as well: the two ask who is signed in once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* openedWhereGone({ lookedIn: "org_northline", statusRefused: true })
      // The refused status has asked, and no answer has come when the step is drawn.
      expect(t.asks()).toEqual({ times: 1, left: 0 })
      yield* t.stepDrawn
      expect([t.refused(), t.reviewRefused(), t.asks()]).toEqual([true, true, { times: 1, left: 0 }])
      yield* t.stillDana
      yield* t.stepDrawn
      yield* t.stepDrawn
      expect(t.asks()).toEqual({ times: 1, left: 0 })
      expect(t.rows()).toEqual(kept)
      expect(t.now()).toBe(t.before)
    })
  )

  it.effect(
    "in the rows' own organization, the Review step drawn over it asks nobody, and the rows are let go and named",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* openedWhereGone({ lookedIn: "org_prairie", statusRefused: false })
      yield* t.stepDrawn
      yield* t.stepDrawn
      expect([t.refused(), t.reviewRefused(), t.asks()]).toEqual([true, true, { times: 0, left: 0 }])
      expect(t.rows()).toEqual(O.none())
      expect(t.said()).toEqual([
        { removed: true, fileName: O.some("items.csv"), importId: id, rows: { "row-4": O.some(out) } }
      ])
    })
  )
})
