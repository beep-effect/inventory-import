/**
 * Edits an item between preview and Confirm using the catalog model, the real handlers and a fresh D1 database.
 * Confirm must name the changed item in its refusal, leave the edit intact and write nothing.
 *
 * **Details**
 *
 * decision: 2026-12-01-confirm-asks-again-when-an-item-it-would-replace-changed-since-the-preview
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as HttpApiTest from "effect/http-api/HttpApiTest"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { DraftMoved } from "@inventory/catalog-contract/Import/Import.rejection"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { TypedApp, as } from "./support/app.ts"
import { stage } from "./support/files.ts"
import * as Members from "./support/members.ts"
import { itemsWritten } from "./support/model.ts"
import { pressed } from "./support/press.ts"
import { savedBy } from "./support/saved.ts"
import { editAsMarcus, itemsAs } from "./support/stored.ts"
import { upload } from "./support/upload.ts"

layer(TypedApp)("a Confirm whose replacement target was edited after the preview", (it) => {
  it.effect(
    "is refused, writes nothing, keeps the edit and names the item",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof stage>>
      | Effect.Error<ReturnType<typeof upload>>
      | Effect.Error<ReturnType<TestClient["imports"]["commit"]>>
      | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
      | Effect.Error<ReturnType<typeof savedBy>>
      | ImportView
      | Cause.NoSuchElementError
      | StorageUnavailable,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports"> | Models
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const first = yield* upload({ client, table: yield* stage(new File([clean], "items_clean.csv")) }).pipe(marcus)
      yield* client.imports
        .commit({
          params: { id: first.id },
          payload: ConfirmRequest.make(pressed(first))
        })
        .pipe(marcus)
      const copy = Str.replace(
        "SHH-9574,Oak Foam Insert,Oak foam insert for general use.,packaging,EA,12.33,",
        "SHH-9574,Oak Foam Insert XL,Oak foam insert for general use.,packaging,EA,14.10,"
      )(clean)
      expect(copy).not.toBe(clean)
      // The second file, staged, once the model has written the first import's items.
      const staged = yield* upload({ client, table: yield* stage(new File([copy], "items_changed.csv")) }).pipe(marcus)
      yield* itemsWritten({ importId: first.id, memberId: "mem_marcus" })
      // The preview: Marcus chooses Replace for the row, as the screen sends the act, and reads the review with it.
      yield* savedBy({
        who: Members.marcus,
        id: staged.id,
        set: { "row-2": RowDecision.fromFlags({ stored: "Replace" }) }
      })
      const preview = yield* client.imports.get({ query: { row: [] }, params: { id: staged.id } }).pipe(marcus)
      const storedBefore = yield* itemsAs("mem_marcus")
      const insert = yield* Effect.fromOption(A.findFirst(storedBefore, (item) => item.sku === "SHH-9574"))
      // Another tab edits that item on the Items page.
      yield* editAsMarcus(ItemEdit.make(Struct.assign(insert, { name: "Oak Foam Insert, edited" })))
      // Confirm, pressed on the preview read before the edit.
      const refused = yield* client.imports
        .commit({
          params: { id: preview.id },
          payload: ConfirmRequest.make(pressed(preview))
        })
        .pipe(marcus, Effect.flip)
      assertTrue(DraftMoved.is(refused), "expected the confirm refused as DraftMoved")
      // The other 24 rows are already there, so the digest covered their items too: the item is named for a look.
      expect(refused.reason).toBe(
        "An item this import would replace, or one it compares with, changed since this review, so nothing was changed. Look again at SHH-9574 (Oak Foam Insert, edited) before you confirm."
      )
      const after = yield* itemsAs("mem_marcus")
      const kept = yield* Effect.fromOption(A.findFirst(after, (item) => item.sku === "SHH-9574"))
      expect([kept.name, after.length]).toEqual(["Oak Foam Insert, edited", storedBefore.length])
    })
  )

  it.effect(
    "is refused naming no item when another import stored the SKU typed on another row",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof stage>>
      | Effect.Error<ReturnType<typeof upload>>
      | Effect.Error<ReturnType<TestClient["imports"]["commit"]>>
      | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
      | Effect.Error<ReturnType<typeof savedBy>>
      | ImportView
      | StorageUnavailable,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports"> | Models
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const head = "sku,name,category,uom,unit_cost,quantity_on_hand\n"
      const sent = (input: { readonly name: string; readonly lines: string }) =>
        Effect.flatMap(stage(new File([head + input.lines], input.name)), (table) =>
          upload({ client, table }).pipe(marcus)
        )
      const first = yield* sent({ name: "typed_first.csv", lines: "TYP-0001,Typed bolt,components,EA,1.25,8\n" })
      yield* client.imports
        .commit({ params: { id: first.id }, payload: ConfirmRequest.make(pressed(first)) })
        .pipe(marcus)
      yield* itemsWritten({ importId: first.id, memberId: "mem_marcus" })
      const staged = yield* sent({
        name: "typed_again.csv",
        lines: "TYP-0001,Typed bolt long,components,EA,1.25,8\nTYP-0002,Typed nut,components,EA,1.25,8\n"
      })
      yield* savedBy({
        who: Members.marcus,
        id: staged.id,
        set: {
          "row-2": RowDecision.fromFlags({ stored: "Replace" }),
          "row-3": RowDecision.fromFlags({ edits: { sku: "TYP-0003" } })
        }
      })
      const preview = yield* client.imports.get({ query: { row: [] }, params: { id: staged.id } }).pipe(marcus)
      const other = yield* sent({ name: "typed_other.csv", lines: "TYP-0003,Typed washer,components,EA,1.25,8\n" })
      yield* client.imports
        .commit({ params: { id: other.id }, payload: ConfirmRequest.make(pressed(other)) })
        .pipe(marcus)
      yield* itemsWritten({ importId: other.id, memberId: "mem_marcus" })
      const refused = yield* client.imports
        .commit({ params: { id: preview.id }, payload: ConfirmRequest.make(pressed(preview)) })
        .pipe(marcus, Effect.flip)
      assertTrue(DraftMoved.is(refused), "expected the confirm refused as DraftMoved")
      // TYP-0001 did not change, so it is not named.
      expect(refused.reason).toBe(
        "The review of this file now comes out differently from what your screen shows, so nothing was imported. Look at it again before you confirm."
      )
    })
  )

  it.effect(
    "is refused naming the item another import stored since the preview, and says nobody changed this import",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof stage>>
      | Effect.Error<ReturnType<typeof upload>>
      | Effect.Error<ReturnType<TestClient["imports"]["commit"]>>
      | ImportView
      | StorageUnavailable,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports"> | Models
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const file = "sku,name,category,uom,unit_cost,quantity_on_hand\nLTE-0001,Late bolt,components,EA,1.25,8\n"
      // Both reviews are read while the item is stored nowhere.
      const preview = yield* upload({ client, table: yield* stage(new File([file], "late_a.csv")) }).pipe(marcus)
      const other = yield* upload({ client, table: yield* stage(new File([file], "late_b.csv")) }).pipe(marcus)
      yield* client.imports
        .commit({ params: { id: other.id }, payload: ConfirmRequest.make(pressed(other)) })
        .pipe(marcus)
      yield* itemsWritten({ importId: other.id, memberId: "mem_marcus" })
      const refused = yield* client.imports
        .commit({ params: { id: preview.id }, payload: ConfirmRequest.make(pressed(preview)) })
        .pipe(marcus, Effect.flip)
      assertTrue(DraftMoved.is(refused), "expected the confirm refused as DraftMoved")
      expect(refused.reason).toBe(
        "Another import stored LTE-0001 (Late bolt) since this review, so nothing was imported. Look at it again before you confirm."
      )
    })
  )
})
