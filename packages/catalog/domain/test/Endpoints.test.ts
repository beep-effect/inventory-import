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
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as TestSchema from "effect/testing/TestSchema"

import * as Meter from "@beep/observability/Meter"

import { ViewRequest } from "@inventory/catalog-contract/Assistant/View.payload"
import { ViewRefusal } from "@inventory/catalog-contract/Assistant/View.read"
import { CatalogColumn } from "@inventory/catalog-contract/Assistant/values/CatalogColumn.value"
import type { ColumnCatalog } from "@inventory/catalog-contract/Assistant/values/ColumnCatalog.value"
import { ViewCommand } from "@inventory/catalog-contract/Assistant/values/ViewCommand.value"
import { ItemQueryParams } from "@inventory/catalog-contract/Catalog.contract"
import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView, OpenImports } from "@inventory/catalog-contract/Import/Import.read"
import { pastImportsShown } from "@inventory/catalog-contract/Import/Import.read"
import type { ImportKept, UploadNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import {
  AlreadyImported,
  DraftBusy,
  DraftMoved,
  ImportNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { RemoveRequest, TakeBackRequest, pressOf } from "@inventory/catalog-contract/Import/Press.payload"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { OutcomeReason, RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import type { ModelAllowanceShape } from "@inventory/catalog-domain/Answer/ModelAllowance.port"
import { ModelAllowance, memoryUsedUpWords } from "@inventory/catalog-domain/Answer/ModelAllowance.port"
import type { ModelAnswered } from "@inventory/catalog-domain/Answer/ModelAnswer.rules"
import { AllowanceAnswer } from "@inventory/catalog-domain/Answer/values/AllowanceAnswer.value"
import type { ModelQuestion } from "@inventory/catalog-domain/Answer/values/ModelQuestion.value"
import { ScriptedAnswer } from "@inventory/catalog-domain/Answer/values/ScriptedAnswer.value"
import { assistantEndpoints } from "@inventory/catalog-domain/Assistant/Assistant.handler"
import { tooLarge, usedUpSentence } from "@inventory/catalog-domain/Assistant/Assistant.handler"
import { readerFor, viewReaderScripted } from "@inventory/catalog-domain/Assistant/ViewReader.memory"
import {
  CatalogMemoryRef,
  catalogMemory,
  catalogMemoryWith,
  decisionLanded
} from "@inventory/catalog-domain/Catalog.memory"
import { ConfirmHeld } from "@inventory/catalog-domain/Confirm/values/ConfirmHeld.value"
import { ConfirmReplacement } from "@inventory/catalog-domain/Confirm/values/ConfirmReplacement.value"
import { CutOffConfirm } from "@inventory/catalog-domain/Confirm/values/CutOffConfirm.value"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { importRows } from "@inventory/catalog-domain/Import/Import.metrics"
import {
  NoImportThere,
  ReviewMovedOn,
  ImportNotFound as UnknownToTheModel
} from "@inventory/catalog-domain/Import/Import.rejection"
import type { ImportCommandsShape } from "@inventory/catalog-domain/Import/ImportCommands.port"
import { ImportCommands } from "@inventory/catalog-domain/Import/ImportCommands.port"
import { ImportListStoreMemory } from "@inventory/catalog-domain/Import/ImportListStore.memory"
import { ImportListStore } from "@inventory/catalog-domain/Import/ImportListStore.port"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStore, draftTries } from "@inventory/catalog-domain/Import/ImportStore.port"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import { ConfirmTaken } from "@inventory/catalog-domain/Import/values/ConfirmTaken.value"
import type { ConfirmWrite } from "@inventory/catalog-domain/Import/values/ConfirmWrite.value"
import { Confirmed } from "@inventory/catalog-domain/Import/values/Confirmed.value"
import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import { LineKept } from "@inventory/catalog-domain/Import/values/LineKept.value"
import { PastImportListQuery } from "@inventory/catalog-domain/Import/values/PastImportListQuery.value"
import { TakeBackCounts } from "@inventory/catalog-domain/Import/values/TakeBackCounts.value"
import { TakeBackHeld } from "@inventory/catalog-domain/Import/values/TakeBackHeld.value"
import type { TakeBackWrite } from "@inventory/catalog-domain/Import/values/TakeBackWrite.value"
import type { ItemPagesShape } from "@inventory/catalog-domain/Item/ItemPages.port"
import { ItemChanged } from "@inventory/catalog-domain/Item/commands/EditItem.command"
import { nothingTakenBack } from "@inventory/catalog-domain/Item/values/SeededTakeBack.value"
import type { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
import { Forbidden } from "@inventory/kernel/AccessError"
import { activityActionWord } from "@inventory/kernel/Activity"
import type { CurrentActor } from "@inventory/kernel/Actor"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { InstrumentedImports, instrumentedImports } from "./instrumentedImports.ts"
import { editsOverTwin } from "./itemEdit.ts"
import {
  as,
  confirmPress,
  dana,
  elena,
  fiveLines,
  marcus,
  priya,
  stage,
  storedOfActor,
  tableOf,
  takeBackPress
} from "./support.ts"

/** The store's query for the parameters the Items page's address carried. */
const queryOf = (params: ItemQueryParams): ItemQuery =>
  ItemQuery.make({
    page: params.page,
    perPage: params.perPage,
    sorting: params.sort,
    filters: params.filters,
    joinOperator: params.joinOperator,
    search: params.search
  })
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
    effect.pipe(
      Effect.flip,
      Effect.map((error) => {
        expect(error).toBeInstanceOf(kind)
      })
    )
)
const lines = Effect.gen(function* () {
  const ref = yield* CatalogMemoryRef
  const state = yield* Ref.get(ref)
  return A.map(state.activity, (line) => `${line.actorName}: ${activityActionWord(line.action)}: ${line.detail}`)
})
const said = (word: string) => Effect.map(lines, A.filter(Str.includes(word)))
/**
 * A write the handler did not see, landed in the twin: Dana's decision of `row` stored on import `id`, and the draft one
 * revision on, as a write that moves the draft leaves them.
 */
const landed = (input: {
  readonly memory: CatalogMemoryRef["Service"]
  readonly id: string
  readonly row: string
  readonly decision: RowDecision
}) => decisionLanded({ ...input, author: dana })

/**
 * The same decision as the catalog's model leaves it: the import one change on, and its revision where it was.
 */
const decidedInModel = Effect.fnUntraced(function* (input: Parameters<typeof landed>[0]): Effect.fn.Return<void> {
  yield* landed(input)
  yield* Ref.update(input.memory, (state) =>
    Struct.assign(state, {
      drafts: A.map(state.drafts, (entry) => {
        if (entry.draft.id !== input.id) return entry
        const { change, revision } = entry.draft
        const moved = Struct.assign(entry.draft, { change: change + 1, revision: revision - 1 })
        return Struct.assign(entry, { draft: Draft.make(moved) })
      })
    })
  )
})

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
              payload: ConfirmRequest.make(confirmPress())
            })
            .pipe(as(marcus), Effect.orDie),
        { concurrency: 1, discard: true }
      )
      const newest = A.map(staged, (entry) => entry.id)
      const all = yield* imports.confirmed().pipe(as(marcus), Effect.orDie)
      // The first screen's list is the model's `PastImports` now; what it reads is the store's newest 50 and the total.
      const store = yield* ImportStore
      const short = yield* store
        .listPast(PastImportListQuery.make({ organizationId: marcus.organizationId, limit: O.some(pastImportsShown) }))
        .pipe(Effect.orDie)
      const other = yield* imports.confirmed().pipe(as(elena), Effect.orDie)
      expect(A.map(all, (entry) => entry.id)).toEqual(newest)
      expect(A.map(short.imports, (entry) => entry.id)).toEqual(A.take(newest, 50))
      expect(short.total - short.imports.length).toBe(2)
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
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | CatalogMemoryRef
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
        Forbidden | ImportView | AlreadyImported | DraftBusy | ImportNotFound | DraftMoved | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | CatalogMemoryRef
      > {
        const imports = yield* importsEndpoints
        const open = yield* imports.open().pipe(as(marcus))
        const { id } = O.getOrThrow(A.head(open.views))
        const confirmed = yield* imports
          .commit({
            params: { id },
            payload: ConfirmRequest.make(confirmPress())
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
        const stored = yield* storedOfActor().pipe(as(priya))
        expect(A.map(stored, (item) => [item.sku, item.name, BigDecimal.format(item.unitCost), item.revision])).toEqual(
          [
            ["AAA-0001", "Oak Crate", "12.5", 1],
            ["AAA-0002", "Steel Bolt", "3", 1],
            ["AAA-0003", "Nylon Rope", "0.75", 1]
          ]
        )
        // Another organization sees none of them.
        const got12 = yield* storedOfActor().pipe(as(elena))
        expect(got12.length).toBe(0)
        yield* refusedAs(
          imports
            .commit({
              params: { id },
              payload: ConfirmRequest.make(confirmPress())
            })
            .pipe(as(marcus)),
          AlreadyImported
        )
        const got13 = yield* storedOfActor().pipe(as(marcus))
        expect(got13.length).toBe(3)
        const got1 = yield* said("Imported items")
        expect(got1).toEqual(["Marcus Oyelaran: Imported items: Created 3 items from five.csv"])
      })
    )

    it.effect(
      "an edit goes up a revision, the same edit again writes nothing, and a stale one is Changed",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        StorageUnavailable,
        ImportStore | CatalogMemoryRef | Effect.Services<ReturnType<typeof editsOverTwin>>
      > {
        const stored = yield* storedOfActor().pipe(as(marcus))
        const crate = O.getOrThrow(A.findFirst(stored, (item) => item.sku === "AAA-0001"))
        const items = yield* editsOverTwin({ who: dana, stored })
        const open = yield* items.current(crate.sku).pipe(Effect.orDie)
        const edit = ItemEdit.make(Struct.assign(crate, { name: "Oak Crate, large" }))
        const edited = yield* items.save(edit).pipe(Effect.orDie)
        expect([edited.name, edited.revision]).toEqual(["Oak Crate, large", 2])
        const same = yield* items.send({ edit: edit, expect: open.version }).pipe(Effect.orDie)
        expect(same).toEqual(edited)
        const late = yield* items
          .send({ edit: ItemEdit.make(Struct.assign(edit, { name: "Oak Crate, small" })), expect: open.version })
          .pipe(Effect.flip, Effect.orDie)
        assertTrue(ItemChanged.is(late), "a competing edit returns the current item")
        expect(late.version).toBe(edited.version)
        const mirrored = yield* storedOfActor().pipe(as(marcus))
        expect(A.findFirst(mirrored, (item) => item.id === crate.id)).toMatchObject(
          O.some({ name: edited.name, revision: edited.revision })
        )
        const state = yield* Ref.get(items.rows.ref)
        expect(A.fromIterable(HashMap.values(state.editLines))).toMatchObject([
          { actorId: dana.id, action: "ItemEdited", fact: O.some({ sku: crate.sku, name: edited.name }) }
        ])
        const duplicate = yield* said("Edited an item")
        expect(duplicate).toEqual([])
      })
    )

    it.effect(
      "a take-back removes the untouched items, keeps and names the edited one, and a second press writes nothing",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        DraftBusy | DraftMoved | Forbidden | ImportNotFound | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | CatalogMemoryRef
      > {
        const imports = yield* importsEndpoints
        const lists = yield* ImportStore
        const past = yield* lists.listPast(
          PastImportListQuery.make({ organizationId: marcus.organizationId, limit: O.some(pastImportsShown) })
        )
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
        const got14 = yield* storedOfActor().pipe(as(marcus))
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
        | Effect.Error<ReturnType<Effect.Success<typeof importsEndpoints>["get"]>>
        | StorageUnavailable,
        | Effect.Services<typeof importsEndpoints | typeof stage>
        | ImportStore
        | CatalogMemoryRef
        | Effect.Services<ReturnType<typeof editsOverTwin>>
      > {
        const imports = yield* importsEndpoints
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
            payload: ConfirmRequest.make(confirmPress())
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
        // Replace is saved before the press, as a decision of its own: a confirm carrying one is refused.
        yield* landed({
          memory: yield* CatalogMemoryRef,
          id: second.id,
          row: "row-2",
          decision: RowDecision.fromFlags({ stored: "Replace" })
        })
        const confirmed = yield* imports
          .commit({
            params: { id: second.id },
            payload: ConfirmRequest.make(confirmPress())
          })
          .pipe(as(marcus))
        assertTrue(O.isSome(confirmed.result), "expected confirmed.result to be present")
        expect([confirmed.result.value.created, confirmed.result.value.updated]).toEqual([1, 1])

        const stored = yield* storedOfActor().pipe(as(marcus))
        const replaced = A.findFirst(stored, (item) => item.sku === "AAA-0001")
        const created = A.findFirst(stored, (item) => item.sku === "AAA-0002")
        assertTrue(O.isSome(replaced), "expected replaced to be present")
        assertTrue(O.isSome(created), "expected created to be present")
        const items = yield* editsOverTwin({ who: dana, stored })
        yield* items
          .save(ItemEdit.make(Struct.assign(replaced.value, { name: "Oak Crate XL, edited" })))
          .pipe(Effect.orDie)
        const replacementOnly = yield* store.takeBackCounts(second.id, marcus.organizationId)
        expect(replacementOnly).toEqual(TakeBackCounts.make({ kept: 0, keptReplaced: 1 }))
        yield* items
          .save(ItemEdit.make(Struct.assign(created.value, { name: "Pine Crate, edited" })))
          .pipe(Effect.orDie)
        const bothEdited = yield* pipe(second.id, store.takeBackCounts(marcus.organizationId))
        expect(bothEdited).toEqual(TakeBackCounts.make({ kept: 1, keptReplaced: 1 }))
        const otherOrganization = yield* store.takeBackCounts(second.id, elena.organizationId)
        expect(otherOrganization).toEqual(TakeBackCounts.make({ kept: 0, keptReplaced: 0 }))
      })
    )
  })

  layer(App)("decisions and removal", (it) => {
    it.effect(
      "removes an open draft once for its editor and keeps one removal in activity after a retry",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | Effect.Error<ReturnType<typeof stage>>
        | ImportKept
        | ImportNotFound
        | DraftMoved
        | Forbidden
        | StorageUnavailable,
        Effect.Services<typeof importsEndpoints> | CatalogMemoryRef
      > {
        const imports = yield* importsEndpoints
        const fileName = "remove-once.csv"
        const staged = yield* stage(tableOf({ fileName, lines: A.take(fiveLines, 1) })).pipe(as(marcus))
        const remove = imports.remove({
          params: { id: staged.id },
          payload: RemoveRequest.make({ commandId: SecureRandom.uuidV4Unsafe(), seen: pressOf(staged.press).seen })
        })
        const activity = said(`Removed an import: ${fileName}:`)
        const viewer = yield* Effect.result(remove.pipe(as(priya)))
        const otherOrganization = yield* Effect.result(remove.pipe(as(elena)))
        expect(O.getOrThrow(Result.getFailure(viewer))).toBeInstanceOf(Forbidden)
        expect(O.getOrThrow(Result.getFailure(otherOrganization))).toBeInstanceOf(ImportNotFound)
        const beforeRemoval = yield* activity
        expect(beforeRemoval).toEqual([])

        yield* remove.pipe(as(marcus))
        const retry = yield* Effect.result(remove.pipe(as(marcus)))
        expect(O.getOrThrow(Result.getFailure(retry))).toBeInstanceOf(ImportNotFound)
        const afterRemoval = yield* activity
        expect(afterRemoval).toEqual([
          "Marcus Oyelaran: Removed an import: remove-once.csv: 1 row, nothing had been imported"
        ])
      })
    )

    it.effect(
      "marks an import the model has no record of, and only that one, where neither has a press picture",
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
        yield* Ref.update(memory, (state) =>
          Struct.assign(state, {
            drafts: A.map(state.drafts, (entry) =>
              entry.draft.id === staged.id
                ? Struct.assign(entry, { draft: Draft.make(Struct.assign(entry.draft, { modelStaged: true })) })
                : entry
            )
          })
        )
        const read = yield* imports.get({ params: { id: staged.id }, query: { row: [] } }).pipe(as(marcus))
        expect(read.press).toEqual(O.none())
        expect(read.legacyReview).toBe(false)
      })
    )
  })
})

layer(Layer.provideMerge(instrumentedImports, App))("sparse import details", (it) => {
  it.effect(
    "restarts the sparse view when a write lands between reading the draft and its decisions",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | DraftBusy
      | FileProblem
      | Forbidden
      | UploadNotFound
      | ImportNotFound
      | Cause.NoSuchElementError
      | StorageUnavailable,
      | SecureRandom.SecureRandom
      | ImportStore
      | SuggestionStore
      | ModelAllowance
      | CatalogMemoryRef
      | InstrumentedImports
    > {
      const inner = yield* ImportStore
      const memory = yield* CatalogMemoryRef
      const fixture = yield* InstrumentedImports
      const staged = yield* stage(tableOf({ fileName: "raced-read.csv", lines: fiveLines })).pipe(as(marcus))
      const calls = yield* Ref.make(0)
      const alwaysRacing = yield* Ref.make(false)
      const decisions: ImportStoreShape["decisions"] = dual(
        2,
        Effect.fnUntraced(function* (
          ...[id, organizationId]: Parameters<ImportStoreShape["decisions"]>
        ): Effect.fn.Return<Effect.Success<ReturnType<ImportStoreShape["decisions"]>>, StorageUnavailable> {
          const call = yield* Ref.updateAndGet(calls, Num.increment)
          if (call === 1 || (yield* Ref.get(alwaysRacing))) {
            yield* landed({
              memory,
              id,
              row: "row-5",
              decision: RowDecision.fromFlags({ edits: { name: `Copper Plate ${call}` } })
            })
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

  it.effect(
    "reads the import again when a decision that leaves its revision lands between the draft and its decisions",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | DraftBusy
      | FileProblem
      | Forbidden
      | UploadNotFound
      | ImportNotFound
      | Cause.NoSuchElementError
      | StorageUnavailable,
      | SecureRandom.SecureRandom
      | ImportStore
      | SuggestionStore
      | ModelAllowance
      | CatalogMemoryRef
      | InstrumentedImports
    > {
      const inner = yield* ImportStore
      const memory = yield* CatalogMemoryRef
      const fixture = yield* InstrumentedImports
      const staged = yield* stage(tableOf({ fileName: "decided-between-reads.csv", lines: fiveLines })).pipe(as(marcus))
      // The row a colleague decides at the next read of the decisions, once.
      const next = yield* Ref.make(O.none<string>())
      const decisions: ImportStoreShape["decisions"] = dual(
        2,
        Effect.fnUntraced(function* (
          ...[id, organizationId]: Parameters<ImportStoreShape["decisions"]>
        ): Effect.fn.Return<Effect.Success<ReturnType<ImportStoreShape["decisions"]>>, StorageUnavailable> {
          const due = yield* Ref.getAndSet(next, O.none())
          yield* O.match(due, {
            onNone: () => Effect.void,
            onSome: (row) => decidedInModel({ memory, id, row, decision: RowDecision.fromFlags({ out: true }) })
          })
          return yield* inner.decisions(id, organizationId)
        })
      )
      const imports = fixture.withImportStore(ImportStore.of({ ...inner, decisions }))
      const params = { id: staged.id }
      yield* Ref.set(next, O.some("row-2"))
      const whole = yield* imports.get({ params, query: { row: [] } }).pipe(as(marcus))
      expect([whole.change, whole.revision, R.keys(whole.decisions)]).toEqual([
        staged.change + 1,
        staged.revision,
        ["row-2"]
      ])
      yield* Ref.set(next, O.some("row-5"))
      const sparse = yield* imports.get({ params, query: { row: [RowId.make("row-5")] } }).pipe(as(marcus))
      expect([sparse.change, sparse.revision, R.keys(sparse.decisions)]).toEqual([
        staged.change + 2,
        staged.revision,
        ["row-2", "row-5"]
      ])
    })
  )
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
const Counting = readerFor(
  Effect.sync(() => {
    const ask = Effect.fnUntraced(function* (self: ModelQuestion): Effect.fn.Return<ModelAnswered<ViewCommand>> {
      yield* Ref.update(asked, Num.increment)
      expect(self.prompt).toBe(
        'The table and its columns:\n{"table":"Items","searchable":false,"columns":[{"id":"name","label":"Name","type":"Text","sortable":true,"hideable":false,"operators":["iLike"],"values":[]},{"id":"unit","label":"Unit","type":"Select","sortable":true,"hideable":true,"operators":["inArray"],"values":["EA","KG"]}]}\n\nThe person asks: sort by name descending'
      )
      yield* Effect.annotateCurrentSpan("ai.question", self.name)
      const value = yield* ViewCommand.decodeUnknownResult(sortByName).pipe(Effect.fromResult, Effect.orDie)
      const answered: ModelAnswered<ViewCommand> = {
        value,
        answeredBy: AnsweredBy.cases.Model.make({ provider: "OpenRouter", model: "twin/model", fallback: false })
      }
      return answered
    })
    return { status: "On" as const, ask }
  })
)

layer(App)("stock-only edits", (it) => {
  it.effect(
    "persists cost-only and quantity-only edits once each",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof stage>>
      | Effect.Error<ReturnType<Effect.Success<typeof importsEndpoints>["commit"]>>
      | StorageUnavailable,
      | Exclude<Effect.Services<ReturnType<typeof stage>>, CurrentActor>
      | Effect.Services<ReturnType<typeof editsOverTwin>>
      | ImportStore
    > {
      const imports = yield* importsEndpoints
      const ready = yield* stage(tableOf({ fileName: "edits.csv", lines: A.take(fiveLines, 1) })).pipe(as(marcus))
      yield* imports
        .commit({
          params: { id: ready.id },
          payload: ConfirmRequest.make(confirmPress())
        })
        .pipe(as(marcus))
      const stored = storedOfActor().pipe(as(marcus))
      const before = yield* stored
      const crate = O.getOrThrow(A.findFirst(before, (item) => item.sku === "AAA-0001"))
      const read = Effect.map(stored, (all) => O.getOrThrow(A.findFirst(all, (item) => item.id === crate.id)))
      const items = yield* editsOverTwin({ who: dana, stored: before })
      const sameCost = BigDecimal.fromStringUnsafe("12.5000")
      yield* items.save(ItemEdit.make(Struct.assign(crate, { unitCost: sameCost }))).pipe(Effect.orDie)
      expect((yield* read).revision).toBe(crate.revision)
      const unitCost = BigDecimal.fromStringUnsafe("12.75")
      yield* items.save(ItemEdit.make(Struct.assign(crate, { unitCost }))).pipe(Effect.orDie)
      const cost = yield* read
      expect([BigDecimal.format(cost.unitCost), cost.revision]).toEqual(["12.75", crate.revision + 1])
      const payload = ItemEdit.make(Struct.assign(cost, { quantityOnHand: cost.quantityOnHand + 1 }))
      yield* items.save(payload).pipe(Effect.orDie)
      const quantity = yield* read
      expect([quantity.quantityOnHand, quantity.revision]).toEqual([cost.quantityOnHand + 1, cost.revision + 1])
      yield* items.save(payload).pipe(Effect.orDie)
      expect((yield* read).revision).toBe(quantity.revision)
    })
  )
})

/** The Items page's reads over the model's rows, which hold what Marcus and Elena imported, each in their organization. */
const pagesOfMarcus = Effect.fn("test.pagesOfMarcus")(function* (): Effect.fn.Return<
  ItemPagesShape,
  StorageUnavailable,
  ImportStore | Effect.Services<ReturnType<typeof editsOverTwin>>
> {
  const stored = yield* storedOfActor().pipe(as(marcus))
  const beside = yield* storedOfActor().pipe(as(elena))
  const { pages } = yield* editsOverTwin({
    who: marcus,
    stored,
    beside: { organizationId: elena.organizationId, stored: beside }
  })
  return pages
})

layer(withCrypto(catalogMemory))("items pages, as the store pages them", (it) => {
  it.effect(
    "filters and sorts before paging and counts only the actor's organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof stage>>
      | Effect.Error<ReturnType<Effect.Success<typeof importsEndpoints>["commit"]>>
      | S.SchemaError,
      | Exclude<Effect.Services<ReturnType<typeof stage>>, CurrentActor>
      | Effect.Services<ReturnType<typeof pagesOfMarcus>>
    > {
      const imports = yield* importsEndpoints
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
            payload: ConfirmRequest.make(confirmPress())
          })
          .pipe(as(actor))
      }
      const items = yield* pagesOfMarcus()
      for (const [page, sku] of [
        ["1", "AAA-0002"],
        ["2", "AAA-0001"]
      ] as const) {
        const query = yield* ItemQueryParams.decodeEffect({
          page,
          perPage: "1",
          sort: '[{"id":"name","desc":true}]',
          filters: '[{"id":"name","value":"t","variant":"text","operator":"iLike"}]',
          joinOperator: "and"
        })
        const result = yield* items.page({ organizationId: marcus.organizationId, query: queryOf(query) })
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
        const query = yield* ItemQueryParams.decodeEffect({
          page: "1",
          perPage: "10",
          sort: '[{"id":"sku","desc":false}]',
          filters,
          joinOperator,
          search
        })
        const result = yield* items.page({ organizationId: marcus.organizationId, query: queryOf(query) })
        expect(A.map(result.data, (item) => item.sku)).toEqual(skus)
        expect(result.total).toBe(skus.length)
      }
    })
  )
})

layer(Layer.fresh(App))("item facets, as the store counts them", (it) => {
  it.effect(
    "facets count values and ranges only in the actor's organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof stage>>
      | Effect.Error<ReturnType<Effect.Success<typeof importsEndpoints>["commit"]>>,
      | Exclude<Effect.Services<ReturnType<typeof stage>>, CurrentActor>
      | Effect.Services<ReturnType<typeof pagesOfMarcus>>
    > {
      const imports = yield* importsEndpoints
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
            payload: ConfirmRequest.make(confirmPress())
          })
          .pipe(as(actor))
      }
      const items = yield* pagesOfMarcus()
      const facets = yield* items.facets(marcus.organizationId)
      expect(facets.total).toBe(3)
      expect(facets.category).toEqual([
        { value: "Components", count: 1 },
        { value: "Packaging", count: 2 }
      ])
      expect(facets.quantityOnHand).toEqual({ min: O.some(10), max: O.some(200) })
      expect(facets.unitCost).toEqual({ min: O.some(3), max: O.some(12.5) })
      // Elena's one item is in the same rows, so the counts above left it out.
      const theirs = yield* items.facets(elena.organizationId)
      expect([theirs.total, theirs.category]).toEqual([1, [{ value: "RawMaterials", count: 1 }]])
      const emptyFacets = yield* items.facets(OrganizationId.make("org_empty"))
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

layer(ImportListStoreMemory.pipe(Layer.provideMerge(Layer.fresh(App))))("decision history after take-back", (it) => {
  it.effect(
    "only the decision for the removed item is marked taken back",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof stage>>
      | Effect.Error<ReturnType<Effect.Success<typeof importsEndpoints>["commit"]>>
      | Effect.Error<ReturnType<Effect.Success<typeof importsEndpoints>["takeBack"]>>
      | Effect.Error<ReturnType<Effect.Success<typeof importsEndpoints>["get"]>>
      | StorageUnavailable,
      | Exclude<Effect.Services<ReturnType<typeof stage>>, CurrentActor>
      | Effect.Services<ReturnType<typeof editsOverTwin>>
      | ImportStore
      | ImportListStore
      | CatalogMemoryRef
    > {
      const imports = yield* importsEndpoints
      const view = yield* stage(
        tableOf({
          fileName: "two.csv",
          lines: A.map(A.take(fiveLines, 2), (line, index) => (index === 0 ? { ...line, name: " Oak Crate " } : line))
        })
      ).pipe(as(marcus))
      const params = { id: view.id }
      // Each decision is saved before the confirm, as a confirm carrying decisions of its own is refused.
      const memory = yield* CatalogMemoryRef
      yield* landed({ memory, id: view.id, row: "row-2", decision: RowDecision.fromFlags({ accepted: ["name"] }) })
      yield* landed({
        memory,
        id: view.id,
        row: "row-3",
        decision: RowDecision.fromFlags({ edits: { name: "Steel Bolt, large" } })
      })
      yield* imports
        .commit({
          params,
          payload: ConfirmRequest.make(confirmPress())
        })
        .pipe(as(marcus))
      const lists = yield* ImportListStore
      const history = yield* lists.changes(marcus.organizationId)
      expect(O.getOrThrow(A.findFirst(history, ({ sku }) => sku === "AAA-0001"))).toMatchObject({
        change: {
          basis: ProposalEvidence.cases.TrimSpaces.make({ cell: " Oak Crate ", rows: 1 })
        }
      })
      const takenBackBySku = Effect.map(lists.changes(marcus.organizationId), (changes) =>
        R.fromIterableWith(changes, ({ sku, takenBack }) => [sku, takenBack])
      )
      const before = yield* takenBackBySku
      expect(before).toEqual({ "AAA-0001": false, "AAA-0002": false })
      const stock = yield* storedOfActor().pipe(as(marcus))
      const kept = O.getOrThrow(A.findFirst(stock, (item) => item.sku === "AAA-0001"))
      const items = yield* editsOverTwin({ who: marcus, stored: stock })
      yield* items.save(ItemEdit.make(Struct.assign(kept, { name: "Oak Crate, edited" }))).pipe(Effect.orDie)
      yield* imports.takeBack({ params, payload: takeBackPress() }).pipe(as(marcus))
      const after = yield* takenBackBySku
      expect(after).toEqual({ "AAA-0001": false, "AAA-0002": true })
    })
  )
})

describe("the table assistant, over the twins", () => {
  // A model that is busy, and one whose answer is not a `ViewCommand`, are each the declared `AiUnavailable`, never a
  // defect: the rules answer with its reason, and the day's one call is spent, so the next request finds it used.
  for (const failing of [
    {
      name: "a model that is busy",
      script: ScriptedAnswer.cases.Trouble.make({ trouble: "Busy", retryable: true }),
      reason: "The model is busy right now. Try again in a minute."
    },
    {
      name: "a model whose answer does not fit",
      script: ScriptedAnswer.cases.Answer.make({ value: { changes: "sort by name", cannot: "" } }),
      reason: "The model answered, but its answer could not be used. Nothing it said was kept; try again."
    }
  ]) {
    layer(
      withCrypto(
        catalogMemoryWith({
          reader: viewReaderScripted({ model: "twin/model", answers: [failing.script] }),
          calls: 1
        })
      )
    )(failing.name, (it) => {
      it.effect(
        "answers by the rules with the reason, spends the day's one call and records no assistant Activity",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          StorageUnavailable,
          Effect.Services<typeof assistantEndpoints> | CatalogMemoryRef
        > {
          const assistant = yield* assistantEndpoints
          const ask = assistant.view(request("sort by name descending")).pipe(as(priya))
          const result = yield* ask
          assertSuccess(
            Result.map(result, ({ answeredBy }) => answeredBy),
            AnsweredBy.cases.Rules.make({ reason: `${failing.reason} The rules answered instead.` })
          )
          // The rules still do the work: the same sort, read from the words.
          expect(Result.map(result, ({ changes }) => changes)).toEqual(Result.succeed(sortChanges))
          // The call was taken before the model was asked, so the next request finds the day's allowance used.
          const next = yield* ask
          assertSuccess(
            Result.map(next, ({ answeredBy }) => answeredBy),
            AnsweredBy.cases.Rules.make({ reason: usedUpSentence(memoryUsedUpWords) })
          )
          const activity = yield* said("Asked for a view")
          expect(activity).toEqual([])
        })
      )
    })
  }

  layer(
    withCrypto(
      catalogMemoryWith({
        reader: viewReaderScripted({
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
        catalogMemoryWith({ reader: viewReaderScripted({ model: "twin/model", answers: [] }), calls: 40 }),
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

  layer(withCrypto(catalogMemoryWith({ reader: Counting, calls: 1 })))("one call left", (it) => {
    it.effect(
      "the model answers once and leaves one line; with the allowance used the rules answer and no model is asked",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        StorageUnavailable,
        Effect.Services<typeof assistantEndpoints> | CatalogMemoryRef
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

  layer(withCrypto(catalogMemoryWith({ reader: Counting, calls: 1 })))("a table too large for the model", (it) => {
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

// The handler plans a confirm from the import as it reads it; another write can land between that read and the store's
// own. The store alone checks the revision the plan was made from, in the same step as the write: this store lands one
// at that moment, once (Dana's decision of row 2, the draft one revision on), and then hands Marcus's confirm to the twin.
describe("a confirm another write overtakes after the handler read the import", () => {
  layer(Layer.provideMerge(instrumentedImports, App))("the store's own check", (it) => {
    it.effect(
      "is DraftMoved at the revision the write left, and writes nothing",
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
        | SuggestionStore
        | ModelAllowance
        | CatalogMemoryRef
        | InstrumentedImports
      > {
        const inner = yield* ImportStore
        const memory = yield* CatalogMemoryRef
        const fixture = yield* InstrumentedImports
        const raced = yield* Ref.make(false)
        const commit: ImportStoreShape["commit"] = Effect.fnUntraced(function* (
          write: ConfirmWrite
        ): Effect.fn.Return<Confirmed, StorageUnavailable> {
          if (!(yield* Ref.getAndSet(raced, true))) {
            yield* landed({ memory, id: write.draft, row: "row-2", decision: RowDecision.fromFlags({ out: true }) })
          }
          return yield* inner.commit(write)
        })
        const imports = fixture.withImportStore(ImportStore.of({ ...inner, commit }))
        const view = yield* stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(as(marcus))
        const params = { id: view.id }
        const refused = yield* Effect.flip(
          imports
            .commit({
              params,
              payload: ConfirmRequest.make(confirmPress())
            })
            .pipe(as(marcus))
        )
        expect(DraftMoved.is(refused) ? refused.revision : refused).toBe(view.revision + 1)
        // Nothing of the confirm: no item, the import still open with Dana's decision, no line for an import.
        const stored = yield* storedOfActor().pipe(as(marcus))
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

// The catalog's model, which takes every press and holds none of them; a test gives its own answer where it matters.
const press: ImportCommandsShape["press"] = () => Effect.succeedNone
const taken: ImportCommandsShape["confirm"] = () =>
  Effect.succeed(ConfirmTaken.make({ line: LineKept.Enum.ByTheModel, replacements: [] }))
const takeBack: ImportCommandsShape["takeBack"] = () => Effect.void
const takeBackSeeded: ImportCommandsShape["takeBackSeeded"] = () => Effect.succeed(nothingTakenBack)
const heldTakenBack: ImportCommandsShape["heldTakenBack"] = () => Effect.succeed(TakeBackHeld.Enum.NotHeld)
const noRecord: ImportCommandsShape["heldTakenBack"] = () => Effect.succeed(TakeBackHeld.Enum.NoRecord)
const noneHeld: ImportCommandsShape["heldConfirm"] = () => Effect.succeed(ConfirmHeld.cases.NotHeld.make({}))
const reopen: ImportCommandsShape["reopen"] = () => Effect.void
const remove: ImportCommandsShape["remove"] = () => Effect.void
const takingEveryPress = ImportCommands.of({
  press,
  confirm: taken,
  takeBack,
  takeBackSeeded,
  heldTakenBack,
  heldConfirm: noneHeld,
  reopen,
  remove
})

// The model refuses a press behind the import's last change at once; the stored rows can still be waiting for that
// change. The screen waits for the change the refusal names, so it has to be one the press had not seen.
describe("a press the model refuses as behind the import, while the stored rows have not caught up", () => {
  layer(App, { buildPerTest: true })("the place the refusal names", (it) => {
    it.effect.each([
      { last: 9, named: 9 },
      // Never the change the press was made on, whatever the model answers.
      { last: 7, named: 8 }
    ])(
      "is change $named where the press saw 7 and the model is at $last",
      Effect.fnUntraced(function* ({
        last,
        named
      }): Effect.fn.Return<
        void,
        | void
        | ImportView
        | Effect.Error<ReturnType<typeof stage>>
        | Effect.Error<ReturnType<Effect.Success<typeof importsEndpoints>["commit"]>>,
        Effect.Services<typeof importsEndpoints>
      > {
        const movedOn = () => Effect.fail(ReviewMovedOn.make({ last }))
        const taking = yield* importsEndpoints.pipe(Effect.provideService(ImportCommands, takingEveryPress))
        const model = ImportCommands.of(
          Struct.assign(takingEveryPress, { confirm: movedOn, takeBack: movedOn, remove: movedOn })
        )
        const refusing = yield* importsEndpoints.pipe(Effect.provideService(ImportCommands, model))
        const view = yield* stage(tableOf({ fileName: "behind.csv", lines: fiveLines })).pipe(as(marcus))
        expect(view.change).toBe(0)
        const params = { id: view.id }
        const commandId = SecureRandom.uuidV4Unsafe()
        const confirm = yield* refusing
          .commit({ params, payload: ConfirmRequest.make(Struct.assign(confirmPress(), { seen: 7 })) })
          .pipe(as(marcus), Effect.flip)
        const remove = yield* refusing
          .remove({ params, payload: RemoveRequest.make({ commandId, seen: 7 }) })
          .pipe(as(marcus), Effect.flip)
        yield* taking.commit({ params, payload: ConfirmRequest.make(confirmPress()) }).pipe(as(marcus))
        const takeBack = yield* refusing
          .takeBack({ params, payload: TakeBackRequest.make({ commandId, seen: 7 }) })
          .pipe(as(marcus), Effect.flip)
        expect(
          A.map([confirm, remove, takeBack], (refused) => (DraftMoved.is(refused) ? refused.change : refused))
        ).toEqual([named, named, named])
      })
    )
  })
})

// The model takes the confirm, and the stored rows learn its change before today's tables hold the write: the draft is
// one change on, and still open.
describe("an import whose confirm the model is still writing", () => {
  layer(App, { buildPerTest: true })("read while its stored change moves", (it) => {
    it.effect(
      "is answered as being written, never as open for review again",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | Effect.Error<ReturnType<typeof stage>>
        | Effect.Error<ReturnType<Effect.Success<typeof importsEndpoints>["get"]>>,
        Effect.Services<typeof importsEndpoints> | CatalogMemoryRef
      > {
        const memory = yield* CatalogMemoryRef
        // The change lands after the read took the draft, and before it looks at the draft again.
        const heldConfirm: ImportCommandsShape["heldConfirm"] = ({ importId }) =>
          Effect.as(
            decidedInModel({ memory, id: importId, row: "row-2", decision: RowDecision.fromFlags({ out: true }) }),
            ConfirmHeld.cases.Writing.make({})
          )
        const model = ImportCommands.of(Struct.assign(takingEveryPress, { heldConfirm }))
        const imports = yield* importsEndpoints.pipe(Effect.provideService(ImportCommands, model))
        const staged = yield* stage(tableOf({ fileName: "being-written.csv", lines: fiveLines })).pipe(as(marcus))
        const read = yield* imports.get({ params: { id: staged.id }, query: { row: [] } }).pipe(as(marcus))
        expect([read.change, read.status, O.isNone(read.result)]).toEqual([staged.change + 1, "Imported", true])
      })
    )
  })
})

// The request that pressed Import can lose the model's answer, or its own write. Whether the press was taken is then
// asked, so "nothing was written" is said only where it is true.
// decision: 2026-12-25-a-press-the-app-accepted-is-finished-for-the-person
describe("a confirm that failed on our side", () => {
  /** Marcus's press on a new import whose answer from the model is lost, the model then answering `heldConfirm` so. */
  const pressedAndLost = Effect.fnUntraced(function* ({
    heldConfirm,
    payload
  }: {
    readonly heldConfirm: ImportCommandsShape["heldConfirm"]
    readonly payload: ConfirmRequest
  }): Effect.fn.Return<
    ImportView,
    Effect.Error<ReturnType<Effect.Success<typeof importsEndpoints>["commit"]>>,
    Effect.Services<typeof importsEndpoints>
  > {
    const view = yield* stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(as(marcus), Effect.orDie)
    const confirm: ImportCommandsShape["confirm"] = () => Effect.fail(StorageUnavailable.make({ during: "Write" }))
    const model = ImportCommands.of(Struct.assign(takingEveryPress, { confirm, heldConfirm }))
    const imports = yield* importsEndpoints.pipe(Effect.provideService(ImportCommands, model))
    return yield* imports.commit({ params: { id: view.id }, payload }).pipe(as(marcus))
  })

  /** Writes the press `payload` of an import as another request does, which finishes it while the press is still out. */
  const writtenElsewhere = Effect.fnUntraced(function* (
    payload: ConfirmRequest
  ): Effect.fn.Return<(id: ImportId) => Effect.Effect<ImportView>, never, Effect.Services<typeof importsEndpoints>> {
    const other = yield* importsEndpoints.pipe(Effect.provideService(ImportCommands, takingEveryPress))
    return (id) => other.commit({ params: { id }, payload }).pipe(as(marcus), Effect.orDie)
  })

  layer(App, { buildPerTest: true })("the model's answer to the press lost", (it) => {
    it.effect(
      "is answered as being written, and never said to have failed, when the model holds the press",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Effect.Error<ReturnType<typeof pressedAndLost>>,
        Effect.Services<ReturnType<typeof pressedAndLost>> | CatalogMemoryRef
      > {
        const answered = yield* pressedAndLost({
          heldConfirm: () => Effect.succeed(ConfirmHeld.cases.Writing.make({})),
          payload: ConfirmRequest.make(confirmPress())
        })
        expect([answered.status, O.isNone(answered.result)]).toEqual(["Imported", true])
        const failed = yield* said("failed")
        expect(failed).toEqual([])
      })
    )

    it.effect(
      "fails as nothing saved, with its line in Activity, when the model holds none",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        ImportView,
        Effect.Services<ReturnType<typeof pressedAndLost>> | CatalogMemoryRef
      > {
        const refused = yield* pressedAndLost({
          heldConfirm: noneHeld,
          payload: ConfirmRequest.make(confirmPress())
        }).pipe(Effect.flip)
        expect(refused).toEqual(StorageUnavailable.make({ during: "Write" }))
        const failed = yield* said("failed")
        expect(failed).toEqual(["Marcus Oyelaran: Import failed, nothing was written: five.csv"])
      })
    )

    it.effect(
      "fails as a read, and says nothing in Activity, when the model cannot be asked",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        ImportView,
        Effect.Services<ReturnType<typeof pressedAndLost>> | CatalogMemoryRef
      > {
        const refused = yield* pressedAndLost({
          heldConfirm: () => Effect.fail(StorageUnavailable.make({ during: "Read" })),
          payload: ConfirmRequest.make(confirmPress())
        }).pipe(Effect.flip)
        expect(refused).toEqual(StorageUnavailable.make({ during: "Read" }))
        const failed = yield* said("failed")
        expect(failed).toEqual([])
      })
    )

    it.effect(
      "is answered as imported when another reader finishes it while this request asks",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Effect.Error<ReturnType<typeof pressedAndLost>>,
        Effect.Services<ReturnType<typeof pressedAndLost>> | CatalogMemoryRef
      > {
        const payload = ConfirmRequest.make(confirmPress())
        const write = yield* writtenElsewhere(payload)
        const answered = yield* pressedAndLost({
          // Written after this request read the import as open, so nothing is held by the time the model answers.
          heldConfirm: ({ importId }) => Effect.as(write(importId), ConfirmHeld.cases.NotHeld.make({})),
          payload
        })
        expect([answered.status, O.isSome(answered.result)]).toEqual(["Imported", true])
        const failed = yield* said("failed")
        expect(failed).toEqual([])
      })
    )

    it.effect(
      "leaves no line saying it failed when another reader finishes it right before the line is written",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | ImportView
        | Cause.NoSuchElementError
        | Effect.Error<ReturnType<Effect.Success<typeof importsEndpoints>["get"]>>,
        Effect.Services<ReturnType<typeof pressedAndLost>> | CatalogMemoryRef
      > {
        const payload = ConfirmRequest.make(confirmPress())
        const write = yield* writtenElsewhere(payload)
        const inner = yield* ImportStore
        const written = yield* Ref.make(O.none<ImportId>())
        const failed: ImportStoreShape["failed"] = (line) =>
          write(line.draft).pipe(
            Effect.andThen(Ref.set(written, O.some(line.draft))),
            Effect.andThen(inner.failed(line))
          )
        yield* pressedAndLost({ heldConfirm: noneHeld, payload }).pipe(
          Effect.provideService(ImportStore, ImportStore.of({ ...inner, failed })),
          Effect.flip
        )
        // The other write really landed: without it there would be no line either, had that write died.
        const id = yield* written.pipe(Ref.get, Effect.flatMap(Effect.fromOption))
        const imports = yield* importsEndpoints
        const read = yield* imports.get({ params: { id }, query: { row: [] } }).pipe(as(marcus))
        expect([read.status, O.isSome(read.result)]).toEqual(["Imported", true])
        const failures = yield* said("failed")
        expect(failures).toEqual([])
      })
    )
  })

  layer(App, { buildPerTest: true })("the list of open imports", (it) => {
    it.effect(
      "still lists every import when the model cannot be read for one of them",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Effect.Error<ReturnType<typeof stage>>,
        Effect.Services<typeof importsEndpoints>
      > {
        const unread = yield* stage(tableOf({ fileName: "unread.csv", lines: fiveLines })).pipe(as(marcus))
        yield* stage(tableOf({ fileName: "read.csv", lines: fiveLines })).pipe(as(marcus))
        const heldConfirm: ImportCommandsShape["heldConfirm"] = (asked) =>
          asked.importId === unread.id ? Effect.fail(StorageUnavailable.make({ during: "Read" })) : noneHeld(asked)
        const imports = yield* importsEndpoints.pipe(
          Effect.provideService(ImportCommands, ImportCommands.of(Struct.assign(takingEveryPress, { heldConfirm })))
        )
        const listed = yield* imports.open().pipe(as(marcus))
        const names = A.map(listed.views, (view) => view.fileName)
        expect(A.sort(names, Order.String)).toEqual(["read.csv", "unread.csv"])
      })
    )

    it.effect(
      "fails when the list itself cannot be read",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, OpenImports, Effect.Services<typeof importsEndpoints>> {
        const inner = yield* ImportStore
        const listOpen: ImportStoreShape["listOpen"] = () => Effect.fail(StorageUnavailable.make({ during: "Read" }))
        const imports = yield* importsEndpoints.pipe(
          Effect.provideService(ImportCommands, takingEveryPress),
          Effect.provideService(ImportStore, ImportStore.of({ ...inner, listOpen }))
        )
        const refused = yield* imports.open().pipe(as(marcus), Effect.flip)
        expect(refused).toEqual(StorageUnavailable.make({ during: "Read" }))
      })
    )
  })

  layer(App)("a read that finds one it cannot finish", (it) => {
    it.effect(
      "still opens the import, as being written, when today's write dies",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Effect.Error<ReturnType<typeof stage>> | ImportNotFound,
        Effect.Services<typeof importsEndpoints>
      > {
        const view = yield* stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(as(marcus))
        const { commandId } = confirmPress()
        const confirmedAt = yield* DateTime.now
        const held = ConfirmHeld.cases.CutOff.make({
          cutOff: CutOffConfirm.make({
            organizationId: marcus.organizationId,
            importId: view.id,
            confirm: commandId,
            confirmedById: marcus.id,
            confirmedByName: marcus.name,
            confirmedOperator: O.none(),
            confirmedAt,
            fileName: "five.csv",
            revision: view.revision
          }),
          staged: StagedConfirmPlan.make({
            commandId,
            seen: 0,
            shown: "",
            planAt: 0,
            digest: "",
            plan: ConfirmPlan.make({ draft: view.id, rows: [] }),
            replacements: []
          })
        })
        const heldConfirm: ImportCommandsShape["heldConfirm"] = () => Effect.succeed(held)
        const inner = yield* ImportStore
        const tried = yield* Ref.make<ReadonlyArray<string>>([])
        const commit: ImportStoreShape["commit"] = (write) =>
          Effect.andThen(
            Ref.update(tried, A.append(write.confirm)),
            Effect.die(Invariant.make({ message: "The test's store dies" }))
          )
        const imports = yield* importsEndpoints.pipe(
          Effect.provideService(ImportCommands, ImportCommands.of(Struct.assign(takingEveryPress, { heldConfirm }))),
          Effect.provideService(ImportStore, ImportStore.of({ ...inner, commit }))
        )
        const read = yield* imports.get({ query: { row: [] }, params: { id: view.id } }).pipe(as(marcus))
        expect([read.status, O.isNone(read.result)]).toEqual(["Imported", true])
        const writes = yield* Ref.get(tried)
        expect(writes).toEqual([commandId])
      })
    )
  })
})

// The request that pressed Take back can lose the model's answer, or its own write. A take-back the model took is
// finished for the person, and "nothing was changed" is said only where it is true.
// decision: 2026-12-10-a-cut-off-take-back-is-finished-and-said
describe("a take-back that failed on our side", () => {
  /** The model whose answer to a press of Take back is lost, and which then says what it holds of it as `held` does. */
  const answerLost = (held: ImportCommandsShape["heldTakenBack"]) => {
    const lost: ImportCommandsShape["takeBack"] = () => Effect.fail(StorageUnavailable.make({ during: "Write" }))
    return ImportCommands.of(Struct.assign(takingEveryPress, { takeBack: lost, heldTakenBack: held }))
  }

  /** An import of Marcus's in force, its three items stored. */
  const inForce = Effect.gen(function* (): Effect.fn.Return<
    ImportView,
    never,
    Effect.Services<typeof importsEndpoints>
  > {
    const view = yield* stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(as(marcus), Effect.orDie)
    const imports = yield* importsEndpoints
    return yield* imports
      .commit({ params: { id: view.id }, payload: ConfirmRequest.make(confirmPress()) })
      .pipe(as(marcus), Effect.orDie)
  })

  /** Marcus's press of Take back on import `id`, where the model is `commands`. */
  const pressedOver = Effect.fnUntraced(function* ({
    id,
    commands
  }: {
    readonly id: ImportId
    readonly commands: ImportCommandsShape
  }): Effect.fn.Return<
    ImportView,
    Effect.Error<ReturnType<Effect.Success<typeof importsEndpoints>["takeBack"]>>,
    Effect.Services<typeof importsEndpoints>
  > {
    const imports = yield* importsEndpoints.pipe(Effect.provideService(ImportCommands, commands))
    return yield* imports.takeBack({ params: { id }, payload: takeBackPress() }).pipe(as(marcus))
  })

  /** The status a read with no model answers, and how many items are stored: what the import really is by now. */
  const standsAs = Effect.fnUntraced(function* (
    id: ImportId
  ): Effect.fn.Return<readonly [string, number], never, Effect.Services<typeof importsEndpoints>> {
    const imports = yield* importsEndpoints
    const read = yield* imports.get({ params: { id }, query: { row: [] } }).pipe(as(marcus), Effect.orDie)
    const stored = yield* storedOfActor().pipe(as(marcus), Effect.orDie)
    return [read.status, stored.length]
  })

  type PressFailure = Effect.Error<ReturnType<typeof pressedOver>>
  type PressNeeds = Effect.Services<typeof importsEndpoints> | CatalogMemoryRef

  /** A press nobody can tell the outcome of fails as a read that did not go through, and Activity says nothing of it. */
  const expectUntold = Effect.fnUntraced(function* (
    commands: ImportCommandsShape
  ): Effect.fn.Return<void, ImportView, PressNeeds> {
    const { id } = yield* inForce
    const refused = yield* pressedOver({ id, commands }).pipe(Effect.flip)
    expect(refused).toEqual(StorageUnavailable.make({ during: "Read" }))
    const failed = yield* said("failed")
    expect(failed).toEqual([])
  })

  /**
   * Marcus's press on import `id`, which the model has no record of: today's write of it lands, `meanwhile` happens,
   * and only then is the write's answer lost. With how often today's store wrote it, and whose copies the seed removed.
   */
  const answerLostAfterLanding = Effect.fnUntraced(function* ({
    id,
    meanwhile
  }: {
    readonly id: ImportId
    readonly meanwhile: Effect.Effect<void>
  }): Effect.fn.Return<
    { readonly answered: ImportView; readonly written: number; readonly copies: ReadonlyArray<ImportId> },
    PressFailure,
    PressNeeds
  > {
    const inner = yield* ImportStore
    const writes = yield* Ref.make(0)
    const landsUnanswered: ImportStoreShape["takeBack"] = (write) =>
      inner
        .takeBack(write)
        .pipe(
          Effect.andThen(Ref.update(writes, Num.increment)),
          Effect.andThen(meanwhile),
          Effect.andThen(Effect.die(Invariant.make({ message: "The test's store loses its answer" })))
        )
    const seeded = yield* Ref.make<ReadonlyArray<ImportId>>([])
    const unrecorded: ImportCommandsShape["takeBack"] = () =>
      Effect.fail(UnknownToTheModel.make({ reason: NoImportThere }))
    const removed: ImportCommandsShape["takeBackSeeded"] = ({ importId }) =>
      seeded.pipe(Ref.update(A.append(importId)), Effect.as(nothingTakenBack))
    const commands = ImportCommands.of(
      Struct.assign(takingEveryPress, { takeBack: unrecorded, takeBackSeeded: removed, heldTakenBack: noRecord })
    )
    const answered = yield* pressedOver({ id, commands }).pipe(
      Effect.provideService(ImportStore, ImportStore.of({ ...inner, takeBack: landsUnanswered }))
    )
    const written = yield* Ref.get(writes)
    const copies = yield* Ref.get(seeded)
    return { answered, written, copies }
  })

  layer(App, { buildPerTest: true })("the model's answer known, today's write failed", (it) => {
    it.effect(
      "is written once more under the same press, and reads as any take-back",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, PressNeeds> {
        const { id } = yield* inForce
        const inner = yield* ImportStore
        const writes = yield* Ref.make<ReadonlyArray<TakeBackWrite>>([])
        const diesOnce: ImportStoreShape["takeBack"] = (write) =>
          writes.pipe(
            Ref.getAndUpdate(A.append(write)),
            Effect.flatMap((before) =>
              A.isReadonlyArrayEmpty(before)
                ? Effect.die(Invariant.make({ message: "The test's store dies" }))
                : inner.takeBack(write)
            )
          )
        const answered = yield* pressedOver({ id, commands: takingEveryPress }).pipe(
          Effect.provideService(ImportStore, ImportStore.of({ ...inner, takeBack: diesOnce }))
        )
        expect(answered.status).toBe("TakenBack")
        const stands = yield* standsAs(id)
        expect(stands).toEqual(["TakenBack", 0])
        // Both writes are the press's own, whose line the model keeps: neither is a take-back finished late.
        const sent = yield* Ref.get(writes)
        expect(A.map(sent, (write) => [write.line, write.finishedLate])).toEqual([
          [LineKept.Enum.ByTheModel, false],
          [LineKept.Enum.ByTheModel, false]
        ])
        expect(A.dedupe(A.map(sent, (write) => write.takeBack)).length).toBe(1)
        const failed = yield* said("failed")
        const late = yield* said("interrupted")
        expect([failed, late]).toEqual([[], []])
      })
    )

    it.effect(
      "fails as a read, and says nothing in Activity, when the second write fails too",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ImportView, PressNeeds> {
        const inner = yield* ImportStore
        const refusing: ImportStoreShape["takeBack"] = () => Effect.fail(StorageUnavailable.make({ during: "Write" }))
        yield* expectUntold(takingEveryPress).pipe(
          Effect.provideService(ImportStore, ImportStore.of({ ...inner, takeBack: refusing }))
        )
      })
    )

    it.effect(
      "removes the seed's copies once when the model has no record of the import and only the write's answer was lost",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, PressNeeds> {
        const { id } = yield* inForce
        const { answered, written, copies } = yield* answerLostAfterLanding({ id, meanwhile: Effect.void })
        expect(answered.status).toBe("TakenBack")
        // It landed the first time, so today's store is not written again.
        expect([written, copies]).toEqual([1, [id]])
        const back = yield* said("Took back an import")
        expect(back).toEqual(["Marcus Oyelaran: Took back an import: five.csv: removed 3 items"])
        const failed = yield* said("failed")
        expect(failed).toEqual([])
      })
    )

    it.effect(
      "is known to have landed when another tab confirmed the import again before the write's answer was lost",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, PressNeeds> {
        const { id } = yield* inForce
        const other = yield* importsEndpoints
        const confirmedAgain = other
          .reopen({ params: { id } })
          .pipe(
            Effect.andThen(other.commit({ params: { id }, payload: ConfirmRequest.make(confirmPress()) })),
            as(marcus),
            Effect.orDie
          )
        const { answered, written, copies } = yield* answerLostAfterLanding({
          id,
          meanwhile: Effect.asVoid(confirmedAgain)
        })
        // The import is answered as it stands by then, with the other tab's items, and the press is not said to fail.
        expect(answered.status).toBe("Imported")
        const stands = yield* standsAs(id)
        expect(stands).toEqual(["Imported", 3])
        expect([written, copies]).toEqual([1, [id]])
        const back = yield* said("Took back an import")
        expect(back).toEqual(["Marcus Oyelaran: Took back an import: five.csv: removed 3 items"])
        const failed = yield* said("failed")
        expect(failed).toEqual([])
      })
    )

    it.effect(
      "leaves its line in Activity when the changed items could not be counted, so nothing was sent to the model",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ImportView, PressNeeds> {
        const { id } = yield* inForce
        const inner = yield* ImportStore
        const uncounted: ImportStoreShape["takeBackCounts"] = dual(
          2,
          (..._asked: Parameters<ImportStoreShape["takeBackCounts"]>) =>
            Effect.fail(StorageUnavailable.make({ during: "Read" }))
        )
        const refused = yield* pressedOver({ id, commands: takingEveryPress }).pipe(
          Effect.provideService(ImportStore, ImportStore.of({ ...inner, takeBackCounts: uncounted })),
          Effect.flip
        )
        expect(refused).toEqual(StorageUnavailable.make({ during: "Read" }))
        const failed = yield* said("failed")
        expect(failed).toEqual(["Marcus Oyelaran: Take-back failed, nothing was changed: five.csv"])
        const stands = yield* standsAs(id)
        expect(stands).toEqual(["Imported", 3])
      })
    )
  })

  layer(App, { buildPerTest: true })("the model's answer to the press lost", (it) => {
    it.effect(
      "is sent again under the same id, and finished from the model's own answer while its view is a step behind",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, PressNeeds> {
        const { id } = yield* inForce
        const sends = yield* Ref.make<ReadonlyArray<Parameters<ImportCommandsShape["takeBack"]>[0]>>([])
        const answersTheSecond: ImportCommandsShape["takeBack"] = (sent) =>
          sends.pipe(
            Ref.getAndUpdate(A.append(sent)),
            Effect.flatMap((before) =>
              A.isReadonlyArrayEmpty(before) ? Effect.fail(StorageUnavailable.make({ during: "Write" })) : Effect.void
            )
          )
        const behind = ImportCommands.of(Struct.assign(takingEveryPress, { takeBack: answersTheSecond, heldTakenBack }))
        const answered = yield* pressedOver({ id, commands: behind })
        expect(answered.status).toBe("TakenBack")
        const stands = yield* standsAs(id)
        expect(stands).toEqual(["TakenBack", 0])
        // Two sends, the second the first over again: another id or other counts would be another press to the model.
        const all = yield* Ref.get(sends)
        expect(A.drop(all, 1)).toEqual(A.take(all, 1))
        const failed = yield* said("failed")
        const late = yield* said("interrupted")
        expect([failed, late]).toEqual([[], []])
      })
    )

    it.effect("fails as a read, and says nothing in Activity, while the model's view does not show it taken back", () =>
      expectUntold(answerLost(heldTakenBack))
    )

    it.effect(
      "is finished late, with one line in Activity, when the model holds the take-back walked",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, PressNeeds> {
        const { id } = yield* inForce
        const answered = yield* pressedOver({
          id,
          commands: answerLost(() => Effect.succeed(TakeBackHeld.Enum.Walked))
        })
        expect(answered.status).toBe("TakenBack")
        const stands = yield* standsAs(id)
        expect(stands).toEqual(["TakenBack", 0])
        const late = yield* said("interrupted")
        expect(late).toEqual(["Marcus Oyelaran: Finished a take-back that was interrupted: five.csv: removed 3 items"])
        const failed = yield* said("failed")
        expect(failed).toEqual([])
      })
    )

    it.effect(
      "fails as nothing saved, with its line in Activity, when the model has no record of the import",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ImportView, PressNeeds> {
        const { id } = yield* inForce
        const refused = yield* pressedOver({ id, commands: answerLost(noRecord) }).pipe(Effect.flip)
        expect(refused).toEqual(StorageUnavailable.make({ during: "Write" }))
        const failed = yield* said("failed")
        expect(failed).toEqual(["Marcus Oyelaran: Take-back failed, nothing was changed: five.csv"])
        const stands = yield* standsAs(id)
        expect(stands).toEqual(["Imported", 3])
      })
    )

    it.effect("fails as a read, and says nothing in Activity, when the model cannot be asked", () =>
      expectUntold(answerLost(() => Effect.fail(StorageUnavailable.make({ during: "Read" }))))
    )

    it.effect("fails as a read, and says nothing in Activity, while the model still walks its items", () =>
      expectUntold(answerLost(() => Effect.succeed(TakeBackHeld.Enum.Walking)))
    )

    it.effect(
      "is answered as taken back when another reader finishes it while this request asks",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, PressNeeds> {
        const { id } = yield* inForce
        const other = yield* importsEndpoints
        const elsewhere = other.takeBack({ params: { id }, payload: takeBackPress() }).pipe(as(marcus), Effect.orDie)
        const answered = yield* pressedOver({
          id,
          commands: answerLost(() => Effect.as(elsewhere, TakeBackHeld.Enum.NotHeld))
        })
        expect(answered.status).toBe("TakenBack")
        const back = yield* said("Took back an import")
        expect(back.length).toBe(1)
        const failed = yield* said("failed")
        expect(failed).toEqual([])
      })
    )
  })

  layer(App)("a read of an import in force", (it) => {
    it.effect(
      "still opens it when the model cannot be read",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Effect.Error<ReturnType<Effect.Success<typeof importsEndpoints>["get"]>>,
        PressNeeds
      > {
        const { id } = yield* inForce
        const commands = answerLost(() => Effect.fail(StorageUnavailable.make({ during: "Read" })))
        const imports = yield* importsEndpoints.pipe(Effect.provideService(ImportCommands, commands))
        const read = yield* imports.get({ params: { id }, query: { row: [] } }).pipe(as(marcus))
        expect(read.status).toBe("Imported")
      })
    )
  })
})

// A stored item the confirm replaces can be edited on the Items page after the model took the press: the edit stands,
// its row is left out and says so, and the rest of the confirm is written.
// decision: 2026-11-30-keep-the-edit-when-an-item-changed-after-confirm
describe("a stored item edited after the press that replaces it", () => {
  /**
   * An import that replaces the stored AAA-0001 and brings AAA-0002, open, Dana's edit of AAA-0001, and what a press
   * made before that edit is staged to replace.
   */
  const replacing = Effect.fnUntraced(function* (): Effect.fn.Return<
    { readonly id: ImportId; readonly edit: Effect.Effect<void>; readonly replacements: ConfirmTaken["replacements"] },
    Cause.NoSuchElementError,
    Effect.Services<typeof importsEndpoints> | CatalogMemoryRef | Effect.Services<ReturnType<typeof editsOverTwin>>
  > {
    const imports = yield* importsEndpoints
    const crate = {
      sku: "AAA-0001",
      name: "Oak Crate",
      description: "Oak crate for general use.",
      category: "packaging",
      uom: "EA",
      unit_cost: "12.50",
      quantity_on_hand: "10"
    }
    const first = yield* stage(tableOf({ fileName: "first.csv", lines: [crate] })).pipe(as(marcus), Effect.orDie)
    yield* imports
      .commit({ params: { id: first.id }, payload: ConfirmRequest.make(confirmPress()) })
      .pipe(as(marcus), Effect.orDie)
    const second = yield* stage(
      tableOf({
        fileName: "second.csv",
        lines: [
          { ...crate, name: "Oak Crate XL" },
          { ...crate, sku: "AAA-0002", name: "Pine Crate" }
        ]
      })
    ).pipe(as(marcus), Effect.orDie)
    const memory = yield* CatalogMemoryRef
    yield* landed({
      memory,
      id: second.id,
      row: "row-2",
      decision: RowDecision.fromFlags({ stored: "Replace" })
    })
    const stored = yield* storedOfActor().pipe(as(marcus), Effect.orDie)
    const held = yield* Effect.fromOption(A.findFirst(stored, (item) => item.sku === "AAA-0001"))
    const items = yield* editsOverTwin({ who: dana, stored })
    const edit = items
      .save(ItemEdit.make(Struct.assign(held, { name: "Oak Crate, repainted" })))
      .pipe(Effect.orDie, Effect.asVoid)
    const replacements = [
      ConfirmReplacement.make({ row: RowId.make("row-2"), itemId: held.id, revision: held.revision })
    ]
    return { id: second.id, edit, replacements }
  })

  /** The edit stands in the item, the row says why it was left out, and the new item is in. */
  const expectEditKept = Effect.fnUntraced(function* (
    confirmed: ImportView
  ): Effect.fn.Return<void, Cause.NoSuchElementError | StorageUnavailable, ImportStore> {
    const result = yield* Effect.fromOption(confirmed.result)
    expect([result.created, result.updated, result.already, result.notImported]).toEqual([1, 0, 0, 1])
    expect(A.map(A.filter(result.rows, RowOutcome.guards.NotImported), (row) => [row.sku, row.reason])).toEqual([
      ["AAA-0001", OutcomeReason.cases.ChangedAfterConfirm.make({ sku: "AAA-0001" })]
    ])
    const stored = yield* storedOfActor().pipe(as(marcus))
    expect(A.map(stored, (item) => [item.sku, item.name, item.revision])).toEqual([
      ["AAA-0001", "Oak Crate, repainted", 2],
      ["AAA-0002", "Pine Crate", 1]
    ])
  })

  /** What the row counter holds for each outcome of the review, then for a row changed after Confirm. */
  const rowsCounted = Effect.forEach(
    ["ready", "needs_a_decision", "cannot_import", "left_out", "already_there", "changed_after_confirm"],
    (outcome) =>
      importRows.pipe(
        Meter.read({ "import.row.outcome": outcome }),
        Effect.map((state) => state.count)
      ),
    { concurrency: 1 }
  )

  /** The file's two rows are counted once each: the one written as ready, the one that kept the edit as changed. */
  const expectRowsCounted = Effect.fnUntraced(function* (
    before: Effect.Success<typeof rowsCounted>
  ): Effect.fn.Return<void> {
    const after = yield* rowsCounted
    expect(A.zipWith(after, before, (now, then) => now - then)).toEqual([1, 0, 0, 0, 0, 1])
  })

  layer(Layer.provideMerge(instrumentedImports, App), { buildPerTest: true })("today's write", (it) => {
    it.effect(
      "keeps an edit made once the model has taken the press",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | AlreadyImported
        | DraftBusy
        | DraftMoved
        | Forbidden
        | ImportNotFound
        | Cause.NoSuchElementError
        | StorageUnavailable,
        | Effect.Services<typeof importsEndpoints>
        | CatalogMemoryRef
        | InstrumentedImports
        | Effect.Services<ReturnType<typeof editsOverTwin>>
      > {
        const { id, edit, replacements } = yield* replacing()
        const confirm: ImportCommandsShape["confirm"] = () =>
          Effect.as(edit, ConfirmTaken.make({ line: LineKept.Enum.ByTheModel, replacements }))
        const model = ImportCommands.of(Struct.assign(takingEveryPress, { confirm }))
        const imports = yield* importsEndpoints.pipe(Effect.provideService(ImportCommands, model))
        const before = yield* rowsCounted
        const confirmed = yield* imports
          .commit({ params: { id }, payload: ConfirmRequest.make(confirmPress()) })
          .pipe(as(marcus))
        yield* expectEditKept(confirmed)
        yield* expectRowsCounted(before)
      })
    )

    it.effect(
      "keeps an edit that overtakes the write itself, which is compared again and then written once",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | AlreadyImported
        | DraftBusy
        | DraftMoved
        | Forbidden
        | ImportNotFound
        | Cause.NoSuchElementError
        | StorageUnavailable,
        | Effect.Services<typeof importsEndpoints>
        | CatalogMemoryRef
        | InstrumentedImports
        | Effect.Services<ReturnType<typeof editsOverTwin>>
      > {
        const { id, edit } = yield* replacing()
        const inner = yield* ImportStore
        const fixture = yield* InstrumentedImports
        // One for each write, in turn: true for one the store refused because an item had changed.
        const overtaken = yield* Ref.make(A.empty<boolean>())
        const commit: ImportStoreShape["commit"] = Effect.fnUntraced(function* (
          write: ConfirmWrite
        ): Effect.fn.Return<Confirmed, StorageUnavailable> {
          const before = yield* Ref.get(overtaken)
          if (A.isReadonlyArrayEmpty(before)) yield* edit
          const done = yield* inner.commit(write)
          yield* Ref.update(overtaken, A.append(Confirmed.guards.ItemsChanged(done)))
          return done
        })
        const imports = fixture.withImportStore(ImportStore.of({ ...inner, commit }))
        const counted = yield* rowsCounted
        const confirmed = yield* imports
          .commit({ params: { id }, payload: ConfirmRequest.make(confirmPress()) })
          .pipe(as(marcus))
        yield* expectEditKept(confirmed)
        yield* expectRowsCounted(counted)
        const answered = yield* Ref.get(overtaken)
        expect(answered).toEqual([true, false])
      })
    )
  })
})
