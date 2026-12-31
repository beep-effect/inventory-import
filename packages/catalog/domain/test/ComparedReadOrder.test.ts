/**
 * The order in which a review's reader reads: its place and its matchings first, then the file (`compared`), which has
 * markers for the cells no matching stored by then reads. Here another matching is stored between the reads, over the
 * draft rows' twin: a press reviews as if it had not been, and a file read before the matching is a defect under it.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Struct from "effect/Struct"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { reviewedImport } from "@inventory/catalog-domain/Confirm/ConfirmPress.rules"
import { reviewDraft } from "@inventory/catalog-domain/Draft/DraftReview.rules"
import type { DraftRowsMemoryShape } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { DraftRowsMemory, draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import type { ComparedForReview } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { DraftFact } from "@inventory/catalog-domain/Draft/values/DraftFact.value"
import { DraftPlace } from "@inventory/catalog-domain/Draft/values/DraftPlace.value"
import { ColumnsText } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { matchings, reviewed, to } from "./matchedColumns.ts"

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c70")

/** The staging's matching, by the file's headings, and a second, which reads the SKU from "Alt code". */
const matched = A.map(matchings(reviewed, [[to("sku", "Alt code")]]), ({ change, columns, matching }) =>
  DraftFact.cases.Matched.make({ matching, change, columns: O.getOrThrow(ColumnsText.encodeOption(columns)) })
)

const stores = (count: number) => (memory: DraftRowsMemoryShape) =>
  Ref.update(memory.ref, (state) =>
    Struct.assign(state, {
      facts: HashMap.set(state.facts, importId, A.take(matched, count)),
      places: HashMap.set(
        state.places,
        importId,
        DraftPlace.make({ change: O.getOrThrow(A.get(matched, count - 1)).change, standing: "Open" })
      ),
      compared: HashMap.set(state.compared, importId, {
        table: reviewed,
        storedItems: [],
        createdIds: [],
        suggestions: []
      })
    })
  )

/** The twin with the import under its first matching, and the second matching, stored when this is run. */
const imported = Effect.gen(function* () {
  const memory = yield* DraftRowsMemory
  yield* stores(1)(memory)
  return { store: yield* DraftStore, matchAgain: stores(2)(memory) }
})
const twin = Effect.provide(draftRowsMemory)

// Breaks when `readReviewed` reads what the review is compared with before its place.
it.effect(
  "a press reviews under the matchings it read first when another is stored before the file is read",
  Effect.fnUntraced(
    function* (): Effect.fn.Return<void, StorageUnavailable, DraftStore | DraftRowsMemory> {
      const { matchAgain, store } = yield* imported
      const before = yield* reviewedImport({ importId })
      const once = yield* Effect.cached(matchAgain)
      const racing = DraftStore.of(
        Struct.assign(store, {
          facts: (id: Parameters<typeof store.facts>[0]) => Effect.tap(store.facts(id), once),
          compared: (asked: Parameters<typeof store.compared>[0]) => Effect.tap(store.compared(asked), once)
        })
      )
      const during = yield* reviewedImport({ importId }).pipe(Effect.provideService(DraftStore, racing))
      expect(during.current).toEqual(before.current)
      const after = yield* reviewedImport({ importId })
      expect(after.choices).toHaveLength(1)
      expect(after.current).not.toEqual(before.current)
    },
    (test) => twin(test)
  )
)

// Breaks when `compared` leaves out the matchings stored by the time it reads, or when a cell not kept is read as text.
it.effect(
  "the file read after a matching serves the facts read before and after it, and one read before it is a defect",
  Effect.fnUntraced(
    function* (): Effect.fn.Return<void, StorageUnavailable, DraftStore | DraftRowsMemory> {
      const { matchAgain, store } = yield* imported
      const early = { facts: yield* store.facts(importId), compared: yield* store.compared({ importId }) }
      yield* matchAgain
      const written = yield* store.read(importId)
      const late = { facts: yield* store.facts(importId), compared: yield* store.compared({ importId }) }
      const whole = yield* store.comparedInFull({ importId })
      const over = (compared: ComparedForReview) =>
        A.map([early.facts, late.facts], (facts) => reviewDraft({ written, facts, compared }))
      expect(over(late.compared)).toEqual(over(whole))
      const wrongWay = yield* Effect.sync(() =>
        A.length(reviewDraft({ written, facts: late.facts, compared: early.compared }).current.rows)
      ).pipe(Effect.catchDefect((defect) => Effect.succeed(String(defect))))
      expect(wrongWay).toContain("the text of column 8 was not kept, and a review reads SKU from it")
    },
    (test) => twin(test)
  )
)
