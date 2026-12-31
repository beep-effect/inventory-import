/**
 * The messy sample through the catalog's in-memory twins, held to the numbers the D1 adapter gives for the same
 * steps (Imports.slow.test.ts and TakeBack.slow.test.ts): one save, a confirm, a second load of the same file and a
 * take-back. A twin whose counts drifted from the adapter's fails here, fast. The twin's refusal of a confirm
 * overtaken by a save is held in the domain package's Endpoints.test.ts. Each import is recorded in the app's
 * in-memory model first, as the hosted upload does: a confirm the model has no record of is refused.
 *
 * The same steps through the catalog's model, on the memory host and its Api in process: the file staged, rows 55 and
 * 18 decided, the confirm, a second import of the same file and the first one taken back. What `ImportConfirmed` and
 * `ImportTakenBack` say is held to what was stored: the Result step's counts (`ImportResultCounts`) and the item rows
 * `ItemRows` wrote, 155 for the first confirm. Said plainly: a test of what each valid act does, not a proof.
 *
 * Last, an item the model created and a person edited before the confirm lands in the twin: the edit stays, on the item
 * this import made and on no other.
 *
 * @packageDocumentation
 */

import { expect, it, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import type * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import type { SchemaError } from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as TestClock from "effect/testing/TestClock"

import * as InMemory from "@alchemy.run/domain/InMemory"

import type { RequestRejected } from "@beep/locale/RequestValidation"
import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type {
  AlreadyImported,
  DraftBusy,
  DraftMoved,
  ImportNotFound,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { OutcomeReason, RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { ItemFilter } from "@inventory/catalog-contract/Item/values/ItemFilter.value"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import { ItemSort } from "@inventory/catalog-contract/Item/values/ItemSort.value"
import { active } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { StoredItem, fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import {
  CatalogMemoryRef,
  catalogMemory,
  confirmLanded,
  decisionLanded
} from "@inventory/catalog-domain/Catalog.memory"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { confirmPicture, digestOf } from "@inventory/catalog-domain/Confirm/ConfirmDigest.rules"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { prepareConfirm } from "@inventory/catalog-domain/Confirm/ConfirmPress.rules"
import { DraftRowsMemory, comparedWith, draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import type { ResultCounts } from "@inventory/catalog-domain/Draft/values/ResultCounts.value"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportTakenBack from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { facetsOf, pageOf } from "@inventory/catalog-domain/Item/ItemPage.rules"
import { ItemRowsMemory, itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import { withVersions } from "@inventory/catalog-domain/Item/VersionedItems.memory"
import { EditAudit } from "@inventory/catalog-domain/Item/values/EditAudit.value"
import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"
import { suggestionPassTwins } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import type { CrossSiteRequest, Forbidden } from "@inventory/kernel/AccessError"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { WritePlace } from "@inventory/kernel/EventPlace"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, noOperator } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import clean from "../../public/samples/items_clean.csv?raw"
import messy from "../../public/samples/items_messy.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { Models } from "../../src/server/Models.service.ts"
import { digits } from "../support/cost.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { inMemoryHandlers } from "./support/app.ts"
import { confirmTwice } from "./support/confirmAgain.ts"
import { stage } from "./support/files.ts"
import { marcus } from "./support/members.ts"
import { itemsWritten } from "./support/model.ts"
import { pressed, takeBackOf } from "./support/press.ts"
import { savedBy } from "./support/saved.ts"
import { pastImportsOf, storedItems } from "./support/stored.ts"
import { reopenedInTheModel } from "./support/twinModel.ts"
import { upload } from "./support/upload.ts"
import { previews, requests } from "./supported/page.ts"
import failures from "./supported/refusals.json"

layer(inMemoryHandlers({ member: marcus, ai: OpenRouterTest.off("NoKey", ModelId.make("test/model")) }))(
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
        | DraftMoved
        | BadRequestProblem
        | RequestRejected
        | InternalServerErrorProblem
        | CrossSiteRequest
        | HttpClientError
        | StorageUnavailable,
        // literal-case: HttpApi group names.
        TestApiNeeds<"imports"> | ImportStore | CatalogMemoryRef | DraftRowsMemory | Models | Scope.Scope
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports"])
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
        const details = yield* client.imports.get({
          params,
          query: { row: A.map(["row-3", "row-18", "row-25", "row-999999", "row-25"], (id) => RowId.make(id)) },
          responseMode: "response-only"
        })
        expect(details.status).toBe(200)
        const detailedBody = yield* details.json
        expect(detailedBody).toMatchObject({
          change: staged.change,
          rowDetails: [
            { id: "row-3", reasons: [], proposals: [] },
            {
              id: "row-18",
              proposals: [
                {
                  field: "uom",
                  basis: ProposalEvidence.cases.OtherRowsSay.make({ cell: "bx", rows: 2, agreeing: 58, to: "BX" })
                }
              ]
            },
            { id: "row-25", reasons: [RowReason.cases.NegativeCost.make({ cell: "-2.44" })] }
          ]
        })
        const ordinary = yield* client.imports.get({ params, query: { row: [] }, responseMode: "response-only" })
        const ordinaryBody = yield* ordinary.json
        expect(ordinaryBody).not.toHaveProperty("rowDetails")
        // The person's own decisions are saved before the confirm, as a confirm carrying decisions of its own is
        // refused. The model's projection writes twins of its own, not the ones the routes read, so each decision is
        // sent to the model and landed in the routes' twins as the projection leaves it.
        const accepted = RowDecision.fromFlags({ accepted: ["unitCost"] })
        const reverted = RowDecision.fromFlags({ reverted: ["uom"] })
        yield* savedBy({ who: marcus, id: staged.id, set: { "row-55": accepted, "row-18": reverted } })
        const memory = yield* CatalogMemoryRef
        yield* decisionLanded({ memory, id: staged.id, row: "row-55", decision: accepted, author: marcus })
        yield* decisionLanded({ memory, id: staged.id, row: "row-18", decision: reverted, author: marcus })
        const decided = yield* client.imports.get({ params, query: { row: [] } })
        const confirmed = yield* client.imports.commit({
          params,
          payload: ConfirmRequest.make(pressed(decided))
        })
        yield* itemsWritten({ importId: staged.id, memberId: marcus.id })
        const written = yield* client.imports.get({ params, query: { row: [] } })
        const resultOption = written.result
        assertTrue(O.isSome(resultOption), "expected result to be present")
        const result = resultOption.value
        expect([result.created, result.updated, result.already, result.notImported]).toEqual([155, 0, 0, 45])
        expect(result.fixed).toEqual({ rows: 16, cells: 19 })
        const row18 = A.findFirst(result.rows, (row) => row.rowNumber === 18)
        expect(O.map(row18, (row) => (RowOutcome.guards.NotImported(row) ? [row.decidedBy, row.reason] : row))).toEqual(
          O.some([
            { kind: "Nobody" },
            OutcomeReason.cases.RowReasons.make({
              reasons: [RowReason.cases.InvalidUnit.make({ cell: "bx", units: ["EA", "BX", "KG", "M", "L"] })],
              unsettled: O.some("Decision")
            })
          ])
        )
        const stored = yield* storedItems(marcus.organizationId)
        expect(stored.length).toBe(155)
        const crateOption = A.findFirst(stored, (item) => item.sku === "XRR-0266")
        assertTrue(O.isSome(crateOption), "expected crate to be present")
        const crate = crateOption.value
        const vendor = A.get(crate.vendors, 1)
        assertTrue(O.isSome(vendor), "expected the second vendor")
        expect([crate.name, crate.stocking, digits(vendor.value.unitCost)]).toEqual([
          "Fiberglass Crate",
          { kind: "Discontinued", on: DateTime.makeUnsafe("2025-02-26") },
          "3.87"
        ])
        const past = yield* pastImportsOf(marcus.organizationId)
        expect(A.map(past, (row) => [row.status, row.items, row.notImported])).toEqual([["Imported", 155, 45]])
        // The Items table's questions over the items the twin stored.
        const facets = facetsOf(stored)
        expect([facets.total, A.reduce(facets.uom, 0, (n, row) => n + row.count)]).toEqual([155, 155])
        const page = pageOf(
          stored,
          ItemQuery.make({
            page: 1,
            perPage: 10,
            sorting: [ItemSort.make({ id: "unitCost", desc: true })],
            filters: [
              ItemFilter.make({ id: "category", value: ["finished-goods"], variant: "select", operator: "inArray" })
            ],
            joinOperator: "and",
            search: "oak"
          })
        )
        expect(page.total).toBeGreaterThan(0)
        expect(A.every(page.data, (item) => item.category === "FinishedGoods" && Str.includes("Oak")(item.name))).toBe(
          true
        )

        // The same file again: all 155 already there, row 55 (stored after its accept) among them, and row 18 is the
        // one new item.
        const again = yield* upload({ client, table })
        expect(again.progress).toMatchObject({ ready: 1, needs: 44 })
        const shown = yield* client.imports.get({ params: { id: again.id }, query: { row: [] } })
        yield* client.imports.commit({ params: { id: again.id }, payload: ConfirmRequest.make(pressed(shown)) })
        yield* itemsWritten({ importId: again.id, memberId: marcus.id })
        const second = yield* client.imports.get({ params: { id: again.id }, query: { row: [] } })
        const secondResultOption = second.result
        assertTrue(O.isSome(secondResultOption), "expected secondResult to be present")
        const secondResult = secondResultOption.value
        expect([secondResult.created, secondResult.already, secondResult.notImported]).toEqual([1, 155, 44])

        // Taking the first import back removes its 155 and keeps the second's one.
        const back = yield* client.imports.takeBack({ params, payload: takeBackOf(confirmed) })
        const taken = A.filter(back.history, ImportEvent.guards.TakenBack)
        expect(A.map(taken, (event) => [event.removed, event.kept])).toEqual([[155, 0]])
        const left = yield* storedItems(marcus.organizationId)
        expect([back.status, left.length]).toEqual(["TakenBack", 1])
      })
    )
  }
)

layer(inMemoryHandlers({ member: marcus, ai: OpenRouterTest.off("NoKey", ModelId.make("test/model")) }))(
  "the messy sample confirmed, taken back and confirmed again, over the twins",
  (it) => {
    it.effect(
      "says what was fixed by the confirm in force, as D1 does",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Effect.Error<ReturnType<typeof confirmTwice>> | SchemaError | FileProblem,
        TestApiNeeds<"imports"> | ImportStore | DraftRowsMemory | Models | Scope.Scope
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports"])
        const table = yield* stage(new File([messy], "items_messy.csv"))
        const { first, again } = yield* confirmTwice({
          client,
          table,
          acting: identity,
          wait: {
            written: (importId) => itemsWritten({ importId, memberId: marcus.id }),
            takenBack: (importId) => reopenedInTheModel({ importId, member: marcus })
          }
        })
        expect([first.created, again.created]).toEqual([155, 155])
        expect([first.fixed, again.fixed]).toEqual([
          { rows: 17, cells: 20 },
          { rows: 17, cells: 20 }
        ])
      })
    )
  }
)

layer(inMemoryHandlers({ member: marcus, ai: OpenRouterTest.off("NoKey", ModelId.make("test/model")) }))(
  "the clean sample moved to column B, with two inch marks in one cell, over the twins",
  (it) => {
    it.effect(
      "is uploaded and confirmed whole, with the file's own letters and one row in the note",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | Effect.Error<ReturnType<typeof upload>>
        | ImportNotFound
        | AlreadyImported
        | DraftBusy
        | DraftMoved
        | InternalServerErrorProblem
        | SchemaError,
        TestApiNeeds<"imports"> | Models | Scope.Scope
      > {
        const client = yield* HttpApiTest.groups(Api, ["imports"])
        const inches = Str.replace("Oak foam insert for general use.", '"2" x 4" stud"')(clean)
        const lines = A.filter(Str.split(/\r?\n/)(inches), Str.isNonEmpty)
        const moved = A.join(
          A.map(lines, (line) => `,${line}`),
          "\n"
        )
        const table = yield* stage(new File([moved], "items_moved.csv"))
        const staged = yield* upload({ client, table })
        const params = { id: staged.id }
        const stored = yield* client.imports.table({ params })
        expect(A.map(A.take(stored.columns, 2), ({ index, letter, label }) => [index, letter, label])).toEqual([
          [0, "B", "sku"],
          [1, "C", "name"]
        ])
        const stray = A.filter(stored.notes, (note) => note.kind === "StrayQuote")
        expect(A.map(stray, (note) => note.rows)).toEqual([[2]])
        const shown = yield* client.imports.get({ params, query: { row: [] } })
        yield* client.imports.commit({ params, payload: ConfirmRequest.make(pressed(shown)) })
        yield* itemsWritten({ importId: staged.id, memberId: marcus.id })
        const written = yield* client.imports.get({ params, query: { row: [] } })
        expect(O.map(written.result, ({ created, notImported }) => [created, notImported])).toEqual(O.some([25, 0]))
      })
    )
  }
)

const organizationId = marcus.organizationId
const firstImport = ImportId.make("00000000-0000-4000-8000-000000000025")
const firstConfirm = ConfirmId.make("00000000-0000-4000-8000-000000000026")
const secondImport = ImportId.make("00000000-0000-4000-8000-000000000027")
const secondConfirm = ConfirmId.make("00000000-0000-4000-8000-000000000028")
const actor = Actor.make({
  organizationId,
  memberId: marcus.id,
  name: marcus.name,
  role: marcus.role,
  agent: O.none()
})

/** A confirm's four counts, as `ImportConfirmed` carries them and the Result step reads them. */
type Counts = {
  readonly created: number
  readonly updated: number
  readonly already: number
  readonly notImported: number
}

/** The four counts alone, in the order the twin's test reads them: created, updated, already there, not imported. */
const countsOf = (counts: Counts): Counts => ({
  created: counts.created,
  updated: counts.updated,
  already: counts.already,
  notImported: counts.notImported
})

/** The item rows `ItemRows` stored, as the stored items a later import's review is compared against. */
const storedItemsOf = Effect.fnUntraced(function* (
  rows: ReadonlyArray<ItemRow>
): Effect.fn.Return<ReadonlyArray<StoredItem>, SchemaError> {
  return yield* Effect.forEach(
    rows,
    (row, at) =>
      Effect.map(ItemFields.FromJson.decodeEffect(row.fields), (fields) =>
        StoredItem.make(
          Struct.assign(fields, {
            id: ItemId.make(`00000000-0000-4000-8000-${Str.padStart(12, "0")(`${at + 1}`)}`),
            createdAt: DateTime.makeUnsafe("2026-01-01T00:00:00Z"),
            createdBy: marcus.name,
            revision: 1
          })
        )
      ),
    { concurrency: 1 }
  )
})

it.effect(
  "stages, confirms, loads again and takes back the messy sample through the model Api, its events' counts the stored ones",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const table = yield* stage(new File([messy], "items_messy.csv")).pipe(Effect.orDie)
    const memory = InMemory.make({ manual: true })
    const drafts = yield* Layer.build(draftRowsMemory)
    const verdictOf: SessionLookupShape["verdictOf"] = () =>
      Effect.fail(NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
    const memberNow: SessionLookupShape["memberNow"] = () => Effect.succeedSome(marcus)
    const operatorOf: SessionLookupShape["operatorOf"] = noOperator
    const directory = Layer.succeed(SessionLookup, SessionLookup.of({ verdictOf, memberNow, operatorOf }))
    const services = yield* Layer.build(
      Catalog.layer(CatalogHandlers).pipe(
        Layer.provide(memory.layer),
        Layer.provide(suggestionPassTwins),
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
    const session = Session.of((effect) =>
      effect.pipe(Effect.provideService(CurrentActor, actor), Effect.annotateLogs("session", "session given by a test"))
    )
    const over = Context.add(services, Session, session)
    const server = yield* CatalogServerApi.clientInProcess.pipe(Effect.provideContext(over))
    const member = yield* CatalogMemberApi.clientInProcess.pipe(Effect.provideContext(over))
    for (const refusal of [
      NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }),
      StorageUnavailable.make({ during: "Read" })
    ]) {
      const refused = yield* CatalogMemberApi.clientInProcess.pipe(
        Effect.provideContext(
          Context.add(
            services,
            Session,
            Session.of(() => Effect.fail(refusal))
          )
        )
      )
      const answer = yield* refused.ItemsPage(ItemQuery.make(requests.initial.input)).pipe(Effect.flip, Effect.orDie)
      for (const preview of previews) {
        const label = `CatalogMemberApi ItemsPage old caller -> candidate server ${preview.revision} ${refusal._tag}`
        expect(answer, label).toMatchObject(NotSignedIn.is(refusal) ? failures.signedOut : failures.unavailable)
      }
    }
    /** What the screen opens an import with: `ImportReview`'s answer. */
    type Opened = Effect.Success<ReturnType<typeof member.ImportReview>>
    const imports = Context.get(services, Import)
    const itemRows = Context.get(services, ItemRowsMemory).ref
    const tick = memory.control.drain.pipe(Effect.andThen(TestClock.adjust("100 millis")))
    const changesOf = (importId: ImportId) =>
      imports
        .get(Import.ref(importId))
        .pipe(
          Effect.map((state) =>
            ImportState.guards.Open(state) || ImportState.guards.Imported(state) ? state.changes : 0
          )
        )
    const storedRows = itemRows.pipe(
      Ref.get,
      Effect.map((state) => state.rows.pipe(HashMap.values, A.fromIterable))
    )

    /** Stages the file as `importId`, its review compared against `storedItems`, and opens it as the screen does. */
    const opened = Effect.fnUntraced(function* (input: {
      readonly importId: ImportId
      readonly storedItems: ReadonlyArray<StoredItem>
    }): Effect.fn.Return<Opened> {
      const compared = {
        table,
        storedItems: A.map(input.storedItems, fieldsOf),
        takenKeys: [],
        createdIds: [],
        suggestions: []
      }
      yield* Ref.update(Context.get(drafts, DraftRowsMemory).ref, (state) =>
        Struct.assign(state, {
          compared: HashMap.set(state.compared, input.importId, compared)
        })
      )
      const initial = review({
        formatters: englishReviewFormatters,
        ...compared,
        itemsOf: itemsOfRow,
        choices: [],
        decisions: {}
      })
      const columns = yield* ColumnsText.encodeEffect(fieldColumnsOf(initial.mapping)).pipe(Effect.orDie)
      yield* server.BeginUpload({ uploadId: input.importId, rows: table.rows.length, pieces: 1 }).pipe(Effect.orDie)
      const staged = yield* server
        .StageImport({ importId: input.importId, fileName: table.fileName, rows: table.rows.length, columns })
        .pipe(Effect.orDie)
      yield* memory.control.drain
      return yield* member.ImportReview({ importId: input.importId }, { atLeast: staged.commits }).pipe(Effect.orDie)
    })

    /**
     * Presses Confirm on what `read` shows, lets the items be written, and answers the counts `ImportConfirmed` carries
     * and what the Result step's query reads then.
     */
    const confirmed = Effect.fnUntraced(function* (input: {
      readonly importId: ImportId
      readonly commandId: ConfirmId
      readonly read: Opened
      readonly storedItems: ReadonlyArray<StoredItem>
    }): Effect.fn.Return<{ readonly said: Counts; readonly result: ResultCounts }> {
      const current = review({
        formatters: englishReviewFormatters,
        table,
        storedItems: A.map(input.storedItems, fieldsOf),
        createdIds: [],
        takenKeys: [],
        suggestions: [],
        itemsOf: itemsOfRow,
        choices: input.read.choices,
        decisions: R.fromIterableWith(input.read.decisions, (row) => [row.row, row.decision])
      })
      const shown = yield* digestOf(confirmPicture({ rows: current.rows, storedItems: input.storedItems })).pipe(
        Effect.orDie
      )
      const storedNow = withVersions({ organizationId, items: input.storedItems }).pipe(Effect.provideContext(services))
      const { command: prepared } = yield* prepareConfirm({
        importId: input.importId,
        commandId: input.commandId,
        organizationId,
        seen: input.read.place.change,
        shown,
        readLastChange: changesOf(input.importId),
        readStoredItems: () => storedNow,
        // The twin's items are all of imports the model does not hold.
        readWriting: () => Effect.succeed(false),
        readAuthor: () => Effect.succeedSome(marcus.name)
      }).pipe(
        Effect.provideService(
          DraftStore,
          Struct.assign(Context.get(services, DraftStore), {
            compared: comparedWith({ drafts: Context.get(services, DraftStore), read: () => storedNow })
          })
        ),
        Effect.provideContext(services),
        Effect.orDie
      )
      const receipt = yield* server.ConfirmImport(prepared, { commandId: input.commandId }).pipe(Effect.orDie)
      yield* Effect.repeat(tick, { times: 5 })
      // The Api's receipt carries no events: the confirm sent again under its id is answered with the events it
      // recorded, and decides nothing twice.
      const first = yield* imports
        .send(prepared, { commandId: input.commandId })
        .pipe(Effect.provideService(CurrentActor, actor), Effect.orDie)
      const said = yield* A.findFirst(first.events, ImportConfirmed.Event.is).pipe(Effect.fromOption, Effect.orDie)
      const result = yield* member
        .ImportResultCounts({ importId: input.importId }, { atLeast: receipt.commits })
        .pipe(Effect.orDie)
      return { said: countsOf(said), result }
    })

    const first = yield* opened({ importId: firstImport, storedItems: [] })
    expect(first.progress).toMatchObject({ ready: 155, needs: 45, rows: 200 })
    const decide = (row: {
      readonly row: string
      readonly step: string
      readonly flags: string
      readonly label: string
    }) =>
      member
        .DecideRow({
          importId: firstImport,
          row: RowId.make(row.row),
          step: row.step,
          sawGroup: 0,
          covered: false,
          asItReads: false,
          opening: 0,
          saw: 0,
          sawUndone: 0,
          flags: row.flags,
          madeOn: 0,
          label: row.label,
          redoes: O.none(),
          notice: ""
        })
        .pipe(Effect.orDie)
    const accepted = yield* FlagsText.encodeEffect(RowDecision.fromFlags({ accepted: ["unitCost"] })).pipe(Effect.orDie)
    yield* decide({ row: "row-55", step: "accept-55", flags: accepted, label: "Accept row 55 cost" })
    const reverted = yield* FlagsText.encodeEffect(RowDecision.fromFlags({ reverted: ["uom"] })).pipe(Effect.orDie)
    const decided = yield* decide({ row: "row-18", step: "revert-18", flags: reverted, label: "Revert row 18 unit" })
    yield* memory.control.drain
    const read = yield* member.ImportReview({ importId: firstImport }, { atLeast: decided.commits }).pipe(Effect.orDie)
    const once = yield* confirmed({ importId: firstImport, commandId: firstConfirm, read, storedItems: [] })
    const status = yield* member.ImportStatus.get(firstImport).pipe(Effect.orDie)
    expect(status).toMatchObject({
      status: "Imported",
      writtenAt: 3,
      created: 155,
      updated: 0,
      already: 0,
      notImported: 45
    })
    // What the confirm said it would do is what was stored: the Result step's counts and the item rows.
    expect(once.said).toEqual({ created: 155, updated: 0, already: 0, notImported: 45 })
    expect(once.result).toMatchObject({ kind: "Written", ...once.said, takenBack: 0, rows: 200 })
    const storedFirst = yield* storedRows
    expect(A.countBy(storedFirst, (row) => row.importId === firstImport)).toBe(155)

    // The same file again: all 155 already there, row 55 (stored after its accept) among them, and row 18 is the one
    // new item.
    const stock = yield* storedItemsOf(storedFirst).pipe(Effect.orDie)
    const again = yield* opened({ importId: secondImport, storedItems: stock })
    expect(again.progress).toMatchObject({ ready: 1, needs: 44, rows: 200 })
    const twice = yield* confirmed({
      importId: secondImport,
      commandId: secondConfirm,
      read: again,
      storedItems: stock
    })
    expect(twice.said).toEqual({ created: 1, updated: 0, already: 155, notImported: 44 })
    expect(twice.result).toMatchObject({ kind: "Written", ...twice.said, takenBack: 0, rows: 200 })
    const storedBoth = yield* storedRows
    expect([storedBoth.length, A.countBy(storedBoth, (row) => row.importId === secondImport)]).toEqual([156, 1])

    // Taking the first import back removes its 155 and keeps the second's one.
    const seen = yield* changesOf(firstImport)
    const pressed = TakeBackImport.Command.make({ importId: firstImport, seen, kept: 0, keptReplaced: 0 })
    const back = yield* server.TakeBackImport(pressed, { commandId: "take-back-25" }).pipe(Effect.orDie)
    yield* Effect.repeat(tick, { times: 12 })
    const recorded = yield* imports
      .send(pressed, { commandId: "take-back-25" })
      .pipe(Effect.provideService(CurrentActor, actor), Effect.orDie)
    const taken = yield* A.findFirst(recorded.events, ImportTakenBack.Event.is).pipe(Effect.fromOption, Effect.orDie)
    expect([taken.removed, taken.kept, taken.restored, taken.keptReplaced]).toEqual([155, 0, 0, 0])
    const walked = yield* imports.get(Import.ref(firstImport))
    expect(walked).toMatchObject({ status: "TakenBack", removed: 155, kept: 0 })
    const afterBack = yield* member
      .ImportResultCounts({ importId: firstImport }, { atLeast: back.commits })
      .pipe(Effect.orDie)
    expect(afterBack).toMatchObject({
      kind: "Written",
      created: 0,
      already: 0,
      notImported: 45,
      takenBack: taken.removed,
      rows: 200
    })
    const left = yield* storedRows
    expect(A.map(left, (row) => row.importId)).toEqual([secondImport])
  }, Effect.scoped)
)

/** An item of a file, under `sku`. */
const bracket = (sku: string): ItemFields =>
  ItemFields.make({
    sku,
    name: "Bracket",
    description: O.none(),
    category: "Components",
    uom: "EA",
    unitCost: BigDecimal.fromStringUnsafe("2"),
    quantityOnHand: 4,
    reorderPoint: O.none(),
    stocking: active,
    lotTracked: false,
    tags: [],
    firstReceivedOn: O.none(),
    dimensions: O.none(),
    vendors: []
  })

/** `item` as the model holds it: created by `importId` on `row`, and edited half a minute later. */
const editedInTheModel = Effect.fnUntraced(function* (input: {
  readonly item: ItemFields
  readonly importId: ImportId
  readonly row: number
}): Effect.fn.Return<ItemFields, SchemaError | StorageUnavailable, ItemRowStore> {
  const rows = yield* ItemRowStore
  const instance = `${organizationId}/${input.item.sku}`
  const at = yield* DateTime.now
  const createdFields = yield* ItemFields.FromJson.encodeEffect(input.item)
  const edited = ItemFields.make(Struct.assign(input.item, { name: "Edited bracket", quantityOnHand: 7 }))
  const editedFields = yield* ItemFields.FromJson.encodeEffect(edited)
  const created = ItemRowWrite.cases.Created.make({
    place: WritePlace.make({ stream: `Item/${instance}`, seq: 1 }),
    at,
    row: ItemRow.make({
      item: instance,
      organizationId,
      createdBy: marcus.id,
      importId: input.importId,
      confirm: firstConfirm,
      row: input.row,
      part: 0,
      fields: createdFields,
      version: "v1"
    })
  })
  const edit = ItemRowWrite.cases.Edited.make({
    place: WritePlace.make({ stream: `Item/${instance}`, seq: 2 }),
    item: instance,
    by: "mem_dana",
    at: DateTime.add(at, { seconds: 30 }),
    audit: O.some(EditAudit.make({ operator: "" })),
    fields: editedFields,
    aisle: "A-12",
    version: "v2"
  })
  yield* rows.write([created, edit], organizationId)
  return edited
})

layer(itemRowsMemory.pipe(Layer.provideMerge(catalogMemory)))(
  "an item edited in the model before its confirm lands in the twin",
  (it) => {
    it.effect(
      "takes the edit where this import made the item, and the file's values elsewhere",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Cause.NoSuchElementError | FileProblem | SchemaError | StorageUnavailable,
        ImportStore | ItemRowStore | CatalogMemoryRef
      > {
        const imports = yield* ImportStore
        const head = StagedHead.make({
          fileName: "fixture.csv",
          kind: "Csv",
          sheet: O.none(),
          headerRowNumber: 1,
          columns: [StagedColumn.make({ index: 0, letter: "A", label: "SKU" })],
          notes: []
        })
        const key = UploadKey.make("00000000-0000-4000-8000-000000000031")
        const begun = yield* imports.beginUpload(head, marcus, key, { rowCount: 0, chunkCount: 0 })
        const draft = yield* Effect.fromResult(begun)
        const upload = yield* Effect.flatMap(imports.findUpload(draft, marcus), Effect.fromOption)
        const finished = yield* imports.finishUpload(upload, marcus, 0)
        expect(finished).toBe(true)

        const mine = bracket("TWN-0001")
        const other = bracket("TWN-0002")
        const edited = yield* editedInTheModel({ item: mine, importId: draft, row: 2 })
        yield* editedInTheModel({ item: other, importId: secondImport, row: 3 })
        // The confirm comes after both edits.
        yield* TestClock.adjust("2 minutes")
        const planned = A.map([mine, other], (item, at) =>
          PlannedRow.cases.Ready.make({ rowNumber: at + 2, part: 0, sku: item.sku, name: item.name, item, changes: [] })
        )
        const memory = yield* CatalogMemoryRef
        yield* confirmLanded({
          memory,
          actor: marcus,
          importId: draft,
          press: firstConfirm,
          plan: ConfirmPlan.make({ draft, rows: planned })
        })

        const state = yield* Ref.get(memory)
        const heldAs = (sku: string) => Effect.fromOption(A.findFirst(state.items, (entry) => entry.item.sku === sku))
        const kept = yield* heldAs(mine.sku)
        expect(fieldsOf(kept.item)).toEqual(edited)
        expect([kept.item.aisleLabel, kept.item.revision]).toEqual([O.some("A-12"), 2])
        expect(O.map(kept.updated, (update) => update.by)).toEqual(O.some("mem_dana"))
        const plain = yield* heldAs(other.sku)
        expect(fieldsOf(plain.item)).toEqual(other)
        expect([plain.item.aisleLabel, plain.item.revision]).toEqual([O.none(), 1])
      })
    )
  }
)
