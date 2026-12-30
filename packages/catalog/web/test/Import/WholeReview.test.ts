/**
 * The review of an import whose stored items are more than one answer holds, over the model's own client: the first
 * answer, then each page from where the last one ended. Nothing is drawn on a part of the items, whatever the page's
 * connection does between two answers: a part would show an item the organization has as a new one.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as RpcMiddleware from "effect/rpc/RpcMiddleware"
import * as TestClock from "effect/testing/TestClock"

import { afterEach, beforeEach, vi } from "vitest"

import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { active } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { ImportReviewRead } from "@inventory/catalog-domain/Draft/values/ImportReviewRead.value"
import { importReviewOf } from "@inventory/catalog-web/Import/Imports.atoms"
import { reviewInputOf } from "@inventory/catalog-web/Review/ReviewDraft.atoms"
import { modelHttpClient } from "@inventory/client/Http.browser"
import { answered, cutOffBody, settle } from "@inventory/client/TestWorld"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

import { emptyTable, importId, registryOnTestClock, registryStart } from "../support/catalog.ts"
import { modelWorld } from "../support/modelWorld.ts"

beforeEach(() => {
  vi.stubGlobal("window", new EventTarget())
})
afterEach(() => vi.unstubAllGlobals())

const owner = Member.make({
  id: MemberId.make("mem_dana"),
  name: "Dana Whitfield",
  role: "editor",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Prairie"
})

const skus = ["AAA-0001", "AAA-0002", "AAA-0003", "AAA-0004"]
const items = A.map(skus, (sku) =>
  ItemFields.make({
    sku,
    name: "Oak Crate",
    description: O.none(),
    category: "Packaging",
    uom: "EA",
    unitCost: BigDecimal.fromStringUnsafe("2"),
    quantityOnHand: 0,
    reorderPoint: O.none(),
    stocking: active,
    lotTracked: false,
    tags: [],
    firstReceivedOn: O.none(),
    dimensions: O.none(),
    vendors: []
  })
)

/** A page of stored items as the model's server sends it, `cursor` as JSON text. */
const pageJson = (page: { readonly entries: ReadonlyArray<ItemFields>; readonly cursor: string }): string =>
  `{"entries":[${A.join(A.getSomes(A.map(page.entries, (item) => ItemFields.FromJson.encodeOption(item))), ",")}],"cursor":${page.cursor}}`

/** A page whose model client is Effect's own over HTTP, each request answered by the next of `fetch`'s answers. */
const overHttp = Effect.gen(function* () {
  const world = yield* modelWorld({ importId, table: emptyTable, owner, members: [owner] })
  const member = yield* world.memberAs(owner)
  const read = yield* member.ImportReview({ importId })
  const first = yield* ImportReviewRead.encodeJsonEffect(
    ImportReviewRead.make(Struct.assign(read, { storedItems: A.take(items, 1), itemsAfter: O.some("AAA-0001") }))
  )
  const second = pageJson({ entries: A.take(A.drop(items, 1), 2), cursor: '"AAA-0003"' })
  const third = pageJson({ entries: A.drop(items, 3), cursor: "null" })
  const fetch = vi.fn<typeof globalThis.fetch>()
  const clients = yield* Layer.build(
    CatalogMemberApi.layerClientHttp("http://localhost:5173/model").pipe(
      Layer.provide(modelHttpClient),
      Layer.provide(Layer.succeed(FetchHttpClient.Fetch, fetch)),
      Layer.provide(RpcMiddleware.layerClient(Session, ({ next, request }) => next(request)))
    )
  )
  const registry = yield* registryOnTestClock({
    ...registryStart,
    model: O.some(clients.pipe(Context.get(CatalogMemberApi.Client))),
    endpoints: { imports: { table: () => Effect.succeed(emptyTable) } }
  })
  const answer = {
    first: () => answered(fetch, first),
    second: () => answered(fetch, second),
    third: () => answered(fetch, third)
  }
  return { fetch, registry, answer }
})

it.effect(
  "is asked for again from its first answer when a later one breaks off, and is drawn only with every item",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
    const { answer, fetch, registry } = yield* overHttp
    fetch
      .mockResolvedValueOnce(answer.first())
      .mockResolvedValueOnce(answer.second())
      .mockResolvedValueOnce(cutOffBody())
      .mockResolvedValueOnce(answer.first())
      .mockResolvedValueOnce(answer.second())
      .mockResolvedValueOnce(answer.third())
    const review = importReviewOf(importId)
    registry.mount(review)
    registry.mount(review.back)
    registry.mount(reviewInputOf(importId))
    yield* AtomRegistry.getResult(registry, review, { suspendOnWaiting: true }).pipe(Effect.flip)
    // Three of the four items came: the review has none of them, and the page says nothing while it asks again.
    expect(fetch).toHaveBeenCalledTimes(3)
    expect([AsyncResult.value(registry.get(review)), registry.get(reviewInputOf(importId))]).toEqual([
      O.none(),
      O.none()
    ])
    expect(registry.get(review.back)).toBe(true)
    yield* TestClock.adjust("2 seconds")
    const read = yield* AtomRegistry.getResult(registry, review, { suspendOnWaiting: true })
    yield* settle
    expect([A.map(read.storedItems, ({ sku }) => sku), read.itemsAfter]).toEqual([skus, O.none()])
    expect(O.map(registry.get(reviewInputOf(importId)), ({ storedItems }) => storedItems.length)).toEqual(O.some(4))
    expect(fetch).toHaveBeenCalledTimes(6)
  })
)
