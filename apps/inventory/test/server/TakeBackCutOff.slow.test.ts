/**
 * A take-back cut off between the catalog's model and D1: the model took the import back and walked its items, and
 * D1's one atomic batch never ran. The next read of the import, or a reopen, finishes D1's take-back with the same
 * write a second press runs, says so in Activity and on the Result step, and keeps and names an item whose D1 row
 * changed in between (the Items page refuses an edit of an item the model's walk removed). The cut-off is the model's
 * own command sent with no D1 write after it, as a request that dies between the two writes leaves it (decision "a
 * cut-off take-back is finished and said").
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
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { ItemNotFound } from "@inventory/catalog-contract/Catalog.contract"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { pressOf } from "@inventory/catalog-contract/Import/Press.payload"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import { ItemStore } from "@inventory/catalog-domain/Item/ItemStore.port"
import { EditOutcome } from "@inventory/catalog-domain/Item/values/EditOutcome.value"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import messy from "../../public/samples/items_messy.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { TypedApp, as, logMark, loggedSince } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { marcus as marcusMember } from "./support/members.ts"
import { itemsTakenBack, itemsWritten } from "./support/model.ts"
import { pressed } from "./support/press.ts"
import { pageIdOf, storedItems } from "./support/stored.ts"
import { upload } from "./support/upload.ts"

/** What D1 holds of the one import a test made, counted from its tables. */
class Stored extends S.Opaque<Stored, { readonly brand: unique symbol }>()(
  S.Struct({
    items: S.Int.pipe(S.annotateKey({ description: "Rows of item" })),
    itemRows: S.Int.pipe(S.annotateKey({ description: "Rows of the model's itemRow" })),
    batchesTakenBack: S.Int.pipe(S.annotateKey({ description: "Rows of importBatch marked with a take-back" })),
    takeBackLines: S.Int.pipe(S.annotateKey({ description: "Activity lines of a take-back, finished late or not" })),
    finishedLines: S.Int.pipe(S.annotateKey({ description: "Activity lines of a take-back finished late" })),
    outcomesTakenBack: S.Int.pipe(S.annotateKey({ description: "Rows of importOutcome taken back" })),
    draft: S.String.pipe(S.annotateKey({ description: "The import draft's status" }))
  }).annotate({ description: "What D1 holds of a test's one import, counted from its tables" })
) {}
declare namespace Stored {
  export interface Encoded {
    readonly items: number
    readonly itemRows: number
    readonly batchesTakenBack: number
    readonly takeBackLines: number
    readonly finishedLines: number
    readonly outcomesTakenBack: number
    readonly draft: string
  }
}

/** The import's stored records, read in one statement. */
const stored = Effect.fn("test.takeBackCutOff.stored")(function* (): Effect.fn.Return<
  ReadonlyArray<Stored>,
  SqlError.SqlError | S.SchemaError,
  SqlClient.SqlClient
> {
  const sql = yield* SqlClient.SqlClient
  return yield* SqlSchema.findAll({
    Request: S.Void,
    Result: Stored,
    execute: () => sql`SELECT
        (SELECT count(*) FROM item) AS items,
        (SELECT count(*) FROM itemRow) AS itemRows,
        (SELECT count(*) FROM importBatch WHERE takeBackId IS NOT NULL) AS batchesTakenBack,
        (SELECT count(*) FROM activity WHERE action IN ('TookBack', 'FinishedTakeBack')) AS takeBackLines,
        (SELECT count(*) FROM activity WHERE action = 'FinishedTakeBack') AS finishedLines,
        (SELECT count(*) FROM importOutcome WHERE outcome = 'TakenBack') AS outcomesTakenBack,
        (SELECT group_concat(status) FROM importDraft) AS draft`
  })(undefined)
})

/**
 * The take-back recorded in the catalog's model only, as Marcus, and its walk waited for: what a take-back whose
 * request died after the model's write and before D1's leaves behind.
 */
const cutOff = Effect.fn("test.takeBackCutOff.cutOff")(function* (
  view: ImportView
): Effect.fn.Return<void, never, Models | Scope.Scope> {
  const models = yield* Models
  const server = yield* models.catalogServer
  yield* server
    .TakeBackImport(
      TakeBackImport.Command.make({ importId: view.id, seen: pressOf(view.press).seen, kept: 0, keptReplaced: 0 }),
      { commandId: "cut-off-take-back", headers: { [actingAsHeader]: "mem_marcus" } }
    )
    .pipe(Effect.orDie)
  yield* itemsTakenBack({ importId: view.id, memberId: "mem_marcus" })
}, Effect.scoped)

/** The messy sample imported and confirmed by Marcus, then its take-back cut off between the model and D1. */
const importedAndCutOff = Effect.fn("test.takeBackCutOff.importedAndCutOff")(function* (): Effect.fn.Return<
  { readonly client: TestClient; readonly marcus: ReturnType<typeof as>; readonly confirmed: ImportView },
  | Effect.Error<ReturnType<typeof stage>>
  | Effect.Error<ReturnType<typeof upload>>
  | Effect.Error<ReturnType<TestClient["imports"]["commit"]>>
  | Effect.Error<ReturnType<typeof stored>>,
  // literal-case: HttpApi group names.
  TestApiNeeds<"activity" | "imports" | "items"> | Models | SqlClient.SqlClient
> {
  const client = yield* HttpApiTest.groups(Api, ["imports", "items", "activity"])
  const marcus = as("mem_marcus")
  const table = yield* stage(new File([messy], "items_messy.csv"))
  const staged = yield* upload({ client, table }).pipe(marcus)
  const confirmed = yield* client.imports
    .commit({
      params: { id: staged.id },
      payload: ConfirmRequest.make({ ...pressed(staged), revision: staged.revision, madeOn: {}, set: {}, clear: [] })
    })
    .pipe(marcus)
  yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })
  yield* cutOff(confirmed)
  // The split: the model's rows are gone, D1 still holds every item and the import imported.
  const split = yield* stored()
  expect(split).toEqual([
    Stored.make({
      items: 155,
      itemRows: 0,
      batchesTakenBack: 0,
      takeBackLines: 0,
      finishedLines: 0,
      outcomesTakenBack: 0,
      draft: "Imported"
    })
  ])
  return { client, marcus, confirmed }
})

layer(TypedApp)("a take-back cut off between the model and D1, then the import read", (it) => {
  it.effect(
    "the read finishes D1's take-back with one atomic write, and says it in Activity and on the Result step",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof importedAndCutOff>>
      | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
      | Effect.Error<ReturnType<TestClient["activity"]["recent"]>>
      | Cause.NoSuchElementError
      | StorageUnavailable,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports" | "items"> | Models | SqlClient.SqlClient | ImportStore
    > {
      const { client, marcus, confirmed } = yield* importedAndCutOff()
      const params = { id: confirmed.id }
      const view = yield* client.imports.get({ query: { row: [] }, params }).pipe(marcus)
      const afterRead = yield* stored()
      expect(afterRead).toEqual([
        Stored.make({
          items: 0,
          itemRows: 0,
          batchesTakenBack: 1,
          takeBackLines: 1,
          finishedLines: 1,
          outcomesTakenBack: 155,
          draft: "TakenBack"
        })
      ])
      expect(view.status).toBe("TakenBack")
      const last = yield* Effect.fromOption(A.last(view.history))
      assertTrue(ImportEvent.guards.TakenBack(last))
      expect(last).toMatchObject({
        removed: 155,
        kept: 0,
        by: "Marcus Oyelaran",
        finishedLate: true
      })
      const trail = yield* client.activity.recent().pipe(marcus)
      expect(
        A.map(
          A.filter(trail, (line) => line.action === "FinishedACutOffTakeBack"),
          (line) => line.detail
        )
      ).toEqual(["items_messy.csv: removed 155 items"])
      const listed = yield* storedItems("org_prairie")
      expect(listed.length).toBe(0)

      // A second read finds nothing in force: it writes nothing and says nothing again.
      yield* client.imports.get({ query: { row: [] }, params }).pipe(marcus)
      const afterSecondRead = yield* stored()
      expect(afterSecondRead).toEqual([
        Stored.make({
          items: 0,
          itemRows: 0,
          batchesTakenBack: 1,
          takeBackLines: 1,
          finishedLines: 1,
          outcomesTakenBack: 155,
          draft: "TakenBack"
        })
      ])
    })
  )
})

layer(TypedApp)("a take-back cut off between the model and D1, then an item edited, then the import read", (it) => {
  it.effect(
    "the read keeps the edited item, names it, and logs it by SKU",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof importedAndCutOff>>
      | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
      | Effect.Error<ReturnType<TestClient["items"]["edit"]>>
      | Cause.NoSuchElementError
      | StoredItem
      | StorageUnavailable,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports" | "items"> | Models | SqlClient.SqlClient | ImportStore | ItemStore
    > {
      const { client, marcus, confirmed } = yield* importedAndCutOff()
      const written = yield* storedItems("org_prairie")
      const first = yield* Effect.fromOption(A.head(written))
      const payload = ItemEdit.make(
        Struct.assign(first, { shelfCode: O.some(first.shelfCode), name: `${first.name}, edited` })
      )
      // On the Items page the item is gone: the model's walk removed its row, so its edit is refused and D1 keeps
      // the item as the import wrote it.
      const refused = yield* client.items
        .edit({ params: { id: pageIdOf({ organizationId: "org_prairie", sku: first.sku }) }, payload })
        .pipe(marcus, Effect.flip)
      assertTrue(ItemNotFound.is(refused), "expected the edit on the Items page refused as ItemNotFound")
      // A change to D1's row the model never saw, as an edit made before edits were the model's left one: D1's own
      // edit, the one the endpoint makes where the server runs no model.
      const items = yield* ItemStore
      const changed = yield* items.edit(first.id, marcusMember, payload)
      assertTrue(EditOutcome.guards.Edited(changed), "expected D1 to take the edit")
      const mark = yield* logMark
      const view = yield* client.imports.get({ query: { row: [] }, params: { id: confirmed.id } }).pipe(marcus)
      const logged = yield* loggedSince(mark)
      const afterEdit = yield* stored()
      expect(afterEdit).toEqual([
        Stored.make({
          items: 1,
          itemRows: 0,
          batchesTakenBack: 1,
          takeBackLines: 1,
          finishedLines: 1,
          outcomesTakenBack: 154,
          draft: "TakenBack"
        })
      ])
      // Named where the Result step lists the items a take-back kept.
      expect([view.takeBack.keptCount, A.map(view.takeBack.kept, (item) => item.sku)]).toEqual([1, [first.sku]])
      const left = yield* storedItems("org_prairie")
      expect(A.map(left, (item) => item.sku)).toEqual([first.sku])
      expect(logged).toContain("import.take_back.kept")
      expect(logged).toContain(confirmed.id)
      expect(Str.includes("the catalog's model may hold no row")(logged)).toBe(true)
    })
  )
})

layer(TypedApp)("a take-back cut off between the model and D1, then a reopen", (it) => {
  it.effect(
    "the reopen finishes D1's take-back first, so it never reopens an import whose items are still stored",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof importedAndCutOff>>
      | Effect.Error<ReturnType<TestClient["imports"]["reopen"]>>
      | StorageUnavailable,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports" | "items"> | Models | SqlClient.SqlClient | ImportStore
    > {
      const { client, marcus, confirmed } = yield* importedAndCutOff()
      const reopened = yield* client.imports.reopen({ params: { id: confirmed.id } }).pipe(marcus)
      expect(reopened.status).toBe("Open")
      const afterReopen = yield* stored()
      expect(afterReopen).toEqual([
        Stored.make({
          items: 0,
          itemRows: 0,
          batchesTakenBack: 1,
          takeBackLines: 1,
          finishedLines: 1,
          outcomesTakenBack: 155,
          draft: "Open"
        })
      ])
      const remaining = yield* storedItems("org_prairie")
      expect(remaining.length).toBe(0)
    })
  )
})
