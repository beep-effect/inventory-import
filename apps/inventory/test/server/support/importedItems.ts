/**
 * An import of a small file of items as a test makes it: uploaded, the rows named set to replace what is stored,
 * confirmed, and awaited in the catalog's model. The one thing not to break: `confirmed` answers only once the model has
 * written the confirm's items and its counts, so a read after it is of the finished confirm.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { Member } from "@inventory/kernel/Member"

import type { Models } from "../../../src/server/Models.service.ts"
import type { TestApiNeeds, TestClient } from "./app.ts"
import { as } from "./app.ts"
import { stage } from "./files.ts"
import * as Members from "./members.ts"
import { resultWritten } from "./model.ts"
import { pressed } from "./press.ts"
import { savedIn } from "./saved.ts"
import { editAsMarcus, itemsAs } from "./stored.ts"
import { upload } from "./upload.ts"

const header =
  "sku,name,description,category,uom,unit_cost,quantity_on_hand,reorder_point,is_active,lot_tracked,tags," +
  "first_received_on,discontinued_on,dimensions,vendors"

/** A file of items, each a SKU with its name, alike in everything else. */
const fileOf = (named: R.ReadonlyRecord<string, string>): string =>
  A.join("\n")([
    header,
    ...R.collect(named, (sku, name) => `${sku},${name},,packaging,EA,1.25,5,,true,false,,2020-02-14,,,`)
  ])

/** The choice to replace what is stored, for each row named. */
const replacing = (rows: ReadonlyArray<string>) =>
  R.fromEntries(A.map(rows, (row) => [row, RowDecision.fromFlags({ stored: "Replace" })] as const))

/** What an upload, a saved choice or a confirm of the file fails with. */
export type ConfirmFailure =
  | Effect.Error<ReturnType<typeof upload>>
  | Effect.Error<ReturnType<TestClient["imports"]["commit"]>>
  | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
  | S.SchemaError

/** Saves the rows to replace in the draft's opening, confirms it, and waits until the model has written its items. */
export const confirmed = Effect.fn("test.confirmed")(function* (input: {
  readonly client: TestClient
  readonly who: Member
  readonly id: ImportId
  readonly replace: ReadonlyArray<string>
  readonly opening: number
}): Effect.fn.Return<void, ConfirmFailure, TestApiNeeds<"imports"> | Models | Scope.Scope> {
  const { client, id, opening, who } = input
  const params = { id }
  if (A.isReadonlyArrayNonEmpty(input.replace)) {
    yield* savedIn({ who, id, set: replacing(input.replace), opening, saw: 0 })
  }
  const shown = yield* client.imports.get({ query: { row: [] }, params }).pipe(as(who.id))
  yield* client.imports.commit({ params, payload: ConfirmRequest.make(pressed(shown)) }).pipe(as(who.id))
  yield* resultWritten({ importId: id, memberId: who.id })
})

/** Uploads a file and confirms it, the rows named replacing what is stored. */
export const imported = Effect.fn("test.imported")(function* (input: {
  readonly client: TestClient
  readonly who: Member
  readonly items: R.ReadonlyRecord<string, string>
  readonly replace: ReadonlyArray<string>
}): Effect.fn.Return<ImportView, ConfirmFailure, TestApiNeeds<"imports"> | Models | Scope.Scope> {
  const { client, who } = input
  const table = yield* stage(new File([fileOf(input.items)], "items.csv"))
  const staged = yield* upload({ client, table }).pipe(as(who.id))
  yield* confirmed({ client, who, id: staged.id, replace: input.replace, opening: 0 })
  return staged
})

/** Renames a stored item as Marcus, on the Items page. */
export const renamed = Effect.fn("test.renamed")(function* (input: {
  readonly sku: string
  readonly name: string
}): Effect.fn.Return<void, Cause.NoSuchElementError, Models | Scope.Scope> {
  const stored = yield* itemsAs(Members.marcus.id)
  const item = yield* Effect.fromOption(A.findFirst(stored, ({ sku }) => sku === input.sku))
  yield* editAsMarcus(ItemEdit.make(Struct.assign(item, { name: input.name })))
})
