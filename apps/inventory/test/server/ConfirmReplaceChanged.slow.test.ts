/**
 * An item a Confirm would replace, edited on the Items page between the preview and the press: the confirm is refused,
 * nothing is written, the edit stands, and the refusal names the item
 * (decisions/2026-12-01-confirm-asks-again-when-an-item-it-would-replace-changed-since-the-preview.md). On the real
 * handlers, the catalog's model and SQL, a fresh D1.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HttpApiTest from "effect/http-api/HttpApiTest"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { DraftMoved } from "@inventory/catalog-contract/Import/Import.rejection"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { TypedApp, as } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { pressed } from "./support/press.ts"
import { upload } from "./support/upload.ts"

layer(TypedApp)("a Confirm whose replacement target was edited after the preview", (it) => {
  it.effect(
    "is refused, writes nothing, keeps the edit and names the item",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof stage>>
      | Effect.Error<ReturnType<typeof upload>>
      | Effect.Error<ReturnType<TestClient["imports"]["commit"]>>
      | Effect.Error<ReturnType<TestClient["items"]["list"]>>
      | Effect.Error<ReturnType<TestClient["items"]["edit"]>>
      | ImportView
      | Cause.NoSuchElementError,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports" | "items">
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "items"])
      const marcus = as("mem_marcus")
      const first = yield* upload({ client, table: yield* stage(new File([clean], "items_clean.csv")) }).pipe(marcus)
      yield* client.imports
        .commit({
          params: { id: first.id },
          payload: ConfirmRequest.make({ ...pressed(first), revision: first.revision, madeOn: {}, set: {}, clear: [] })
        })
        .pipe(marcus)
      const copy = Str.replace(
        "SHH-9574,Oak Foam Insert,Oak foam insert for general use.,packaging,EA,12.33,",
        "SHH-9574,Oak Foam Insert XL,Oak foam insert for general use.,packaging,EA,14.10,"
      )(clean)
      expect(copy).not.toBe(clean)
      // The preview: the second file, read with its Replace not yet sent.
      const preview = yield* upload({ client, table: yield* stage(new File([copy], "items_changed.csv")) }).pipe(marcus)
      const storedBefore = yield* client.items.list().pipe(marcus)
      const insert = yield* Effect.fromOption(A.findFirst(storedBefore, (item) => item.sku === "SHH-9574"))
      // Another tab edits that item on the Items page.
      yield* client.items
        .edit({
          params: { id: insert.id },
          payload: ItemEdit.make({ ...insert, aisleLabel: O.none(), name: "Oak Foam Insert, edited" })
        })
        .pipe(marcus)
      // Confirm, pressed on the preview read before the edit.
      const refused = yield* client.imports
        .commit({
          params: { id: preview.id },
          payload: ConfirmRequest.make({
            ...pressed(preview),
            revision: preview.revision,
            madeOn: { "row-2": preview.revision },
            set: { "row-2": decisionFromFlags({ stored: "Replace" }) },
            clear: []
          })
        })
        .pipe(marcus, Effect.flip)
      assertTrue(S.is(DraftMoved)(refused), "expected the confirm refused as DraftMoved")
      // The other 24 rows are already there, so the digest covered their items too: the item is named for a look.
      expect(refused.reason).toBe(
        "An item this import would replace, or one it compares with, changed since this review, so nothing was changed. Look again at SHH-9574 (Oak Foam Insert, edited) before you confirm."
      )
      const after = yield* client.items.list().pipe(marcus)
      const kept = yield* Effect.fromOption(A.findFirst(after, (item) => item.sku === "SHH-9574"))
      expect([kept.name, after.length]).toEqual(["Oak Foam Insert, edited", storedBefore.length])
    })
  )
})
