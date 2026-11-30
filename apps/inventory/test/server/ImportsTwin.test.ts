/**
 * The messy sample through the catalog's in-memory twins, held to the numbers the D1 adapter gives for the same
 * steps (Imports.slow.test.ts and TakeBack.slow.test.ts): one save, a confirm, a second load of the same file and a
 * take-back. A twin whose counts drifted from the adapter's fails here, fast. The twin's refusals (a stale accept, a
 * confirm overtaken by a save, a revision ahead of the draft) are held in the domain package's Endpoints.test.ts.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type { SchemaError } from "effect/Schema"
import * as Str from "effect/String"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"

import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"

import { ItemQueryParams } from "@inventory/catalog-contract/Catalog.contract"
import { ConfirmRequest, SaveRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type {
  AcceptsTakenBack,
  AlreadyImported,
  DraftBusy,
  DraftMoved,
  ImportNotFound,
  RevisionAhead,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { ItemFilter } from "@inventory/catalog-contract/Item/values/ItemFilter.value"
import { ItemSort } from "@inventory/catalog-contract/Item/values/ItemSort.value"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

import messy from "../../public/samples/items_messy.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import { digits } from "../support/cost.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { inMemoryHandlers } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { upload } from "./support/upload.ts"

const marcus = Member.make({
  id: MemberId.make("mem_marcus"),
  name: "Marcus Oyelaran",
  role: "editor",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

layer(inMemoryHandlers({ member: marcus, ai: OpenRouterTest.off("noKey", ModelId.make("test/model")) }))(
  "the messy sample, over the twins",
  (it) => {
    it.effect(
      "stages, confirms, loads again and takes back with the numbers D1 gives",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | SchemaError
        | FileProblem
        | Forbidden
        | NotSignedIn
        | UploadNotFound
        | ImportNotFound
        | AlreadyImported
        | DraftBusy
        | RevisionAhead
        | DraftMoved
        | AcceptsTakenBack
        | BadRequestProblem
        | InternalServerErrorProblem
        | CrossSiteRequest
        | HttpClientError,
        TestApiNeeds<"imports" | "items">
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports", "items"])
        const table = yield* stage(new File([messy], "items_messy.csv"))
        const staged = yield* upload({ client, table })
        expect(staged.progress).toEqual({
          needsAtStart: 45,
          needs: 45,
          decision: 24,
          cannot: 21,
          ready: 155,
          fixedRows: 17,
          fixedCells: 20,
          rows: 200
        })
        const params = { id: staged.id }
        const saved = yield* client.imports.decide({
          params,
          payload: SaveRequest.make(
            {
              over: {},
              madeOn: { "row-55": staged.revision, "row-18": staged.revision },
              set: {
                "row-55": decisionFromFlags({ accepted: ["unitCost"] }),
                "row-18": decisionFromFlags({ reverted: ["uom"] })
              },
              clear: []
            },
            { disableChecks: true }
          )
        })
        const confirmed = yield* client.imports.commit({
          params,
          payload: ConfirmRequest.make(
            { revision: saved.revision, madeOn: {}, set: {}, clear: [] },
            { disableChecks: true }
          )
        })
        const resultOption = confirmed.result
        assertTrue(O.isSome(resultOption), "expected result to be present")
        const result = resultOption.value
        expect([result.created, result.updated, result.already, result.notImported]).toEqual([155, 0, 0, 45])
        expect(result.fixed).toEqual({ rows: 16, cells: 19 })
        const row18 = A.findFirst(result.rows, (row) => row.rowNumber === 18)
        expect(O.map(row18, (row) => (row.outcome === "notImported" ? [row.decidedBy, row.reason] : row))).toEqual(
          O.some([{ kind: "nobody" }, 'Unit of measure "bx" is not one of EA, BX, KG, M, L.'])
        )
        const stored = yield* client.items.list()
        expect(stored.length).toBe(155)
        const crateOption = A.findFirst(stored, (item) => item.sku === "XRR-0266")
        assertTrue(O.isSome(crateOption), "expected crate to be present")
        const crate = crateOption.value
        const vendor = A.get(crate.vendors, 1)
        assertTrue(O.isSome(vendor), "expected the second vendor")
        expect([crate.name, crate.stocking, digits(vendor.value.unitCost)]).toEqual([
          "Fiberglass Crate",
          { kind: "discontinued", on: "2025-02-26" },
          "3.87"
        ])
        const past = yield* client.imports.past()
        expect(A.map(past.imports, (row) => [row.status, row.items, row.notImported])).toEqual([["imported", 155, 45]])
        const facets = yield* client.items.facets()
        expect([facets.total, A.reduce(facets.uom, 0, (n, row) => n + row.count)]).toEqual([155, 155])
        const page = yield* client.items.page({
          query: ItemQueryParams.make({
            page: 1,
            perPage: 10,
            sort: [ItemSort.make({ id: "unitCost", desc: true })],
            filters: [
              ItemFilter.make({ id: "category", value: ["finished-goods"], variant: "select", operator: "inArray" })
            ],
            joinOperator: "and",
            search: "oak"
          })
        })
        expect(page.total).toBeGreaterThan(0)
        expect(A.every(page.data, (item) => item.category === "finished-goods" && Str.includes("Oak")(item.name))).toBe(
          true
        )

        // The same file again: all 155 already there, row 55 (stored after its accept) among them, and row 18 is the
        // one new item.
        const again = yield* upload({ client, table })
        expect(again.progress).toMatchObject({ ready: 1, needs: 44 })
        const second = yield* client.imports.commit({
          params: { id: again.id },
          payload: ConfirmRequest.make(
            { revision: again.revision, madeOn: {}, set: {}, clear: [] },
            { disableChecks: true }
          )
        })
        const secondResultOption = second.result
        assertTrue(O.isSome(secondResultOption), "expected secondResult to be present")
        const secondResult = secondResultOption.value
        expect([secondResult.created, secondResult.already, secondResult.notImported]).toEqual([1, 155, 44])

        // Taking the first import back removes its 155 and keeps the second's one.
        const back = yield* client.imports.takeBack({ params, payload: { confirms: confirmed.takeBack.confirms } })
        const taken = A.filter(back.history, ImportEvent.guards.TakenBack)
        expect(A.map(taken, (event) => [event.removed, event.kept])).toEqual([[155, 0]])
        const left = yield* client.items.list()
        expect([back.status, left.length]).toEqual(["takenBack", 1])
      })
    )
  }
)
