/**
 * A take-back of an import staged before the catalog's model, whose items the model Worker's seed copied into the
 * model: each item the take-back removes from D1 leaves the Items page (the model's `ItemsPage`) too, and an item
 * someone edited since, which the take-back keeps and names, stays on it. And when a seeded item leaves D1 with no
 * removal sent to the model (a removal that was missed), the next seed run removes it and the Items page drops it.
 * Said plainly: a test on D1 with the models in memory, not a proof.
 *
 * decision: 2026-12-15-a-take-back-removes-the-seeded-items-too
 * decision: 2026-12-15-the-seed-run-repairs-a-missed-removal
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as SqlClient from "effect/sql/SqlClient"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import type { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { ModelsSeeding, as, seedNow, testAppOn } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { marcus as marcusMember } from "./support/members.ts"
import { pressed, takeBackOf } from "./support/press.ts"
import { pageIdOf, storedItems } from "./support/stored.ts"
import { stagedBeforeTheModel } from "./support/upload.ts"

// Every item of Prairie's on one page of the Items page, by SKU, as Marcus reads it.
const itemsPage = Effect.fnUntraced(function* (
  search: string
): Effect.fn.Return<ReadonlyArray<string>, never, Models | Scope.Scope> {
  const models = yield* Models
  const member = yield* models.catalogMember
  const page = yield* member
    .ItemsPage(
      ItemQuery.make({
        page: 1,
        perPage: 50,
        sorting: [],
        filters: [],
        joinOperator: "and",
        search
      }),
      { headers: R.singleton(actingAsHeader, "mem_marcus"), atLeast: [] }
    )
    .pipe(Effect.orDie)
  return A.sort(
    A.map(page.data, (item) => item.sku),
    Str.Order
  )
})

layer(testAppOn(ModelsSeeding))("a take-back of an import staged before the model, its items seeded", (it) => {
  it.effect(
    "takes each item it removed from D1 off the Items page, and leaves an item edited since on it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      unknown,
      // literal-case: HttpApi group names.
      TestApiNeeds<"items" | "imports"> | Models | ImportStore | SqlClient.SqlClient | Scope.Scope
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "items"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([clean], "items_clean.csv"))
      const id = yield* stagedBeforeTheModel({ client, table, member: marcusMember }).pipe(marcus)
      const staged = yield* client.imports.get({ query: { row: [] }, params: { id } }).pipe(marcus)
      const confirmed = yield* client.imports
        .commit({
          params: { id },
          payload: ConfirmRequest.make({
            ...pressed(staged),
            revision: staged.revision,
            madeOn: {},
            set: {},
            clear: []
          })
        })
        .pipe(marcus)
      const stored = yield* storedItems("org_prairie")
      expect(stored.length).toBeGreaterThan(1)

      // The model Worker's cron copies them into the model: the Items page lists every one.
      const seeded = yield* seedNow
      expect(seeded.created).toBe(stored.length)
      const listed = yield* itemsPage("")
      expect(listed).toEqual(
        A.sort(
          A.map(stored, (item) => item.sku),
          Str.Order
        )
      )

      // One is edited on the Items page, so the take-back keeps it and names it.
      const edited = yield* Effect.fromOption(A.head(stored))
      const read1 = yield* itemsPage("Quicksilver")
      expect(read1).toEqual([])
      const rename = ({ item, name }: { readonly item: typeof edited; readonly name: string }) =>
        client.items
          .edit({
            params: { id: pageIdOf({ organizationId: "org_prairie", sku: item.sku }) },
            payload: ItemEdit.make(Struct.assign(item, { name }))
          })
          .pipe(marcus)
      const first = yield* rename({ item: edited, name: "Zirconium" })
      const read2 = yield* itemsPage("Zirconium")
      expect(read2).toEqual([edited.sku])
      const last = yield* rename({ item: first, name: "Quicksilver" })

      const read3 = yield* itemsPage("Quicksilver")

      expect(read3).toEqual([edited.sku])
      const read4 = yield* itemsPage("Zirconium")
      expect(read4).toEqual([])
      expect([last.id, last.revision]).toEqual([first.id, first.revision + 1])
      yield* client.imports.takeBack({ params: { id }, payload: takeBackOf(confirmed) }).pipe(marcus)
      const left = yield* storedItems("org_prairie")
      expect(A.map(left, (item) => item.sku)).toEqual([edited.sku])
      // The Items page shows what is stored: the edited item, and none of those the take-back removed.
      const after = yield* itemsPage("")
      expect(after).toEqual([edited.sku])

      // The kept item then leaves D1 with no removal sent to the model, as a removal that failed leaves it: the Items
      // page still lists it, until the next seed run removes it from the model.
      const sql = yield* SqlClient.SqlClient
      yield* sql`DELETE FROM item WHERE organizationId = 'org_prairie' AND sku = ${edited.sku}`
      const storedAfter = yield* storedItems("org_prairie")
      expect(storedAfter).toEqual([])
      const listedBeforeRepair = yield* itemsPage("")
      expect(listedBeforeRepair).toEqual([edited.sku])
      const repaired = yield* seedNow
      expect([repaired.removed, repaired.created]).toEqual([1, 0])
      const listedAfterRepair = yield* itemsPage("")
      expect(listedAfterRepair).toEqual([])
    })
  )
})
