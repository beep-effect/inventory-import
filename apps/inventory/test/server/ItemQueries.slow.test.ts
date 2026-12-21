/**
 * The Items page through the member Api on D1. Marcus confirms the clean sample and Tom the messy one.
 * The same search and filters can match both organizations, but neither the rows nor the counts may cross over.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as HttpApiTest from "effect/http-api/HttpApiTest"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import { ItemPageRow } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFilter } from "@inventory/catalog-contract/Item/values/ItemFilter.value"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import { ItemSort } from "@inventory/catalog-contract/Item/values/ItemSort.value"
import { ItemStore } from "@inventory/catalog-domain/Item/ItemStore.port"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import clean from "../../public/samples/items_clean.csv?raw"
import messy from "../../public/samples/items_messy.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { TypedApp, as } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { itemsWritten } from "./support/model.ts"
import { pressed } from "./support/press.ts"
import { itemsAs } from "./support/stored.ts"
import { upload } from "./support/upload.ts"

layer(TypedApp)("the Items queries as members of two organizations on D1", (it) => {
  it.effect(
    "answers page two with its counts, scopes an OR to the member and counts each stored item in every facet",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof stage>>
      | Effect.Error<ReturnType<typeof upload>>
      | Effect.Error<ReturnType<TestClient["imports"]["commit"]>>
      | Cause.NoSuchElementError
      | StorageUnavailable,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports"> | Models | Scope.Scope | ItemStore
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      for (const [memberId, sample, created, leftOut] of [
        ["mem_marcus", clean, 25, 0],
        ["mem_tom", messy, 155, 45]
      ] as const) {
        const acting = as(memberId)
        const table = yield* stage(new File([sample], `${memberId}.csv`))
        const staged = yield* upload({ client, table }).pipe(acting)
        const confirmed = yield* client.imports
          .commit({
            params: { id: staged.id },
            payload: ConfirmRequest.make({
              ...pressed(staged),
              revision: staged.revision,
              madeOn: {},
              set: {},
              clear: []
            })
          })
          .pipe(acting)
        const result = yield* Effect.fromOption(confirmed.result)
        expect([staged.progress.rows, result.created, result.notImported]).toEqual([
          created + leftOut,
          created,
          leftOut
        ])
        yield* itemsWritten({ importId: staged.id, memberId })
      }

      const member = yield* (yield* Models).catalogMember
      const marcus = as("mem_marcus")
      const asked = { headers: R.singleton(actingAsHeader, "mem_marcus") }
      // Six brass items, five over $10. Plate and Bar Stock cost the most, then Stool and Cutting Oil.
      const query = ItemQuery.make({
        page: 2,
        perPage: 2,
        sorting: [ItemSort.make({ id: "unitCost", desc: true })],
        filters: [ItemFilter.make({ id: "unitCost", value: "10", variant: "number", operator: "gt" })],
        joinOperator: "and",
        search: "brass"
      })
      const page = yield* member.ItemsPage(query, asked).pipe(marcus, Effect.orDie)
      const skus = A.map(page.data, (item) => item.sku)
      expect([skus, page.total, page.pageCount]).toEqual([["ZMQ-7740", "ZKP-6473"], 5, 3])
      const store = yield* ItemStore
      const prairie = OrganizationId.make("org_prairie")
      const old = yield* store.page(query, prairie)
      expect([skus, page.total, page.pageCount]).toEqual([
        A.map(old.data, (item) => item.sku),
        old.total,
        old.pageCount
      ])

      // The two cheapest items pass on quantity alone. The second arm also matches Tom's items,
      // so an OR outside the organization condition would let them through.
      const broad = ItemQuery.make({
        page: 1,
        perPage: 50,
        sorting: [],
        filters: [
          ItemFilter.make({ id: "quantityOnHand", value: "200", variant: "number", operator: "gt" }),
          ItemFilter.make({ id: "unitCost", value: "10", variant: "number", operator: "gt" })
        ],
        joinOperator: "or",
        search: ""
      })
      const own = yield* member.ItemsPage(broad, asked).pipe(marcus, Effect.orDie)
      const cleanItems = yield* itemsAs("mem_marcus")
      expect([own.total, own.pageCount]).toEqual([25, 1])
      // The editor needs a version on every page row. The SKU stream returns just the stored record.
      const records = A.map(own.data, (item) => {
        assertTrue(ItemPageRow.is(item))
        return Struct.omit(item, ["version"])
      })
      expect(records).toEqual(cleanItems)
      expect(A.map(own.data, (item) => item.sku)).toEqual(
        A.map((yield* store.page(broad, prairie)).data, (item) => item.sku)
      )
      const ownFacets = yield* member.ItemFacets({}, asked).pipe(marcus, Effect.orDie)
      expect(ownFacets.total).toBe(25)
      const storedFacets = yield* store.facets(prairie)
      expect(ownFacets).toEqual(storedFacets)

      // Facets have no filter input. Each list counts the entire organization, including the last partial SKU page.
      const stored = yield* itemsAs("mem_tom")
      expect(stored).toHaveLength(155)
      expect(A.dedupe(A.map(stored, skuKey))).toHaveLength(155)
      const facets = yield* member
        .ItemFacets({}, { headers: R.singleton(actingAsHeader, "mem_tom") })
        .pipe(as("mem_tom"), Effect.orDie)
      expect(facets.total).toBe(stored.length)
      // literal-case: facet names on the Items query result.
      for (const key of ["category", "uom", "isActive", "lotTracked"] as const) {
        expect(
          A.reduce(facets[key], 0, (sum, row) => sum + row.count),
          key
        ).toBe(stored.length)
      }
    })
  )
})
