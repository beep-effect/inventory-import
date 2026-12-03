/**
 * The messy sample through the catalog's in-memory twins, held to the numbers the D1 adapter gives for the same
 * steps (Imports.slow.test.ts and TakeBack.slow.test.ts): one save, a confirm, a second load of the same file and a
 * take-back. A twin whose counts drifted from the adapter's fails here, fast. The twin's refusals (a stale accept, a
 * confirm overtaken by a save, a revision ahead of the draft) are held in the domain package's Endpoints.test.ts.
 *
 * @packageDocumentation
 */

import { expect, it, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import type { SchemaError } from "effect/Schema"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as TestClock from "effect/testing/TestClock"

import * as InMemory from "@alchemy.run/domain/InMemory"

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
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { confirmPicture, digestOf } from "@inventory/catalog-domain/Confirm/ConfirmDigest.rules"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { prepareConfirm } from "@inventory/catalog-domain/Confirm/ConfirmPress.rules"
import { DraftRowsMemory, draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import type { CrossSiteRequest, Forbidden } from "@inventory/kernel/AccessError"
import { NotSignedIn } from "@inventory/kernel/AccessError"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import messy from "../../public/samples/items_messy.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import { digits } from "../support/cost.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { inMemoryHandlers } from "./support/app.ts"
import { confirmTwice } from "./support/confirmAgain.ts"
import { stage } from "./support/files.ts"
import { marcus } from "./support/members.ts"
import { pressed, takeBackOf } from "./support/press.ts"
import { upload } from "./support/upload.ts"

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
        | StorageUnavailable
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
          payload: SaveRequest.make({
            over: {},
            madeOn: { "row-55": staged.revision, "row-18": staged.revision },
            set: {
              "row-55": decisionFromFlags({ accepted: ["unitCost"] }),
              "row-18": decisionFromFlags({ reverted: ["uom"] })
            },
            clear: []
          })
        })
        const confirmed = yield* client.imports.commit({
          params,
          payload: ConfirmRequest.make({ ...pressed(staged), revision: saved.revision, madeOn: {}, set: {}, clear: [] })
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
          payload: ConfirmRequest.make({ ...pressed(again), revision: again.revision, madeOn: {}, set: {}, clear: [] })
        })
        const secondResultOption = second.result
        assertTrue(O.isSome(secondResultOption), "expected secondResult to be present")
        const secondResult = secondResultOption.value
        expect([secondResult.created, secondResult.already, secondResult.notImported]).toEqual([1, 155, 44])

        // Taking the first import back removes its 155 and keeps the second's one.
        const back = yield* client.imports.takeBack({ params, payload: takeBackOf(confirmed) })
        const taken = A.filter(back.history, ImportEvent.guards.TakenBack)
        expect(A.map(taken, (event) => [event.removed, event.kept])).toEqual([[155, 0]])
        const left = yield* client.items.list()
        expect([back.status, left.length]).toEqual(["takenBack", 1])
      })
    )
  }
)

layer(inMemoryHandlers({ member: marcus, ai: OpenRouterTest.off("noKey", ModelId.make("test/model")) }))(
  "the messy sample confirmed, taken back and confirmed again, over the twins",
  (it) => {
    it.effect(
      "says what was fixed by the confirm in force, as D1 does",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Effect.Error<ReturnType<typeof confirmTwice>> | SchemaError | FileProblem,
        TestApiNeeds<"imports">
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports"])
        const table = yield* stage(new File([messy], "items_messy.csv"))
        const { first, again } = yield* confirmTwice({ client, table, acting: identity })
        expect([first.created, again.created]).toEqual([155, 155])
        expect([first.fixed, again.fixed]).toEqual([
          { rows: 17, cells: 20 },
          { rows: 17, cells: 20 }
        ])
      })
    )
  }
)

it.effect(
  "stages the messy sample through the model Api and accepts the plan matching the projected review",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const table = yield* stage(new File([messy], "items_messy.csv")).pipe(Effect.orDie)
    const organizationId = marcus.organizationId
    const importId = ImportId.make("00000000-0000-4000-8000-000000000025")
    const commandId = ConfirmId.make("00000000-0000-4000-8000-000000000026")
    const memory = InMemory.make({ manual: true })
    const drafts = yield* Layer.build(draftRowsMemory)
    const compared = { table, storedItems: [], createdIds: [], suggestions: [] }
    yield* Ref.update(Context.get(drafts, DraftRowsMemory).ref, (state) => ({
      ...state,
      compared: HashMap.set(state.compared, importId, compared)
    }))
    const verdictOf: SessionLookupShape["verdictOf"] = () =>
      Effect.fail(NotSignedIn.make({ reason: "This test supplies the member's session." }))
    const memberNow: SessionLookupShape["memberNow"] = () => Effect.succeedSome(marcus)
    const directory = Layer.succeed(SessionLookup, SessionLookup.of({ verdictOf, memberNow }))
    const services = yield* Layer.build(
      Catalog.layer(CatalogHandlers).pipe(
        Layer.provide(memory.layer),
        Layer.provideMerge(
          Layer.mergeAll(
            Layer.succeedContext(drafts),
            Layer.provideMerge(HeldItemsMemory, itemRowsMemory),
            Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory),
            directory
          )
        )
      )
    ).pipe(Effect.orDie)
    const actor = Actor.make({
      organizationId,
      memberId: marcus.id,
      name: marcus.name,
      role: marcus.role,
      agent: O.none()
    })
    const session = Session.of((effect) =>
      effect.pipe(Effect.provideService(CurrentActor, actor), Effect.annotateLogs("session", "session given by a test"))
    )
    const over = Context.add(services, Session, session)
    const server = yield* CatalogServerApi.clientInProcess.pipe(Effect.provideContext(over))
    const member = yield* CatalogMemberApi.clientInProcess.pipe(Effect.provideContext(over))
    const initial = review({ ...compared, itemsOf: itemsOfRow, choices: [], decisions: {} })
    const columns = yield* S.encodeEffect(ColumnsText)(fieldColumnsOf(initial.mapping)).pipe(Effect.orDie)
    const staged = yield* server
      .StageImport({
        importId,
        fileName: table.fileName,
        rows: table.rows.length,
        columns
      })
      .pipe(Effect.orDie)
    yield* memory.control.drain
    const opened = yield* member.ImportReview({ importId }, { atLeast: staged.commits }).pipe(Effect.orDie)
    expect(opened.progress).toMatchObject({ ready: 155, needs: 45, rows: 200 })

    const flags = yield* S.encodeEffect(FlagsText)(decisionFromFlags({ accepted: ["unitCost"] })).pipe(Effect.orDie)
    yield* member
      .DecideRow({
        importId,
        row: RowId.make("row-55"),
        step: "accept-55",
        sawGroup: 0,
        covered: false,
        asItReads: false,
        opening: 0,
        saw: 0,
        sawUndone: 0,
        flags,
        madeOn: 0,
        label: "Accept row 55 cost"
      })
      .pipe(Effect.orDie)
    const reverted = yield* S.encodeEffect(FlagsText)(decisionFromFlags({ reverted: ["uom"] })).pipe(Effect.orDie)
    const decided = yield* member
      .DecideRow({
        importId,
        row: RowId.make("row-18"),
        step: "revert-18",
        sawGroup: 0,
        covered: false,
        asItReads: false,
        opening: 0,
        saw: 0,
        sawUndone: 0,
        flags: reverted,
        madeOn: 0,
        label: "Revert row 18 unit"
      })
      .pipe(Effect.orDie)
    yield* memory.control.drain
    const read = yield* member.ImportReview({ importId }, { atLeast: decided.commits }).pipe(Effect.orDie)
    const current = review({
      ...compared,
      itemsOf: itemsOfRow,
      choices: read.choices,
      decisions: R.fromEntries(A.map(read.decisions, (row) => [row.row, row.decision] as const))
    })
    const shown = yield* digestOf(confirmPicture({ rows: current.rows, storedItems: [] })).pipe(Effect.orDie)
    const imports = Context.get(services, Import)
    const prepared = yield* prepareConfirm({
      importId,
      commandId,
      organizationId,
      seen: read.place.change,
      shown,
      readLastChange: imports
        .get(Import.ref(importId))
        .pipe(Effect.map((state) => (ImportState.guards.Open(state) ? state.changes : 0))),
      readStoredItems: Effect.succeed([]),
      readAuthor: () => Effect.succeedSome(marcus.name)
    }).pipe(Effect.provideContext(services), Effect.orDie)
    const confirmed = yield* server.ConfirmImport(prepared, { commandId }).pipe(Effect.orDie)
    const tick = memory.control.drain.pipe(Effect.andThen(TestClock.adjust("100 millis")))
    yield* Effect.repeat(tick, { times: 5 })
    const status = yield* member.ImportStatus.get(importId, { atLeast: confirmed.commits }).pipe(Effect.orDie)
    expect(status).toMatchObject({
      status: "Imported",
      writtenAt: 3,
      created: 155,
      updated: 0,
      already: 0,
      notImported: 45
    })
  }, Effect.scoped)
)
