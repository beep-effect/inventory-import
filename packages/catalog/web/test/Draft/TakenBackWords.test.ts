/**
 * A Replace or a Keep-stored the server took back on an import matched before moves were kept (Benjamin, 2026-11-21,
 * "Take it back, say so"): the screen names it with the field that was matched again, which is not the SKU, in each place
 * it can learn of it: a save's answer, a confirm's refusal, and the import's view. The words are read here as the person
 * reads them, through the runner.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import type * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as HttpApiError from "effect/http-api/HttpApiError"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { toast } from "sonner"
import { vi } from "vitest"

import type { SaveRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { AcceptsTakenBack } from "@inventory/catalog-contract/Import/Import.rejection"
import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
import type { DecidedSince } from "@inventory/catalog-contract/Import/values/DecidedSince.value"
import { MatchTakeBack } from "@inventory/catalog-contract/Import/values/MatchTakeBack.value"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import * as DraftState from "@inventory/catalog-web/Draft/Draft.state"
import { takeBackSentence } from "@inventory/catalog-web/Draft/LeftOver.rules"
import { importViewOf, importViewShownOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { heldBackSentence } from "@inventory/catalog-web/Import/ImportWords.rules"
import {
  confirmHeldBackOf,
  draftEventsOf,
  followDraftOf,
  reviewLocalOf,
  shownDecisionsOf,
  takeBacksNamedOf
} from "@inventory/catalog-web/Review/ReviewDraft.atoms"
import { acceptsSentence } from "@inventory/catalog-web/Review/ReviewDraft.rules"
import { takenPartsSentence } from "@inventory/catalog-web/Review/TakeBack.rules"
import { settle, testTime } from "@inventory/client/TestWorld"

import { importNo, registryOnTime, registryStart, viewAt } from "../support/catalog.ts"

// What is said to the person, title and description.
const page = vi.hoisted(() => {
  Object.assign(globalThis, {
    window: {
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      location: { pathname: "/", search: "" }
    }
  })
  return { said: Array<string>() }
})
vi.mock("sonner", () => {
  // sonner's toast sets the order: the title, then what else it shows.
  const say: (typeof toast)["error"] = (title, more) =>
    page.said.push(
      O.match(O.fromUndefinedOr(more?.description), {
        onNone: () => `${title}: `,
        onSome: (description) => `${title}: ${description}`
      })
    )
  return { toast: Object.assign(say, { dismiss: () => undefined, success: () => 0, loading: () => 0, error: say }) }
})

const replaced = decisionFromFlags({ stored: "Replace" })
const keepStored = decisionFromFlags({ stored: "Keep" })

interface Saved {
  readonly revision: number
  readonly changed: boolean
  readonly notApplied: ReadonlyArray<StaleAccept>
  readonly decidedSince: ReadonlyArray<DecidedSince>
}

/** Rows 7 and 9 as the server names them: taken back because Unit cost was matched again. */
const taken = [
  StaleAccept.make({ rowId: "row-7", field: "unitCost", kind: "Stored" }, { disableChecks: true }),
  StaleAccept.make({ rowId: "row-9", field: "unitCost", kind: "Stored" }, { disableChecks: true })
]

type World = {
  readonly registry: AtomRegistry.AtomRegistry
  readonly saves: ReadonlyArray<Deferred.Deferred<Saved, HttpApiError.InternalServerErrorProblem>>
  readonly confirms: ReadonlyArray<Deferred.Deferred<ImportView, AcceptsTakenBack>>
  readonly happened: (event: DraftState.Message) => void
  readonly shownHere: () => SavedDecisions
}

/** The Review step on one import at revision 10: each save and confirm answers only when the test says. */
const worldOn = (options: {
  readonly id: ImportId
  readonly parts: Partial<ImportView>
  readonly time: Layer.Layer<never>
}): Effect.Effect<World, never, Scope.Scope> => {
  const { id, parts, time } = options
  const saves: Array<Deferred.Deferred<Saved, HttpApiError.InternalServerErrorProblem>> = []
  const confirms: Array<Deferred.Deferred<ImportView, AcceptsTakenBack>> = []
  return registryOnTime({
    ...registryStart,
    time,
    endpoints: {
      imports: {
        get: () => Deferred.await(Deferred.makeUnsafe<ImportView>()),
        decide: (_request: { readonly payload: SaveRequest }) => {
          const answer = Deferred.makeUnsafe<Saved, HttpApiError.InternalServerErrorProblem>()
          saves.push(answer)
          return Deferred.await(answer)
        },
        commit: () => {
          const answer = Deferred.makeUnsafe<ImportView, AcceptsTakenBack>()
          confirms.push(answer)
          return Deferred.await(answer)
        }
      }
    }
  }).pipe(
    Effect.map((registry) => {
      registry.set(importViewOf(id), viewAt({ id, revision: 10, ...parts }))
      registry.mount(importViewShownOf(id))
      registry.mount(reviewLocalOf(id))
      registry.mount(followDraftOf(id))
      const happened = (event: DraftState.Message) => registry.set(draftEventsOf(id), event)
      const shownHere = (): SavedDecisions => {
        const expectedSome1 = registry.get(shownDecisionsOf(id))
        assertTrue(O.isSome(expectedSome1), "expected registry.get(shownDecisionsOf(id))")
        return expectedSome1.value
      }
      return { registry, saves, confirms, happened, shownHere }
    })
  )
}

const world = (options: Omit<Parameters<typeof worldOn>[0], "time">): Effect.Effect<World, never, Scope.Scope> =>
  Effect.flatMap(testTime, (time) => worldOn({ ...options, time }))

/** One match's take-backs as the view carries them, read through the contract's schema. */
const takenBack = [
  MatchTakeBack.make({
    matched: O.none(),
    reads: O.none(),
    saved: O.none(),
    revision: 10,
    by: "Marcus",
    field: "unitCost",
    kind: "Stored",
    count: 2,
    rows: [RowId.make("row-7"), RowId.make("row-9")]
  })
]

const decides = DraftState.Message.cases.Decided.make({
  changes: { "row-7": O.some(replaced), "row-9": O.some(keepStored) }
})

describe("a Replace and a Keep-stored taken back because another column than the SKU was matched again", () => {
  it.effect(
    "are named by a save's answer, with the field and the rows, and each row is undecided again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world({ id: importNo(91), parts: {} })
      yield* settle
      page.said.length = 0
      t.happened(decides)
      yield* settle
      const requiredEntry1 = A.get(t.saves, 0)
      assertTrue(O.isSome(requiredEntry1), "expected t.saves[0]")
      yield* Deferred.succeed(requiredEntry1.value, {
        revision: 11,
        changed: true,
        notApplied: taken,
        decidedSince: []
      })
      yield* settle
      expect(page.said).toEqual([
        "2 decisions were taken back: A column was matched again after you decided: the keep-or-replace on row 7 (Unit cost matched again); the keep-or-replace on row 9 (Unit cost matched again). Each row shows what it reads now, to decide again."
      ])
      const undecided = decisionFromFlags({})
      expect(t.shownHere()).toEqual({ "row-7": undecided, "row-9": undecided })
    })
  )

  it.effect(
    "are named by a confirm's refusal, in the toast and above the review, where nothing was imported",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(92)
      const t = yield* world({ id, parts: {} })
      yield* settle
      t.happened(decides)
      yield* settle
      // The save fails: the rows wait, and ride with the confirm.
      const requiredEntry2 = A.get(t.saves, 0)
      assertTrue(O.isSome(requiredEntry2), "expected t.saves[0]")
      yield* Deferred.fail(requiredEntry2.value, HttpApiError.InternalServerErrorProblem.make({}))
      yield* settle
      page.said.length = 0
      t.happened(DraftState.Message.cases.ConfirmPressed.make({}))
      yield* settle
      const requiredEntry3 = A.get(t.confirms, 0)
      assertTrue(O.isSome(requiredEntry3), "expected t.confirms[0]")
      yield* Deferred.fail(requiredEntry3.value, AcceptsTakenBack.make({ accepts: taken }))
      yield* settle
      expect(page.said).toEqual([
        "2 decisions were taken back: A column was matched again after you decided: the keep-or-replace on row 7 (Unit cost matched again); the keep-or-replace on row 9 (Unit cost matched again). Each row shows what it reads now, to decide again."
      ])
      const expectedSome2 = t.registry.get(confirmHeldBackOf(id))
      assertTrue(O.isSome(expectedSome2), "expected t.registry.get(confirmHeldBackOf(id))")
      const why = expectedSome2.value
      expect(heldBackSentence({ why, accepts: acceptsSentence(why.accepts), words: englishWords })).toBe(
        "Nothing was imported: the import changed while you were reviewing. A column was matched again after you decided, so those decisions were taken back: the keep-or-replace on row 7 (Unit cost matched again); the keep-or-replace on row 9 (Unit cost matched again). The review and its totals below show the import as it is now. Check them, then import again."
      )
      expect(t.shownHere()).toEqual({})
    })
  )

  it.effect(
    "are named from the import's view above the review: who matched which field, and the rows",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const id = importNo(93)
      const t = yield* world({ id, parts: { takenBack } })
      t.registry.mount(takeBacksNamedOf(id))
      yield* settle
      expect(A.map(t.registry.get(takeBacksNamedOf(id)), takeBackSentence)).toEqual([
        "Marcus matched Unit cost again: 2 keep-or-replace answers were taken back, on rows 7 and 9."
      ])
    })
  )
})

// The count and the rows one take-back names, in every kind and both numbers, past the ten rows named by number, and
// with no rows to name.
describe("the sentence a take-back ends with", () => {
  const rows = (...numbers: ReadonlyArray<number>) => A.map(numbers, (n) => `row-${n}`)

  it("names ten rows and counts the rest", () => {
    expect(
      takenPartsSentence({
        lead: "L",
        kind: "Accept",
        count: 12,
        rows: rows(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12),
        words: englishWords
      })
    ).toBe("L: 12 accepted proposals were taken back, on rows 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 and 2 more.")
  })

  it("says one row kept over its twin, and two undone fixes", () => {
    expect(takenPartsSentence({ lead: "L", kind: "Twin", count: 1, rows: rows(4), words: englishWords })).toBe(
      "L: 1 row kept over its twin was taken back, on row 4."
    )
    expect(takenPartsSentence({ lead: "L", kind: "Twin", count: 2, rows: rows(4, 9), words: englishWords })).toBe(
      "L: 2 rows kept over their twins were taken back, on rows 4 and 9."
    )
    expect(takenPartsSentence({ lead: "L", kind: "Undo", count: 1, rows: rows(4), words: englishWords })).toBe(
      "L: 1 undone fix was taken back, on row 4."
    )
    expect(takenPartsSentence({ lead: "L", kind: "Undo", count: 2, rows: rows(4, 9), words: englishWords })).toBe(
      "L: 2 undone fixes were taken back, on rows 4 and 9."
    )
  })

  it("names no rows when it has none to name", () => {
    expect(takenPartsSentence({ lead: "L", kind: "Stored", count: 3, rows: [], words: englishWords })).toBe(
      "L: 3 keep-or-replace answers were taken back."
    )
  })
})
