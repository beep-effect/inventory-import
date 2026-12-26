/**
 * An import of inventory items through the real handlers and SQL, on a fresh D1 database: staged, decided, confirmed,
 * counted back from what is stored, loaded a second time, a stored item replaced only when the person says so, and
 * taken back. The claims are the screens': the result's numbers add up to the rows of the file and are read from the
 * stored rows, a second load creates nothing twice, and the server reviews with the same rules as the screen.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as HttpEffect from "effect/http/HttpEffect"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import type { RequestRejected } from "@beep/locale/RequestValidation"
import { UnknownValue } from "@beep/schema/Wire"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type { AlreadyImported, DraftBusy, UploadNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { DraftMoved, ImportKept, ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { OutcomeReason, RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ItemFilter } from "@inventory/catalog-contract/Item/values/ItemFilter.value"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import { ItemSort } from "@inventory/catalog-contract/Item/values/ItemSort.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { facetsOf, pageOf } from "@inventory/catalog-domain/Item/ItemPage.rules"
import { PurchasingSample } from "@inventory/catalog-host/PurchasingSample"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import foodSuppliers from "../../public/samples/food_suppliers.csv?raw"
import clean from "../../public/samples/items_clean.csv?raw"
import messy from "../../public/samples/items_messy.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import { Models } from "../../src/server/Models.service.ts"
import { purchasingRoutes } from "../../src/server/Purchasing.route.ts"
import { cost, digits } from "../support/cost.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { TestFetch, TypedApp, as, send, testOrigin } from "./support/app.ts"
import { confirmTwice } from "./support/confirmAgain.ts"
import { stage } from "./support/files.ts"
import * as Members from "./support/members.ts"
import { itemsTakenBack, recorded, resultWritten } from "./support/model.ts"
import { pressed, removeOf, takeBackOf } from "./support/press.ts"
import { resultShown } from "./support/resultShown.ts"
import { savedBy } from "./support/saved.ts"
import { editAsMarcus, itemsAs, storedItems } from "./support/stored.ts"
import { upload } from "./support/upload.ts"
import { BrowserPage, previews, requests } from "./supported/page.ts"

const pageValues = (data: ItemPage["data"]) =>
  A.map(data, (item) => [item.sku, digits(item.unitCost), item.description, item.aisleLabel])

layer(Layer.merge(TypedApp, NodeServices.layer))("an import of items", (it) => {
  it.effect(
    "is confirmed, counted from what is stored, loaded again without creating anything twice, and taken back",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Cause.NoSuchElementError
      | S.SchemaError
      | FileProblem
      | Forbidden
      | NotSignedIn
      | StorageUnavailable
      | UploadNotFound
      | ImportNotFound
      | AlreadyImported
      | DraftBusy
      | DraftMoved
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError
      | SqlError.SqlError,
      // literal-case: HttpApi group names.
      | TestApiNeeds<"activity" | "imports">
      | Models
      | ImportStore
      | ChildProcessSpawner.ChildProcessSpawner
      | Path.Path
      | SqlClient.SqlClient
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([messy], "items_messy.csv"))

      const staged = yield* upload({ client, table }).pipe(marcus)
      expect([staged.status, staged.progress]).toEqual([
        "Open",
        {
          needsAtStart: 45,
          needs: 45,
          decision: 24,
          cannot: 21,
          ready: 155,
          fixedRows: 17,
          fixedCells: 20,
          rows: 200
        }
      ])
      expect(staged.unusedColumns).toEqual([{ index: 15, letter: "P", label: "Internal Notes", filled: 20 }])

      // The person accepts the decimal comma on row 55 and undoes the rule's "bx" on row 18, each saved as the screen
      // saves it, an act before the press: a confirm carrying decisions of its own is refused.
      yield* savedBy({
        who: Members.marcus,
        id: staged.id,
        set: {
          "row-55": RowDecision.fromFlags({ accepted: ["unitCost"] }),
          "row-18": RowDecision.fromFlags({ reverted: ["uom"] })
        }
      })
      const decided = yield* client.imports.get({ query: { row: [] }, params: { id: staged.id } }).pipe(marcus)
      yield* client.imports
        .commit({
          params: { id: staged.id },
          payload: ConfirmRequest.make(pressed(decided))
        })
        .pipe(marcus)
      const { view: confirmed, result } = yield* resultShown({ client, importId: staged.id, memberId: "mem_marcus" })
      expect([result.created, result.updated, result.already, result.notImported]).toEqual([155, 0, 0, 45])
      expect(result.fixed).toEqual({ rows: 16, cells: 19 })
      const outcomeOf = (n: number) => A.findFirst(result.rows, (row) => row.rowNumber === n)
      expect(
        O.map(outcomeOf(18), (row) => (RowOutcome.guards.NotImported(row) ? [row.decidedBy, row.reason] : row))
      ).toEqual(
        O.some([
          { kind: "Nobody" },
          OutcomeReason.cases.RowReasons.make({
            reasons: [RowReason.cases.InvalidUnit.make({ cell: "bx", units: ["EA", "BX", "KG", "M", "L"] })],
            unsettled: O.some("Decision")
          })
        ])
      )

      // The ontology export names the stored items by their own ids.
      const legacy = yield* storedItems("org_prairie")
      // Gate 11 consumes the read before another import or edit, without loading ontology code in the app.
      const confirmations = A.filter(confirmed.history, ImportEvent.guards.Confirmed)
      expect(confirmations).toHaveLength(1)
      const { batchId, at } = yield* Effect.fromOption(A.head(confirmations))
      const expected = A.sort(
        A.map(legacy, (item) => "org_prairie/" + item.id),
        Order.String
      )
      const encodedItems = yield* StoredItem.Collection.encodeEffect(legacy)
      const input = yield* UnknownValue.FromJson.encodeEffect({
        organizationId: "org_prairie",
        importId: staged.id,
        batchId,
        at: DateTime.formatIso(at),
        items: encodedItems
      })
      const receipt = yield* Effect.gen(function* () {
        const path = yield* Path.Path
        const cwd = yield* path.fromFileUrl(new URL("../../../../", import.meta.url))
        const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
        const child = yield* spawner.spawn(
          ChildProcess.make("bun", ["packages/ontology/src/catalog.main.ts"], {
            cwd,
            stdin: Stream.make(input).pipe(Stream.encodeText)
          })
        )
        const [code, out, err] = yield* Effect.all(
          [
            child.exitCode,
            child.stdout.pipe(Stream.decodeText(), Stream.mkString),
            child.stderr.pipe(Stream.decodeText(), Stream.mkString)
          ],
          { concurrency: "unbounded" }
        )
        expect(code, err).toBe(0)
        return yield* UnknownValue.FromJson.decodeEffect(out)
      }).pipe(Effect.timeout("60 seconds"), Effect.scoped, Effect.orDie)
      expect(receipt).toEqual({ targets: expected, controls: ["name", "unknown"], violations: 0 })
      // The model's cursor walk must return the same SKUs in the same order across all four pages.
      const stored = yield* itemsAs("mem_marcus")
      expect(stored).toHaveLength(155)
      expect(A.map(stored, (item) => item.sku)).toEqual(A.map(legacy, (item) => item.sku))
      const bySku = (sku: string) => Effect.fromOption(A.findFirst(stored, (item) => item.sku === sku))
      const comma = yield* Effect.fromOption(outcomeOf(55))
      const bolt = yield* bySku(comma.sku)
      expect([comma.outcome, digits(bolt.unitCost)]).toEqual(["Created", "35.82"])
      const crate = yield* bySku("XRR-0266")
      expect(crate).toMatchObject({
        name: "Fiberglass Crate",
        lotTracked: false,
        stocking: { kind: "Discontinued", on: DateTime.makeUnsafe("2025-02-26") },
        tags: ["fragile"],
        dimensions: O.some({ length: 97.4, width: 6.9, height: 4.4, unit: "cm" })
      })
      // A cost is compared by its digits: a decimal caches its shortest form once it has been written.
      const vendor = yield* Effect.fromOption(A.get(crate.vendors, 1))
      expect(Struct.assign(vendor, { unitCost: digits(vendor.unitCost) })).toEqual({
        vendorName: "Tidewater Fasteners",
        vendorSku: O.none(),
        unitCost: "3.87",
        leadTimeDays: O.some(43),
        isPreferred: false
      })
      // "Internal Notes" was never stored: no item carries the text.
      expect(A.some(stored, (item) => O.exists(item.description, Str.includes("purchasing")))).toBe(false)

      // The Items table's questions, worked out here over the stored items: a cost filter, a select, a search and the
      // facets. The Items page answers the same query in SQL below.
      const page = pageOf(
        legacy,
        ItemQuery.make({
          page: 1,
          perPage: 10,
          sorting: [ItemSort.make({ id: "unitCost", desc: true })],
          filters: [
            ItemFilter.make({ id: "unitCost", value: "500", variant: "number", operator: "gt" }),
            ItemFilter.make({ id: "category", value: ["finished-goods"], variant: "select", operator: "inArray" })
          ],
          joinOperator: "and",
          search: "oak"
        })
      )
      expect(page.total).toBeGreaterThan(0)
      expect(
        A.every(page.data, (item) => Number(digits(item.unitCost)) > 500 && item.category === "FinishedGoods")
      ).toBe(true)
      yield* Effect.scoped(
        Effect.gen(function* () {
          const member = yield* (yield* Models).catalogMember
          const initial = { data: A.take(legacy, 10), total: 155, pageCount: 16 }
          const empty = { data: [], total: 0, pageCount: 0 }
          for (const [name, request, who, expected] of [
            ["initial", requests.initial, "mem_marcus", initial],
            ["sorted", requests.sorted, "mem_marcus", page],
            ["empty", requests.empty, "mem_marcus", empty],
            ["foreign", requests.initial, "mem_tom", empty]
          ] as const) {
            const input = yield* ItemQuery.decodeUnknownEffect(request.input)
            const result = yield* member
              .ItemsPage(input, {
                headers: R.singleton(actingAsHeader, who),
                ...("atLeast" in request ? { atLeast: request.atLeast } : {})
              })
              .pipe(as(who), Effect.orDie)
            const wire = yield* S.encodeEffect(ItemPage)(result)
            for (const preview of previews) {
              const label = `CatalogMemberApi ItemsPage old caller -> candidate server ${preview.revision} ${name}`
              expect(BrowserPage.accepts(wire), label).toBe(true)
              const read = yield* Effect.fromOption(BrowserPage.decode(wire), () =>
                Invariant.make({ message: label })
              ).pipe(Effect.orDie)
              expect([read.total, read.pageCount], label).toEqual([expected.total, expected.pageCount])
              expect(pageValues(read.data), label).toEqual(pageValues(expected.data))
            }
          }
        })
      )
      const facets = facetsOf(legacy)
      expect([facets.total, A.reduce(facets.uom, 0, (n, row) => n + row.count)]).toEqual([155, 155])

      // The same file again: nothing is created twice. All 155 items it created are already there: row 55 too,
      // imported after its "35,82" was accepted as 35.82. Its SKU reads and is stored, so it is not offered its
      // proposal again. Row 18, whose "bx" was held back the first time, is the one new item: this time the
      // rule's fix stands.
      const again = yield* upload({ client, table }).pipe(marcus)
      expect(again.progress).toMatchObject({ ready: 1, needs: 44 })
      yield* client.imports
        .commit({
          params: { id: again.id },
          payload: ConfirmRequest.make(pressed(again))
        })
        .pipe(marcus)
      const { result: secondResult } = yield* resultShown({ client, importId: again.id, memberId: "mem_marcus" })
      expect([secondResult.created, secondResult.already, secondResult.notImported]).toEqual([1, 155, 44])
      const storedAt326 = yield* itemsAs("mem_marcus")
      expect(storedAt326).toHaveLength(156)

      // A file whose row says something else than a stored item: it waits, and only "replace" changes the item.
      const changed = yield* stage(
        new File([Str.replace("Oak Foam Insert,", "Oak Foam Insert XL,")(clean)], "items_clean.csv")
      )
      const first = yield* upload({ client, table: yield* stage(new File([clean], "items_clean.csv")) }).pipe(marcus)
      yield* client.imports
        .commit({
          params: { id: first.id },
          payload: ConfirmRequest.make(pressed(first))
        })
        .pipe(marcus)
      const third = yield* upload({ client, table: changed }).pipe(marcus)
      expect([third.progress.decision, third.storedItems.length]).toEqual([1, 25])
      // Replace is chosen as the screen sends it, an act before the press, once the first import's items are written.
      yield* resultWritten({ importId: first.id, memberId: "mem_marcus" })
      yield* savedBy({
        who: Members.marcus,
        id: third.id,
        set: { "row-2": RowDecision.fromFlags({ stored: "Replace" }) }
      })
      const chosen = yield* client.imports.get({ query: { row: [] }, params: { id: third.id } }).pipe(marcus)
      yield* client.imports
        .commit({
          params: { id: third.id },
          payload: ConfirmRequest.make(pressed(chosen))
        })
        .pipe(marcus)
      const { result: replacedResult } = yield* resultShown({ client, importId: third.id, memberId: "mem_marcus" })
      expect([replacedResult.updated, replacedResult.already, replacedResult.created]).toEqual([1, 24, 0])
      const after = yield* itemsAs("mem_marcus")
      const insert = yield* Effect.fromOption(A.findFirst(after, (item) => item.sku === "SHH-9574"))
      expect([insert.name, insert.revision, after.length]).toEqual(["Oak Foam Insert XL", 2, 181])

      // An edit by hand, then the take-back of the clean import: 24 removed, the replaced item kept and named.
      const edited = yield* editAsMarcus(
        ItemEdit.make(Struct.assign(crate, { name: "Fiberglass Crate, large", unitCost: cost("4.6") }))
      )
      expect([edited.name, digits(edited.unitCost), edited.revision, edited.tags]).toEqual([
        "Fiberglass Crate, large",
        "4.6",
        2,
        ["fragile"]
      ])
      // The edit's answer is what is stored.
      const rows = yield* storedItems("org_prairie")
      const storedCrate = yield* Effect.fromOption(A.findFirst(rows, (row) => row.sku === crate.sku))
      expect([storedCrate.name, digits(storedCrate.unitCost), storedCrate.revision, storedCrate.tags]).toEqual([
        edited.name,
        "4.6",
        2,
        ["fragile"]
      ])
      const before = yield* client.imports.get({ query: { row: [] }, params: { id: first.id } }).pipe(marcus)
      expect([before.takeBack.removable, before.takeBack.changedCount]).toEqual([24, 1])
      // A confirmed import is never removed: it is refused in words, and every item stays.
      const kept = yield* client.imports
        .remove({ params: { id: first.id }, payload: removeOf(before) })
        .pipe(marcus, Effect.result)
      expect(kept).toEqual(
        Result.fail(
          ImportKept.make({ detail: ReviewFailure.cases.KeptConfirmed.make({ fileName: "items_clean.csv" }) })
        )
      )
      const afterRefusal = yield* itemsAs("mem_marcus")
      expect(afterRefusal).toHaveLength(181)
      const taken = yield* client.imports
        .takeBack({ params: { id: first.id }, payload: takeBackOf(before) })
        .pipe(marcus)
      const takenResult = yield* Effect.fromOption(taken.result)
      expect([taken.status, takenResult.takenBack, takenResult.created]).toEqual(["TakenBack", 24, 1])
      yield* itemsTakenBack({ importId: first.id, memberId: "mem_marcus" })
      const storedAt403 = yield* itemsAs("mem_marcus")
      expect(storedAt403).toHaveLength(157)

      // Three confirms, a replacement, an edit and a take-back, and the former tables hold nothing of them.
      const sql = yield* SqlClient.SqlClient
      const former = yield* sql`SELECT 'item' AS held FROM item UNION ALL SELECT 'batch' FROM importBatch
        UNION ALL SELECT 'outcome' FROM importOutcome UNION ALL SELECT 'change' FROM importChange
        UNION ALL SELECT 'replaced' FROM importReplaced`
      expect(former).toEqual([])
    })
  )
})

// The test service reports only which fields crossed the binding.
const inspectHandoff = HttpEffect.toWebHandler(
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest
    const source = yield* HttpServerRequest.toWeb(request)
    const body = yield* request.text
    return yield* HttpServerResponse.json({
      path: new URL(source.url).pathname,
      hasSession: source.headers.has("cookie"),
      hasExercise: source.headers.has("X-Purchasing-Session"),
      hasPrincipal: source.headers.has("X-Purchasing-Principal"),
      hasOffer: Str.includes(body, "FR-114"),
      hasAccount: Str.includes(body, "mem_marcus"),
      hasFile: Str.includes(body, "food_suppliers.csv")
    })
  })
)

// The HTTP reader and the typed import client see the same D1 database.
const PurchasingSampleApp = Layer.unwrap(
  Effect.gen(function* () {
    const services = yield* Effect.context<Layer.Success<typeof TypedApp>>()
    const routes = purchasingRoutes({
      fetch: (input, init) => inspectHandoff(new Request(input, init))
    })
    return TestFetch.layer(routes.pipe(Layer.provide(Layer.succeedContext(services))))
  })
).pipe(Layer.merge(PurchasingSample.layer), Layer.provideMerge(TypedApp))

const waitForMarcus = {
  written: (importId: ImportId) => resultWritten({ importId, memberId: "mem_marcus" }),
  takenBack: (importId: ImportId) => itemsTakenBack({ importId, memberId: "mem_marcus" })
}

layer(PurchasingSampleApp)("the food supplier sample", (it) => {
  it.effect(
    "redirects the bare path once and serves the shell and its assets without signing in",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const get = (path: string) => send({ method: "GET", path, actingAs: O.none(), headers: {}, body: O.none() })
      const bare = yield* get("/purchasing")
      expect(bare.status).toBe(308)
      expect(bare.headers.get("location")).toBe("/purchasing/")
      const page = yield* get("/purchasing/")
      expect(page.status).toBe(200)
      expect(page.headers.has("location")).toBe(false)
      expect(page.json).toMatchObject({ path: "/", hasPrincipal: false })
      const asset = yield* get("/purchasing/main.js")
      expect(asset.json).toMatchObject({ path: "/main.js", hasPrincipal: false })
    })
  )

  it.effect(
    "leaves a saved sample protected until the signed-out visitor chooses a fresh guest desk",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const cookie = "__Secure-purchase=m.cd52e65e-0a6b-4b3a-96bd-e50a4b8691cb.ef498b43-7342-457b-842b-4b00b48b9e5b"
      const headers = { cookie, origin: testOrigin, "sec-fetch-site": "same-origin", "X-Purchasing-Client": "desk" }
      const saved = yield* send({
        method: "GET",
        path: "/purchasing/api/desk",
        actingAs: O.none(),
        headers,
        body: O.none()
      }).pipe(as("mem_unknown"))
      expect(saved.status).toBe(401)
      expect(saved.json).toMatchObject({ message: "Sign in again to open this saved sample." })
      expect(saved.headers.has("set-cookie")).toBe(false)
      for (const [actor, actingAs] of [
        ["mem_unknown", O.none()],
        ["mem_marcus", O.some("mem_marcus")]
      ] as const) {
        const guest = yield* send({
          method: "POST",
          path: "/purchasing/api/guest",
          actingAs,
          headers,
          body: O.some({ item: "FR-114" })
        }).pipe(as(actor))
        expect(guest.status).toBe(200)
        expect(guest.json).toMatchObject({
          path: "/api/desk",
          hasSession: false,
          hasExercise: false,
          hasPrincipal: false,
          hasOffer: false
        })
      }
    })
  )

  it.effect(
    "projects only a completed batch from the member's workspace and stops after take-back",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof confirmTwice>>
      | Cause.NoSuchElementError
      | S.SchemaError
      | FileProblem
      | StorageUnavailable,
      // literal-case: HttpApi group name.
      TestApiNeeds<"imports"> | PurchasingSample | TestFetch | Models
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const { read: readSample } = yield* PurchasingSample
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([foodSuppliers], "food_suppliers.csv"))
      const staged = yield* upload({ client, table }).pipe(marcus)
      const params = { id: staged.id }
      const saved = yield* client.imports
        .commit({
          params,
          payload: ConfirmRequest.make(pressed(staged))
        })
        .pipe(marcus)
      yield* resultWritten({ importId: staged.id, memberId: "mem_marcus" })
      const written = yield* client.imports.get({ query: { row: [] }, params }).pipe(marcus)
      const batchId = yield* Effect.fromOption(A.last(written.takeBack.confirms))
      const scope = { organizationId: OrganizationId.make("org_prairie"), importId: saved.id, batchId }
      const found = yield* readSample(scope)
      const confirmed = yield* Effect.fromOption(found)
      expect(confirmed.batchId).toBe(batchId)
      expect(A.map(confirmed.items, (item) => item.sku)).toEqual(["ALM-0114", "HAZ-0116", "SUG-0223"])
      expect(A.flatMap(confirmed.items, (item) => A.map(item.vendors, (vendor) => vendor.vendorSku))).toEqual([
        "FR-114",
        "PM-114",
        "AV-116",
        "FR-223"
      ])
      const ingredient = yield* Effect.fromOption(A.head(confirmed.items))
      expect(ingredient).toMatchObject({ revision: 1, unitCost: "4.65", stocking: { kind: "Active" } })
      expect(ingredient).not.toHaveProperty("createdBy")
      expect(ingredient).not.toHaveProperty("description")
      const foreign = yield* readSample({ ...scope, organizationId: OrganizationId.make("org_elsewhere") })
      expect(foreign).toEqual(O.none())
      const launch = (actingAs: O.Option<string>) =>
        send({
          method: "POST",
          path: `/api/purchasing/confirmed/${saved.id}/${batchId}`,
          actingAs,
          body: O.some({ item: "forged", organizationId: "org_elsewhere" }),
          headers: { origin: testOrigin, "sec-fetch-site": "same-origin", cookie: "site_session=discard" }
        })
      expect((yield* launch(O.none()).pipe(as("mem_unknown"))).status).toBe(401)
      expect((yield* launch(O.some("mem_priya")).pipe(as("mem_priya"))).status).toBe(403)
      expect((yield* launch(O.some("mem_tom")).pipe(as("mem_tom"))).status).toBe(409)
      const opened = yield* launch(O.some("mem_marcus")).pipe(marcus)
      expect(opened.status).toBe(200)
      expect(opened.json).toEqual({
        path: "/internal/confirmed",
        hasSession: false,
        hasExercise: false,
        hasPrincipal: true,
        hasOffer: true,
        hasAccount: false,
        hasFile: false
      })
      yield* client.imports.takeBack({ params, payload: takeBackOf(saved) }).pipe(marcus)
      const removed = yield* readSample(scope)
      expect(removed).toEqual(O.none())
      expect((yield* launch(O.some("mem_marcus")).pipe(marcus)).status).toBe(409)
    })
  )

  it.effect(
    "confirms three ingredients and preserves all four offers across take-back and confirmation",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<typeof confirmTwice>> | S.SchemaError | FileProblem | StorageUnavailable,
      TestApiNeeds<"imports"> | ImportStore | Models
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const table = yield* stage(new File([foodSuppliers], "food_suppliers.csv"))
      const { first, again } = yield* confirmTwice({ client, table, acting: as("mem_marcus"), wait: waitForMarcus })
      expect([first.created, first.notImported, again.created, again.notImported]).toEqual([3, 0, 3, 0])
      const items = yield* storedItems("org_prairie")
      expect(A.map(items, (item) => [item.sku, item.uom, digits(item.unitCost)])).toEqual([
        ["ALM-0114", "KG", "4.65"],
        ["HAZ-0116", "KG", "7.1"],
        ["SUG-0223", "KG", "1.12"]
      ])
      const offers = A.flatMap(items, (item) =>
        A.map(item.vendors, (vendor) => [
          item.sku,
          vendor.vendorName,
          vendor.vendorSku,
          digits(vendor.unitCost),
          vendor.isPreferred
        ])
      )
      expect(offers).toEqual([
        ["ALM-0114", "Flint Ridge Mills", O.some("FR-114"), "4.2", true],
        ["ALM-0114", "Prairie Mill Co.", O.some("PM-114"), "4.2", false],
        ["HAZ-0116", "Aspen Valley Foods", O.some("AV-116"), "6.8", true],
        ["SUG-0223", "Flint Ridge Mills", O.some("FR-223"), "1.04", true]
      ])
    })
  )
})

layer(TypedApp)("an import confirmed, taken back and confirmed again", (it) => {
  it.effect(
    "says what was fixed by the confirm in force, not by every confirm the import has had",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<typeof confirmTwice>> | S.SchemaError | FileProblem,
      TestApiNeeds<"imports"> | Models
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const table = yield* stage(new File([messy], "items_messy.csv"))
      const { first, again } = yield* confirmTwice({ client, table, acting: as("mem_marcus"), wait: waitForMarcus })
      expect([first.created, again.created]).toEqual([155, 155])
      expect([first.fixed, again.fixed]).toEqual([
        { rows: 17, cells: 20 },
        { rows: 17, cells: 20 }
      ])
    })
  )
})

layer(TypedApp)("a removal sent to the catalog's model (host-18)", (it) => {
  it.effect(
    "a removal sent from the old card after a column match leaves the import open and names the stale file",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<typeof upload>> | S.SchemaError | FileProblem,
      TestApiNeeds<"imports"> | Models | Scope.Scope
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([clean], "older-card.csv"))
      const staged = yield* upload({ client, table }).pipe(marcus)
      const params = { id: staged.id }
      const payload = removeOf(staged)
      const member = yield* (yield* Models).catalogMember
      const headers = R.singleton(actingAsHeader, "mem_marcus")
      // Clear the automatic matches on another page. Wait for that change before pressing the older card.
      const columns = yield* ColumnsText.encodeEffect(fieldColumnsOf([]))
      const changed = yield* member
        .MatchColumn({ importId: staged.id, columns, saw: 0, opening: 0 }, { headers })
        .pipe(Effect.orDie)
      yield* member.ImportReview({ importId: staged.id }, { headers, atLeast: changed.commits }).pipe(Effect.orDie)
      const refused = yield* client.imports.remove({ params, payload }).pipe(marcus, Effect.result)
      const current = yield* client.imports.get({ params, query: { row: [] } }).pipe(marcus, Effect.orDie)
      expect(refused).toEqual(
        Result.fail(
          DraftMoved.make({
            detail: ReviewFailure.cases.MovedRemove.make({ fileName: staged.fileName }),
            change: current.change,
            revision: current.revision
          })
        )
      )
      expect(current.status).toBe("Open")
      const events = yield* recorded({ importId: staged.id, memberId: "mem_marcus" })
      expect(A.map(events, (event) => event.tag)).toEqual(["ImportStaged", "ColumnMatched"])
    })
  )

  it.effect(
    "records ImportRemoved by the person who pressed it, and the import is gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
      | FileProblem
      | Forbidden
      | NotSignedIn
      | StorageUnavailable
      | UploadNotFound
      | ImportKept
      | ImportNotFound
      | ImportView
      | DraftMoved
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      TestApiNeeds<"imports"> | Models
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const staged = yield* upload({ client, table: yield* stage(new File([clean], "items_clean.csv")) }).pipe(marcus)
      yield* client.imports.remove({ params: { id: staged.id }, payload: removeOf(staged) }).pipe(marcus)
      const events = yield* recorded({ importId: staged.id, memberId: "mem_marcus" })
      expect(A.map(events, (event) => [event.tag, event.by])).toEqual([
        ["ImportStaged", O.some("mem_marcus")],
        ["ImportRemoved", O.some("mem_marcus")]
      ])
      const gone = yield* client.imports
        .get({ query: { row: [] }, params: { id: staged.id } })
        .pipe(marcus, Effect.flip)
      expect(ImportNotFound.is(gone)).toBe(true)
    })
  )
})
