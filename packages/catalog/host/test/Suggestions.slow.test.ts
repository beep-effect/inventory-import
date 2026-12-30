import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { SuggestionAnswer } from "@inventory/catalog-contract/Import/values/SuggestionAnswer.value"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { suggestedByModel, suggestedByRule } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { SuggestionScore } from "@inventory/catalog-contract/Suggestion/values/SuggestionScore.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"
import type { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import { suggestionsWrite } from "@inventory/catalog-domain/Suggestion/Suggestions.handler"
import { StoreSuggestions } from "@inventory/catalog-domain/Suggestion/values/StoreSuggestions.value"
import { SuggestionStoreD1 } from "@inventory/catalog-host/SuggestionStoreD1"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { stores } from "./support/database.ts"
import { editor } from "./support/editor.ts"
import { audit, head, startDraft } from "./support/imports.ts"

layer(SuggestionStoreD1.pipe(Layer.provideMerge(stores)))("D1 suggestions", (it) => {
  it.effect(
    "a retried pass keeps one scored suggestion and one line naming both the editor and the agent",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable,
      ImportStore | SuggestionStore | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      const sql = yield* SqlClient.SqlClient
      const store = yield* SuggestionStore
      const draft = yield* startDraft
      const suggestion = Suggestion.cases.Column.make({
        id: SuggestionId.make("30000000-0000-4000-8000-000000000014"),
        field: "sku",
        column: 0,
        heading: "Part code",
        by: suggestedByModel("test/model"),
        confidence: "Low",
        score: SuggestionScore.makeOption(0.75),
        basis: ProposalEvidence.cases.Legacy.make({ text: "The heading identifies the item." })
      })
      const line = yield* audit("Asked for suggestions")
      const pass = {
        importId: draft,
        fileName: head.fileName,
        suggestions: [suggestion],
        answeredBy: SuggestionAnswer.cases.Model.make({ provider: "OpenRouter", model: "test/model", fallback: false }),
        auditId: line.id,
        by: editor,
        createdAt: line.createdAt
      }
      const write = suggestionsWrite(pass)
      const firstWrite = yield* store.store(write)
      expect(firstWrite).toEqual([suggestion])
      // The second attempt inserts nothing. SuggestionPass.keep counts its ids from the readback on both runs.
      const firstList = yield* store.list(draft, editor.organizationId)
      expect(firstList).toEqual([suggestion])
      const retry = yield* store.store(write)
      expect(retry).toEqual([])
      const listedAgain = yield* store.list(draft, editor.organizationId)
      expect(listedAgain).toEqual([suggestion])
      const collision = suggestionsWrite({ ...pass, fileName: "another.csv" })
      const refused = yield* store.store(collision).pipe(Effect.flip, Effect.orDie)
      expect(refused).toEqual(StorageUnavailable.make({ during: "Write" }))
      const lines = yield* sql`SELECT actorId, agent, action FROM activity
        WHERE organizationId = ${editor.organizationId} AND id = ${line.id}`
      expect(lines).toEqual([{ actorId: editor.id, agent: "Suggestions", action: "SuggestionsByModel" }])
    })
  )

  it.effect(
    "returns only the new suggestion when another entry in the batch conflicts",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable,
      ImportStore | SuggestionStore | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      const sql = yield* SqlClient.SqlClient
      const store = yield* SuggestionStore
      const draft = yield* startDraft
      const first = Suggestion.cases.Name.make({
        id: SuggestionId.make("30000000-0000-4000-8000-000000000001"),
        rowId: RowId.make("row-2"),
        rowNumber: 2,
        from: "",
        to: "Winning name",
        by: suggestedByRule,
        confidence: "Medium",
        basis: ProposalEvidence.cases.NameFromDescription.make({ row: 2, description: "Winning name" })
      })
      const losing = Suggestion.cases.Name.make(
        Struct.assign(first, {
          id: SuggestionId.make("30000000-0000-4000-8000-000000000002"),
          to: "Losing name"
        })
      )
      const newRow = Suggestion.cases.Name.make(
        Struct.assign(first, {
          id: SuggestionId.make("30000000-0000-4000-8000-000000000003"),
          rowId: RowId.make("row-3"),
          rowNumber: 3,
          to: "New name",
          confidence: "Low"
        } as const)
      )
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
      const columns = yield* sql`SELECT basisFormat, json_extract(basis, '$._tag') AS tag,
        json_extract(basis, '$.row') AS sourceRow FROM importSuggestion WHERE id = ${first.id}`
      expect(columns).toEqual([{ basisFormat: "Case", tag: "NameFromDescription", sourceRow: 2 }])
      const earlier = '{"_tag":"NameFromDescription","row":2,"description":"Winning name"}'
      yield* sql`UPDATE importSuggestion SET basisFormat = NULL, basis = ${earlier} WHERE id = ${first.id}`
      const listedEarlier = yield* store.list(draft, editor.organizationId)
      expect(listedEarlier).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: first.id, basis: ProposalEvidence.cases.Legacy.make({ text: earlier }) }),
          newRow
        ])
      )
    })
  )
  it.effect(
    "leaves out a stored suggestion that breaks a rule written since, and lists the others",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable,
      ImportStore | SuggestionStore | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      const store = yield* SuggestionStore
      const sql = yield* SqlClient.SqlClient
      const draft = yield* startDraft
      const kept = Suggestion.cases.Name.make({
        id: SuggestionId.make("30000000-0000-4000-8000-000000000011"),
        rowId: RowId.make("row-2"),
        rowNumber: 2,
        from: "",
        to: "Kept name",
        by: suggestedByModel("test/model"),
        confidence: "Medium",
        basis: ProposalEvidence.cases.Legacy.make({ text: "From the description." })
      })
      const longModel = Suggestion.cases.Name.make(
        Struct.assign(kept, {
          id: SuggestionId.make("30000000-0000-4000-8000-000000000012"),
          rowId: RowId.make("row-3"),
          rowNumber: 3,
          to: "Long model name"
        })
      )
      const column = Suggestion.cases.Column.make({
        id: SuggestionId.make("30000000-0000-4000-8000-000000000013"),
        field: "unitCost",
        column: 4,
        heading: "Price",
        by: suggestedByRule,
        confidence: "Low",
        basis: ProposalEvidence.cases.Legacy.make({ text: "Its values read as money." })
      })
      const line = yield* audit("Asked for suggestions")
      yield* store.store(StoreSuggestions.make({ draft, suggestions: [kept, longModel, column], audit: line }))
      // As rows stored before the rules: a model's name over 200 characters, and a column before the first.
      yield* sql`UPDATE importSuggestion SET model = ${Str.repeat(201)("m")} WHERE id = ${longModel.id}`
      yield* sql`UPDATE importSuggestion SET columnIndex = -1 WHERE id = ${column.id}`
      const stored = yield* store.list(draft, editor.organizationId)
      expect(stored).toEqual([kept])
    })
  )

  it.effect(
    "rolls back the audit and earlier suggestion when a later suggestion fails",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable,
      ImportStore | SuggestionStore | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      const store = yield* SuggestionStore
      const sql = yield* SqlClient.SqlClient
      const draft = yield* startDraft
      const seed = Suggestion.cases.Name.make({
        id: SuggestionId.make("30000000-0000-4000-8000-000000000005"),
        rowId: RowId.make("row-2"),
        rowNumber: 2,
        from: "",
        to: "Seeded name",
        by: suggestedByRule,
        confidence: "Medium",
        basis: ProposalEvidence.cases.Legacy.make({ text: "From the description." })
      })
      const first = Suggestion.cases.Name.make(
        Struct.assign(seed, {
          id: SuggestionId.make("30000000-0000-4000-8000-000000000006"),
          rowId: RowId.make("row-3"),
          rowNumber: 3
        })
      )
      const collision = Suggestion.cases.Category.make(
        Struct.assign(seed, {
          kind: "Category",
          rowId: RowId.make("row-4"),
          rowNumber: 4,
          to: "components"
        } as const)
      )
      const seedAudit = yield* audit("Asked for suggestions")
      yield* store.store(StoreSuggestions.make({ draft, suggestions: [seed], audit: seedAudit }))

      const line = yield* audit("Asked for suggestions")
      const written = yield* Effect.exit(
        store.store(StoreSuggestions.make({ draft, suggestions: [first, collision], audit: line }))
      )
      // The failed batch is the person's refusal, a write: nothing of it was saved.
      const refused = Exit.findError(written)
      assertTrue(Result.isSuccess(refused), "the failed batch must be refused")
      expect(refused.success).toEqual(StorageUnavailable.make({ during: "Write" }))
      const activities =
        yield* sql`SELECT id FROM activity WHERE organizationId = ${editor.organizationId} AND id = ${line.id}`
      expect(activities).toEqual([])
      const stored = yield* store.list(draft, editor.organizationId)
      expect(stored).toEqual([seed])
    })
  )

  it.effect(
    "does not store a fresh suggestion after its draft is confirmed",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | StorageUnavailable,
      ImportStore | SuggestionStore | SecureRandom.SecureRandom | SqlClient.SqlClient
    > {
      const store = yield* SuggestionStore
      const draft = yield* startDraft
      const sql = yield* SqlClient.SqlClient
      yield* sql`UPDATE importDraft SET draftStanding = 'Imported' WHERE id = ${draft}`
      const late = Suggestion.cases.Name.make({
        id: SuggestionId.make("30000000-0000-4000-8000-000000000004"),
        rowId: RowId.make("row-4"),
        rowNumber: 4,
        from: "",
        to: "Late name",
        by: suggestedByRule,
        confidence: "Medium",
        basis: ProposalEvidence.cases.Legacy.make({ text: "From the description." })
      })
      const line = yield* audit("Asked for suggestions")
      const written = yield* store.store(StoreSuggestions.make({ draft, suggestions: [late], audit: line }))
      const listed = yield* store.list(draft, editor.organizationId)
      expect([written, listed]).toEqual([[], []])
    })
  )
})
