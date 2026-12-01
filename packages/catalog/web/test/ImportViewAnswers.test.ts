/**
 * Suggestions update the current view without replacing decisions saved while the request is out.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { SuggestOutcome } from "@inventory/catalog-contract/Import/Import.read"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { suggestedByRule } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"
import { importView, suggestFixes } from "@inventory/catalog-web/Imports"
import { settle } from "@inventory/client/TestWorld"

import type { SuggestAnswer } from "./support/catalog.ts"
import { importId, registryOnTestClock, registryStart, viewAt } from "./support/catalog.ts"

const suggestion = Suggestion.cases.name.make({
  id: SuggestionId.make("00000000-0000-4000-8000-000000000003"),
  rowId: RowId.make("row-3"),
  rowNumber: 3,
  from: "",
  to: "Bolt",
  by: suggestedByRule,
  confidence: "low",
  basis: "Description names a bolt"
})

describe("an answer put into the import's view", () => {
  it.effect(
    "suggestions change only the suggestions of the view held when they arrive",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const answer = Deferred.makeUnsafe<SuggestAnswer>()
      const registry = yield* registryOnTestClock({
        ...registryStart,
        endpoints: { imports: { suggest: () => Deferred.await(answer) } }
      })
      const read = importView(importId)
      registry.mount(read)
      registry.mount(suggestFixes)
      const pressed = viewAt({ revision: 10 })
      registry.set(read, pressed)
      registry.set(suggestFixes, importId)
      yield* settle
      // Three decisions are saved while the model works: the view moves to revision 13.
      const decisions = { "row-1": decisionFromFlags({ out: true }) }
      registry.set(read, viewAt({ revision: 13, decisions }))
      yield* Deferred.succeed(
        answer,
        SuggestOutcome.make({
          suggestions: [suggestion],
          made: [suggestion],
          answeredBy: AnsweredBy.cases.Rules.make({ reason: "Rules supplied the name" }),
          lines: []
        })
      )
      yield* settle
      const expectedSome1 = registry.get(read).pipe(AsyncResult.value)
      assertTrue(O.isSome(expectedSome1), "expected registry.get(read).pipe(AsyncResult.value)")
      const held = expectedSome1.value
      expect([held.revision, held.decisions, held.suggestions]).toEqual([13, decisions, [suggestion]])
    })
  )
})
