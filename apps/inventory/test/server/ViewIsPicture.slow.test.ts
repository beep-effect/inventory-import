/**
 * An import's view against the picture its Confirm is judged by, on D1: over a file, the column chosen for the SKU and
 * the person's decisions, the counts, the choices and the decisions the view shows are those of the picture, and the
 * file is reviewed once for it. The two cases that would harm a person if the two came apart are each alone: a typed
 * SKU that is stored under no cell of the file is never counted as ready, and another organization's item takes no
 * SKU. The one thing not to break: the picture is read here from the stored rows, never from the view's own answer.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpApiTest from "effect/http-api/HttpApiTest"

import { vi } from "vitest"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { DraftMoved } from "@inventory/catalog-contract/Import/Import.rejection"
import { PressPicture } from "@inventory/catalog-contract/Import/Press.payload"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { confirmPicture, digestOf } from "@inventory/catalog-domain/Confirm/ConfirmDigest.rules"
import { reviewDraft } from "@inventory/catalog-domain/Draft/DraftReview.rules"
import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { ColumnAt, ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"
import * as ReviewRules from "@inventory/catalog-domain/Review/Review.rules"
import { carryDecisions, itemsOfRow, ruleFixes } from "@inventory/catalog-domain/Review/Review.rules"
import { DraftStoreD1 } from "@inventory/catalog-host/DraftStoreD1"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { Api } from "../../src/api/v1/Api.contract.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { TestDatabase, TypedApp, as } from "./support/app.ts"
import { stage } from "./support/files.ts"
import type { ConfirmFailure } from "./support/importedItems.ts"
import { imported } from "./support/importedItems.ts"
import * as Members from "./support/members.ts"
import { resultWritten } from "./support/model.ts"
import { pressed } from "./support/press.ts"
import { savedBy } from "./support/saved.ts"
import { itemsAs } from "./support/stored.ts"
import { upload } from "./support/upload.ts"

/** The app on D1, with the rows a confirm is planned from read beside it on the same database. */
const App = Layer.merge(
  TypedApp,
  DraftStoreD1.pipe(Layer.provide(SecureRandom.layerWebCrypto), Layer.provide(TestDatabase))
)

type Failure = ConfirmFailure | Cause.NoSuchElementError | S.SchemaError | StorageUnavailable
type Needs = TestApiNeeds<"imports"> | Models | DraftStore | Scope.Scope

/** Stored before the file is read: two its first column names, one only its second, and one no cell names. */
const stock = {
  "AAA-0001": "Oak Crate",
  "AAA-0002": "Steel Bolt",
  "AAA-0003": "Poly Label",
  "AAA-0004": "Brass Stool"
}
const headings = "sku,Alt code,name,category,uom,unit_cost,quantity_on_hand"
const lines = [
  "AAA-0001,AAA-0003,Oak Crate XL,packaging,EA,1.25,5",
  " aaa-0002 ,BBB-0001,Steel Bolt,packaging,ea,1.25,5",
  "BBB-0002,BBB-0003,Hex Nut,packaging,EA,3,8",
  "BBB-0004,BBB-0005,Washer,packaging,EA,about 4,8",
  "BBB-0006,BBB-0007,Rivet,packaging,EA,2,1"
]

/** A new import of the lines, as Marcus uploads it. */
const uploaded = Effect.fn("test.uploaded")(function* (client: TestClient): Effect.fn.Return<ImportView, Failure> {
  const table = yield* stage(new File([A.join("\n")([headings, ...lines])], "bolts.csv"))
  return yield* upload({ client, table }).pipe(as("mem_marcus"))
})

const viewed = (input: { readonly client: TestClient; readonly id: ImportId }) =>
  input.client.imports.get({ query: { row: [] }, params: { id: input.id } }).pipe(as("mem_marcus"))

/** The second column chosen for the SKU by a person, and the rows written of it. */
const skuFromSecond = Effect.fn("test.skuFromSecond")(function* (
  id: ImportId
): Effect.fn.Return<void, S.SchemaError | StorageUnavailable, Models | DraftStore | Scope.Scope> {
  const { table } = yield* (yield* DraftStore).compared({ importId: id })
  const file = yield* Effect.fromOption(table).pipe(Effect.orDie)
  const columns = yield* ColumnsText.encodeEffect(
    Struct.assign(fieldColumnsOf(matchColumns({ table: file, choices: [] })), { sku: ColumnAt.make({ index: 1 }) })
  )
  const member = yield* (yield* Models).catalogMember
  const headers = R.singleton(actingAsHeader, "mem_marcus")
  const sent = yield* member
    .MatchColumn({ importId: id, columns, saw: 0, opening: 0, step: O.none() }, { headers })
    .pipe(Effect.orDie)
  yield* member.ImportReview({ importId: id }, { headers, atLeast: sent.commits }).pipe(Effect.orDie)
})

/** What a confirm of the import is planned from now, said as the view says it. */
const pictured = Effect.fn("test.pictured")(function* (
  importId: ImportId
): Effect.fn.Return<Pick<ImportView, "choices" | "decisions" | "progress" | "press">, Failure, DraftStore> {
  const drafts = yield* DraftStore
  const written = yield* drafts.read(importId)
  const facts = yield* drafts.facts(importId)
  const compared = yield* drafts.compared({ importId })
  const table = yield* Effect.fromOption(compared.table)
  const start = yield* Effect.fromOption(written.start)
  const { choices, current } = reviewDraft({ written, facts, compared })
  const { counts, fixed } = current
  const shown = yield* digestOf(
    confirmPicture({ rows: current.rows, storedItems: A.map(compared.versioned, (item) => item.stored) })
  )
  return {
    choices,
    decisions: carryDecisions({
      table,
      choices,
      decisions: R.fromIterableWith(written.decisions, (row) => [row.row, row.decision] as const),
      mode: ruleFixes,
      itemsOf: itemsOfRow
    }),
    progress: {
      needsAtStart: start.needsAtStart,
      ...Struct.pick(counts, ["needs", "decision", "cannot", "ready", "rows"]),
      fixedRows: fixed.rows,
      fixedCells: fixed.cells
    },
    press: O.some(PressPicture.make({ seen: written.place.change, shown }))
  }
})

/** The view as Marcus reads it, once it is found to be what a confirm is planned from. */
const viewAsPictured = Effect.fn("test.viewAsPictured")(function* (input: {
  readonly client: TestClient
  readonly id: ImportId
}): Effect.fn.Return<ImportView, Failure, TestApiNeeds<"imports"> | DraftStore> {
  const view = yield* viewed(input)
  const picture = yield* pictured(input.id)
  const { choices, decisions, press, progress } = view
  expect({ choices, decisions, press, progress }).toEqual(picture)
  return view
})

/** A person's decisions: a replacement, a row left out, a new code, a stored code of no cell and one of another column. */
const decided = {
  "row-2": RowDecision.fromFlags({ stored: "Replace" }),
  "row-3": RowDecision.fromFlags({ out: true }),
  "row-4": RowDecision.fromFlags({ edits: { sku: "AAA-0004" } }),
  "row-5": RowDecision.fromFlags({ edits: { unitCost: "4", sku: "aaa-0003" } }),
  "row-6": RowDecision.fromFlags({ edits: { sku: "CCC-0001" } })
}

layer(App)("an import's view and the picture of its confirm", (it) => {
  it.effect(
    "are the same counts, choices, decisions and press, as uploaded, decided on and with another SKU column",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      yield* imported({ client, who: Members.marcus, items: stock, replace: [] })

      const plain = yield* uploaded(client)
      yield* viewAsPictured({ client, id: plain.id })

      const acted = yield* uploaded(client)
      yield* savedBy({ who: Members.marcus, id: acted.id, set: decided })
      const after = yield* viewAsPictured({ client, id: acted.id })
      // The replacement and the new code. Both stored codes a person typed are refused, whatever column names them.
      expect(Struct.pick(after.progress, ["ready", "cannot", "rows"])).toEqual({ ready: 2, cannot: 2, rows: 5 })
      expect(after.decisions["row-6"]?.edits).toEqual({ sku: "CCC-0001" })

      yield* skuFromSecond(acted.id)
      const moved = yield* viewAsPictured({ client, id: acted.id })
      expect(A.map(moved.choices, ({ field, column }) => [field, column])).toEqual([["sku", O.some(1)]])

      const matched = yield* uploaded(client)
      yield* skuFromSecond(matched.id)
      yield* viewAsPictured({ client, id: matched.id })
    })
  )

  it.effect(
    "refuse a typed SKU that is stored and stands in no cell, and the confirm leaves that item as it is",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      yield* imported({ client, who: Members.marcus, items: { "KEP-0001": "Kept" }, replace: [] })
      const staged = yield* uploaded(client)
      const before = yield* viewed({ client, id: staged.id })
      yield* savedBy({
        who: Members.marcus,
        id: staged.id,
        set: { "row-4": RowDecision.fromFlags({ edits: { sku: "kep-0001" } }) }
      })
      const view = yield* viewAsPictured({ client, id: staged.id })
      expect([view.progress.ready, view.progress.cannot]).toEqual([
        before.progress.ready - 1,
        before.progress.cannot + 1
      ])
      yield* client.imports
        .commit({ params: { id: staged.id }, payload: ConfirmRequest.make(pressed(view)) })
        .pipe(as("mem_marcus"))
      yield* resultWritten({ importId: staged.id, memberId: "mem_marcus" })
      const stored = yield* itemsAs("mem_marcus")
      const kept = A.filter(stored, ({ sku }) => sku === "KEP-0001")
      expect(A.map(kept, ({ name }) => name)).toEqual(["Kept"])
    })
  )

  it.effect(
    "name the item another import stored since the press, beside a typed SKU that was stored all along",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure | ImportView, Needs> {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      yield* imported({ client, who: Members.marcus, items: { "KEP-0002": "Kept too" }, replace: [] })
      const file =
        "sku,name,category,uom,unit_cost,quantity_on_hand\nLTE-0002,Late,packaging,EA,1,8\nNEW-0002,New,packaging,EA,1,8"
      const { id } = yield* upload({ client, table: yield* stage(new File([file], "late.csv")) }).pipe(as("mem_marcus"))
      yield* savedBy({
        who: Members.marcus,
        id,
        set: { "row-3": RowDecision.fromFlags({ edits: { sku: "KEP-0002" } }) }
      })
      const view = yield* viewed({ client, id })
      yield* imported({ client, who: Members.marcus, items: { "LTE-0002": "Later" }, replace: [] })
      const refused = yield* client.imports
        .commit({ params: { id }, payload: ConfirmRequest.make(pressed(view)) })
        .pipe(as("mem_marcus"), Effect.flip)
      assertTrue(DraftMoved.is(refused), "expected the confirm refused as DraftMoved")
      expect(refused.reason).toBe(
        "Another import stored LTE-0002 (Later) since this review, so nothing was imported. Look at it again before you confirm."
      )
    })
  )

  it.effect(
    "take a typed SKU as free when only another organization has an item under it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      yield* imported({ client, who: Members.tom, items: { "TOM-0001": "Theirs" }, replace: [] })
      const staged = yield* uploaded(client)
      const before = yield* viewed({ client, id: staged.id })
      yield* savedBy({
        who: Members.marcus,
        id: staged.id,
        set: { "row-4": RowDecision.fromFlags({ edits: { sku: "TOM-0001" } }) }
      })
      const view = yield* viewed({ client, id: staged.id })
      expect(view.progress.ready).toBe(before.progress.ready)
      const { storedItems, takenKeys } = yield* (yield* DraftStore).compared({ importId: staged.id })
      expect(A.contains([...A.map(storedItems, ({ sku }) => sku), ...takenKeys], "TOM-0001")).toBe(false)
    })
  )

  it.effect(
    "review the file once for the view, and twice for a confirm: what it counts and what it plans",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const staged = yield* uploaded(client)
      // The review every part of the server runs, as it is, with its runs counted.
      const runs = yield* Effect.acquireRelease(
        Effect.sync(() => vi.spyOn(ReviewRules, "review")),
        (spy) => Effect.sync(() => spy.mockRestore())
      )
      const view = yield* viewed({ client, id: staged.id })
      expect(runs).toHaveBeenCalledTimes(1)
      runs.mockClear()
      yield* client.imports
        .commit({ params: { id: staged.id }, payload: ConfirmRequest.make(pressed(view)) })
        .pipe(as("mem_marcus"))
      // The view the confirm answers with is read after it, once more.
      expect(runs).toHaveBeenCalledTimes(3)
    })
  )
})
