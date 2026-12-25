/**
 * The table assistant's actual member tools, on a memory host with two organizations.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import type * as AiError from "effect/ai/AiError"
import * as LanguageModel from "effect/ai/LanguageModel"
import * as Tool from "effect/ai/Tool"
import type * as Toolkit from "effect/ai/Toolkit"
import * as Headers from "effect/http/Headers"
import * as HttpServerRequest from "effect/http/HttpServerRequest"

import * as Domain from "@alchemy.run/domain"

import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import type { AiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { ViewRequest } from "@inventory/catalog-contract/Assistant/View.payload"
import { CatalogColumn } from "@inventory/catalog-contract/Assistant/values/CatalogColumn.value"
import { ActingAgent, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { ScriptedAnswer } from "@inventory/catalog-domain/Answer/values/ScriptedAnswer.value"
import { viewReader } from "@inventory/catalog-domain/Assistant/Assistant.handler"
import { viewReaderScripted } from "@inventory/catalog-domain/Assistant/ViewReader.memory"
import { ViewReader } from "@inventory/catalog-domain/Assistant/ViewReader.port"
import type { ViewReading } from "@inventory/catalog-domain/Assistant/values/ViewReading.value"
import { facetsOf } from "@inventory/catalog-domain/Item/ItemPage.rules"
import type { ItemPagesShape } from "@inventory/catalog-domain/Item/ItemPages.port"
import { ItemPages } from "@inventory/catalog-domain/Item/ItemPages.port"
import { remoteReader } from "@inventory/catalog-host/ViewReader"
import { NotSignedIn } from "@inventory/kernel/AccessError"
import { KnowledgeModelStoresMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import { HostedModels, modelsOn, modelsWorker, processReceiptKey } from "@inventory/model-app/Models"

import { CatalogTwins, PeopleStillIn, ana, as, hal } from "./support/binding.ts"
import { throughBinding } from "./support/throughBinding.ts"

const stores = Layer.effect(
  ItemPages,
  Effect.gen(function* () {
    const original = yield* ItemPages
    const page: ItemPagesShape["page"] = original.page
    const bySku: ItemPagesShape["bySku"] = original.bySku
    const facets: ItemPagesShape["facets"] = Effect.fn("ItemPages.facets")(function* (id): Effect.fn.Return<
      ReturnType<typeof facetsOf>
    > {
      const actor = yield* Effect.serviceOption(CurrentActor)
      // Ana is an editor and Hal an admin: both are read for as viewers, with the role they hold themselves beside.
      const personRole = id === ana.organizationId ? ana.role : hal.role
      const agent = O.some(ActingAgent.make({ agent: viewReader.agent, maxRole: viewReader.maxRole, personRole }))
      expect(actor).toMatchObject(O.some(expect.objectContaining({ role: "viewer", agent, organizationId: id })))
      if (id === ana.organizationId) return facetsOf([])
      const count = 7
      const range = { min: O.some(1), max: O.some(1) }
      return {
        total: count,
        category: [{ value: "Components", count }],
        uom: [{ value: "EA", count }],
        isActive: [{ value: "true", count }],
        lotTracked: [{ value: "false", count }],
        quantityOnHand: range,
        unitCost: range
      }
    })
    return ItemPages.of({ page, bySku, facets })
  })
).pipe(Layer.provideMerge(CatalogTwins))

layer(
  modelsOn({
    platform: Domain.InMemory,
    sessions: PeopleStillIn,
    catalogStores: stores,
    accessStores: AccessModelStoresMemory,
    knowledgeStores: KnowledgeModelStoresMemory,
    receipts: processReceiptKey
  })
)("the table assistant", (it) => {
  it.effect(
    "requires a member before the private binding asks the model and carries its structured answer back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AiUnavailable | ViewReading, HostedModels | Scope.Scope> {
      const hosted = yield* HostedModels
      const provider = yield* Layer.build(
        viewReaderScripted({
          model: "scripted/binding",
          answers: [
            ScriptedAnswer.cases.Answer.make({
              value: { changes: [{ kind: "Sort", column: "name", direction: "Asc" }], cannot: "" }
            })
          ]
        })
      )
      const reader = Context.get(provider, ViewReader)
      const { fetch } = yield* modelsWorker.pipe(Effect.provideService(HostedModels, { ...hosted, reader }))
      const scope = yield* Effect.scope
      const http = throughBinding({ fetch, scope })
      const asked = ViewRequest.make({
        prompt: "sort by name",
        table: "Items",
        searchable: false,
        columns: [
          CatalogColumn.make({
            id: "name",
            label: "Name",
            type: "Text",
            sortable: true,
            hideable: false,
            operators: ["iLike"],
            values: []
          })
        ]
      })
      const read = (headers: Headers.Headers) =>
        remoteReader({ http, origin: "http://model", headers: Effect.succeed(headers) })(asked)
      const refusal = yield* Effect.flip(read(Headers.empty))
      expect(refusal.kind).toBe("Down")
      const answer = yield* read(Headers.fromInput(as(ana).headers))
      expect(answer.answeredBy.model).toBe("scripted/binding")
      expect(answer.command.changes).toEqual([{ kind: "Sort", column: "name", direction: "Asc" }])
    }, Effect.scoped)
  )
  it.effect(
    "exposes exactly two read-only queries and judges each call as its own member capped at viewer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AiError.AiError, HostedModels> {
      const { assistant } = yield* HostedModels
      expect(A.sort(R.keys(assistant.tools), Order.String)).toEqual([
        "CatalogMemberApi_ItemFacets_ask",
        "CatalogMemberApi_ItemsPage_ask"
      ])
      expect(A.map(R.values(assistant.tools), (tool) => Context.get(tool.annotations, Tool.Readonly))).toEqual([
        true,
        true
      ])
      const model = yield* LanguageModel.make({
        generateText: () =>
          Effect.succeed([
            { type: "tool-call" as const, id: "facets", name: "CatalogMemberApi_ItemFacets_ask", params: { input: {} } }
          ]),
        streamText: () => Stream.empty
      })
      const toolkit: Toolkit.WithHandler<Record<never, never>> = { tools: assistant.tools, handle: assistant.handle }
      const lookup = model
        .generateText({ prompt: "Which categories?", toolkit })
        .pipe(Effect.map((answer) => answer.toolResults))
      const refused = yield* lookup
      expect(refused).toMatchObject([{ isFailure: true, result: expect.any(NotSignedIn) }])
      for (const person of [ana, hal]) {
        const request = HttpServerRequest.fromWeb(new Request("https://test.invalid", as(person)))
        const result = yield* lookup.pipe(Effect.provideService(HttpServerRequest.HttpServerRequest, request))
        expect(result).toMatchObject([
          { isFailure: false, encodedResult: { value: { total: person === ana ? 0 : 7 } } }
        ])
      }
    })
  )
})
