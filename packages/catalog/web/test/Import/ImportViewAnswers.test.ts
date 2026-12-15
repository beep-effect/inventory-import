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
import type * as Scope from "effect/Scope"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { vi } from "vitest"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { OpenImports, PastImportList, SuggestOutcome } from "@inventory/catalog-contract/Import/Import.read"
import { PressPicture } from "@inventory/catalog-contract/Import/Press.payload"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { SuggestionAnswer, SuggestionFallback } from "@inventory/catalog-contract/Import/values/SuggestionAnswer.value"
import { SuggestionLine } from "@inventory/catalog-contract/Import/values/SuggestionLine.value"
import { ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { suggestedByRule } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"
import { importViewOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import {
  openImports,
  pastImports,
  reopenImport,
  suggestFixes,
  takeBackImport
} from "@inventory/catalog-web/Import/Imports.atoms"
import { itemsPage } from "@inventory/catalog-web/Items/Items.atoms"
import { settle } from "@inventory/client/TestWorld"

import type { SuggestAnswer } from "../support/catalog.ts"
import {
  importId,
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

const suggestion = Suggestion.cases.Name.make({
  id: SuggestionId.make("00000000-0000-4000-8000-000000000003"),
  rowId: RowId.make("row-3"),
  rowNumber: 3,
  from: "",
  to: "Bolt",
  by: suggestedByRule,
  confidence: "Low",
  basis: ProposalEvidence.cases.Legacy.make({ text: "Description names a bolt" })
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
      const read = importViewOf(importId)
      registry.mount(read)
      registry.mount(suggestFixes)
      const pressed = viewAt({ revision: 10 })
      registry.set(read, pressed)
      registry.set(suggestFixes, importId)
      yield* settle
      // Three decisions are saved while the model works: the view moves to revision 13.
      const decisions = { "row-1": RowDecision.fromFlags({ out: true }) }
      registry.set(read, viewAt({ revision: 13, decisions }))
      yield* Deferred.succeed(
        answer,
        SuggestOutcome.make({
          suggestions: [suggestion],
          made: [suggestion],
          answeredBy: SuggestionAnswer.cases.Rules.make({ cause: SuggestionFallback.cases.AllowanceUsed.make({}) }),
          lines: [SuggestionLine.cases.NamesFromDescription.make({ count: 1 })]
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

it.effect(
  "takes back the import as the Result step last read it and refreshes Items after the answer",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    // The press names the import's last change the Result step had received (`seen`, from the view's `press`).
    const pressed = viewAt({
      revision: 10,
      status: "Imported",
      press: O.some(PressPicture.make({ seen: 4, shown: "" }))
    })
    const after = viewAt({ revision: 11, status: "TakenBack" })
    const answer = yield* Deferred.make<ImportView>()
    const writes: Array<{ readonly id: typeof importId; readonly seen: number; readonly keptAlive: boolean }> = []
    let reads = 0
    // The catalog's model answers the Items page; the import's status, which the take-back follows until its items
    // have left, says nothing in this test.
    const model = yield* itemsModelWith({
      ...itemsModelStart,
      page: () =>
        Effect.sync(() => {
          reads += 1
          return ItemPage.make({ data: [], pageCount: 0, total: 0 })
        })
    })
    const registry = yield* registryOnTestClock({
      ...registryStart,
      endpoints: {
        imports: {
          get: () => Effect.succeed(pressed),
          // The request goes as the browser keeps it when the page is left (`keepalive`): a person who leaves right
          // after pressing still has the import taken back.
          takeBack: ({ params, payload }) =>
            FetchHttpClient.RequestInit.pipe(
              Effect.serviceOption,
              Effect.flatMap((init) => {
                writes.push({
                  id: params.id,
                  seen: payload.seen,
                  keptAlive: O.exists(init, (asked) => asked.keepalive === true)
                })
                return Deferred.await(answer)
              })
            )
        }
      },
      model: O.some(model),
      watchedOn: O.some(model)
    })
    const read = importViewOf(importId)
    registry.mount(read)
    registry.mount(itemsPage)
    registry.mount(takeBackImport)
    yield* settle
    expect(reads).toBe(1)
    registry.set(takeBackImport, pressed)
    yield* settle
    expect(writes).toEqual([{ id: importId, seen: 4, keptAlive: true }])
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
    const confirmed = viewAt({ revision: 10, status: "Imported" })
    const reopened = viewAt({
      revision: 11,
      status: "Open",
      decisions: { "row-1": RowDecision.fromFlags({ out: true }) }
    })
    const answer = yield* Deferred.make<ImportView>()
    const asked: Array<{ readonly id: typeof importId; readonly keptAlive: boolean }> = []
    let openReads = 0
    let pastReads = 0
    // The catalog's model answers the confirmed imports; the first screen's open imports are still the endpoint's.
    const model = yield* itemsModelWith({
      ...itemsModelStart,
      past: () =>
        Effect.sync(() => {
          pastReads += 1
          return PastImportList.make({ imports: [], older: 0 })
        })
    })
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
          // Sent as the browser keeps it when the page is left (`keepalive`), like the take-back.
          reopen: ({ params }) =>
            FetchHttpClient.RequestInit.pipe(
              Effect.serviceOption,
              Effect.flatMap((init) => {
                asked.push({ id: params.id, keptAlive: O.exists(init, (given) => given.keepalive === true) })
                return Deferred.await(answer)
              })
            )
        }
      },
      model: O.some(model)
    })
    const read = importViewOf(importId)
    registry.mount(read)
    registry.mount(openImports)
    registry.mount(pastImports)
    registry.mount(reopenImport)
    yield* settle
    registry.set(reopenImport, importId)
    yield* settle
    expect(asked).toEqual([{ id: importId, keptAlive: true }])
    expect(registry.get(reopenImport).waiting).toBe(true)
    expect(AsyncResult.value(registry.get(read))).toEqual(O.some(confirmed))
    expect([openReads, pastReads]).toEqual([1, 1])
    yield* Deferred.succeed(answer, reopened)
    yield* settle
    expect(AsyncResult.value(registry.get(read))).toEqual(O.some(reopened))
    expect([openReads, pastReads]).toEqual([2, 2])
  })
)
