/**
 * Rows of a save that waited, on the real handlers and SQL, a fresh D1 for each rule (Benjamin, 2026-11-20: "Hold it,
 * show both, ask"): such a row is written only while what is stored of it is one of the decisions the sender knows the
 * server may hold; otherwise it is named with what is stored, and the other rows are written. The same over the twins
 * is in the catalog model's WaitedRows test. A match is the model's `MatchColumn` and never reaches this save, so no
 * case here sends one.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"

import type { RequestRejected } from "@beep/locale/RequestValidation"

import { ConfirmRequest, SaveRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type {
  AcceptsTakenBack,
  AlreadyImported,
  DraftBusy,
  DraftMoved,
  RevisionAhead,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import type { DecidedSince } from "@inventory/catalog-contract/Import/values/DecidedSince.value"
import { RowDecisionFlags, decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import type { CrossSiteRequest, NotSignedIn } from "@inventory/kernel/AccessError"
import { Forbidden } from "@inventory/kernel/AccessError"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { Api } from "../../src/api/v1/Api.contract.ts"
import type { TestApiNeeds } from "./support/app.ts"
import type { TestClient } from "./support/app.ts"
import { TypedApp, as } from "./support/app.ts"
import { pressed } from "./support/press.ts"
import { upload } from "./support/upload.ts"

type SaveAnswer = HttpApiEndpoint.Success<(typeof Api.groups.imports.endpoints)["decide"]>["Type"]

// literal-case: the CSV test file headers.
const headings = ["sku", "name", "category", "uom", "unit_cost", "quantity_on_hand", "Alt code", "Net cost"] as const
const letters = ["A", "B", "C", "D", "E", "F", "G", "H"]
type Line = Record<(typeof headings)[number], string>
const tableOf: {
  (fileName: string): (lines: ReadonlyArray<Line>) => StagedTable
  (lines: ReadonlyArray<Line>, fileName: string): StagedTable
} = dual(2, (lines: ReadonlyArray<Line>, fileName: string): StagedTable =>
  StagedTable.make({
    fileName,
    kind: "Csv",
    sheet: O.none(),
    headerRowNumber: 1,
    columns: A.map(A.zip(headings, letters), ([label, letter], index) => StagedColumn.make({ index, letter, label })),
    notes: [],
    rows: A.map(lines, (line, index) => ({
      rowNumber: index + 2,
      cells: A.map(headings, (heading) => StagedCell.make({ text: line[heading], shown: O.none() }))
    }))
  })
)
const item = {
  sku: "",
  name: "",
  unit_cost: "",
  "Alt code": "",
  "Net cost": "",
  category: "packaging",
  uom: "EA",
  quantity_on_hand: "10"
}
const stocked = tableOf(
  [
    { ...item, sku: "AAA-0001", name: "Oak Crate", unit_cost: "12.50" },
    { ...item, sku: "AAA-0002", name: "Steel Bolt", unit_cost: "3" }
  ],
  "stocked.csv"
)
/** Row 2 compares the same with its stored item under both cost columns; row 3 otherwise; rows 4 and 5 are new. */
const reviewed = tableOf(
  [
    { ...item, sku: "AAA-0001", name: "Oak Crate", unit_cost: "99.00", "Net cost": "99.00", "Alt code": "ZZZ-0001" },
    { ...item, sku: "AAA-0002", name: "Steel Bolt XL", unit_cost: "3", "Net cost": "9.00", "Alt code": "ZZZ-0002" },
    { ...item, sku: "BBB-0001", name: "Hemp Rope", unit_cost: "1", "Net cost": "1", "Alt code": "YYY-0001" },
    { ...item, sku: "BBB-0002", name: "Nylon Rope", unit_cost: "2", "Net cost": "2", "Alt code": "YYY-0002" }
  ],
  "reviewed.csv"
)

const marcus = as("mem_marcus")
const dana = as("mem_dana")
const flags = (set: Readonly<Record<string, RowDecisionFlags.Encoded>>) => R.map(set, decisionFromFlags)
const some = (decision: RowDecisionFlags.Encoded) => O.some(decisionFromFlags(decision))

// What a save of rows says when the test leaves it out: nothing set, cleared or waited over.
const Written = S.toEncoded(RowDecisionFlags)
class Save extends S.Opaque<Save, { readonly brand: unique symbol }>()(
  S.Struct({
    on: S.Int,
    set: S.Record(S.String, Written).pipe(S.withConstructorDefault(Effect.succeed({}))),
    clear: S.Array(S.String).pipe(S.withConstructorDefault(Effect.succeed([]))),
    over: S.Record(S.String, Written.pipe(S.Option, S.Array)).pipe(S.withConstructorDefault(Effect.succeed({})))
  }).annotate({ description: "The decisions and revision sent by a reviewer." })
) {}
type SaveInput = (typeof Save)["~type.make.in"]
const request = (input: SaveInput) => {
  const save = Save.make(input)
  const set = flags(save.set)
  const { clear } = save
  return SaveRequest.make({
    madeOn: R.fromEntries(A.map([...R.keys(set), ...clear], (row) => [row, save.on] as const)),
    set,
    clear,
    over: R.map(save.over, A.map(O.map(decisionFromFlags)))
  })
}

/** The two items stocked, then the reviewed file staged; and what people do with it, each as themselves. */
const seeded = Effect.gen(function* () {
  const client = yield* HttpApiTest.groups(Api, ["imports"])
  const first = yield* upload({ client, table: stocked }).pipe(marcus)
  yield* client.imports
    .commit({
      params: { id: first.id },
      payload: ConfirmRequest.make({ ...pressed(first), revision: first.revision, madeOn: {}, set: {}, clear: [] })
    })
    .pipe(marcus)
  const view = yield* upload({ client, table: reviewed }).pipe(marcus)
  const params = { id: view.id }
  return {
    client,
    view,
    params,
    marcusSaves: Effect.fnUntraced(function* (
      save: Omit<SaveInput, "on">
      // literal-case: HttpApi endpoint names.
    ): Effect.fn.Return<SaveAnswer, Effect.Error<ReturnType<TestClient["imports"]["get" | "decide"]>>> {
      const now = yield* client.imports.get({ query: { row: [] }, params }).pipe(marcus)
      return yield* client.imports.decide({ params, payload: request({ ...save, on: now.revision }) }).pipe(marcus)
    }),
    danaSaves: (save: SaveInput) => client.imports.decide({ params, payload: request(save) }).pipe(dana),
    stored: (rows: ReadonlyArray<string>) =>
      Effect.map(client.imports.get({ query: { row: [] }, params }).pipe(dana), (now) =>
        A.map(rows, (row) => R.get(now.decisions, row))
      )
  }
})

layer(TypedApp)("a row that waited, set or cleared", (it) => {
  it.effect(
    "decided by somebody else since is named with theirs and not written; the save's other rows are written",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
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
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      TestApiNeeds<"imports">
    > {
      const { view, marcusSaves, danaSaves, stored } = yield* seeded
      yield* marcusSaves({ set: { "row-4": { out: true }, "row-3": { stored: "Keep" } } })
      // Row 3 is cleared over nothing, row 5 set over nothing; row 2 is a live press beside them.
      const saved = yield* danaSaves({
        on: view.revision,
        set: { "row-4": { edits: { name: "Rope" } }, "row-5": { out: true }, "row-2": { stored: "Keep" } },
        clear: ["row-3"],
        over: { "row-4": [O.none()], "row-5": [O.none()], "row-3": [O.none()], "not-a-row": [O.none()] }
      })
      expect(saved).toEqual({
        revision: view.revision + 2,
        changed: true,
        notApplied: [],
        decidedSince: [
          { rowId: "row-4", theirs: some({ out: true }) },
          { rowId: "row-3", theirs: some({ stored: "Keep" }) }
        ]
      })
      const now = yield* stored(["row-2", "row-3", "row-4", "row-5"])
      expect(now).toEqual([
        some({ stored: "Keep" }),
        some({ stored: "Keep" }),
        some({ out: true }),
        some({ out: true })
      ])
      // Use mine: theirs named among them, each row is written, the clear included.
      const used = yield* danaSaves({
        on: view.revision,
        set: { "row-4": { edits: { name: "Rope" } } },
        clear: ["row-3"],
        over: { "row-4": [O.none(), O.some({ out: true })], "row-3": [O.none(), O.some({ stored: "Keep" })] }
      })
      expect([used.decidedSince, used.changed]).toEqual([[], true])
      const after = yield* stored(["row-3", "row-4"])
      expect(after).toEqual([O.none(), some({ edits: { name: "Rope" } })])
      // Every row held: nothing is written, and the draft stays where it was.
      const held = yield* danaSaves({ on: view.revision, clear: ["row-4"], over: { "row-4": [O.none()] } })
      expect(held).toEqual({
        revision: used.revision,
        changed: false,
        notApplied: [],
        decidedSince: [{ rowId: "row-4", theirs: some({ edits: { name: "Rope" } }) }]
      })
    })
  )
})

layer(TypedApp)("a row that waited, sent again after a lost answer", (it) => {
  it.effect(
    "finds its own decision, set or cleared: nothing changes, and nothing is named",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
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
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      TestApiNeeds<"imports">
    > {
      const { view, marcusSaves, danaSaves, stored } = yield* seeded
      yield* marcusSaves({ set: { "row-5": { out: true } } })
      // What is stored of row 4 says nothing: left out and put back, the same as no decision.
      yield* marcusSaves({ set: { "row-4": { out: true } } })
      yield* marcusSaves({ set: { "row-4": {} } })
      const save: SaveInput = {
        on: view.revision,
        set: { "row-4": { out: true }, "row-2": { stored: "Replace" } },
        clear: ["row-5"],
        over: { "row-4": [O.none()], "row-2": [O.none()], "row-5": [O.some({ out: true })] }
      }
      const first = yield* danaSaves(save)
      const second = yield* danaSaves(save)
      expect([first.decidedSince, first.changed, second]).toEqual([
        [],
        true,
        { revision: first.revision, changed: false, notApplied: [], decidedSince: [] }
      ])
      const now = yield* stored(["row-4", "row-2", "row-5"])
      expect(now).toEqual([some({ out: true }), some({ stored: "Replace" }), O.none()])
    })
  )
})

layer(TypedApp)("who may send rows that waited", (it) => {
  it.effect(
    "a viewer is refused; another organization finds no import, and is told nothing of what is stored",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
      | FileProblem
      | Forbidden
      | NotSignedIn
      | StorageUnavailable
      | UploadNotFound
      | ImportNotFound
      | AlreadyImported
      | DraftBusy
      | {
          readonly revision: number
          readonly changed: boolean
          readonly notApplied: readonly StaleAccept[]
          readonly decidedSince: readonly DecidedSince[]
        }
      | RevisionAhead
      | DraftMoved
      | AcceptsTakenBack
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      TestApiNeeds<"imports">
    > {
      const { client, view, params, marcusSaves, stored } = yield* seeded
      yield* marcusSaves({ set: { "row-4": { out: true } } })
      const payload = request({
        on: view.revision,
        set: { "row-4": { edits: { name: "Rope" } } },
        over: { "row-4": [O.some({ out: true })] }
      })
      const viewer = yield* Effect.flip(client.imports.decide({ params, payload }).pipe(as("mem_priya")))
      const stranger = yield* Effect.flip(client.imports.decide({ params, payload }).pipe(as("mem_elena")))
      expect([S.is(Forbidden)(viewer), S.is(ImportNotFound)(stranger)]).toEqual([true, true])
      const now = yield* stored(["row-4"])
      expect(now).toEqual([some({ out: true })])
    })
  )
})
