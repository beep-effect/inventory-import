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
import type * as Scope from "effect/Scope"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { vi } from "vitest"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { OpenImports, PastImports, SuggestOutcome } from "@inventory/catalog-contract/Import/Import.read"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { TakeBackState } from "@inventory/catalog-contract/Import/values/TakeBackState.value"
import { ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { suggestedByRule } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"
import {
  importView,
  matchColumn,
  openImports,
  pastImports,
  reopenImport,
  suggestFixes,
  takeBackImport
} from "@inventory/catalog-web/Imports"
import { settle } from "@inventory/client/TestWorld"

import { itemsPage } from "../src/Items.atoms.ts"
import type { SuggestAnswer } from "./support/catalog.ts"
import { importId, registryOnTestClock, registryStart, viewAt } from "./support/catalog.ts"

vi.hoisted(() => {
  Object.assign(globalThis, {
    window: Object.assign(new EventTarget(), {
      location: { pathname: "/items", search: "" },
      history: { replaceState: () => undefined }
    })
  })
})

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
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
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
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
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

it.effect(
  "takes back the two confirms the Result step showed and refreshes Items after the answer",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const confirms = [
      ConfirmId.make("00000000-0000-4000-8000-000000000001"),
      ConfirmId.make("00000000-0000-4000-8000-000000000002")
    ]
    const before = viewAt({ revision: 10, status: "imported" })
    const pressed = viewAt({ ...before, takeBack: TakeBackState.make({ ...before.takeBack, confirms, removable: 2 }) })
    const after = viewAt({ revision: 11, status: "takenBack" })
    const answer = yield* Deferred.make<ImportView>()
    const writes: Array<{ readonly id: typeof importId; readonly confirms: ReadonlyArray<ConfirmId> }> = []
    let reads = 0
    const registry = yield* registryOnTestClock({
      ...registryStart,
      endpoints: {
        imports: {
          get: () => Effect.succeed(pressed),
          takeBack: ({ params, payload }) =>
            Effect.suspend(() => {
              writes.push({ id: params.id, confirms: payload.confirms })
              return Deferred.await(answer)
            })
        },
        items: {
          page: () =>
            Effect.sync(() => {
              reads += 1
              return ItemPage.make({ data: [], pageCount: 0, total: 0 })
            })
        }
      }
    })
    const read = importView(importId)
    registry.mount(read)
    registry.mount(itemsPage)
    registry.mount(takeBackImport)
    yield* settle
    expect(reads).toBe(1)
    registry.set(takeBackImport, pressed)
    yield* settle
    expect(writes).toEqual([{ id: importId, confirms }])
    expect(AsyncResult.value(registry.get(read))).toEqual(O.some(pressed))
    expect(registry.get(takeBackImport).waiting).toBe(true)
    expect(reads).toBe(1)
    yield* Deferred.succeed(answer, after)
    yield* settle
    expect(AsyncResult.value(registry.get(read))).toEqual(O.some(after))
    expect(registry.get(takeBackImport).waiting).toBe(false)
    expect(reads).toBe(2)
  })
)

it.effect(
  "keeps the confirmed view until reopening answers and then refreshes both import lists",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const confirmed = viewAt({ revision: 10, status: "imported" })
    const reopened = viewAt({ revision: 11, status: "open", decisions: { "row-1": decisionFromFlags({ out: true }) } })
    const answer = yield* Deferred.make<ImportView>()
    const asked: Array<typeof importId> = []
    let openReads = 0
    let pastReads = 0
    const registry = yield* registryOnTestClock({
      ...registryStart,
      endpoints: {
        imports: {
          get: () => Effect.succeed(confirmed),
          open: () =>
            Effect.sync(() => {
              openReads += 1
              return OpenImports.make({ views: [], older: 0 })
            }),
          past: () =>
            Effect.sync(() => {
              pastReads += 1
              return PastImports.make({ imports: [], older: 0 })
            }),
          reopen: ({ params }) =>
            Effect.suspend(() => {
              asked.push(params.id)
              return Deferred.await(answer)
            })
        }
      }
    })
    const read = importView(importId)
    registry.mount(read)
    registry.mount(openImports)
    registry.mount(pastImports)
    registry.mount(reopenImport)
    yield* settle
    registry.set(reopenImport, importId)
    yield* settle
    expect(asked).toEqual([importId])
    expect(registry.get(reopenImport).waiting).toBe(true)
    expect(AsyncResult.value(registry.get(read))).toEqual(O.some(confirmed))
    expect([openReads, pastReads]).toEqual([1, 1])
    yield* Deferred.succeed(answer, reopened)
    yield* settle
    expect(AsyncResult.value(registry.get(read))).toEqual(O.some(reopened))
    expect([openReads, pastReads]).toEqual([2, 2])
  })
)
