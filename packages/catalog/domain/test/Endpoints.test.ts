/**
 * The catalog's endpoints over its in-memory twins: what the screens rely on, with no SQL and no HTTP. The same
 * scenarios run on D1 through HTTP in the app's Imports, TakeBack, Suggestions and Assistant slow tests.
 *
 * @packageDocumentation
 */

import { describe, expect, layer } from "@effect/vitest"
import { assertFailure, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as TestSchema from "effect/testing/TestSchema"

import { ViewRequest } from "@inventory/catalog-contract/Assistant/View.payload"
import { ViewRefusal } from "@inventory/catalog-contract/Assistant/View.read"
import { CatalogColumn } from "@inventory/catalog-contract/Assistant/values/CatalogColumn.value"
import type { ColumnCatalog } from "@inventory/catalog-contract/Assistant/values/ColumnCatalog.value"
import type { ItemNotFound } from "@inventory/catalog-contract/Catalog.contract"
import { ItemChanged, ItemQueryParams } from "@inventory/catalog-contract/Catalog.contract"
import { ConfirmRequest, SaveRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView, SuggestOutcome } from "@inventory/catalog-contract/Import/Import.read"
import type { ImportKept, UploadNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import {
  AcceptsTakenBack,
  AlreadyImported,
  ColumnNotFound,
  DraftBusy,
  DraftMoved,
  ImportNotFound,
  RevisionAhead
} from "@inventory/catalog-contract/Import/Import.rejection"
import { englishSuggestionLine } from "@inventory/catalog-contract/Import/Suggestion.catalog"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import type { DecidedSince } from "@inventory/catalog-contract/Import/values/DecidedSince.value"
import { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import { ProposalReading } from "@inventory/catalog-contract/Import/values/Proposal.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import type { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
import { SuggestionAnswer } from "@inventory/catalog-contract/Import/values/SuggestionAnswer.value"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import type { AnswerSchema, AnswererShape, ModelAnswered } from "@inventory/catalog-domain/Answer/Answerer.port"
import { Answerer, ScriptedAnswer } from "@inventory/catalog-domain/Answer/Answerer.port"
import type { ModelAllowanceShape } from "@inventory/catalog-domain/Answer/ModelAllowance.port"
import { ModelAllowance, memoryUsedUpWords } from "@inventory/catalog-domain/Answer/ModelAllowance.port"
import { AllowanceAnswer } from "@inventory/catalog-domain/Answer/values/AllowanceAnswer.value"
import type { ModelQuestion } from "@inventory/catalog-domain/Answer/values/ModelQuestion.value"
import { assistantEndpoints } from "@inventory/catalog-domain/Assistant/Assistant.handler"
import { tooLarge, usedUpSentence } from "@inventory/catalog-domain/Assistant/Assistant.handler"
import type { AssistantLog } from "@inventory/catalog-domain/Assistant/AssistantLog.port"
import { CatalogMemoryRef, catalogMemory, catalogMemoryWith } from "@inventory/catalog-domain/Catalog.memory"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStore, draftTries } from "@inventory/catalog-domain/Import/ImportStore.port"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import type { ConfirmWrite } from "@inventory/catalog-domain/Import/values/ConfirmWrite.value"
import type { Confirmed } from "@inventory/catalog-domain/Import/values/Confirmed.value"
import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import { noItemsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
import { TakeBackCounts } from "@inventory/catalog-domain/Import/values/TakeBackCounts.value"
import type { ItemStore } from "@inventory/catalog-domain/Item/ItemStore.port"
import { itemsEndpoints } from "@inventory/catalog-domain/Item/Items.handler"
import type { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import { Forbidden } from "@inventory/kernel/AccessError"
import { activityActionWord } from "@inventory/kernel/Activity"
import type { CurrentActor } from "@inventory/kernel/Actor"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { InstrumentedImports, instrumentedImports } from "./instrumentedImports.ts"
import {
  as,
  confirmPress,
  dana,
  elena,
  fiveLines,
  marcus,
  priya,
  removePress,
  stage,
  tableOf,
  takeBackPress
} from "./support.ts"

const withCrypto = <A, E>(memory: Layer.Layer<A, E>) => Layer.mergeAll(memory, SecureRandom.layerWebCrypto)
const App = withCrypto(catalogMemory)
/** Runs `effect`, which must be refused, and expects the refusal to be of `kind`. */
const refusedAs: {
  (
    kind: abstract new (...args: never) => unknown
  ): <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<void, A, R>
  <A, E, R>(effect: Effect.Effect<A, E, R>, kind: abstract new (...args: never) => unknown): Effect.Effect<void, A, R>
} = dual(
  2,
  <A, E, R>(
    effect: Effect.Effect<A, E, R>,
    kind: abstract new (...args: never) => unknown
  ): Effect.Effect<void, A, R> =>
    Effect.map(Effect.flip(effect), (error) => {
      expect(error).toBeInstanceOf(kind)
    })
)
const lines = Effect.gen(function* () {
  const ref = yield* CatalogMemoryRef
  const state = yield* Ref.get(ref)
  return A.map(state.activity, (line) => `${line.actorName}: ${activityActionWord(line.action)}: ${line.detail}`)
})
const said = (word: string) => Effect.map(lines, A.filter(Str.includes(word)))
const none = { set: {}, clear: [] }

layer(App)("confirmed import history", (it) => {
  it.effect(
    "lists every confirmed import in Activity and only the newest 50 on Upload",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Effect.Services<typeof importsEndpoints>> {
      const imports = yield* importsEndpoints
      const staged = yield* Effect.forEach(
        A.range(1, 52),
        (index) =>
          stage(
            tableOf({
              fileName: `confirmed-${index}.csv`,
              lines: [
                {
                  sku: `AAA-${Str.padStart(4, "0")(String(index))}`,
                  name: "Bolt",
                  category: "components",
                  uom: "BX",
                  unit_cost: "3",
                  quantity_on_hand: "2"
                }
              ]
            })
          ).pipe(as(marcus), Effect.orDie),
        { concurrency: 1 }
      )
      // Confirm in the opposite order from staging. The test clock gives the confirmations the same instant.
      const confirmed = A.reverse(staged)
      yield* Effect.forEach(
        confirmed,
        (entry) =>
          imports
            .commit({
              params: { id: entry.id },
              payload: ConfirmRequest.make({ ...confirmPress(), ...none, revision: entry.revision, madeOn: {} })
            })
            .pipe(as(marcus), Effect.orDie),
        { concurrency: 1, discard: true }
      )
      const newest = A.map(staged, (entry) => entry.id)
      const all = yield* imports.confirmed().pipe(as(marcus), Effect.orDie)
      const short = yield* imports.past().pipe(as(marcus), Effect.orDie)
      const other = yield* imports.confirmed().pipe(as(elena), Effect.orDie)
      expect(A.map(all, (entry) => entry.id)).toEqual(newest)
      expect(A.map(short.imports, (entry) => entry.id)).toEqual(A.take(newest, 50))
      expect(short.older).toBe(2)
      expect(other).toEqual([])
    })
  )
})

describe("an import, over the twins", () => {
  layer(App)("staged, confirmed, confirmed again, taken back twice", (it) => {
    it.effect(
      "a viewer may not stage a file; an editor's upload is an open import with its counts",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        FileProblem | Forbidden | UploadNotFound | ImportView | Cause.NoSuchElementError | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer | CatalogMemoryRef
      > {
        yield* refusedAs(stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(as(priya)), Forbidden)
        const view = yield* stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(as(marcus))
        expect([view.status, view.rowCount, view.progress.ready, view.progress.needs]).toEqual(["Open", 5, 3, 2])
        const got6 = yield* lines
        expect(got6).toEqual(["Marcus Oyelaran: Uploaded a file: five.csv: 5 rows staged, nothing imported yet"])
      })
    )

    it.effect(
      "a confirm writes the ready rows and says so; a second confirm is AlreadyImported and writes nothing",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | Forbidden
        | ImportView
        | AlreadyImported
        | DraftBusy
        | ImportNotFound
        | RevisionAhead
        | AcceptsTakenBack
        | DraftMoved
        | StorageUnavailable,
        | SecureRandom.SecureRandom
        | ImportStore
        | ItemStore
        | SuggestionStore
        | ModelAllowance
        | Answerer
        | CatalogMemoryRef
      > {
        const imports = yield* importsEndpoints
        const items = yield* itemsEndpoints
        const open = yield* imports.open().pipe(as(marcus))
        const { id, revision } = O.getOrThrow(A.head(open.views))
        const confirmed = yield* imports
          .commit({
            params: { id },
            payload: ConfirmRequest.make({ ...confirmPress(), ...none, revision, madeOn: {} }, { disableChecks: true })
          })
          .pipe(as(marcus))
        const result = O.getOrThrow(confirmed.result)
        expect([confirmed.status, result.created, result.updated, result.already, result.notImported]).toEqual([
          "Imported",
          3,
          0,
          0,
          2
        ])
        const store = yield* ImportStore
        const directHistory = yield* store.history(id, marcus.organizationId)
        const pipedHistory = yield* pipe(id, store.history(marcus.organizationId))
        expect(pipedHistory).toEqual(directHistory)
        expect(directHistory.length).toBe(1)
        const otherHistory = yield* pipe(id, store.history(elena.organizationId))
        expect(otherHistory).toEqual([])
        const stored = yield* items.list().pipe(as(priya))
        expect(A.map(stored, (item) => [item.sku, item.name, BigDecimal.format(item.unitCost), item.revision])).toEqual(
          [
            ["AAA-0001", "Oak Crate", "12.5", 1],
            ["AAA-0002", "Steel Bolt", "3", 1],
            ["AAA-0003", "Nylon Rope", "0.75", 1]
          ]
        )
        // Another organization sees none of them.
        const got12 = yield* items.list().pipe(as(elena))
        expect(got12.length).toBe(0)
        yield* refusedAs(
          imports
            .commit({
              params: { id },
              payload: ConfirmRequest.make(
                { ...confirmPress(), ...none, revision, madeOn: {} },
                { disableChecks: true }
              )
            })
            .pipe(as(marcus)),
          AlreadyImported
        )
        const got13 = yield* items.list().pipe(as(marcus))
        expect(got13.length).toBe(3)
        const got1 = yield* said("Imported items")
        expect(got1).toEqual(["Marcus Oyelaran: Imported items: Created 3 items from five.csv"])
      })
    )

    it.effect(
      "an edit goes up a revision, the same edit again writes nothing, and a stale one is Changed",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Forbidden | StoredItem | ItemChanged | ItemNotFound | StorageUnavailable,
        ImportStore | ItemStore | CatalogMemoryRef
      > {
        const items = yield* itemsEndpoints
        const stored = yield* items.list().pipe(as(marcus))
        const crate = O.getOrThrow(A.findFirst(stored, (item) => item.sku === "AAA-0001"))
        // An import writes no aisle label: only an edit does.
        expect(crate.aisleLabel).toEqual(O.none())
        const edit = ItemEdit.make({
          revision: crate.revision,
          name: "Oak Crate, large",
          description: crate.description,
          category: crate.category,
          uom: crate.uom,
          unitCost: crate.unitCost,
          quantityOnHand: crate.quantityOnHand,
          reorderPoint: crate.reorderPoint,
          stocking: crate.stocking,
          lotTracked: crate.lotTracked,
          firstReceivedOn: crate.firstReceivedOn,
          aisleLabel: O.some("A-12")
        })
        yield* refusedAs(items.edit({ params: { id: crate.id }, payload: edit }).pipe(as(priya)), Forbidden)
        const edited = yield* items.edit({ params: { id: crate.id }, payload: edit }).pipe(as(dana))
        expect([edited.name, edited.revision, edited.aisleLabel]).toEqual(["Oak Crate, large", 2, O.some("A-12")])
        const same = yield* items.edit({ params: { id: crate.id }, payload: edit }).pipe(as(dana))
        expect(same.revision).toBe(2)
        yield* refusedAs(
          items
            .edit({ params: { id: crate.id }, payload: ItemEdit.make({ ...edit, name: "Oak Crate, small" }) })
            .pipe(as(dana)),
          ItemChanged
        )
        const got2 = yield* said("Edited an item")
        expect(got2).toEqual(["Dana Whitfield: Edited an item: AAA-0001 Oak Crate, large"])
      })
    )

    it.effect(
      "a take-back removes the untouched items, keeps and names the edited one, and a second press writes nothing",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        DraftBusy | DraftMoved | Forbidden | ImportNotFound | StorageUnavailable,
        | SecureRandom.SecureRandom
        | ImportStore
        | ItemStore
        | SuggestionStore
        | ModelAllowance
        | Answerer
        | CatalogMemoryRef
      > {
        const imports = yield* importsEndpoints
        const items = yield* itemsEndpoints
        const past = yield* imports.past().pipe(as(marcus))
        const id = O.getOrThrow(A.head(past.imports)).id
        const before = yield* imports.get({ query: { row: [] }, params: { id } }).pipe(as(marcus))
        expect([before.takeBack.removable, before.takeBack.changedCount]).toEqual([2, 1])
        expect(A.map(before.takeBack.changed, (item) => item.sku)).toEqual(["AAA-0001"])
        const payload = takeBackPress()
        const back = yield* imports.takeBack({ params: { id }, payload }).pipe(as(marcus))
        expect([back.status, O.map(back.result, (result) => result.takenBack), back.takeBack.keptCount]).toEqual([
          "TakenBack",
          O.some(2),
          1
        ])
        const got14 = yield* items.list().pipe(as(marcus))
        expect(A.map(got14, (item) => item.sku)).toEqual(["AAA-0001"])
        yield* imports.takeBack({ params: { id }, payload }).pipe(as(marcus))
        const got3 = yield* said("Took back an import")
        expect(got3).toEqual([
          "Marcus Oyelaran: Took back an import: five.csv: removed 2 items, kept 1 that had changed since"
        ])
      })
    )
  })

  layer(App)("what a take-back would keep", (it) => {
    it("TakeBackCounts generates only valid values", () => {
      new TestSchema.Asserts(TakeBackCounts).arbitrary().verifyGeneration()
    })

    it.effect(
      "counts an edited replacement separately from an edited creation",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | Effect.Error<ReturnType<typeof stage>>
        | Effect.Error<ReturnType<Effect.Success<typeof importsEndpoints>["commit"]>>
        | Effect.Error<ReturnType<Effect.Success<typeof itemsEndpoints>["edit"]>>,
        Effect.Services<typeof importsEndpoints | typeof itemsEndpoints | typeof stage>
      > {
        const imports = yield* importsEndpoints
        const items = yield* itemsEndpoints
        const store = yield* ImportStore
        const crate = {
          sku: "AAA-0001",
          name: "Oak Crate",
          description: "Oak crate for general use.",
          category: "packaging",
          uom: "EA",
          unit_cost: "12.50",
          quantity_on_hand: "10"
        }
        const first = yield* stage(tableOf({ fileName: "first.csv", lines: [crate] })).pipe(as(marcus))
        yield* imports
          .commit({
            params: { id: first.id },
            payload: ConfirmRequest.make(
              { ...confirmPress(), ...none, revision: first.revision, madeOn: {} },
              { disableChecks: true }
            )
          })
          .pipe(as(marcus))
        const second = yield* stage(
          tableOf({
            fileName: "second.csv",
            lines: [
              { ...crate, name: "Oak Crate XL" },
              { ...crate, sku: "AAA-0002", name: "Pine Crate" }
            ]
          })
        ).pipe(as(marcus))
        const confirmed = yield* imports
          .commit({
            params: { id: second.id },
            payload: ConfirmRequest.make(
              {
                ...confirmPress(),
                revision: second.revision,
                madeOn: { "row-2": second.revision },
                set: { "row-2": decisionFromFlags({ stored: "Replace" }) },
                clear: []
              },
              { disableChecks: true }
            )
          })
          .pipe(as(marcus))
        assertTrue(O.isSome(confirmed.result), "expected confirmed.result to be present")
        expect([confirmed.result.value.created, confirmed.result.value.updated]).toEqual([1, 1])

        const stored = yield* items.list().pipe(as(marcus))
        const replaced = A.findFirst(stored, (item) => item.sku === "AAA-0001")
        const created = A.findFirst(stored, (item) => item.sku === "AAA-0002")
        assertTrue(O.isSome(replaced), "expected replaced to be present")
        assertTrue(O.isSome(created), "expected created to be present")
        yield* items
          .edit({
            params: { id: replaced.value.id },
            payload: ItemEdit.make({ ...replaced.value, name: "Oak Crate XL, edited" })
          })
          .pipe(as(dana))
        const replacementOnly = yield* store.takeBackCounts(second.id, marcus.organizationId)
        expect(replacementOnly).toEqual(TakeBackCounts.make({ kept: 0, keptReplaced: 1 }))
        yield* items
          .edit({
            params: { id: created.value.id },
            payload: ItemEdit.make({ ...created.value, name: "Pine Crate, edited" })
          })
          .pipe(as(dana))
        const bothEdited = yield* pipe(second.id, store.takeBackCounts(marcus.organizationId))
        expect(bothEdited).toEqual(TakeBackCounts.make({ kept: 1, keptReplaced: 1 }))
        const otherOrganization = yield* store.takeBackCounts(second.id, elena.organizationId)
        expect(otherOrganization).toEqual(TakeBackCounts.make({ kept: 0, keptReplaced: 0 }))
      })
    )
  })

  layer(App)("decisions and removal", (it) => {
    it.effect(
      "offers the legacy save only to an unmodeled draft when both press pictures are absent",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | ImportNotFound
        | DraftBusy
        | Cause.NoSuchElementError
        | StorageUnavailable,
        Effect.Services<typeof importsEndpoints> | CatalogMemoryRef
      > {
        const imports = yield* importsEndpoints
        const staged = yield* stage(tableOf({ fileName: "first-read.csv", lines: fiveLines })).pipe(as(marcus))
        expect(staged.press).toEqual(O.none())
        expect(staged.legacyReview).toBe(true)
        const memory = yield* CatalogMemoryRef
        yield* Ref.update(memory, (state) => ({
          ...state,
          drafts: A.map(state.drafts, (entry) =>
            entry.draft.id === staged.id
              ? { ...entry, draft: Draft.make({ ...entry.draft, modelStaged: true }) }
              : entry
          )
        }))
        const read = yield* imports.get({ params: { id: staged.id }, query: { row: [] } }).pipe(as(marcus))
        expect(read.press).toEqual(O.none())
        expect(read.legacyReview).toBe(false)
      })
    )

    it.effect(
      "a decision is saved under a new revision, the same one again is not, and leaving a row out counts it",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | ImportView
        | AlreadyImported
        | DraftBusy
        | DraftMoved
        | ImportNotFound
        | RevisionAhead
        | ImportKept
        | Cause.NoSuchElementError
        | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer | CatalogMemoryRef
      > {
        const imports = yield* importsEndpoints
        const view = yield* stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(as(marcus))
        const params = { id: view.id }
        const set = { "row-2": decisionFromFlags({ out: true }) }
        const first = yield* imports
          .decide({
            params,
            payload: SaveRequest.make(
              { over: {}, madeOn: R.map(set, () => view.revision), set, clear: [] },
              { disableChecks: true }
            )
          })
          .pipe(as(marcus))
        const second = yield* imports
          .decide({
            params,
            payload: SaveRequest.make(
              { over: {}, madeOn: R.map(set, () => view.revision), set, clear: [] },
              { disableChecks: true }
            )
          })
          .pipe(as(marcus))
        expect(second.revision).toBe(first.revision)
        // The answer says which save moved the draft: the first did, the same one again did not.
        expect([first.changed, second.changed]).toEqual([true, false])
        const after = yield* imports.get({ query: { row: [] }, params }).pipe(as(marcus))
        expect(after.progress.ready).toBe(2)
        const cleared = yield* imports
          .decide({
            params,
            payload: SaveRequest.make({ over: {}, madeOn: {}, set: {}, clear: ["row-2"] }, { disableChecks: true })
          })
          .pipe(as(marcus))
        expect(cleared.revision).toBe(first.revision + 1)
        expect(cleared.changed).toBe(true)
        // Nothing of it is in the system, so it may be removed, once.
        yield* imports.remove({ params, payload: removePress() }).pipe(as(marcus))
        yield* refusedAs(imports.get({ query: { row: [] }, params }).pipe(as(marcus)), ImportNotFound)
        const got4 = yield* said("Removed an import")
        expect(got4).toEqual(["Marcus Oyelaran: Removed an import: five.csv: 5 rows, nothing had been imported"])
      })
    )

    it.effect(
      "a confirm made on an older picture is DraftMoved and writes nothing; on the newer one it writes, unsent rows too",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | ImportView
        | AlreadyImported
        | DraftBusy
        | ImportNotFound
        | RevisionAhead
        | AcceptsTakenBack
        | DraftMoved
        | Cause.NoSuchElementError
        | StorageUnavailable,
        | SecureRandom.SecureRandom
        | ImportStore
        | ItemStore
        | SuggestionStore
        | ModelAllowance
        | Answerer
        | CatalogMemoryRef
      > {
        const imports = yield* importsEndpoints
        const items = yield* itemsEndpoints
        const view = yield* stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(as(marcus))
        const params = { id: view.id }
        // Dana leaves row 2 out; Marcus's screen has not shown it.
        const theirs = yield* imports
          .decide({
            params,
            payload: SaveRequest.make(
              {
                over: {},
                madeOn: { "row-2": view.revision },
                set: { "row-2": decisionFromFlags({ out: true }) },
                clear: []
              },
              { disableChecks: true }
            )
          })
          .pipe(as(dana))
        const mine = { "row-3": decisionFromFlags({ out: true }) }
        const refused = yield* Effect.flip(
          imports
            .commit({
              params,
              payload: ConfirmRequest.make(
                {
                  ...confirmPress(),
                  revision: view.revision,
                  madeOn: R.map(mine, () => view.revision),
                  set: mine,
                  clear: ["row-2"]
                },
                { disableChecks: true }
              )
            })
            .pipe(as(marcus))
        )
        expect(S.is(DraftMoved)(refused) ? refused.revision : refused).toBe(theirs.revision)
        // Nothing was written: no item, her decision still there, his not, and no line in the audit trail.
        const got1 = yield* items.list().pipe(as(marcus))
        expect(got1.length).toBe(0)
        const still = yield* imports.get({ query: { row: [] }, params }).pipe(as(marcus))
        expect([still.status, still.revision, R.keys(still.decisions)]).toEqual(["Open", theirs.revision, ["row-2"]])
        const got2 = yield* said("Imported items")
        expect(got2).toEqual([])
        // On the picture he has now, the confirm writes: one ready row is left, hers and his are left out, and each
        // is said under the name of who left it out.
        const confirmed = yield* imports
          .commit({
            params,
            payload: ConfirmRequest.make(
              {
                ...confirmPress(),
                revision: still.revision,
                madeOn: R.map(mine, () => still.revision),
                set: mine,
                clear: []
              },
              { disableChecks: true }
            )
          })
          .pipe(as(marcus))
        const result = O.getOrThrow(confirmed.result)
        expect([confirmed.status, confirmed.revision, result.created, result.notImported]).toEqual([
          "Imported",
          still.revision + 1,
          1,
          4
        ])
        const leftOutBy = (n: number) =>
          O.flatMap(
            A.findFirst(result.rows, (row) => row.rowNumber === n),
            (row) =>
              RowOutcome.guards.NotImported(row) && DecidedBy.guards.Person(row.decidedBy)
                ? row.decidedBy.name
                : O.none()
          )
        expect([leftOutBy(2), leftOutBy(3)]).toEqual([O.some("Dana Whitfield"), O.some("Marcus Oyelaran")])
      })
    )
  })
})

layer(App, { buildPerTest: true })("matching a column", (it) => {
  it.effect(
    "refuses a missing column without moving the draft or recording a match",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | FileProblem
      | Forbidden
      | UploadNotFound
      | ImportView
      | ImportNotFound
      | Cause.NoSuchElementError
      | StorageUnavailable,
      SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer | CatalogMemoryRef
    > {
      const imports = yield* importsEndpoints
      const before = yield* stage(tableOf({ fileName: "match.csv", lines: fiveLines })).pipe(as(marcus))
      const params = { id: before.id }
      const matches = yield* said("Matched a column")
      const refused = yield* imports
        .match({ params, payload: { field: "unitCost", column: O.some(99) } })
        .pipe(as(marcus), Effect.flip)
      expect(refused).toEqual(
        ColumnNotFound.make({ detail: ReviewFailure.cases.MissingColumn.make({ fileName: "match.csv" }) })
      )
      const after = yield* imports.get({ query: { row: [] }, params }).pipe(as(marcus))
      expect([after.revision, after.mapping, after.choices]).toEqual([before.revision, before.mapping, before.choices])
      const afterMatches = yield* said("Matched a column")
      expect(afterMatches).toEqual(matches)
    })
  )
})

layer(Layer.provideMerge(instrumentedImports, App))("sparse import details", (it) => {
  it.effect(
    "restarts the sparse view when a save lands between reading the draft and its decisions",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | DraftBusy
      | FileProblem
      | Forbidden
      | UploadNotFound
      | ImportNotFound
      | Cause.NoSuchElementError
      | StorageUnavailable,
      SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer | InstrumentedImports
    > {
      const inner = yield* ImportStore
      const fixture = yield* InstrumentedImports
      const staged = yield* stage(tableOf({ fileName: "raced-read.csv", lines: fiveLines })).pipe(as(marcus))
      const calls = yield* Ref.make(0)
      const alwaysRacing = yield* Ref.make(false)
      const decisions: ImportStoreShape["decisions"] = dual(
        2,
        Effect.fnUntraced(function* (
          ...[id, organizationId]: Parameters<ImportStoreShape["decisions"]>
        ): Effect.fn.Return<Effect.Success<ReturnType<ImportStoreShape["decisions"]>>, StorageUnavailable> {
          const call = yield* Ref.updateAndGet(calls, (count) => count + 1)
          if (call === 1 || (yield* Ref.get(alwaysRacing))) {
            const draft = yield* inner.find(id, organizationId)
            yield* inner.decide(
              O.getOrThrow(draft),
              dana,
              DecisionDelta.make({
                set: { "row-5": decisionFromFlags({ edits: { name: `Copper Plate ${call}` } }) },
                clear: []
              }),
              noItemsRead,
              O.none()
            )
          }
          return yield* inner.decisions(id, organizationId)
        })
      )
      const imports = fixture.withImportStore(ImportStore.of({ ...inner, decisions }))
      const params = { id: staged.id }
      const row = [RowId.make("row-5")]
      const fresh = yield* imports.get({ params, query: { row } }).pipe(as(marcus))
      expect(fresh.revision).toBe(staged.revision + 1)
      expect(fresh.rowDetails).toEqual([{ id: "row-5", reasons: [], proposals: [] }])
      const retried = yield* Ref.get(calls)
      expect(retried).toBe(2)
      const read = yield* imports.get({ params, query: { row: [] } }).pipe(as(marcus))
      expect(read.revision).toBe(fresh.revision)
      expect(read.rowDetails).toEqual([])
      const plainReads = yield* Ref.get(calls)
      expect(plainReads).toBe(3)
      const stable = yield* imports.get({ params, query: { row } }).pipe(as(marcus))
      expect(stable).toEqual(fresh)
      const sparseReads = yield* Ref.get(calls)
      expect(sparseReads).toBe(4)

      yield* Ref.set(alwaysRacing, true)
      const busy = yield* imports.get({ params, query: { row } }).pipe(as(marcus), Effect.result)
      assertFailure(busy, DraftBusy.make({ detail: ReviewFailure.cases.BusyDraft.make({}) }))
      const busyReads = yield* Ref.get(calls)
      expect(busyReads).toBe(4 + draftTries)
    })
  )
})

describe("suggestions, over the twins", () => {
  layer(
    withCrypto(
      catalogMemoryWith({
        answerer: Answerer.scripted({
          model: "twin/model",
          answers: [
            ScriptedAnswer.cases.Answer.make({
              value: { names: [{ rowNumber: 5, name: "Copper Sheet" }], categories: [], columns: [] }
            })
          ]
        }),
        calls: 1
      })
    )
  )("with one model call", (it) => {
    it.effect(
      "stores one model proposal and its provenance and leaves the same proposal on a second request",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | AlreadyImported
        | DraftBusy
        | ImportNotFound
        | SuggestOutcome
        | Cause.NoSuchElementError
        | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer | CatalogMemoryRef
      > {
        const imports = yield* importsEndpoints.pipe(as(elena))
        const view = yield* stage(tableOf({ fileName: "model.csv", lines: fiveLines })).pipe(as(marcus))
        const params = { id: view.id }
        const ask = imports.suggest({ params }).pipe(as(marcus))
        const first = yield* ask
        expect(first.answeredBy).toEqual(
          AnsweredBy.cases.Model.make({ provider: "OpenRouter", model: "twin/model", fallback: false })
        )
        expect(A.map(first.lines, englishSuggestionLine)).toEqual(["Suggested 1 name"])
        expect(first.made).toMatchObject([
          {
            rowId: "row-5",
            kind: "Name",
            to: "Copper Sheet",
            by: { kind: "Model", model: "twin/model" }
          }
        ])
        const second = yield* ask
        expect(second.made).toEqual([])
        expect(second.suggestions).toEqual(first.made)
        const after = yield* imports.get({ query: { row: [RowId.make("row-5")] }, params }).pipe(as(marcus))
        expect(after.suggestions).toEqual(first.made)
        const forRow = O.getOrThrow(A.head(first.made))
        assertTrue(ProposalEvidence.guards.NameOtherWords(forRow.basis))
        expect(forRow.basis.row).toBe(5)
        expect(after.rowDetails).toMatchObject([
          {
            id: "row-5",
            proposals: [
              {
                reading: ProposalReading.cases.Suggested.make({
                  suggestionId: forRow.id,
                  confidence: forRow.confidence
                }),
                basis: forRow.basis
              }
            ]
          }
        ])
        expect(after.progress.ready).toBe(view.progress.ready)
        const activity = yield* said("Asked for suggestions")
        expect(activity).toEqual([
          "Marcus Oyelaran: Asked for suggestions: model.csv: 1 suggestion for the review, answered by twin/model; nothing was changed"
        ])
      })
    )
  })

  layer(App)("with no model", (it) => {
    it.effect(
      "the rules suggest a name from the description, once, with one audit line, and change no row",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | AlreadyImported
        | ImportNotFound
        | SuggestOutcome
        | Cause.NoSuchElementError
        | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer | CatalogMemoryRef
      > {
        const imports = yield* importsEndpoints
        const view = yield* stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(as(marcus))
        const params = { id: view.id }
        yield* refusedAs(imports.suggest({ params }).pipe(as(priya)), Forbidden)
        const first = yield* imports.suggest({ params }).pipe(as(marcus))
        expect(SuggestionAnswer.guards.Rules(first.answeredBy)).toBe(true)
        expect(
          A.map(first.made, (s) => (Suggestion.guards.Column(s) ? [] : [s.rowId, s.kind, s.to, s.by.kind]))
        ).toEqual([["row-5", "Name", "Copper Plate", "Rule"]])
        const second = yield* imports.suggest({ params }).pipe(as(marcus))
        expect([second.made.length, second.suggestions.length]).toEqual([0, 1])
        const after = yield* imports.get({ query: { row: [] }, params }).pipe(as(marcus))
        expect([after.progress.ready, after.suggestions.length]).toEqual([3, 1])
        const got5 = yield* said("Asked for suggestions")
        expect(got5.length).toBe(1)
      })
    )
  })
})

const columns: ColumnCatalog = [
  CatalogColumn.make({
    id: "name",
    label: "Name",
    type: "Text",
    sortable: true,
    hideable: false,
    operators: ["iLike"],
    values: []
  }),
  CatalogColumn.make({
    id: "unit",
    label: "Unit",
    type: "Select",
    sortable: true,
    hideable: true,
    operators: ["inArray"],
    values: ["EA", "KG"]
  })
]
const request = (prompt: string) => ({
  payload: ViewRequest.make({ prompt, table: "Items", columns, searchable: false })
})

// A table at the catalog's limits: 40 columns, each select with 100 long values, too long a prompt for the model.
const wideColumns: ColumnCatalog = [
  ...columns,
  ...A.makeBy(40 - columns.length, (i) =>
    CatalogColumn.make({
      id: `extra${i}`,
      label: `Extra ${i}`,
      type: "Select",
      sortable: false,
      hideable: true,
      operators: ["inArray"],
      values: A.makeBy(100, (j) => `${Str.repeat(70)("v")} ${i}-${j}`)
    })
  )
]
const wideRequest = (prompt: string) => ({
  payload: ViewRequest.make({ prompt, table: "Items", columns: wideColumns, searchable: false })
})

// A model that counts how often it is asked, and answers one sort.
const sortChanges = [{ kind: "Sort", column: "name", direction: "Desc" }]
const sortByName: unknown = { changes: sortChanges, cannot: "" }
const asked = Ref.makeUnsafe(0)
const Counting = Layer.sync(Answerer, () => {
  const status: AnswererShape["status"] = "On"
  const ask: AnswererShape["ask"] = dual(
    2,
    Effect.fnUntraced(function* <Sc extends AnswerSchema>(
      self: ModelQuestion,
      schema: Sc
    ): Effect.fn.Return<ModelAnswered<Sc["Type"]>> {
      yield* Ref.update(asked, (n) => n + 1)
      expect(self.prompt).toBe(
        'The table and its columns:\n{"table":"Items","searchable":false,"columns":[{"id":"name","label":"Name","type":"Text","sortable":true,"hideable":false,"operators":["iLike"],"values":[]},{"id":"unit","label":"Unit","type":"Select","sortable":true,"hideable":true,"operators":["inArray"],"values":["EA","KG"]}]}\n\nThe person asks: sort by name descending'
      )
      yield* Effect.annotateCurrentSpan("ai.question", self.name)
      const value: Sc["Type"] = yield* S.decodeUnknownEffect(schema)(sortByName).pipe(Effect.orDie)
      const answered: ModelAnswered<Sc["Type"]> = {
        value,
        answeredBy: AnsweredBy.cases.Model.make({ provider: "OpenRouter", model: "twin/model", fallback: false })
      }
      return answered
    })
  )
  return Answerer.of({ status, ask })
})

layer(App)("stock-only edits", (it) => {
  it.effect(
    "persists cost-only and quantity-only edits once each",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof stage>>
      | Effect.Error<ReturnType<Effect.Success<typeof importsEndpoints>["commit"]>>
      | Effect.Error<ReturnType<Effect.Success<typeof itemsEndpoints>["edit"]>>,
      Exclude<Effect.Services<ReturnType<typeof stage>>, CurrentActor> | Effect.Services<typeof itemsEndpoints>
    > {
      const imports = yield* importsEndpoints
      const ready = yield* stage(tableOf({ fileName: "edits.csv", lines: A.take(fiveLines, 1) })).pipe(as(marcus))
      yield* imports
        .commit({
          params: { id: ready.id },
          payload: ConfirmRequest.make(
            { ...confirmPress(), ...none, revision: ready.revision, madeOn: {} },
            { disableChecks: true }
          )
        })
        .pipe(as(marcus))
      const items = yield* itemsEndpoints
      const stored = items.list().pipe(as(marcus))
      const before = yield* stored
      const crate = O.getOrThrow(A.findFirst(before, (item) => item.sku === "AAA-0001"))
      const read = Effect.map(stored, (all) => O.getOrThrow(A.findFirst(all, (item) => item.id === crate.id)))
      const params = { id: crate.id }
      const sameCost = BigDecimal.fromStringUnsafe("12.5000")
      yield* items.edit({ params, payload: ItemEdit.make({ ...crate, unitCost: sameCost }) }).pipe(as(dana))
      expect((yield* read).revision).toBe(crate.revision)
      const unitCost = BigDecimal.fromStringUnsafe("12.75")
      yield* items.edit({ params, payload: ItemEdit.make({ ...crate, unitCost }) }).pipe(as(dana))
      const cost = yield* read
      expect([BigDecimal.format(cost.unitCost), cost.revision]).toEqual(["12.75", crate.revision + 1])
      const payload = ItemEdit.make({ ...cost, quantityOnHand: cost.quantityOnHand + 1 })
      yield* items.edit({ params, payload }).pipe(as(dana))
      const quantity = yield* read
      expect([quantity.quantityOnHand, quantity.revision]).toEqual([cost.quantityOnHand + 1, cost.revision + 1])
      yield* items.edit({ params, payload }).pipe(as(dana))
      expect((yield* read).revision).toBe(quantity.revision)
    })
  )
})

layer(withCrypto(catalogMemory))("items pages", (it) => {
  it.effect(
    "filters and sorts before paging and counts only the actor's organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof stage>>
      | Effect.Error<ReturnType<Effect.Success<typeof importsEndpoints>["commit"]>>
      | S.SchemaError,
      Exclude<Effect.Services<ReturnType<typeof stage>>, CurrentActor> | Effect.Services<typeof itemsEndpoints>
    > {
      const imports = yield* importsEndpoints
      const items = yield* itemsEndpoints
      const local = A.take(fiveLines, 3)
      for (const actor of [marcus, elena]) {
        const rows =
          actor.id === marcus.id
            ? local
            : A.map(A.take(local, 1), (row) => ({ ...row, sku: "ZZZ-0001", name: "Zinc Crate" }))
        const view = yield* stage(tableOf({ fileName: "items.csv", lines: rows })).pipe(as(actor))
        yield* imports
          .commit({
            params: { id: view.id },
            payload: ConfirmRequest.make(
              { ...confirmPress(), ...none, revision: view.revision, madeOn: {} },
              { disableChecks: true }
            )
          })
          .pipe(as(actor))
      }
      for (const [page, sku] of [
        ["1", "AAA-0002"],
        ["2", "AAA-0001"]
      ] as const) {
        const query = yield* S.decodeEffect(ItemQueryParams)({
          page,
          perPage: "1",
          sort: '[{"id":"name","desc":true}]',
          filters: '[{"id":"name","value":"t","variant":"text","operator":"iLike"}]',
          joinOperator: "and"
        })
        const result = yield* items.page({ query }).pipe(as(marcus))
        expect(A.map(result.data, (item) => item.sku)).toEqual([sku])
        expect([result.total, result.pageCount]).toEqual([2, 2])
      }
      const filters =
        '[{"id":"name","value":"Oak","variant":"text","operator":"iLike"},{"id":"name","value":"Steel","variant":"text","operator":"iLike"}]'
      for (const [joinOperator, search, skus] of [
        ["or", "", ["AAA-0001", "AAA-0002"]],
        ["and", "", []],
        ["or", "Oak", ["AAA-0001"]]
      ] as const) {
        const query = yield* S.decodeEffect(ItemQueryParams)({
          page: "1",
          perPage: "10",
          sort: '[{"id":"sku","desc":false}]',
          filters,
          joinOperator,
          search
        })
        const result = yield* items.page({ query }).pipe(as(marcus))
        expect(A.map(result.data, (item) => item.sku)).toEqual(skus)
        expect(result.total).toBe(skus.length)
      }
    })
  )
})

layer(Layer.fresh(App))("item facets", (it) => {
  it.effect(
    "facets count values and ranges only in the actor's organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof stage>>
      | Effect.Error<ReturnType<Effect.Success<typeof importsEndpoints>["commit"]>>,
      Exclude<Effect.Services<ReturnType<typeof stage>>, CurrentActor> | Effect.Services<typeof itemsEndpoints>
    > {
      const imports = yield* importsEndpoints
      const items = yield* itemsEndpoints
      const local = [
        {
          sku: "AAA-0001",
          name: "Oak Crate",
          category: "packaging",
          uom: "EA",
          unit_cost: "12.50",
          quantity_on_hand: "10"
        },
        {
          sku: "AAA-0002",
          name: "Steel Bolt",
          category: "components",
          uom: "BX",
          unit_cost: "3",
          quantity_on_hand: "200"
        },
        {
          sku: "AAA-0003",
          name: "Pine Crate",
          category: "packaging",
          uom: "EA",
          unit_cost: "4",
          quantity_on_hand: "15"
        }
      ]
      const remote = [
        {
          sku: "BBB-0001",
          name: "Nylon Rope",
          category: "raw-materials",
          uom: "M",
          unit_cost: "100",
          quantity_on_hand: "500"
        }
      ]
      for (const actor of [marcus, elena]) {
        const view = yield* stage(tableOf({ fileName: "items.csv", lines: actor === marcus ? local : remote })).pipe(
          as(actor)
        )
        yield* imports
          .commit({
            params: { id: view.id },
            payload: ConfirmRequest.make(
              { ...confirmPress(), ...none, revision: view.revision, madeOn: {} },
              { disableChecks: true }
            )
          })
          .pipe(as(actor))
      }
      const facets = yield* items.facets().pipe(as(marcus))
      expect(facets.total).toBe(3)
      expect(facets.category).toEqual([
        { value: "Components", count: 1 },
        { value: "Packaging", count: 2 }
      ])
      expect(facets.quantityOnHand).toEqual({ min: O.some(10), max: O.some(200) })
      expect(facets.unitCost).toEqual({ min: O.some(3), max: O.some(12.5) })
      const empty = Member.make({ ...marcus, organizationId: OrganizationId.make("org_empty") })
      const emptyFacets = yield* items.facets().pipe(as(empty))
      expect(emptyFacets).toEqual({
        total: 0,
        category: [],
        uom: [],
        isActive: [],
        lotTracked: [],
        quantityOnHand: { min: O.none(), max: O.none() },
        unitCost: { min: O.none(), max: O.none() }
      })
    })
  )
})

layer(Layer.fresh(App))("decision history after take-back", (it) => {
  it.effect(
    "only the decision for the removed item is marked taken back",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof stage>>
      | Effect.Error<ReturnType<Effect.Success<typeof importsEndpoints>["commit"]>>
      | Effect.Error<ReturnType<Effect.Success<typeof importsEndpoints>["takeBack"]>>
      | Effect.Error<ReturnType<Effect.Success<typeof itemsEndpoints>["edit"]>>,
      Exclude<Effect.Services<ReturnType<typeof stage>>, CurrentActor> | Effect.Services<typeof itemsEndpoints>
    > {
      const imports = yield* importsEndpoints
      const items = yield* itemsEndpoints
      const view = yield* stage(
        tableOf({
          fileName: "two.csv",
          lines: A.map(A.take(fiveLines, 2), (line, index) => (index === 0 ? { ...line, name: " Oak Crate " } : line))
        })
      ).pipe(as(marcus))
      const params = { id: view.id }
      yield* imports
        .commit({
          params,
          payload: ConfirmRequest.make(
            {
              ...confirmPress(),
              revision: view.revision,
              madeOn: { "row-2": view.revision, "row-3": view.revision },
              set: {
                "row-2": decisionFromFlags({ accepted: ["name"] }),
                "row-3": decisionFromFlags({ edits: { name: "Steel Bolt, large" } })
              },
              clear: []
            },
            { disableChecks: true }
          )
        })
        .pipe(as(marcus))
      const history = yield* imports.changes().pipe(as(marcus))
      expect(O.getOrThrow(A.findFirst(history, ({ sku }) => sku === "AAA-0001"))).toMatchObject({
        change: {
          basis: ProposalEvidence.cases.TrimSpaces.make({ cell: " Oak Crate ", rows: 1 })
        }
      })
      const takenBackBySku = Effect.map(imports.changes().pipe(as(marcus)), (changes) =>
        R.fromEntries(A.map(changes, ({ sku, takenBack }) => [sku, takenBack]))
      )
      const before = yield* takenBackBySku
      expect(before).toEqual({ "AAA-0001": false, "AAA-0002": false })
      const stock = yield* items.list().pipe(as(marcus))
      const kept = O.getOrThrow(A.findFirst(stock, (item) => item.sku === "AAA-0001"))
      yield* items
        .edit({
          params: { id: kept.id },
          payload: ItemEdit.make({ ...kept, name: "Oak Crate, edited" })
        })
        .pipe(as(marcus))
      yield* imports.takeBack({ params, payload: takeBackPress() }).pipe(as(marcus))
      const after = yield* takenBackBySku
      expect(after).toEqual({ "AAA-0001": false, "AAA-0002": true })
    })
  )
})

describe("the table assistant, over the twins", () => {
  layer(
    withCrypto(
      catalogMemoryWith({
        answerer: Answerer.scripted({
          model: "twin/model",
          answers: [ScriptedAnswer.cases.Trouble.make({ trouble: "Busy", retryable: true })]
        }),
        calls: 1
      })
    )
  )("one call that fails", (it) => {
    it.effect(
      "spends its call on a typed refusal and records no assistant Activity for the rules",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        StorageUnavailable,
        Effect.Services<typeof assistantEndpoints> | CatalogMemoryRef
      > {
        const assistant = yield* assistantEndpoints
        const ask = assistant.view(request("sort by name descending")).pipe(as(priya))
        const first = yield* ask
        assertTrue(Result.isSuccess(first))
        expect(first.success.changes).toEqual(sortChanges)
        expect(first.success.answeredBy).toEqual(
          AnsweredBy.cases.Rules.make({
            reason: "The model is busy right now. Try again in a minute. The rules answered instead."
          })
        )
        const second = yield* ask
        assertTrue(Result.isSuccess(second))
        expect(second.success.changes).toEqual(sortChanges)
        expect(second.success.answeredBy).toEqual(
          AnsweredBy.cases.Rules.make({
            reason: usedUpSentence(memoryUsedUpWords)
          })
        )
        const activity = yield* said("Asked for a view")
        expect(activity).toEqual([])
      })
    )
  })

  layer(
    withCrypto(
      catalogMemoryWith({
        answerer: Answerer.scripted({
          model: "twin/model",
          answers: [
            ScriptedAnswer.cases.Answer.make({ value: { changes: [], cannot: "That view has no stock column." } }),
            ScriptedAnswer.cases.Answer.make({ value: { changes: [], cannot: "" } })
          ]
        }),
        calls: 2
      })
    )
  )("model refusals", (it) => {
    it.effect(
      "uses the model's refusal sentence or the default and preserves who answered",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        StorageUnavailable,
        Effect.Services<typeof assistantEndpoints>
      > {
        const assistant = yield* assistantEndpoints
        const answeredBy = AnsweredBy.cases.Model.make({ provider: "OpenRouter", model: "twin/model", fallback: false })
        for (const reason of [
          "That view has no stock column.",
          "The model found nothing in that request to change in the view."
        ]) {
          const result = yield* assistant.view(request("hide stock")).pipe(as(priya))
          expect(result).toEqual(Result.fail(ViewRefusal.make({ reason, answeredBy, note: O.none() })))
        }
      })
    )
  })

  // The day's calls could not be counted: the model is not asked, and the rules answer with the sentence that says so.
  // The script is empty, so a model asked would answer "down" instead.
  layer(
    withCrypto(
      Layer.merge(
        catalogMemoryWith({ answerer: Answerer.scripted({ model: "twin/model", answers: [] }), calls: 40 }),
        Layer.sync(ModelAllowance, () => {
          const take: ModelAllowanceShape["take"] = Effect.fn("ModelAllowance.take")(() =>
            Effect.succeed(AllowanceAnswer.cases.Uncounted.make({ reason: uncountedWords }))
          )
          return ModelAllowance.of({ take })
        })
      )
    )
  )("calls that could not be counted", (it) => {
    it.effect(
      "answers by the rules with the sentence that says the calls could not be counted",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        StorageUnavailable,
        Effect.Services<typeof assistantEndpoints>
      > {
        const assistant = yield* assistantEndpoints
        const result = yield* assistant.view(request("sort by name descending")).pipe(as(priya))
        assertSuccess(
          Result.map(result, ({ answeredBy }) => answeredBy),
          AnsweredBy.cases.Rules.make({ reason: uncountedWords })
        )
        // The rules still do the work: the same sort, read from the words.
        expect(Result.map(result, ({ changes }) => changes)).toEqual(Result.succeed(sortChanges))
      })
    )
  })

  layer(withCrypto(catalogMemoryWith({ answerer: Counting, calls: 1 })))("one call left", (it) => {
    it.effect(
      "the model answers once and leaves one line; with the allowance used the rules answer and no model is asked",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        StorageUnavailable,
        SecureRandom.SecureRandom | AssistantLog | ModelAllowance | Answerer | CatalogMemoryRef
      > {
        const assistant = yield* assistantEndpoints.pipe(as(elena))
        const first = yield* assistant.view(request("sort by name descending")).pipe(as(priya))
        assertTrue(Result.isSuccess(first), "expected the tested value to be present")
        assertTrue(AnsweredBy.guards.Model(first.success.answeredBy))
        expect(first.success.answeredBy.model).toBe("twin/model")
        expect(first.success.changes).toEqual(sortChanges)
        const second = yield* assistant.view(request("sort by name descending")).pipe(as(priya))
        assertTrue(Result.isSuccess(second), "expected the tested value to be present")
        expect(second.success.answeredBy).toEqual(
          AnsweredBy.cases.Rules.make({ reason: usedUpSentence(memoryUsedUpWords) })
        )
        // The rules still do the work: the same sort, read from the words.
        expect(second.success.changes).toEqual(sortChanges)
        const got10 = yield* Ref.get(asked)
        expect(got10).toBe(1)
        const got11 = yield* lines
        expect(got11).toEqual(["Priya Raman: Asked for a view: Items: 1 change to the view, answered by twin/model"])
      })
    )
  })

  layer(withCrypto(catalogMemoryWith({ answerer: Counting, calls: 1 })))("a table too large for the model", (it) => {
    it.effect(
      "the rules answer at once and the day's one call is still there for the next request",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        StorageUnavailable,
        Effect.Services<typeof assistantEndpoints>
      > {
        const assistant = yield* assistantEndpoints
        const before = yield* Ref.get(asked)
        const wide = yield* assistant.view(wideRequest("sort by name descending")).pipe(as(priya))
        assertTrue(Result.isSuccess(wide), "expected the rules to answer")
        expect(wide.success.answeredBy).toEqual(AnsweredBy.cases.Rules.make({ reason: tooLarge }))
        expect(wide.success.changes).toEqual(sortChanges)
        const after = yield* Ref.get(asked)
        expect(after).toBe(before)
        const next = yield* assistant.view(request("sort by name descending")).pipe(as(priya))
        assertTrue(Result.isSuccess(next), "expected the model to answer")
        assertTrue(AnsweredBy.guards.Model(next.success.answeredBy))
        const afterNext = yield* Ref.get(asked)
        expect(afterNext).toBe(before + 1)
      })
    )
  })
})

/** The sentence the gateway hands on when the calls could not be counted, as the usage contract words it. */
const uncountedWords = "The AI calls could not be counted just now, so the model was not asked. Try again in a moment."

// The handler checks the confirm's revision before it plans the write; another person's save can still land between
// that check and the store's write. The store checks the revision again, in the same step as the write: this store
// makes Dana's save at that moment, once, and then hands Marcus's confirm to the twin.
describe("a confirm another save overtakes after the handler checked its revision", () => {
  layer(Layer.provideMerge(instrumentedImports, App))("the store's own check", (it) => {
    it.effect(
      "is DraftMoved at the revision the save left, and writes nothing",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | ImportView
        | ImportNotFound
        | Cause.NoSuchElementError
        | StorageUnavailable,
        | SecureRandom.SecureRandom
        | ImportStore
        | ItemStore
        | SuggestionStore
        | ModelAllowance
        | Answerer
        | CatalogMemoryRef
        | InstrumentedImports
      > {
        const inner = yield* ImportStore
        const fixture = yield* InstrumentedImports
        const raced = yield* Ref.make(false)
        const commit: ImportStoreShape["commit"] = Effect.fnUntraced(function* (
          write: ConfirmWrite
        ): Effect.fn.Return<Confirmed, StorageUnavailable> {
          if (!(yield* Ref.getAndSet(raced, true))) {
            const found = yield* inner.find(write.draft, write.audit.organizationId)
            yield* inner.decide(
              O.getOrThrow(found),
              dana,
              DecisionDelta.make(
                { set: { "row-2": decisionFromFlags({ out: true }) }, clear: [] },
                { disableChecks: true }
              ),
              noItemsRead,
              O.none()
            )
          }
          return yield* inner.commit(write)
        })
        const imports = fixture.withImportStore(ImportStore.of({ ...inner, commit }))
        const items = yield* itemsEndpoints
        const view = yield* stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(as(marcus))
        const params = { id: view.id }
        const refused = yield* Effect.flip(
          imports
            .commit({
              params,
              payload: ConfirmRequest.make(
                { ...confirmPress(), ...none, revision: view.revision, madeOn: {} },
                { disableChecks: true }
              )
            })
            .pipe(as(marcus))
        )
        expect(S.is(DraftMoved)(refused) ? refused.revision : refused).toBe(view.revision + 1)
        // Nothing of the confirm: no item, the import still open with Dana's decision, no line for an import.
        const stored = yield* items.list().pipe(as(marcus))
        const still = yield* imports.get({ query: { row: [] }, params }).pipe(as(marcus))
        const imported = yield* said("Imported items")
        expect([stored.length, still.status, still.revision, R.keys(still.decisions), imported]).toEqual([
          0,
          "Open",
          view.revision + 1,
          ["row-2"],
          []
        ])
      })
    )
  })
})

describe("a revision the draft has not reached", () => {
  layer(withCrypto(catalogMemory))("is not taken on the client's word", (it) => {
    it.effect(
      "a save whose row names a later madeOn, and a confirm naming a later revision, are refused and write nothing",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | ImportView
        | ImportNotFound
        | {
            readonly revision: number
            readonly changed: boolean
            readonly notApplied: ReadonlyArray<StaleAccept>
            readonly decidedSince: ReadonlyArray<DecidedSince>
          }
        | Cause.NoSuchElementError
        | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer
      > {
        const imports = yield* importsEndpoints
        const view = yield* stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(as(marcus))
        const params = { id: view.id }
        const accept = { "row-2": decisionFromFlags({ out: true }) }
        const save = yield* Effect.flip(
          imports
            .decide({
              params,
              payload: SaveRequest.make(
                { over: {}, madeOn: { "row-2": view.revision + 1 }, set: accept, clear: [] },
                { disableChecks: true }
              )
            })
            .pipe(as(marcus))
        )
        const confirm = yield* Effect.flip(
          imports
            .commit({
              params,
              payload: ConfirmRequest.make(
                { ...confirmPress(), revision: view.revision + 1, madeOn: {}, set: {}, clear: [] },
                { disableChecks: true }
              )
            })
            .pipe(as(marcus))
        )
        expect([S.is(RevisionAhead)(save), S.is(RevisionAhead)(confirm)]).toEqual([true, true])
        const still = yield* imports.get({ query: { row: [] }, params }).pipe(as(marcus))
        expect([still.status, still.revision, R.keys(still.decisions)]).toEqual(["Open", view.revision, []])
      })
    )
  })
})

describe("an accept made before its column was matched again, over the twins", () => {
  layer(withCrypto(catalogMemory))("the twin holds the rule as D1 does", (it) => {
    it.effect(
      "is not applied by a save, which names it, and a confirm that carries it is refused and writes nothing",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | ImportView
        | AlreadyImported
        | ColumnNotFound
        | DraftBusy
        | ImportNotFound
        | RevisionAhead
        | Cause.NoSuchElementError
        | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | ItemStore | SuggestionStore | ModelAllowance | Answerer
      > {
        const imports = yield* importsEndpoints
        const items = yield* itemsEndpoints
        const view = yield* stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(as(marcus))
        const params = { id: view.id }
        const table = yield* imports.table({ params }).pipe(as(dana))
        const other = O.getOrThrow(A.findFirst(table.columns, (column) => column.label === "description"))
        const matched = yield* imports
          .match({ params, payload: { field: "unitCost", column: O.some(other.index) } })
          .pipe(as(dana))
        expect(matched.revision).toBe(view.revision + 1)
        const accept = { "row-2": decisionFromFlags({ accepted: ["unitCost"] }) }
        const saved = yield* imports
          .decide({
            params,
            payload: SaveRequest.make(
              { over: {}, madeOn: { "row-2": view.revision }, set: accept, clear: [] },
              { disableChecks: true }
            )
          })
          .pipe(as(marcus))
        expect(saved.notApplied).toEqual([{ rowId: "row-2", field: "unitCost", kind: "Accept" }])
        const after = yield* imports.get({ query: { row: [] }, params }).pipe(as(marcus))
        expect(R.get(after.decisions, "row-2")).toEqual(O.some(decisionFromFlags({})))
        const refused = yield* Effect.flip(
          imports
            .commit({
              params,
              payload: ConfirmRequest.make(
                {
                  ...confirmPress(),
                  revision: after.revision,
                  madeOn: { "row-2": view.revision },
                  set: accept,
                  clear: []
                },
                { disableChecks: true }
              )
            })
            .pipe(as(marcus))
        )
        expect([S.is(AcceptsTakenBack)(refused), S.is(AcceptsTakenBack)(refused) ? refused.accepts : []]).toEqual([
          true,
          [{ rowId: "row-2", field: "unitCost", kind: "Accept" }]
        ])
        expect((yield* items.list().pipe(as(marcus))).length).toBe(0)
      })
    )
  })
})
