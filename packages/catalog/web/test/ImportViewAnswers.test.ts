/**
 * An answer put into the import's view (suggestions, a match) must change only its own part of what the view holds
 * when the answer arrives. Built from the view as it was at the press, it took back the decisions saved, or the match
 * made, while the request was out: the screen then showed less than the server holds.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { SuggestOutcome } from "@inventory/catalog-contract/Import/Import.read"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { suggestedByRule } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"
import { importView, matchColumn, suggestFixes } from "@inventory/catalog-web/Imports"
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

  it.effect(
    "an earlier match that answers last does not replace the newer view",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const answers: Array<Deferred.Deferred<ImportView>> = []
      const registry = yield* registryOnTestClock({
        ...registryStart,
        endpoints: {
          imports: {
            match: () => {
              const answer = Deferred.makeUnsafe<ImportView>()
              answers.push(answer)
              return Deferred.await(answer)
            }
          }
        }
      })
      const read = importView(importId)
      registry.mount(read)
      registry.mount(matchColumn)
      registry.set(read, viewAt({ revision: 10 }))
      registry.set(matchColumn, { id: importId, field: "name", column: O.some(1) })
      registry.set(matchColumn, { id: importId, field: "sku", column: O.some(2) })
      yield* settle
      // The second match answers first, with the later revision; the first lands after it.
      const requiredEntry1 = A.get(answers, 1)
      assertTrue(O.isSome(requiredEntry1), "expected answers[1]")
      yield* Deferred.succeed(requiredEntry1.value, viewAt({ revision: 12 }))
      yield* settle
      const requiredEntry2 = A.get(answers, 0)
      assertTrue(O.isSome(requiredEntry2), "expected answers[0]")
      yield* Deferred.succeed(requiredEntry2.value, viewAt({ revision: 11 }))
      yield* settle
      const expectedSome2 = registry.get(read).pipe(AsyncResult.value)
      assertTrue(O.isSome(expectedSome2), "expected registry.get(read).pipe(AsyncResult.value)")
      expect(expectedSome2.value.revision).toBe(12)
    })
  )
})
