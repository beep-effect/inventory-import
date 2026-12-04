import { afterEach, beforeEach, expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import type { HttpClientError } from "effect/http/HttpClientError"

import type { D1Shape } from "@beep/d1/D1"
// A match and another person's write that fall into each other, on the real handlers and SQL, a fresh D1. Benjamin's
// answer "Server refuses, screen says so" holds only if nothing can land between a match's read and its write, or
// between a save's check of the choices and its write. The match reads the draft, its decisions and the stored items
// inside the store, then writes one batch: so the other write is run inside the D1 store itself, just before (or just
// after) its batch, through a D1 whose batches the test steps into. The save's window is the handler's: a stand-in
// around the store runs the other write once, just before the store's save. What a judgement of a Replace across a
// re-match read beside the draft (the stored items, the import's created rows, its suggestions) is checked the same
// way: a change to any of them in the window makes the request be worked out again, and never adds a take-back; a column
// matched in between, or the row's own Replace made again, is judged as it then stands. A save's rows that waited are
// compared with what is stored, and written as one with that: what lands in between is compared again.
import { D1 } from "@beep/d1/D1"
import type { RequestRejected } from "@beep/locale/RequestValidation"

import { ConfirmRequest, SaveRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type {
  AcceptsTakenBack,
  ColumnNotFound,
  DraftMoved,
  ImportNotFound,
  RevisionAhead,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { AlreadyImported, DraftBusy } from "@inventory/catalog-contract/Import/Import.rejection"
import type { DecidedSince } from "@inventory/catalog-contract/Import/values/DecidedSince.value"
import { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import type { RowDecisionFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { storedSuggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { suggestedByRule } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStore, draftTries } from "@inventory/catalog-domain/Import/ImportStore.port"
import { noComparison } from "@inventory/catalog-domain/Import/Rematch.rules"
import { Decided } from "@inventory/catalog-domain/Import/values/Decided.value"
import { noItemsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
import { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import { StoreSuggestions } from "@inventory/catalog-domain/Suggestion/values/StoreSuggestions.value"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityId, MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import messy from "../../public/samples/items_messy.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { as, testAppAround } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { pressed, takeBackOf } from "./support/press.ts"
import { upload } from "./support/upload.ts"

/** What runs around one of the store's next batches: just before it is sent, and just after it answered. */
type Around = {
  readonly before: O.Option<Effect.Effect<unknown, StorageUnavailable>>
  readonly after: O.Option<Effect.Effect<unknown, StorageUnavailable>>
}

/** One entry per coming batch of the D1 store, in order; an empty entry lets that batch go as it is. */
const coming = MutableRef.make<ReadonlyArray<Around>>([])
/** How many batches the store sent while entries were waiting: a match that tried twice sent two. */
const sent = MutableRef.make(0)
/** True while an entry's own write runs: its batches are not the store's next ones. */
const inside = MutableRef.make(false)

const around = (entries: ReadonlyArray<Around>) =>
  Effect.sync(() => {
    MutableRef.set(coming, entries)
    MutableRef.set(sent, 0)
  })

const runInside = (effect: O.Option<Effect.Effect<unknown, StorageUnavailable>>): Effect.Effect<void> =>
  O.match(effect, {
    onNone: () => Effect.void,
    onSome: (effect) =>
      Effect.suspend(() => {
        MutableRef.set(inside, true)
        return Effect.asVoid(effect).pipe(
          // A refusal from a test's own write is that test failing.
          Effect.catchTag("StorageUnavailable", Effect.die),
          Effect.ensuring(Effect.sync(() => MutableRef.set(inside, false)))
        )
      })
  })

/** D1 as it is, but each of the store's next batches runs its entry's writes around it. */
const SteppedD1 = Layer.effect(
  D1,
  Effect.gen(function* () {
    const d1 = yield* D1
    const batch: D1Shape["batch"] = (queries) =>
      Effect.suspend(() => {
        if (MutableRef.get(inside)) return d1.batch(queries)
        return A.matchLeft(MutableRef.get(coming), {
          onEmpty: () => d1.batch(queries),
          onNonEmpty: (next, rest) => {
            MutableRef.set(coming, rest)
            MutableRef.update(sent, (n) => n + 1)
            return Effect.andThen(
              runInside(next.before),
              Effect.tap(d1.batch(queries), () => runInside(next.after))
            )
          }
        })
      })
    const run: D1Shape["run"] = d1.run
    return D1.of({ run, batch })
  })
)

type Step = "Decide"
type Between = {
  readonly before: Step
  readonly run: (store: ImportStore["Service"]) => Effect.Effect<unknown, StorageUnavailable>
}

/** What runs once, just before the store's next save. */
const between = MutableRef.make(O.none<Between>())
const putBetween: {
  (run: Between["run"]): (before: Step) => Effect.Effect<MutableRef.MutableRef<O.Option<Between>>>
  (before: Step, run: Between["run"]): Effect.Effect<MutableRef.MutableRef<O.Option<Between>>>
} = dual(2, (before: Step, run: Between["run"]): Effect.Effect<MutableRef.MutableRef<O.Option<Between>>> =>
  Effect.sync(() => MutableRef.set(between, O.some({ before, run })))
)

// Every test starts with nothing waiting, and leaves nothing waiting: a test that failed before its batches ran leaves
// its entries, its count or its stand-in behind, and the next test's batches would run them, whichever test it is.
const nothingWaiting = () => {
  MutableRef.set(coming, [])
  MutableRef.set(sent, 0)
  MutableRef.set(inside, false)
  MutableRef.set(between, O.none())
}
beforeEach(nothingWaiting)
afterEach(nothingWaiting)

/** What is waiting for the next batches and saves: all empty when a test starts. */
const waitingNow = () => [
  MutableRef.get(coming).length,
  MutableRef.get(sent),
  MutableRef.get(inside),
  MutableRef.get(between).pipe(O.isSome)
]

/** Everything waiting, as a test that failed before its batches ran would leave it. */
const leaveEverythingWaiting = () => {
  MutableRef.set(coming, [
    { after: O.none(), before: Invariant.make({ message: "a batch of the test before" }).pipe(Effect.die, O.some) }
  ])
  MutableRef.set(sent, 3)
  MutableRef.set(inside, true)
  MutableRef.set(
    between,
    O.some({ before: "Decide", run: () => Effect.die(Invariant.make({ message: "a save of the test before" })) })
  )
}

// The real D1 store, built afresh (the app's own is shared, on the plain D1) on the stepped D1, with a stand-in around
// its save.
const Around = Layer.effect(
  ImportStore,
  Effect.gen(function* () {
    const inner = yield* ImportStore
    const first = (step: Step) =>
      Effect.suspend(() =>
        O.match(
          O.filter(MutableRef.get(between), (waiting) => waiting.before === step),
          {
            onNone: () => Effect.void,
            onSome: (waiting) => {
              MutableRef.set(between, O.none())
              return Effect.asVoid(waiting.run(inner))
            }
          }
        )
      )
    const beginUpload: ImportStoreShape["beginUpload"] = inner.beginUpload
    const findUpload: ImportStoreShape["findUpload"] = inner.findUpload
    const putChunk: ImportStoreShape["putChunk"] = inner.putChunk
    const uploadChunks: ImportStoreShape["uploadChunks"] = inner.uploadChunks
    const finishUpload: ImportStoreShape["finishUpload"] = inner.finishUpload
    const discardUpload: ImportStoreShape["discardUpload"] = inner.discardUpload
    const find: ImportStoreShape["find"] = inner.find
    const listOpen: ImportStoreShape["listOpen"] = inner.listOpen
    const listPast: ImportStoreShape["listPast"] = inner.listPast
    const remove: ImportStoreShape["remove"] = inner.remove
    const decisions: ImportStoreShape["decisions"] = inner.decisions
    const choices: ImportStoreShape["choices"] = inner.choices
    const matchColumn: ImportStoreShape["matchColumn"] = inner.matchColumn
    const createdRows: ImportStoreShape["createdRows"] = inner.createdRows
    const reopen: ImportStoreShape["reopen"] = inner.reopen
    const changes: ImportStoreShape["changes"] = inner.changes
    const table: ImportStoreShape["table"] = inner.table
    const storedAmong: ImportStoreShape["storedAmong"] = inner.storedAmong
    const fixed: ImportStoreShape["fixed"] = inner.fixed
    const commit: ImportStoreShape["commit"] = inner.commit
    const takeBack: ImportStoreShape["takeBack"] = inner.takeBack
    const confirmFailed: ImportStoreShape["confirmFailed"] = inner.confirmFailed
    const failed: ImportStoreShape["failed"] = inner.failed
    const history: ImportStoreShape["history"] = inner.history
    const takeBackState: ImportStoreShape["takeBackState"] = inner.takeBackState
    const takeBackCounts: ImportStoreShape["takeBackCounts"] = inner.takeBackCounts
    const outcomes: ImportStoreShape["outcomes"] = inner.outcomes
    const items: ImportStoreShape["items"] = inner.items
    const decide: ImportStoreShape["decide"] = dual(
      5,
      (
        self: Parameters<ImportStoreShape["decide"]>[0],
        actor: Parameters<ImportStoreShape["decide"]>[1],
        delta: Parameters<ImportStoreShape["decide"]>[2],
        read: Parameters<ImportStoreShape["decide"]>[3],
        expected: Parameters<ImportStoreShape["decide"]>[4]
      ) => {
        const perform = Effect.fn("Around.decide")(function* (
          ...args: Parameters<ImportStoreShape["decide"]>
        ): Effect.fn.Return<Decided, StorageUnavailable> {
          yield* first("Decide")
          return yield* inner.decide(...args)
        })
        return perform(self, actor, delta, read, expected)
      }
    )
    const recordDownload: ImportStoreShape["recordDownload"] = inner.recordDownload
    return ImportStore.of({
      recordDownload,
      beginUpload,
      findUpload,
      putChunk,
      uploadChunks,
      finishUpload,
      discardUpload,
      find,
      listOpen,
      listPast,
      remove,
      decisions,
      choices,
      matchColumn,
      createdRows,
      reopen,
      changes,
      table,
      storedAmong,
      fixed,
      commit,
      takeBack,
      failed,
      confirmFailed,
      history,
      takeBackState,
      takeBackCounts,
      outcomes,
      items,
      decide
    })
  })
).pipe(Layer.provide(Layer.fresh(ImportStoreD1).pipe(Layer.provide(SteppedD1))))

const App = testAppAround(Around)

const prairie = OrganizationId.make("org_prairie")
const person: {
  // literal-case: Better Auth organization roles.
  (name: string, role: "admin" | "editor"): (id: string) => Member
  // literal-case: Better Auth organization roles.
  (id: string, name: string, role: "admin" | "editor"): Member
  // literal-case: Better Auth organization roles.
} = dual(3, (id: string, name: string, role: "admin" | "editor"): Member =>
  Member.make({
    id: MemberId.make(id),
    name,
    role,
    organizationId: prairie,
    organizationName: "Example Works (test)"
  })
)
const marcusAsMember = person("mem_marcus", "Marcus Oyelaran", "editor")
const danaAsMember = person("mem_dana", "Dana Whitfield", "admin")

const flags = (set: Readonly<Record<string, RowDecisionFlags.Encoded>>) => R.map(set, decisionFromFlags)

/** Marcus saves `set` straight through the store, on the draft as it is now: the other person's write. */
const marcusSaves: {
  (
    id: string,
    set: Readonly<Record<string, RowDecisionFlags.Encoded>>
  ): (store: ImportStore["Service"]) => Effect.Effect<Decided, StorageUnavailable>
  (
    store: ImportStore["Service"],
    id: string,
    set: Readonly<Record<string, RowDecisionFlags.Encoded>>
  ): Effect.Effect<Decided, StorageUnavailable>
} = dual(
  3,
  (
    store: ImportStore["Service"],
    id: string,
    set: Readonly<Record<string, RowDecisionFlags.Encoded>>
  ): Effect.Effect<Decided, StorageUnavailable> =>
    Effect.flatMap(store.find(id, prairie), (draft) => {
      const valueOption = draft
      assertTrue(O.isSome(valueOption), "expected value to be present")
      const value = valueOption.value
      return store.decide(
        value,
        marcusAsMember,
        DecisionDelta.make({ set: flags(set), clear: [] }),
        noItemsRead,
        O.none()
      )
    })
)

/** The messy sample staged by Marcus, and the column Dana's matches give the unit cost: the reorder point's. */
const staged = Effect.gen(function* () {
  const client = yield* HttpApiTest.groups(Api, ["imports", "items"])
  const view = yield* upload({ client, table: yield* stage(new File([messy], "items_messy.csv")) }).pipe(
    as("mem_marcus")
  )
  const table = yield* client.imports.table({ params: { id: view.id } }).pipe(as("mem_dana"))
  const otherOption = A.findFirst(table.columns, (column) => column.label === "Reorder Pt")
  assertTrue(O.isSome(otherOption), "expected other to be present")
  const other = otherOption.value
  const store = yield* ImportStore
  return { client, view, params: { id: view.id }, other, store }
})

// literal-case: the CSV test file headers.
const headings = [
  "sku",
  "name",
  "category",
  "uom",
  "unit_cost",
  "quantity_on_hand",
  "Alt code",
  "List cost",
  "Net cost"
] as const
type Line = Record<(typeof headings)[number], string>
const letters = ["A", "B", "C", "D", "E", "F", "G", "H", "I"]
const column = (heading: (typeof headings)[number]): number => {
  const valueOption = A.findFirstIndex(headings, (candidate) => candidate === heading)
  assertTrue(O.isSome(valueOption), "expected value to be present")
  const value = valueOption.value
  return value
}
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
  "List cost": "",
  "Net cost": "",
  category: "packaging",
  uom: "EA",
  quantity_on_hand: "10"
}

/** A Replace on row 2. */
const replace = flags({ "row-2": { stored: "Replace" } })

interface SuggestionPlacement {
  readonly importId: ImportId
  readonly ids: { readonly suggestion: string; readonly line: string }
}

/** A suggestion for row 2 of the import, stored through the suggestion store with its audit line. */
const suggestionStored: {
  (options: SuggestionPlacement): (suggestions: SuggestionStore["Service"]) => Effect.Effect<void, StorageUnavailable>
  (suggestions: SuggestionStore["Service"], options: SuggestionPlacement): Effect.Effect<void, StorageUnavailable>
} = dual(
  2,
  Effect.fn("suggestionStored")(function* (
    suggestions: SuggestionStore["Service"],
    { importId, ids }: SuggestionPlacement
  ): Effect.fn.Return<void, StorageUnavailable> {
    const at = yield* DateTime.now
    yield* suggestions.store(
      StoreSuggestions.make({
        draft: importId,
        suggestions: [
          storedSuggestion({
            id: SuggestionId.make(ids.suggestion),
            made: {
              kind: "Name",
              rowId: RowId.make("row-2"),
              rowNumber: 2,
              from: "Brass Hinge",
              to: "Brass Hinge M6",
              by: suggestedByRule,
              confidence: "Low",
              basis: ProposalEvidence.cases.Legacy.make({
                text: "A suggestion stored while the request was worked out"
              })
            }
          })
        ],
        audit: Activity.make({
          id: ActivityId.make(ids.line),
          organizationId: prairie,
          actorId: MemberId.make("mem_marcus"),
          actorName: "Marcus Oyelaran",
          action: "AskedForSuggestions",
          detail: "",
          agent: O.none(),
          createdAt: at
        })
      })
    )
  })
)

interface JudgedImport {
  readonly client: TestClient
  readonly view: ImportView
  readonly params: { readonly id: ImportId }
  readonly matched: ImportView
  readonly stock: Effect.Effect<ImportView>
}

/**
 * A file whose row 2 (under `sku`) costs 9.00 under "unit_cost" and 3 under "List cost", staged with its cost matched to
 * "List cost"; and `stock`, the confirm of a staged import that stocks the SKU at 3. With nothing stored a Replace made
 * before the match compares the same under both columns and stands; with the item stored it compares otherwise.
 */
const judgedAgainst = Effect.fn("judgedAgainst")(function* (sku: string): Effect.fn.Return<
  JudgedImport,
  Effect.Error<ReturnType<typeof upload>> | Effect.Error<ReturnType<TestClient["imports"]["match"]>>,
  // literal-case: HttpApi group names.
  TestApiNeeds<"imports" | "items">
> {
  const client = yield* HttpApiTest.groups(Api, ["imports", "items"])
  const stocking = yield* upload({
    client,
    table: tableOf([{ ...item, sku, name: "Brass Hinge", unit_cost: "3" }], "stocking.csv")
  }).pipe(as("mem_marcus"))
  const view = yield* upload({
    client,
    table: tableOf([{ ...item, sku, name: "Brass Hinge", unit_cost: "9.00", "List cost": "3" }], "judged.csv")
  }).pipe(as("mem_marcus"))
  const params = { id: view.id }
  const matched = yield* client.imports
    .match({ params, payload: { field: "unitCost", column: O.some(column("List cost")) } })
    .pipe(as("mem_dana"))
  const stock = Effect.orDie(
    client.imports
      .commit({
        params: { id: stocking.id },
        payload: ConfirmRequest.make({
          ...pressed(stocking),
          revision: stocking.revision,
          madeOn: {},
          set: {},
          clear: []
        })
      })
      .pipe(as("mem_marcus"))
  )
  return { client, view, params, matched, stock }
})

layer(App)("a match and another person's write that fall into each other", (it) => {
  it.effect(
    "a save between the match's read and its batch: the batch writes nothing, the match is worked out again and stamped with the revision it writes",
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
      | ColumnNotFound
      | DraftBusy
      | RevisionAhead
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      ImportStore | TestApiNeeds<"imports" | "items">
    > {
      const { client, view, params, other, store } = yield* staged
      // Marcus leaves row 3 out once Dana's match has read the import and is about to send its batch.
      yield* around([
        {
          after: O.none(),
          before: marcusSaves(store, view.id, { "row-3": { out: true } }).pipe(Effect.orDie, O.some)
        },
        { before: O.none(), after: O.none() }
      ])
      const matched = yield* client.imports
        .match({ params, payload: { field: "unitCost", column: O.some(other.index) } })
        .pipe(as("mem_dana"))
      // Two batches: the first found the draft moved on, the second is the match worked out again.
      expect(MutableRef.get(sent)).toBe(2)
      // Two revisions on: Marcus's save, then the match; the choice names the match's own.
      expect(matched.revision).toBe(view.revision + 2)
      expect(
        O.map(
          A.findFirst(matched.choices, (choice) => choice.field === "unitCost"),
          (choice) => choice.at
        )
      ).toEqual(O.some(view.revision + 2))
      // Marcus's screen took his own save's picture and never saw the match: he accepts row 55's cost on it.
      const saved = yield* client.imports
        .decide({
          params,
          payload: SaveRequest.make({
            over: {},
            madeOn: { "row-55": view.revision + 1 },
            set: { "row-55": decisionFromFlags({ accepted: ["unitCost"] }) },
            clear: []
          })
        })
        .pipe(as("mem_marcus"))
      expect(saved.notApplied).toEqual([{ rowId: "row-55", field: "unitCost", kind: "Accept" }])
      const after = yield* client.imports.get({ query: { row: [] }, params }).pipe(as("mem_marcus"))
      expect([R.get(after.decisions, "row-55"), R.get(after.decisions, "row-3")]).toEqual([
        O.some(decisionFromFlags({})),
        O.some(decisionFromFlags({ out: true }))
      ])
    })
  )

  it.effect(
    "a match between a save's check and its write: the save is checked again, and its accept is named and not applied",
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
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      ImportStore | TestApiNeeds<"imports" | "items">
    > {
      const { client, view, params, other } = yield* staged
      // Dana's match lands once Marcus's save has been checked against the choices and is about to be written.
      yield* putBetween("Decide", (inner) =>
        Effect.flatMap(inner.find(view.id, prairie), (draft) => {
          const valueOption = draft
          assertTrue(O.isSome(valueOption), "expected value to be present")
          const value = valueOption.value
          return inner.matchColumn(
            value,
            danaAsMember,
            { field: "unitCost", column: O.some(other.index) },
            "unit cost",
            noComparison
          )
        })
      )
      const saved = yield* client.imports
        .decide({
          params,
          payload: SaveRequest.make({
            over: {},
            madeOn: { "row-55": view.revision },
            set: { "row-55": decisionFromFlags({ accepted: ["unitCost"] }) },
            clear: []
          })
        })
        .pipe(as("mem_marcus"))
      expect(saved.notApplied).toEqual([{ rowId: "row-55", field: "unitCost", kind: "Accept" }])
      const after = yield* client.imports.get({ query: { row: [] }, params }).pipe(as("mem_marcus"))
      expect(R.get(after.decisions, "row-55")).toEqual(O.some(decisionFromFlags({})))
      expect(after.revision).toBe(saved.revision)
    })
  )

  it.effect(
    "a save between the match's read and its batch, on a row the match takes back: the save stands, and the take-back lands with the match's own batch",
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
      | ColumnNotFound
      | DraftBusy
      | RevisionAhead
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      ImportStore | TestApiNeeds<"imports" | "items">
    > {
      const { client, view, params, other, store } = yield* staged
      // Dana had accepted row 55's cost on the staged picture.
      yield* client.imports
        .decide({
          params,
          payload: SaveRequest.make({
            over: {},
            madeOn: { "row-55": view.revision },
            set: flags({ "row-55": { accepted: ["unitCost"] } }),
            clear: []
          })
        })
        .pipe(as("mem_dana"))
      // What row 55 holds right after each of the match's batches.
      const seen = MutableRef.make<ReadonlyArray<unknown>>([])
      const look = Effect.orDie(
        Effect.map(client.imports.get({ query: { row: [] }, params }).pipe(as("mem_marcus")), (now) =>
          MutableRef.update(seen, (all) => [...all, R.get(now.decisions, "row-55")])
        )
      )
      // Marcus leaves row 55 out once Dana's match has read the import (his screen still holds her accept).
      yield* around([
        {
          before: marcusSaves(store, view.id, { "row-55": { out: true, accepted: ["unitCost"] } }).pipe(
            Effect.orDie,
            O.some
          ),
          after: O.some(look)
        },
        { before: O.none(), after: O.some(look) }
      ])
      yield* client.imports
        .match({ params, payload: { field: "unitCost", column: O.some(other.index) } })
        .pipe(as("mem_dana"))
      // The first batch wrote nothing over his save; the second took the accept out of the row as he left it.
      expect(MutableRef.get(seen)).toEqual([
        O.some(decisionFromFlags({ out: true, accepted: ["unitCost"] })),
        O.some(decisionFromFlags({ out: true }))
      ])
      const after = yield* client.imports.get({ query: { row: [] }, params }).pipe(as("mem_marcus"))
      expect(R.get(after.decisions, "row-55")).toEqual(O.some(decisionFromFlags({ out: true })))
    })
  )

  it.effect(
    "a save between the match's read and its batch, on rows of every kind the match takes back: every leave-out stands, every take-back is named",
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
      | ColumnNotFound
      | DraftBusy
      | RevisionAhead
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      ImportStore | TestApiNeeds<"imports" | "items">
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "items"])
      const store = yield* ImportStore
      // Rows 3 and 4 share a SKU; row 5's unit is "each". The SKU will read the unit's column, which moves the unit.
      const table = tableOf(
        [
          { ...item, sku: "AAA-0001", name: "Oak Crate", unit_cost: "1" },
          { ...item, sku: "BBB-0001", name: "Twin A", unit_cost: "1" },
          { ...item, sku: "BBB-0001", name: "Twin B", unit_cost: "2" },
          { ...item, sku: "CCC-0001", name: "Hemp Rope", uom: "each", unit_cost: "4" }
        ],
        "kinds.csv"
      )
      const view = yield* upload({ client, table }).pipe(as("mem_marcus"))
      const params = { id: view.id }
      const set = flags({
        "row-2": { stored: "Replace", accepted: ["uom"] },
        "row-3": { kept: true },
        "row-5": { reverted: ["uom"] }
      })
      yield* client.imports
        .decide({
          params,
          payload: SaveRequest.make({ over: {}, madeOn: R.map(set, () => view.revision), set, clear: [] })
        })
        .pipe(as("mem_dana"))
      yield* around([
        {
          after: O.none(),
          before: marcusSaves(store, view.id, {
            "row-2": { out: true, stored: "Replace", accepted: ["uom"] },
            "row-3": { out: true, kept: true },
            "row-5": { out: true, reverted: ["uom"] }
          }).pipe(Effect.orDie, O.some)
        },
        { before: O.none(), after: O.none() }
      ])
      const matched = yield* client.imports
        .match({ params, payload: { field: "sku", column: O.some(column("uom")) } })
        .pipe(as("mem_dana"))
      expect(MutableRef.get(sent)).toBe(2)
      const out = O.some(decisionFromFlags({ out: true }))
      expect(A.map(["row-2", "row-3", "row-5"], (row) => R.get(matched.decisions, row))).toEqual([out, out, out])
      expect(A.map(matched.takenBack, (entry) => [entry.field, entry.kind, entry.rows])).toEqual([
        ["sku", "Stored", ["row-2"]],
        ["sku", "Twin", ["row-3"]],
        ["uom", "Accept", ["row-2"]],
        ["uom", "Undo", ["row-5"]]
      ])
    })
  )

  it.effect(
    "a stored item taken back between the match's read and its batch: the match is judged again against the items as they are",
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
      | ColumnNotFound
      | DraftBusy
      | RevisionAhead
      | DraftMoved
      | AcceptsTakenBack
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports" | "items">
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "items"])
      // Two items stocked by a first import. In the file, row 3's cost reads 9.00 under "unit_cost" (the stored item
      // says 3) and 3 under "List cost": a Replace on it is taken back when the cost is matched to "List cost".
      const stocked = yield* upload({
        client,
        table: tableOf(
          [
            { ...item, sku: "AAA-0001", name: "Oak Crate", unit_cost: "12.50" },
            { ...item, sku: "AAA-0002", name: "Steel Bolt", unit_cost: "3" }
          ],
          "stocked.csv"
        )
      }).pipe(as("mem_marcus"))
      const confirmed = yield* client.imports
        .commit({
          params: { id: stocked.id },
          payload: ConfirmRequest.make({
            ...pressed(stocked),
            revision: stocked.revision,
            madeOn: {},
            set: {},
            clear: []
          })
        })
        .pipe(as("mem_marcus"))
      const view = yield* upload({
        client,
        table: tableOf(
          [
            { ...item, sku: "AAA-0001", name: "Oak Crate", unit_cost: "99.00", "List cost": "99.00" },
            { ...item, sku: "AAA-0002", name: "Steel Bolt", unit_cost: "9.00", "List cost": "3" }
          ],
          "reviewed.csv"
        )
      }).pipe(as("mem_marcus"))
      const params = { id: view.id }
      yield* client.imports
        .decide({
          params,
          payload: SaveRequest.make({
            over: {},
            madeOn: { "row-3": view.revision },
            set: flags({ "row-3": { stored: "Replace" } }),
            clear: []
          })
        })
        .pipe(as("mem_marcus"))
      // Once Dana's match has asked the review (the stored item was there), the first import is taken back: no item
      // is stored for row 3 any more, so the cost's column cannot change how it compares.
      yield* around([
        {
          after: O.none(),
          before: client.imports
            .takeBack({ params: { id: stocked.id }, payload: takeBackOf(confirmed) })
            .pipe(as("mem_marcus"), Effect.orDie, O.some)
        },
        { before: O.none(), after: O.none() }
      ])
      const matched = yield* client.imports
        .match({ params, payload: { field: "unitCost", column: O.some(column("List cost")) } })
        .pipe(as("mem_dana"))
      expect(MutableRef.get(sent)).toBe(2)
      expect([R.get(matched.decisions, "row-3"), matched.takenBack]).toEqual([
        O.some(decisionFromFlags({ stored: "Replace" })),
        []
      ])
    })
  )

  it.effect(
    "a save on another row and an item stocked between the match's read and its batch: what the first try answered stands",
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
      | ColumnNotFound
      | DraftBusy
      | RevisionAhead
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      ImportStore | TestApiNeeds<"imports" | "items">
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "items"])
      const store = yield* ImportStore
      const stocking = yield* upload({
        client,
        table: tableOf([{ ...item, sku: "GGG-0001", name: "Brass Hinge", unit_cost: "3" }], "held-stocking.csv")
      }).pipe(as("mem_marcus"))
      // Nothing is stocked under row 2's SKU; stocked at 3, "unit_cost" would compare otherwise than "List cost".
      const view = yield* upload({
        client,
        table: tableOf(
          [
            { ...item, sku: "GGG-0001", name: "Brass Hinge", unit_cost: "9.00", "List cost": "3" },
            { ...item, sku: "GGG-0002", name: "Oak Crate", unit_cost: "4" }
          ],
          "held.csv"
        )
      }).pipe(as("mem_marcus"))
      const params = { id: view.id }
      yield* client.imports
        .decide({
          params,
          payload: SaveRequest.make({ over: {}, madeOn: { "row-2": view.revision }, set: replace, clear: [] })
        })
        .pipe(as("mem_marcus"))
      // Once Dana's match has asked the review, the item is stocked and Marcus leaves row 3 out.
      const stock = client.imports
        .commit({
          params: { id: stocking.id },
          payload: ConfirmRequest.make({
            ...pressed(stocking),
            revision: stocking.revision,
            madeOn: {},
            set: {},
            clear: []
          })
        })
        .pipe(as("mem_marcus"))
      yield* around([
        {
          after: O.none(),
          before: Effect.andThen(stock, marcusSaves(store, view.id, { "row-3": { out: true } })).pipe(
            Effect.orDie,
            O.some
          )
        },
        { before: O.none(), after: O.none() }
      ])
      const matched = yield* client.imports
        .match({ params, payload: { field: "unitCost", column: O.some(column("List cost")) } })
        .pipe(as("mem_dana"))
      expect(MutableRef.get(sent)).toBe(2)
      expect([matched.takenBack, R.get(matched.decisions, "row-2"), R.get(matched.decisions, "row-3")]).toEqual([
        [],
        R.get(replace, "row-2"),
        O.some(decisionFromFlags({ out: true }))
      ])
    })
  )

  it.effect(
    "another person's match between the match's read and its batch: the answers start afresh, and a take-back its column causes is made",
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
      | ColumnNotFound
      | DraftBusy
      | RevisionAhead
      | DraftMoved
      | AcceptsTakenBack
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      ImportStore | TestApiNeeds<"imports" | "items">
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "items"])
      const store = yield* ImportStore
      const stocking = yield* upload({
        client,
        table: tableOf([{ ...item, sku: "HHH-0001", name: "Brass Hinge", unit_cost: "3" }], "afresh-stocking.csv")
      }).pipe(as("mem_marcus"))
      yield* client.imports
        .commit({
          params: { id: stocking.id },
          payload: ConfirmRequest.make({
            ...pressed(stocking),
            revision: stocking.revision,
            madeOn: {},
            set: {},
            clear: []
          })
        })
        .pipe(as("mem_marcus"))
      // Row 2 compares the same under "unit_cost" and "Net cost"; "List cost" says otherwise.
      const view = yield* upload({
        client,
        table: tableOf(
          [
            {
              ...item,
              sku: "HHH-0001",
              name: "Brass Hinge XL",
              unit_cost: "3",
              "List cost": "9.00",
              "Net cost": "3"
            }
          ],
          "afresh.csv"
        )
      }).pipe(as("mem_marcus"))
      const params = { id: view.id }
      yield* client.imports
        .decide({
          params,
          payload: SaveRequest.make({ over: {}, madeOn: { "row-2": view.revision }, set: replace, clear: [] })
        })
        .pipe(as("mem_marcus"))
      // Once Dana's match has asked the review, Marcus matches the cost to "List cost" and decides the Replace again.
      const theirs = client.imports
        .match({ params, payload: { field: "unitCost", column: O.some(column("List cost")) } })
        .pipe(as("mem_marcus"))
      yield* around([
        {
          after: O.none(),
          before: Effect.andThen(theirs, marcusSaves(store, view.id, { "row-2": { stored: "Replace" } })).pipe(
            Effect.orDie,
            O.some
          )
        },
        { before: O.none(), after: O.none() }
      ])
      const matched = yield* client.imports
        .match({ params, payload: { field: "unitCost", column: O.some(column("Net cost")) } })
        .pipe(as("mem_dana"))
      expect(MutableRef.get(sent)).toBe(2)
      expect(R.get(matched.decisions, "row-2")).toEqual(O.some(decisionFromFlags({})))
      expect(A.map(matched.takenBack, (entry) => [entry.by, entry.field, entry.kind, entry.rows])).toEqual([
        ["Marcus Oyelaran", "unitCost", "Stored", ["row-2"]],
        ["Dana Whitfield", "unitCost", "Stored", ["row-2"]]
      ])
    })
  )

  it.effect(
    "a match overtaken on every try: refused with DraftBusy after `draftTries` batches, nothing written",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
      | FileProblem
      | Forbidden
      | NotSignedIn
      | StorageUnavailable
      | ImportView
      | UploadNotFound
      | ImportNotFound
      | DraftBusy
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      ImportStore | TestApiNeeds<"imports" | "items">
    > {
      const { client, view, params, other, store } = yield* staged
      // Before each of the match's batches, Marcus changes row 3 again.
      yield* around(
        A.makeBy(draftTries, (index) => ({
          after: O.none(),
          before: marcusSaves(store, view.id, { "row-3": { edits: { name: `Copper Plate ${index}` } } }).pipe(
            Effect.orDie,
            O.some
          )
        }))
      )
      const refused = yield* Effect.flip(
        client.imports
          .match({ params, payload: { field: "unitCost", column: O.some(other.index) } })
          .pipe(as("mem_dana"))
      )
      expect([S.is(DraftBusy)(refused), MutableRef.get(sent)]).toEqual([true, draftTries])
      const after = yield* client.imports.get({ query: { row: [] }, params }).pipe(as("mem_marcus"))
      expect([after.revision, A.some(after.choices, (choice) => choice.field === "unitCost")]).toEqual([
        view.revision + draftTries,
        false
      ])
    })
  )

  it.effect(
    "a stored item created between a save's judgement and its write: the save is worked out again, and the item takes nothing back",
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
      | ColumnNotFound
      | DraftBusy
      | RevisionAhead
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      TestApiNeeds<"items" | "imports">
    > {
      const { client, view, params, stock } = yield* judgedAgainst("EEE-0001")
      // Once Marcus's save has been judged (nothing stored under EEE-0001: the Replace stands) and is about to be
      // written, the stocking import is confirmed.
      yield* around([
        { after: O.none(), before: O.some(stock) },
        { before: O.none(), after: O.none() }
      ])
      const saved = yield* client.imports
        .decide({
          params,
          payload: SaveRequest.make({ over: {}, madeOn: { "row-2": view.revision }, set: replace, clear: [] })
        })
        .pipe(as("mem_marcus"))
      // Two batches: the first found an item it was not judged against, the second is the save worked out again.
      // Only an item changed, not a column: what the first try found stands, and the Replace with it.
      expect([MutableRef.get(sent), saved.notApplied]).toEqual([2, []])
      const after = yield* client.imports.get({ query: { row: [] }, params }).pipe(as("mem_marcus"))
      expect(R.get(after.decisions, "row-2")).toEqual(R.get(replace, "row-2"))
    })
  )

  it.effect(
    "a stored item created between a confirm's judgement and its batch: the confirm is worked out again, the item takes nothing back, and it is imported",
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
      | ColumnNotFound
      | DraftBusy
      | RevisionAhead
      | DraftMoved
      | AcceptsTakenBack
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      TestApiNeeds<"items" | "imports">
    > {
      const { client, view, params, matched, stock } = yield* judgedAgainst("EEE-0002")
      const seen = MutableRef.make("")
      const look = Effect.orDie(
        Effect.map(client.imports.get({ query: { row: [] }, params }).pipe(as("mem_marcus")), (now) =>
          MutableRef.set(seen, now.status)
        )
      )
      yield* around([{ before: O.some(stock), after: O.some(look) }])
      const confirmed = yield* client.imports
        .commit({
          params,
          payload: ConfirmRequest.make({
            ...pressed(matched),
            revision: matched.revision,
            madeOn: { "row-2": view.revision },
            set: replace,
            clear: []
          })
        })
        .pipe(as("mem_marcus"))
      // The first batch wrote nothing (the import still open right after it); the confirm worked out again did.
      expect([MutableRef.get(seen), confirmed.status, confirmed.takenBack]).toEqual(["Open", "Imported", []])
    })
  )

  it.effect(
    "the confirm's judgement reads item X, X is edited, the confirm is worked out again: nothing is taken back, and X is replaced as edited",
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
      | ColumnNotFound
      | DraftBusy
      | RevisionAhead
      | DraftMoved
      | AcceptsTakenBack
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports" | "items">
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "items"])
      // X is stocked at 3 by a first import. In the file, row 2 names it otherwise and costs 3 under both columns.
      const stocking = yield* upload({
        client,
        table: tableOf([{ ...item, sku: "XXX-0001", name: "Brass Hinge", unit_cost: "3" }], "x-stocked.csv")
      }).pipe(as("mem_marcus"))
      yield* client.imports
        .commit({
          params: { id: stocking.id },
          payload: ConfirmRequest.make({
            ...pressed(stocking),
            revision: stocking.revision,
            madeOn: {},
            set: {},
            clear: []
          })
        })
        .pipe(as("mem_marcus"))
      const view = yield* upload({
        client,
        table: tableOf(
          [{ ...item, sku: "XXX-0001", name: "Brass Hinge XL", unit_cost: "3", "List cost": "3.00" }],
          "x-judged.csv"
        )
      }).pipe(as("mem_marcus"))
      const params = { id: view.id }
      const matched = yield* client.imports
        .match({ params, payload: { field: "unitCost", column: O.some(column("List cost")) } })
        .pipe(as("mem_dana"))
      const listed = yield* client.items.list().pipe(as("mem_marcus"))
      const storedOption = A.findFirst(listed, (found) => found.sku === "XXX-0001")
      assertTrue(O.isSome(storedOption), "expected stored to be present")
      const stored = storedOption.value
      // Once Marcus's confirm has read X (the cost reads 3 under either column: the Replace stands) and is about
      // to be written, Dana edits X on the Items page.
      const edit = Effect.orDie(
        client.items
          .edit({
            params: { id: stored.id },
            payload: ItemEdit.make({
              revision: stored.revision,
              name: "Brass Hinge, edited",
              description: stored.description,
              category: stored.category,
              uom: stored.uom,
              unitCost: stored.unitCost,
              quantityOnHand: stored.quantityOnHand,
              reorderPoint: stored.reorderPoint,
              stocking: stored.stocking,
              lotTracked: stored.lotTracked,
              firstReceivedOn: stored.firstReceivedOn,
              aisleLabel: stored.aisleLabel
            })
          })
          .pipe(as("mem_dana"))
      )
      const seen = MutableRef.make("")
      const look = Effect.orDie(
        Effect.map(client.imports.get({ query: { row: [] }, params }).pipe(as("mem_marcus")), (now) =>
          MutableRef.set(seen, now.status)
        )
      )
      yield* around([{ before: O.some(edit), after: O.some(look) }])
      const confirmed = yield* client.imports
        .commit({
          params,
          payload: ConfirmRequest.make({
            ...pressed(matched),
            revision: matched.revision,
            madeOn: { "row-2": view.revision },
            set: replace,
            clear: []
          })
        })
        .pipe(as("mem_marcus"))
      // The first batch found X edited since it read it and wrote nothing; the confirm worked out again wrote.
      const confirmedResultOption = confirmed.result
      assertTrue(O.isSome(confirmedResultOption), "expected confirmedResult to be present")
      const confirmedResult = confirmedResultOption.value
      expect([MutableRef.get(seen), confirmed.status, confirmedResult.updated]).toEqual(["Open", "Imported", 1])
      const now = yield* client.items.list().pipe(as("mem_marcus"))
      const afterOption = A.findFirst(now, (found) => found.sku === "XXX-0001")
      assertTrue(O.isSome(afterOption), "expected after to be present")
      const after = afterOption.value
      expect(after.name).toBe("Brass Hinge XL")
    })
  )

  it.effect(
    "a suggestion stored between a save's judgement and its write: storing it moves no revision, and the save is still worked out again",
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
      | ColumnNotFound
      | DraftBusy
      | RevisionAhead
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      SuggestionStore | TestApiNeeds<"items" | "imports">
    > {
      const { client, view, params } = yield* judgedAgainst("EEE-0003")
      const suggestions = yield* SuggestionStore
      const stored = suggestionStored(suggestions, {
        importId: view.id,
        ids: {
          suggestion: "00000000-0000-4000-8000-000000000301",
          line: "00000000-0000-4000-8000-000000000302"
        }
      })
      yield* around([
        { after: O.none(), before: O.some(stored) },
        { before: O.none(), after: O.none() }
      ])
      const saved = yield* client.imports
        .decide({
          params,
          payload: SaveRequest.make({ over: {}, madeOn: { "row-2": view.revision }, set: replace, clear: [] })
        })
        .pipe(as("mem_marcus"))
      expect([MutableRef.get(sent), saved.notApplied]).toEqual([2, []])
    })
  )

  it.effect(
    "a suggestion stored between a confirm's judgement and its batch: the confirm is worked out again, and imported",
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
      | ColumnNotFound
      | DraftBusy
      | RevisionAhead
      | DraftMoved
      | AcceptsTakenBack
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      SuggestionStore | TestApiNeeds<"items" | "imports">
    > {
      const { client, view, params, matched } = yield* judgedAgainst("EEE-0004")
      const suggestions = yield* SuggestionStore
      const seen = MutableRef.make("")
      const look = Effect.orDie(
        Effect.map(client.imports.get({ query: { row: [] }, params }).pipe(as("mem_marcus")), (now) =>
          MutableRef.set(seen, now.status)
        )
      )
      const stored = suggestionStored(suggestions, {
        importId: view.id,
        ids: {
          suggestion: "00000000-0000-4000-8000-000000000303",
          line: "00000000-0000-4000-8000-000000000304"
        }
      })
      yield* around([{ before: O.some(stored), after: O.some(look) }])
      const confirmed = yield* client.imports
        .commit({
          params,
          payload: ConfirmRequest.make({
            ...pressed(matched),
            revision: matched.revision,
            madeOn: { "row-2": view.revision },
            set: replace,
            clear: []
          })
        })
        .pipe(as("mem_marcus"))
      // The first batch found a suggestion it had not read and wrote nothing; the confirm worked out again wrote.
      expect([MutableRef.get(seen), confirmed.status]).toEqual(["Open", "Imported"])
    })
  )

  it.effect(
    "a created row taken back between a save's judgement and its write, its item under a SKU typed on another row: the save is worked out again",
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
      | ColumnNotFound
      | DraftBusy
      | RevisionAhead
      | DraftMoved
      | AcceptsTakenBack
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports" | "items">
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "items"])
      const view = yield* upload({
        client,
        table: tableOf(
          [
            { ...item, sku: "FFF-0001", name: "Brass Hinge", unit_cost: "9.00", "List cost": "3" },
            { ...item, sku: "FFF-0002", name: "Oak Crate", unit_cost: "4" }
          ],
          "created.csv"
        )
      }).pipe(as("mem_marcus"))
      const params = { id: view.id }
      // Row 2 left out; row 3 imported under a SKU typed for it, which no question to the review looks up.
      const first = flags({ "row-2": { out: true }, "row-3": { edits: { sku: "TYP-0001" } } })
      yield* client.imports
        .commit({
          params,
          payload: ConfirmRequest.make({
            ...pressed(view),
            revision: view.revision,
            madeOn: R.map(first, () => view.revision),
            set: first,
            clear: []
          })
        })
        .pipe(as("mem_marcus"))
      const reopened = yield* client.imports.reopen({ params }).pipe(as("mem_marcus"))
      const matched = yield* client.imports
        .match({ params, payload: { field: "unitCost", column: O.some(column("List cost")) } })
        .pipe(as("mem_dana"))
      expect(matched.createdIds).toEqual(["row-3"])
      // Once Marcus's save of a Replace on row 2, made before the match, has been judged and is about to be written,
      // Dana takes the import's confirm back: row 3's item goes, and no item under a key the review read changes.
      yield* around([
        {
          after: O.none(),
          before: client.imports
            .takeBack({ params, payload: takeBackOf(matched) })
            .pipe(as("mem_dana"), Effect.orDie, O.some)
        },
        { before: O.none(), after: O.none() }
      ])
      yield* client.imports
        .decide({
          params,
          payload: SaveRequest.make({ over: {}, madeOn: { "row-2": reopened.revision }, set: replace, clear: [] })
        })
        .pipe(as("mem_marcus"))
      // Two batches: the first found the import's created rows otherwise than its judgement read them.
      expect(MutableRef.get(sent)).toBe(2)
      const after = yield* client.imports.get({ query: { row: [] }, params }).pipe(as("mem_marcus"))
      expect(after.createdIds).toEqual([])
    })
  )

  it.effect(
    "a suggestion stored between a save's judgement and its batch, and a column matched before its next try: the take-back the column causes is made",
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
      | ColumnNotFound
      | DraftBusy
      | RevisionAhead
      | DraftMoved
      | AcceptsTakenBack
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports" | "items"> | SuggestionStore
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "items"])
      const suggestions = yield* SuggestionStore
      const stocking = yield* upload({
        client,
        table: tableOf([{ ...item, sku: "JJJ-0001", name: "Brass Hinge", unit_cost: "3" }], "next-stocking.csv")
      }).pipe(as("mem_marcus"))
      yield* client.imports
        .commit({
          params: { id: stocking.id },
          payload: ConfirmRequest.make({
            ...pressed(stocking),
            revision: stocking.revision,
            madeOn: {},
            set: {},
            clear: []
          })
        })
        .pipe(as("mem_marcus"))
      // Row 2 compares the same under "unit_cost" and "List cost"; "Net cost" says otherwise.
      const view = yield* upload({
        client,
        table: tableOf(
          [{ ...item, sku: "JJJ-0001", name: "Brass Hinge XL", unit_cost: "3", "List cost": "3", "Net cost": "9.00" }],
          "next.csv"
        )
      }).pipe(as("mem_marcus"))
      const params = { id: view.id }
      const match = (heading: (typeof headings)[number]) =>
        client.imports
          .match({ params, payload: { field: "unitCost", column: O.some(column(heading)) } })
          .pipe(as("mem_dana"))
      yield* match("List cost")
      yield* around([
        {
          before: O.some(
            suggestionStored(suggestions, {
              importId: view.id,
              ids: {
                suggestion: "00000000-0000-4000-8000-000000000305",
                line: "00000000-0000-4000-8000-000000000306"
              }
            })
          ),
          after: match("Net cost").pipe(Effect.orDie, O.some)
        },
        { before: O.none(), after: O.none() }
      ])
      const saved = yield* client.imports
        .decide({
          params,
          payload: SaveRequest.make({ over: {}, madeOn: { "row-2": view.revision }, set: replace, clear: [] })
        })
        .pipe(as("mem_marcus"))
      expect([MutableRef.get(sent), saved.notApplied]).toEqual([
        2,
        [{ rowId: "row-2", field: "unitCost", kind: "Stored" }]
      ])
      const after = yield* client.imports.get({ query: { row: [] }, params }).pipe(as("mem_marcus"))
      expect(R.get(after.decisions, "row-2")).toEqual(O.some(decisionFromFlags({})))
    })
  )

  it.effect(
    "an item stocked between the match's read and its batch, and the same Replace taken back and made again: the one made again is taken back, the one that stood is not",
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
      | ColumnNotFound
      | DraftBusy
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      ImportStore | TestApiNeeds<"imports" | "items">
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "items"])
      const store = yield* ImportStore
      const stocking = yield* upload({
        client,
        table: tableOf(
          [
            { ...item, sku: "KKK-0001", name: "Brass Hinge", unit_cost: "3" },
            { ...item, sku: "KKK-0002", name: "Oak Crate", unit_cost: "4" }
          ],
          "again-stocking.csv"
        )
      }).pipe(as("mem_marcus"))
      // Nothing is stocked under either SKU; stocked, "unit_cost" would compare otherwise than "List cost".
      const view = yield* upload({
        client,
        table: tableOf(
          [
            { ...item, sku: "KKK-0001", name: "Brass Hinge", unit_cost: "9.00", "List cost": "3" },
            { ...item, sku: "KKK-0002", name: "Oak Crate", unit_cost: "9.00", "List cost": "4" }
          ],
          "again.csv"
        )
      }).pipe(as("mem_marcus"))
      const params = { id: view.id }
      yield* marcusSaves(store, view.id, { "row-2": { stored: "Replace" }, "row-3": { stored: "Replace" } })
      const stock = client.imports
        .commit({
          params: { id: stocking.id },
          payload: ConfirmRequest.make({
            ...pressed(stocking),
            revision: stocking.revision,
            madeOn: {},
            set: {},
            clear: []
          })
        })
        .pipe(as("mem_marcus"))
      // Once Dana's match has asked the review, Marcus sees the item and presses row 2's Replace again, by way of Keep.
      yield* around([
        {
          after: O.none(),
          before: O.some(
            stock.pipe(
              Effect.andThen(marcusSaves(store, view.id, { "row-2": { stored: "Keep" } })),
              Effect.andThen(marcusSaves(store, view.id, { "row-2": { stored: "Replace" } })),
              Effect.orDie
            )
          )
        },
        { before: O.none(), after: O.none() }
      ])
      const matched = yield* client.imports
        .match({ params, payload: { field: "unitCost", column: O.some(column("List cost")) } })
        .pipe(as("mem_dana"))
      expect(MutableRef.get(sent)).toBe(2)
      expect([R.get(matched.decisions, "row-2"), R.get(matched.decisions, "row-3")]).toEqual([
        O.some(decisionFromFlags({})),
        O.some(decisionFromFlags({ stored: "Replace" }))
      ])
      expect(A.map(matched.takenBack, (entry) => [entry.kind, entry.rows])).toEqual([["Stored", ["row-2"]]])
    })
  )

  /** Dana's save of row 3's leave-out, which waited over no decision, and of row 4's, which did not wait. */
  const waited = (view: { readonly revision: number }) =>
    SaveRequest.make({
      madeOn: { "row-3": view.revision, "row-4": view.revision },
      set: flags({ "row-3": { edits: { name: "Copper Plate" } }, "row-4": { out: true } }),
      clear: [],
      over: { "row-3": [O.none()] }
    })

  it.effect(
    "a colleague's decision between a save's comparison of a row that waited and its batch: compared again, named with theirs, the other row written",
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
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      ImportStore | TestApiNeeds<"imports" | "items">
    > {
      const { client, view, params, store } = yield* staged
      yield* around([
        {
          after: O.none(),
          before: marcusSaves(store, view.id, { "row-3": { out: true } }).pipe(Effect.orDie, O.some)
        },
        { before: O.none(), after: O.none() }
      ])
      const saved = yield* client.imports.decide({ params, payload: waited(view) }).pipe(as("mem_dana"))
      // Two batches: the first found the draft moved on and wrote nothing, not the other row either.
      expect([MutableRef.get(sent), saved.decidedSince, saved.revision]).toEqual([
        2,
        [{ rowId: "row-3", theirs: O.some(decisionFromFlags({ out: true })) }],
        view.revision + 2
      ])
      const after = yield* client.imports.get({ query: { row: [] }, params }).pipe(as("mem_marcus"))
      expect([R.get(after.decisions, "row-3"), R.get(after.decisions, "row-4")]).toEqual([
        O.some(decisionFromFlags({ out: true })),
        O.some(decisionFromFlags({ out: true }))
      ])
    })
  )

  it.effect(
    "a match between a save's comparison of a row that waited and its batch: compared again, and written",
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
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      ImportStore | TestApiNeeds<"imports" | "items">
    > {
      const { client, view, params, other } = yield* staged
      const match = client.imports
        .match({ params, payload: { field: "unitCost", column: O.some(other.index) } })
        .pipe(as("mem_marcus"))
      yield* around([
        { after: O.none(), before: match.pipe(Effect.orDie, O.some) },
        { before: O.none(), after: O.none() }
      ])
      const saved = yield* client.imports.decide({ params, payload: waited(view) }).pipe(as("mem_dana"))
      expect([MutableRef.get(sent), saved.decidedSince, saved.changed]).toEqual([2, [], true])
    })
  )

  it.effect(
    "a confirm between a save's comparison of a row that waited and its batch: refused, and nothing of it written",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | S.SchemaError
      | FileProblem
      | Forbidden
      | NotSignedIn
      | StorageUnavailable
      | UploadNotFound
      | ImportNotFound
      | DraftBusy
      | {
          readonly revision: number
          readonly changed: boolean
          readonly notApplied: readonly StaleAccept[]
          readonly decidedSince: readonly DecidedSince[]
        }
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      ImportStore | TestApiNeeds<"imports" | "items">
    > {
      const { client, view, params } = yield* staged
      const confirm = client.imports
        .commit({
          params,
          payload: ConfirmRequest.make({ ...pressed(view), revision: view.revision, madeOn: {}, set: {}, clear: [] })
        })
        .pipe(as("mem_marcus"))
      yield* around([
        { after: O.none(), before: confirm.pipe(Effect.orDie, O.some) },
        { before: O.none(), after: O.none() }
      ])
      const refused = yield* Effect.flip(client.imports.decide({ params, payload: waited(view) }).pipe(as("mem_dana")))
      expect(S.is(AlreadyImported)(refused)).toBe(true)
      const after = yield* client.imports.get({ query: { row: [] }, params }).pipe(as("mem_marcus"))
      expect([R.get(after.decisions, "row-3"), R.get(after.decisions, "row-4")]).toEqual([O.none(), O.none()])
    })
  )

  it.effect(
    "a save of rows that waited overtaken on every try: refused with DraftBusy after `draftTries` batches, nothing written; a live one is not",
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
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      ImportStore | TestApiNeeds<"imports" | "items">
    > {
      const { client, view, params, store } = yield* staged
      const overtaking = A.makeBy(draftTries, (index) => ({
        after: O.none(),
        before: marcusSaves(store, view.id, { "row-5": { edits: { name: `Plate ${index}` } } }).pipe(
          Effect.orDie,
          O.some
        )
      }))
      yield* around(overtaking)
      const refused = yield* Effect.flip(client.imports.decide({ params, payload: waited(view) }).pipe(as("mem_dana")))
      expect([S.is(DraftBusy)(refused), MutableRef.get(sent)]).toEqual([true, draftTries])
      const after = yield* client.imports.get({ query: { row: [] }, params }).pipe(as("mem_marcus"))
      expect([R.get(after.decisions, "row-3"), R.get(after.decisions, "row-4")]).toEqual([O.none(), O.none()])
      yield* around([
        {
          after: O.none(),
          before: marcusSaves(store, view.id, { "row-5": { out: true } }).pipe(Effect.orDie, O.some)
        },
        { before: O.none(), after: O.none() }
      ])
      const saved = yield* client.imports
        .decide({ params, payload: SaveRequest.make({ ...waited(view), over: {} }) })
        .pipe(as("mem_dana"))
      expect([saved.changed, MutableRef.get(sent)]).toEqual([true, 1])
    })
  )

  it.effect(
    "a colleague's save of exactly what is stored between a save's comparison of a row that waited and its batch: it moves no revision, and the save is compared again",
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
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      ImportStore | TestApiNeeds<"imports" | "items">
    > {
      const { client, view, params, store } = yield* staged
      const first = yield* marcusSaves(store, view.id, { "row-5": { out: true } })
      const again = marcusSaves(store, view.id, { "row-5": { out: true } })
      yield* around([
        { after: O.none(), before: again.pipe(Effect.orDie, O.some) },
        { before: O.none(), after: O.none() }
      ])
      const saved = yield* client.imports.decide({ params, payload: waited(view) }).pipe(as("mem_dana"))
      // Two batches: the first found another save since its comparison, though the draft's revision had not moved.
      expect([first, MutableRef.get(sent), saved.decidedSince, saved.changed]).toEqual([
        Decided.cases.Saved.make({ revision: view.revision + 1, changed: true }),
        2,
        [],
        true
      ])
    })
  )

  // Each of the two below starts by finding nothing waiting, then leaves everything waiting, as a test that failed
  // before its batches ran would: whichever runs second, in any order, shows that what the other left was cleared.
  it.effect("a test starts with nothing waiting, and may leave entries, a count and a stand-in behind (one)", () =>
    Effect.sync(() => {
      expect(waitingNow()).toEqual([0, 0, false, false])
      leaveEverythingWaiting()
    })
  )

  it.effect("a test starts with nothing waiting, and may leave entries, a count and a stand-in behind (two)", () =>
    Effect.sync(() => {
      expect(waitingNow()).toEqual([0, 0, false, false])
      leaveEverythingWaiting()
    })
  )
})

layer(App)("a take-back of the import itself between a save's comparison of a row that waited and its batch", (it) => {
  it.effect(
    "compared again, and judged by what the match took back, not by the items the take-back changed",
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
      | ColumnNotFound
      | DraftBusy
      | RevisionAhead
      | DraftMoved
      | AcceptsTakenBack
      | BadRequestProblem
      | RequestRejected
      | InternalServerErrorProblem
      | CrossSiteRequest
      | HttpClientError,
      // literal-case: HttpApi group names.
      TestApiNeeds<"imports" | "items">
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "items"])
      const confirmed = (shown: ImportView) =>
        client.imports.commit({
          params: { id: shown.id },
          payload: ConfirmRequest.make({ ...pressed(shown), revision: shown.revision, madeOn: {}, set: {}, clear: [] })
        })
      const stocking = yield* upload({
        client,
        table: tableOf([{ ...item, sku: "CCC-0001", name: "Jute Sack", unit_cost: "5" }], "sack-stock.csv")
      }).pipe(as("mem_marcus"))
      yield* confirmed(stocking).pipe(as("mem_marcus"))
      // The sack reads 5 under "unit_cost" and 7 under "Net cost"; the burlap sack is created by the confirm below.
      const view = yield* upload({
        client,
        table: tableOf(
          [
            { ...item, sku: "CCC-0001", name: "Jute Sack", unit_cost: "5", "Net cost": "7" },
            { ...item, sku: "DDD-0001", name: "Burlap Sack", unit_cost: "2" }
          ],
          "sacks.csv"
        )
      }).pipe(as("mem_marcus"))
      const params = { id: view.id }
      yield* confirmed(view).pipe(as("mem_marcus"))
      const open = yield* client.imports.reopen({ params }).pipe(as("mem_marcus"))
      const mine = decisionFromFlags({ stored: "Replace", edits: { name: "Sack" } })
      yield* client.imports
        .decide({
          params,
          payload: SaveRequest.make({ over: {}, madeOn: { "row-2": open.revision }, set: { "row-2": mine }, clear: [] })
        })
        .pipe(as("mem_dana"))
      const match = yield* client.imports
        .match({ params, payload: { field: "unitCost", column: O.some(column("Net cost")) } })
        .pipe(as("mem_marcus"))
      const takeBack = client.imports.takeBack({ params, payload: takeBackOf(match) }).pipe(as("mem_marcus"))
      yield* around([
        { after: O.none(), before: takeBack.pipe(Effect.orDie, O.some) },
        { before: O.none(), after: O.none() }
      ])
      const saved = yield* client.imports
        .decide({
          params,
          payload: SaveRequest.make({
            madeOn: { "row-2": open.revision },
            set: flags({ "row-2": { out: true } }),
            clear: [],
            over: { "row-2": [O.none(), O.some(mine)] }
          })
        })
        .pipe(as("mem_dana"))
      const sentBySave = MutableRef.get(sent)
      const after = yield* client.imports.get({ query: { row: [] }, params }).pipe(as("mem_marcus"))
      // Two batches: the first found the draft moved on by the take-back and wrote nothing.
      expect([sentBySave, saved.decidedSince, after.createdRows, after.status]).toEqual([2, [], [], "Open"])
      expect(R.get(after.decisions, "row-2")).toEqual(O.some(decisionFromFlags({ out: true })))
    })
  )
})
