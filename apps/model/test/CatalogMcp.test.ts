/**
 * The catalog MCP tools on the Worker's in-memory model. Only the two Items reads may reach a caller.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as Scope from "effect/Scope"
import * as HttpEffect from "effect/http/HttpEffect"

import * as InMemory from "@alchemy.run/domain/InMemory"

import { JsonValue } from "@beep/schema/Wire"

import { ItemsBeforeTheModel } from "@inventory/catalog-domain/Item/ItemsBeforeTheModel.port"
import { catalogMcpRequest, modelsWorker } from "@inventory/model-app/Models"

import { seedItemsOnCron } from "../src/ItemSeed.host.ts"
import { ana, hal } from "./support/binding.ts"
import { bolt, hostedOn } from "./support/catalog.ts"

it.effect(
  "lists only the two read-only Items queries",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const memory = InMemory.make()
    const services = yield* Layer.build(hostedOn(memory.layer)).pipe(Effect.orDie)
    const source = yield* bolt
    yield* seedItemsOnCron().pipe(
      Effect.provideService(
        ItemsBeforeTheModel,
        ItemsBeforeTheModel.of({
          organizations: Effect.succeed(["org_prairie"]),
          ofOrganization: Effect.fn("ItemsBeforeTheModel.ofOrganization")(() => Effect.succeed([source])),
          seededGone: Effect.succeed([])
        })
      ),
      Effect.provideContext(services)
    )
    // The seed commits the item before the background delivery writes its ItemRows projection.
    yield* Effect.yieldNow.pipe(Effect.andThen(memory.control.idle), Effect.repeat({ until: (idle) => idle }))
    const worker = yield* modelsWorker.pipe(Effect.provideContext(services))
    const handler = HttpEffect.toWebHandler(worker.fetch)
    const page = "CatalogMemberApi_ItemsPage_ask"
    const facets = "CatalogMemberApi_ItemFacets_ask"
    const ask = (caller: typeof ana | "unsigned") =>
      Effect.fnUntraced(function* (name: typeof page | typeof facets | "tools/list"): Effect.fn.Return<unknown> {
        const method = name !== "tools/list" ? "tools/call" : "tools/list"
        const body = yield* JsonValue.FromJson.encodeEffect({
          jsonrpc: "2.0",
          id: 1,
          method,
          params: {
            ...(name !== "tools/list"
              ? {
                  name,
                  arguments: {
                    input:
                      name === page
                        ? { page: 1, perPage: 50, sorting: [], filters: [], joinOperator: "and", search: "" }
                        : {}
                  }
                }
              : {}),
            _meta: {
              "io.modelcontextprotocol/protocolVersion": "2026-07-28",
              "io.modelcontextprotocol/clientCapabilities": {},
              "io.modelcontextprotocol/clientInfo": { name: "fixture", version: "1.0.0" }
            }
          }
        }).pipe(Effect.orDie)
        const web = new Request("http://model/mcp", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json, text/event-stream",
            "MCP-Protocol-Version": "2026-07-28",

            "Mcp-Method": method,
            ...(name !== "tools/list" ? { "Mcp-Name": name } : {})
          },
          body
        })
        const request =
          caller === "unsigned"
            ? web
            : catalogMcpRequest({ web, member: { id: caller.memberId, organizationId: caller.organizationId } })
        const response = yield* Effect.promise(() => handler(request))
        return yield* Effect.promise<unknown>(() => response.json())
      })
    const prairie = ask(ana)
    const harbor = ask(hal)
    const listing = yield* prairie("tools/list")
    expect(listing).toMatchObject({
      result: { tools: [{ name: page }, { name: facets }] }
    })
    const firstPage = yield* prairie(page)
    expect(firstPage).toMatchObject({
      result: { isError: false, structuredContent: { value: { total: 1, data: [{ sku: "BLT-0001" }] } } }
    })
    const otherPage = yield* harbor(page)
    expect(otherPage).toMatchObject({
      result: { isError: false, structuredContent: { value: { total: 0, data: [] } } }
    })
    const firstFacets = yield* prairie(facets)
    expect(firstFacets).toMatchObject({
      result: { isError: false, structuredContent: { value: { total: 1 } } }
    })
    const otherFacets = yield* harbor(facets)
    expect(otherFacets).toMatchObject({
      result: { isError: false, structuredContent: { value: { total: 0 } } }
    })
    const unsigned = yield* ask("unsigned")(page)
    expect(unsigned).toMatchObject({
      result: { isError: true, _meta: { "website.effect/toolError": { tag: "NotSignedIn" } } }
    })
  })
)
