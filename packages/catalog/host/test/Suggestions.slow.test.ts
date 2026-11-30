import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as SecureRandom from "effect/crypto/SecureRandom"

import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { suggestedByRule } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"
import type { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import { StoreSuggestions } from "@inventory/catalog-domain/Suggestion/values/StoreSuggestions.value"
import { SuggestionStoreD1 } from "@inventory/catalog-host/SuggestionStoreD1"

import { editor, stores } from "./support/database.ts"
import { audit, confirm, startDraft } from "./support/imports.ts"

layer(SuggestionStoreD1.pipe(Layer.provideMerge(stores)))("D1 suggestions", (it) => {
  it.effect(
    "returns only the new suggestion when another entry in the batch conflicts",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      never,
      ImportStore | SuggestionStore | SecureRandom.SecureRandom
    > {
      const store = yield* SuggestionStore
      const draft = yield* startDraft
      const first = Suggestion.cases.name.make({
        id: SuggestionId.make("30000000-0000-4000-8000-000000000001"),
        rowId: RowId.make("row-2"),
        rowNumber: 2,
        from: "",
        to: "Winning name",
        by: suggestedByRule,
        confidence: "medium",
        basis: "From the description."
      })
      const losing = Suggestion.cases.name.make({
        ...first,
        id: SuggestionId.make("30000000-0000-4000-8000-000000000002"),
        to: "Losing name"
      })
      const newRow = Suggestion.cases.name.make({
        ...first,
        id: SuggestionId.make("30000000-0000-4000-8000-000000000003"),
        rowId: RowId.make("row-3"),
        rowNumber: 3,
        to: "New name",
        confidence: "low"
      })
      const firstAudit = yield* audit("Asked for suggestions")
      const mixedAudit = yield* audit("Asked for suggestions")
      const written = yield* store.store(StoreSuggestions.make({ draft, suggestions: [first], audit: firstAudit }))
      const made = yield* store.store(
        StoreSuggestions.make({ draft, suggestions: [losing, newRow], audit: mixedAudit })
      )
      const stored = yield* store.list(draft, editor.organizationId)
      expect(written).toEqual([first])
      expect(made).toEqual([newRow])
      expect(stored).toHaveLength(2)
      expect(stored).toEqual(expect.arrayContaining([first, newRow]))
    })
  )
  it.effect(
    "does not store a fresh suggestion after its draft is confirmed",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      never,
      ImportStore | SuggestionStore | SecureRandom.SecureRandom
    > {
      const store = yield* SuggestionStore
      const draft = yield* startDraft
      yield* confirm({ draft, rows: [], itemIds: [] })
      const late = Suggestion.cases.name.make({
        id: SuggestionId.make("30000000-0000-4000-8000-000000000004"),
        rowId: RowId.make("row-4"),
        rowNumber: 4,
        from: "",
        to: "Late name",
        by: suggestedByRule,
        confidence: "medium",
        basis: "From the description."
      })
      const line = yield* audit("Asked for suggestions")
      const written = yield* store.store(StoreSuggestions.make({ draft, suggestions: [late], audit: line }))
      const listed = yield* store.list(draft, editor.organizationId)
      expect([written, listed]).toEqual([[], []])
    })
  )
})
