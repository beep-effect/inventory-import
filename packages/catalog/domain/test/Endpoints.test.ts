/**
 * The catalog's endpoints over its in-memory twins: what the screens rely on, with no SQL and no HTTP. The same
 * scenarios run on D1 through HTTP in the app's Imports, TakeBack, Suggestions and Assistant slow tests.
 *
 * @packageDocumentation
 */

import { describe, expect, layer, vi } from "@effect/vitest"
import { assertFailure, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as References from "effect/References"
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
import type { OpenImports } from "@inventory/catalog-contract/Import/Import.read"
import { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { pastImportsShown } from "@inventory/catalog-contract/Import/Import.read"
import type { UploadNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import {
  AlreadyImported,
  DraftBusy,
  DraftMoved,
  ImportKept,
  ImportNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { RemoveRequest, TakeBackRequest, pressOf } from "@inventory/catalog-contract/Import/Press.payload"
import type { PressStanding } from "@inventory/catalog-contract/Import/values/PressStanding.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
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
  catalogMemoryWith,
  decisionLanded,
  takeBackLanded
} from "@inventory/catalog-domain/Catalog.memory"
import { ConfirmHeld } from "@inventory/catalog-domain/Confirm/values/ConfirmHeld.value"
import type { ImportResultStoreShape } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { ImportResultStore } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { StoredEvent } from "@inventory/catalog-domain/Draft/values/StoredEvent.value"
import { importRows } from "@inventory/catalog-domain/Import/Import.metrics"
import { ReviewMovedOn } from "@inventory/catalog-domain/Import/Import.rejection"
import type { ImportCommandsShape, ReviewedImport } from "@inventory/catalog-domain/Import/ImportCommands.port"
import { ImportCommands } from "@inventory/catalog-domain/Import/ImportCommands.port"
import { ImportListStoreMemory } from "@inventory/catalog-domain/Import/ImportListStore.memory"
import { ImportListStore } from "@inventory/catalog-domain/Import/ImportListStore.port"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStore, draftTries } from "@inventory/catalog-domain/Import/ImportStore.port"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import type { TakeBackPreviewStoreShape } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
import { TakeBackPreviewStore } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
import { NotWhatWasShown } from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import { HasItemsInForce } from "@inventory/catalog-domain/Import/commands/RemoveImport.command"
import { ItemsStillBeingWritten } from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import { MoreKeptThanInForce } from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import type { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import { PastImportListQuery } from "@inventory/catalog-domain/Import/values/PastImportListQuery.value"
import { StoredTakeBackPreview } from "@inventory/catalog-domain/Import/values/StoredTakeBackPreview.value"
import { TakeBackCounts } from "@inventory/catalog-domain/Import/values/TakeBackCounts.value"
import type { ItemPagesShape } from "@inventory/catalog-domain/Item/ItemPages.port"
import { ItemChanged } from "@inventory/catalog-domain/Item/commands/EditItem.command"
import type { ReviewCell } from "@inventory/catalog-domain/Review/values/ReviewTable.value"
import { Forbidden } from "@inventory/kernel/AccessError"
import { activityActionWord } from "@inventory/kernel/Activity"
import type { CurrentActor } from "@inventory/kernel/Actor"
import { OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { InstrumentedImports, instrumentedImports } from "./instrumentedImports.ts"
import { editsOverTwin } from "./itemEdit.ts"
import { catalogOverTwin } from "./modelOverTwin.ts"
import {
  as,
  confirmPress,
  dana,
  elena,
  fiveLines,
  marcus,
  priya,
  stage,
  stagedTableOf,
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
const App = withCrypto(catalogOverTwin)
/** What a warning of a press says: its line and its fields, without the press's own random id. */
type Noted = { readonly line: unknown; readonly fields: Readonly<Record<string, unknown>> }

/** The warning `line` of a take-back of `view`, which failed with `type`. */
const noted = ({
  line,
  type,
  view
}: {
  readonly line: string
  readonly type: string
  readonly view: ImportView
}): Noted => ({
  line: [line],
  fields: { "app.step": "imports.TakeBack", "error.type": type, "import.id": view.id }
})

/** Runs `effect`, and answers with the warnings that name the step of a press. */
const logging = Effect.fnUntraced(function* <A, E, R>(
  effect: Effect.Effect<A, E, R>
): Effect.fn.Return<{ readonly answer: A; readonly lines: ReadonlyArray<Noted> }, E, R> {
  const kept = MutableRef.make<ReadonlyArray<Noted>>([])
  const logger = Logger.make(({ fiber, logLevel, message }) => {
    const { "domain.correlation_id": _press, ...fields } = fiber.getRef(References.CurrentLogAnnotations)
    if (logLevel === "Warn" && R.has(fields, "app.step"))
      MutableRef.update(kept, (lines) => A.append(lines, { line: message, fields }))
  })
  const answer = yield* Layer.build(Logger.layer([logger])).pipe(
    Effect.flatMap((built) => Effect.provideContext(effect, built)),
    Effect.scoped
  )
  return { answer, lines: MutableRef.get(kept) }
})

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
 * A write the handler did not see, landed in the twin: Dana's decision of `row` stored on import `id`, and the import one
 * change on, as the catalog's model leaves them.
 */
const landed = (input: {
  readonly memory: CatalogMemoryRef["Service"]
  readonly id: string
  readonly row: string
  readonly decision: RowDecision
}) => decisionLanded({ ...input, author: dana })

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
        Effect.Services<typeof importsEndpoints> | ModelAllowance | CatalogMemoryRef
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
        Effect.Services<typeof importsEndpoints> | ModelAllowance | CatalogMemoryRef
      > {
        const imports = yield* importsEndpoints
        const open = yield* imports.open().pipe(as(marcus))
        const { id } = O.getOrThrow(A.head(open.imports))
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
        const results = yield* ImportResultStore
        const history = yield* results.history({ importId: id, organizationId: marcus.organizationId })
        expect(history.length).toBe(1)
        const otherHistory = yield* results.history({ importId: id, organizationId: elena.organizationId })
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
        Effect.Services<typeof importsEndpoints> | ModelAllowance | CatalogMemoryRef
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
        const resent = yield* imports.takeBack({ params: { id }, payload }).pipe(as(marcus))
        // Dana's page had not heard of it. The press does nothing, and the answer says that another press had done it.
        const second = yield* imports.takeBack({ params: { id }, payload: takeBackPress() }).pipe(as(dana))
        expect(A.map([back, resent, second], (view) => [view.status, view.alreadyTakenBack])).toEqual([
          ["TakenBack", false],
          ["TakenBack", false],
          ["TakenBack", true]
        ])
        // The server can encode only an instance of the class: a copy of its fields answers the person with a 500.
        expect(second).toBeInstanceOf(ImportView)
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
        const previews = yield* TakeBackPreviewStore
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
        // What a take-back would keep of each kind, as the preview counts it: none for a stranger's import.
        const keeping = (organizationId: OrganizationId) =>
          Effect.map(previews.preview(second.id, organizationId), (stored) =>
            O.map(StoredTakeBackPreview.shown(stored), (preview) => [
              preview.changedCreatedCount,
              preview.changedReplacedCount
            ])
          )
        const replacementOnly = yield* keeping(marcus.organizationId)
        expect(replacementOnly).toEqual(O.some([0, 1]))
        yield* items
          .save(ItemEdit.make(Struct.assign(created.value, { name: "Pine Crate, edited" })))
          .pipe(Effect.orDie)
        const bothEdited = yield* keeping(marcus.organizationId)
        expect(bothEdited).toEqual(O.some([1, 1]))
        const otherOrganization = yield* keeping(elena.organizationId)
        expect(otherOrganization).toEqual(O.none())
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
  })
})

layer(Layer.provideMerge(instrumentedImports, App))("sparse import details", (it) => {
  it.effect(
    "restarts the sparse view when a write lands between reading the draft and its review",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | DraftBusy
      | FileProblem
      | Forbidden
      | UploadNotFound
      | ImportNotFound
      | Cause.NoSuchElementError
      | StorageUnavailable,
      Effect.Services<typeof importsEndpoints> | ModelAllowance | CatalogMemoryRef | InstrumentedImports
    > {
      const inner = yield* ImportCommands
      const memory = yield* CatalogMemoryRef
      const fixture = yield* InstrumentedImports
      const staged = yield* stage(tableOf({ fileName: "raced-read.csv", lines: fiveLines })).pipe(as(marcus))
      const calls = yield* Ref.make(0)
      const alwaysRacing = yield* Ref.make(false)
      const reviewed: ImportCommandsShape["reviewed"] = Effect.fnUntraced(function* ({
        importId: id
      }): Effect.fn.Return<ReviewedImport, StorageUnavailable> {
        const call = yield* Ref.updateAndGet(calls, Num.increment)
        if (call === 1 || (yield* Ref.get(alwaysRacing))) {
          yield* landed({
            memory,
            id,
            row: "row-5",
            decision: RowDecision.fromFlags({ edits: { name: `Copper Plate ${call}` } })
          })
        }
        return yield* inner.reviewed({ importId: id })
      })
      const imports = fixture.withReviewed(reviewed)
      const params = { id: staged.id }
      const row = [RowId.make("row-5")]
      const fresh = yield* imports.get({ params, query: { row } }).pipe(as(marcus))
      expect(fresh.change).toBe(staged.change + 1)
      expect(fresh.rowDetails).toEqual([{ id: "row-5", reasons: [], proposals: [] }])
      const retried = yield* Ref.get(calls)
      expect(retried).toBe(2)
      const read = yield* imports.get({ params, query: { row: [] } }).pipe(as(marcus))
      expect(read.change).toBe(fresh.change)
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
    "reads the import again when a decision lands between the draft and its review",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | DraftBusy
      | FileProblem
      | Forbidden
      | UploadNotFound
      | ImportNotFound
      | Cause.NoSuchElementError
      | StorageUnavailable,
      Effect.Services<typeof importsEndpoints> | ModelAllowance | CatalogMemoryRef | InstrumentedImports
    > {
      const inner = yield* ImportCommands
      const memory = yield* CatalogMemoryRef
      const fixture = yield* InstrumentedImports
      const staged = yield* stage(tableOf({ fileName: "decided-between-reads.csv", lines: fiveLines })).pipe(as(marcus))
      // The row a colleague decides at the next review of the import, once.
      const next = yield* Ref.make(O.none<string>())
      const reviewed: ImportCommandsShape["reviewed"] = Effect.fnUntraced(function* ({
        importId: id
      }): Effect.fn.Return<ReviewedImport, StorageUnavailable> {
        const due = yield* Ref.getAndSet(next, O.none())
        yield* O.match(due, {
          onNone: () => Effect.void,
          onSome: (row) => landed({ memory, id, row, decision: RowDecision.fromFlags({ out: true }) })
        })
        return yield* inner.reviewed({ importId: id })
      })
      const imports = fixture.withReviewed(reviewed)
      const params = { id: staged.id }
      yield* Ref.set(next, O.some("row-2"))
      const whole = yield* imports.get({ params, query: { row: [] } }).pipe(as(marcus))
      expect([whole.change, R.keys(whole.decisions)]).toEqual([staged.change + 1, ["row-2"]])
      yield* Ref.set(next, O.some("row-5"))
      const sparse = yield* imports.get({ params, query: { row: [RowId.make("row-5")] } }).pipe(as(marcus))
      expect([sparse.change, R.keys(sparse.decisions)]).toEqual([staged.change + 2, ["row-2", "row-5"]])
    })
  )

  type Asked = { readonly imports: Endpoints; readonly id: ImportId }
  const get =
    (row: ReadonlyArray<RowId>) =>
    ({ imports, id }: Asked) =>
      imports.get({ params: { id }, query: { row } })
  it.effect.each<{
    readonly what: string
    readonly ask: (
      asked: Asked
    ) => Effect.Effect<ImportView, Effect.Error<ReturnType<Endpoints["get"] | Endpoints["commit"]>>, CurrentActor>
  }>([
    { what: "its view", ask: get([]) },
    { what: "its view with a row's details", ask: get([RowId.make("row-5")]) },
    {
      what: "its confirm",
      ask: ({ imports, id }) => imports.commit({ params: { id }, payload: ConfirmRequest.make(confirmPress()) })
    }
  ])(
    "says an import removed before its review is gone, asked for $what, and a failed read of one still there as it is",
    Effect.fnUntraced(function* ({
      ask
    }): Effect.fn.Return<
      void,
      ImportView | Effect.Error<ReturnType<typeof stage>> | Effect.Error<ReturnType<Endpoints["remove"]>>,
      Effect.Services<typeof importsEndpoints> | InstrumentedImports
    > {
      const inner = yield* ImportCommands
      const removing = yield* importsEndpoints
      const fixture = yield* InstrumentedImports
      const staged = yield* stage(tableOf({ fileName: "removed-between.csv", lines: fiveLines })).pipe(as(marcus))
      const unread = StorageUnavailable.make({ during: "Read" })
      const failing = fixture.withReviewed(() => Effect.fail(unread))
      const kept = yield* ask({ imports: failing, id: staged.id }).pipe(as(marcus), Effect.flip)
      assertTrue(StorageUnavailable.is(kept), "an import that is still there is said as not read")

      const payload = RemoveRequest.make({ commandId: SecureRandom.uuidV4Unsafe(), seen: staged.change })
      const remove = removing.remove({ params: { id: staged.id }, payload }).pipe(as(marcus), Effect.orDie)
      const raced = fixture.withReviewed((input) => Effect.andThen(remove, inner.reviewed(input)))
      const gone = yield* ask({ imports: raced, id: staged.id }).pipe(as(marcus), Effect.flip)
      assertTrue(ImportNotFound.is(gone), "an import that was removed is said as gone")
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

layer(withCrypto(catalogOverTwin))("items pages, as the store pages them", (it) => {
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

  it.effect(
    "a take-back that landed leaves the import's next confirm in force when the same press lands again",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof stage>>
      | Effect.Error<ReturnType<Effect.Success<typeof importsEndpoints>["commit"]>>
      | Effect.Error<ReturnType<Effect.Success<typeof importsEndpoints>["reopen"]>>,
      Effect.Services<typeof importsEndpoints> | CatalogMemoryRef
    > {
      const imports = yield* importsEndpoints
      const memory = yield* CatalogMemoryRef
      const lines = A.map(A.take(fiveLines, 1), (line) => ({ ...line, sku: "AAA-0099" }))
      const { id } = yield* stage(tableOf({ fileName: "again.csv", lines })).pipe(as(marcus))
      const created = memory.pipe(
        Ref.get,
        Effect.map(({ items }) => A.countBy(items, ({ importId }) => importId === id))
      )
      const confirm = imports.commit({ params: { id }, payload: ConfirmRequest.make(confirmPress()) }).pipe(as(marcus))
      const press = SecureRandom.uuidV4Unsafe()
      const land = takeBackLanded({ memory, actor: marcus, importId: id, press })
      yield* confirm
      yield* land
      const left = yield* created
      expect(left).toBe(0)

      yield* imports.reopen({ params: { id } }).pipe(as(marcus))
      const again = ConfirmRequest.make(confirmPress())
      yield* imports.commit({ params: { id }, payload: again }).pipe(as(marcus))
      const confirmedAgain = yield* Ref.get(memory)
      const createdAgain = yield* created
      expect(createdAgain).toBe(1)
      yield* land
      const after = yield* Ref.get(memory)
      expect(after).toEqual(confirmedAgain)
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

type Endpoints = Effect.Success<typeof importsEndpoints>
type Needs = Effect.Services<typeof importsEndpoints>

/** The endpoints over the twin's model, with `answers` in place of its own: what a test makes the model say. */
const endpointsWith = Effect.fnUntraced(function* (
  answers: Partial<ImportCommandsShape>
): Effect.fn.Return<Endpoints, never, Needs> {
  const model = yield* ImportCommands
  return yield* importsEndpoints.pipe(
    Effect.provideService(ImportCommands, ImportCommands.of({ ...model, ...answers }))
  )
})
const beingWritten: ImportCommandsShape["heldConfirm"] = () => Effect.succeed(ConfirmHeld.cases.Writing.make({}))
const unanswered = StorageUnavailable.make({ during: "Write" })
const unread = StorageUnavailable.make({ during: "Read" })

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
        const taking = yield* importsEndpoints
        const refusing = yield* endpointsWith({ confirm: movedOn, takeBack: movedOn, remove: movedOn })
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

// The confirm keeps no review of its own for a refusal: what the refusal says is read once the model has refused.
describe("a press the model refuses as not what was shown", () => {
  type Refused = Effect.Error<ReturnType<Endpoints["commit"]>>
  /** An open import of Marcus's of this file, with the press the screen would send for what it shows. */
  const shownAs = Effect.fnUntraced(function* (
    table: StagedTable
  ): Effect.fn.Return<
    Parameters<Endpoints["commit"]>[0],
    Effect.Error<ReturnType<typeof stage>> | Effect.Error<ReturnType<typeof Effect.fromOption>>,
    Needs
  > {
    const view = yield* stage(table).pipe(as(marcus))
    const press = yield* Effect.fromOption(view.press)
    return { params: { id: view.id }, payload: ConfirmRequest.make(Struct.assign(confirmPress(), press)) }
  }, Effect.orDie)
  const refusing = Effect.fail(NotWhatWasShown.make({}))
  /** The detail of the refusal `press` is answered with, where the model answers as `answers` says. */
  const detailOf = Effect.fnUntraced(function* (input: {
    readonly press: Effect.Success<ReturnType<typeof shownAs>>
    readonly answers: Partial<ImportCommandsShape>
  }): Effect.fn.Return<Refused | DraftMoved["detail"], ImportView, Needs> {
    const imports = yield* endpointsWith(input.answers)
    const refused = yield* imports.commit(input.press).pipe(as(marcus), Effect.flip)
    return DraftMoved.is(refused) ? refused.detail : refused
  })

  layer(App, { buildPerTest: true })("the stored item the refusal names", (it) => {
    it.effect(
      "is the one another import stored after this press was reviewed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ImportView, Needs> {
        const press = yield* shownAs(tableOf({ fileName: "pressed.csv", lines: fiveLines }))
        const other = yield* shownAs(tableOf({ fileName: "other.csv", lines: fiveLines }))
        const imports = yield* importsEndpoints
        // The other import's items are stored between this press's own review and the model's answer.
        const confirm: ImportCommandsShape["confirm"] = () =>
          imports.commit(other).pipe(as(marcus), Effect.orDie, Effect.andThen(refusing))
        const detail = yield* detailOf({ press, answers: { confirm } })
        expect(detail).toEqual(ReviewFailure.cases.StoredSince.make({ sku: "AAA-0001", name: "Oak Crate", others: 2 }))
      })
    )

    // Breaks when the reviews made to look for the item are given the file without a column they read, or all its items.
    it.effect(
      "is the one stored since, over a file whose unread columns are markers and name a stored item too",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ImportView, Needs> {
        const lines = A.map(A.take(fiveLines, 3), (line) => ({ ...line, Shelf: "Aisle 4", "Goes with": " aaa-0002 " }))
        const headings = [
          "Shelf",
          "sku",
          "name",
          "category",
          "Goes with",
          "uom",
          "unit_cost",
          "quantity_on_hand"
        ] as const
        const press = yield* shownAs(stagedTableOf({ fileName: "wide.csv", headings, lines }))
        const other = yield* shownAs(tableOf({ fileName: "other.csv", lines: A.take(fiveLines, 2) }))
        const imports = yield* importsEndpoints
        const model = yield* ImportCommands
        const unread = yield* Ref.make<ReadonlyArray<ReadonlyArray<ReviewCell>>>([])
        const reviewed: ImportCommandsShape["reviewed"] = (input) =>
          Effect.tap(model.reviewed(input), ({ table }) =>
            Ref.set(
              unread,
              A.map(table.rows, ({ cells }) => A.getSomes([A.get(cells, 0), A.get(cells, 4)]))
            )
          )
        const confirm: ImportCommandsShape["confirm"] = () =>
          imports.commit(other).pipe(as(marcus), Effect.orDie, Effect.andThen(refusing))
        const detail = yield* detailOf({ press, answers: { confirm, reviewed } })
        expect(detail).toEqual(ReviewFailure.cases.StoredSince.make({ sku: "AAA-0001", name: "Oak Crate", others: 1 }))
        // The refusal's own read kept the cells that name the item stored since, and nothing of the shelf.
        const given = yield* Ref.get(unread)
        const named = StagedCell.make({ text: " aaa-0002 ", shown: O.none() })
        expect(given).toEqual(A.makeBy(3, () => ["Filled", named]))
      })
    )

    it.effect(
      "is none where a decision landed after the press: the rows are no longer the ones the person saw",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ImportView, Needs | CatalogMemoryRef> {
        const imports = yield* importsEndpoints
        const memory = yield* CatalogMemoryRef
        const model = yield* ImportCommands
        const stocked = yield* stage(tableOf({ fileName: "stocked.csv", lines: A.take(fiveLines, 1) })).pipe(
          as(marcus),
          Effect.orDie
        )
        yield* imports
          .commit({ params: { id: stocked.id }, payload: ConfirmRequest.make(confirmPress()) })
          .pipe(as(marcus), Effect.orDie)
        const lines = A.map(A.take(fiveLines, 2), (line, index) =>
          index === 0 ? { ...line, name: "Pine Crate" } : line
        )
        const { id } = yield* stage(tableOf({ fileName: "replacing.csv", lines })).pipe(as(marcus), Effect.orDie)
        yield* landed({ memory, id, row: "row-2", decision: RowDecision.fromFlags({ stored: "Replace" }) })
        const params = { id }
        const view = yield* imports.get({ params, query: { row: [] } }).pipe(as(marcus), Effect.orDie)
        const seen = yield* Effect.fromOption(view.press).pipe(Effect.orDie)
        const press = { params, payload: ConfirmRequest.make(Struct.assign(confirmPress(), seen)) }
        // The new item's row is left out between the refusal and the read made for its words. A row left out is one no
        // stored item can have changed, so the replacement would be named as the item that did.
        const confirm: ImportCommandsShape["confirm"] = () =>
          landed({ memory, id, row: "row-3", decision: RowDecision.fromFlags({ out: true }) }).pipe(
            Effect.andThen(refusing)
          )
        const reads = yield* Ref.make<ReadonlyArray<number>>([])
        const reviewed: ImportCommandsShape["reviewed"] = (input) =>
          Effect.tap(model.reviewed(input), ({ change }) => Ref.update(reads, A.append(change)))
        const detail = yield* detailOf({ press, answers: { confirm, reviewed } })
        expect(detail).toEqual(ReviewFailure.cases.ChangedStored.make({}))
        const changes = yield* Ref.get(reads)
        expect(changes).toEqual([view.change, view.change + 1])
      })
    )

    it.effect(
      "is none where the import cannot be read again, and the press stays refused",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ImportView, Needs> {
        const press = yield* shownAs(tableOf({ fileName: "unread.csv", lines: fiveLines }))
        const model = yield* ImportCommands
        const reads = yield* Ref.make(0)
        const reviewed: ImportCommandsShape["reviewed"] = (input) =>
          reads.pipe(
            Ref.updateAndGet(Num.increment),
            Effect.flatMap((read) => (read === 1 ? model.reviewed(input) : Effect.fail(unread)))
          )
        const detail = yield* detailOf({ press, answers: { confirm: () => refusing, reviewed } })
        expect(detail).toEqual(ReviewFailure.cases.ChangedStored.make({}))
        const read = yield* Ref.get(reads)
        expect(read).toBe(2)
      })
    )
  })
})

// The screen offers Remove for what it read. The model can know more, and the person reads why the import stays.
describe("an open import the model keeps", () => {
  layer(App, { buildPerTest: true })("asked to be removed", (it) => {
    const unfinished = "The last import of kept.csv may not be finished yet, so kept.csv stays. Nothing was removed."
    it.effect.each<{
      readonly why: string
      readonly answers: Partial<ImportCommandsShape>
      readonly says: string
    }>([
      {
        why: "has items in force",
        answers: { remove: () => Effect.fail(HasItemsInForce.make({})) },
        says: "kept.csv has items in the system, so it stays with them. Nothing was removed."
      },
      {
        why: "has a confirm not recorded as written",
        answers: { remove: () => Effect.fail(ItemsStillBeingWritten.make({})) },
        says: unfinished
      },
      {
        why: "has a confirm the stored rows do not say yet",
        answers: { heldConfirm: beingWritten },
        says: unfinished
      }
    ])(
      "says what is true of one that $why",
      Effect.fnUntraced(function* ({
        answers,
        says
      }): Effect.fn.Return<
        void,
        void | Effect.Error<ReturnType<typeof stage>>,
        Effect.Services<typeof importsEndpoints>
      > {
        const view = yield* stage(tableOf({ fileName: "kept.csv", lines: fiveLines })).pipe(as(marcus))
        const keeping = yield* endpointsWith(answers)
        const payload = RemoveRequest.make({ commandId: SecureRandom.uuidV4Unsafe(), seen: view.change })
        const refused = yield* keeping.remove({ params: { id: view.id }, payload }).pipe(as(marcus), Effect.flip)
        assertTrue(ImportKept.is(refused), "the import is kept")
        expect(refused.reason).toBe(says)
      })
    )

    // A first screen opened before the take-back still offers Remove.
    it.effect(
      "names no items of one that was confirmed and taken back since",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | void
        | ImportView
        | Effect.Error<ReturnType<typeof stage>>
        | Effect.Error<ReturnType<Endpoints["commit"] | Endpoints["takeBack"]>>,
        Needs
      > {
        const imports = yield* importsEndpoints
        const view = yield* stage(tableOf({ fileName: "kept.csv", lines: fiveLines })).pipe(as(marcus))
        const params = { id: view.id }
        yield* imports.commit({ params, payload: ConfirmRequest.make(confirmPress()) }).pipe(as(marcus))
        const back = yield* imports.takeBack({ params, payload: takeBackPress() }).pipe(as(marcus))
        expect(back.status).toBe("TakenBack")
        const payload = RemoveRequest.make({ commandId: SecureRandom.uuidV4Unsafe(), seen: view.change })
        const refused = yield* imports.remove({ params, payload }).pipe(as(marcus), Effect.flip)
        assertTrue(ImportKept.is(refused), "the import is kept")
        expect(refused.reason).toBe(
          "kept.csv was confirmed, so it stays in the list with its result. Nothing was removed."
        )
      })
    )
  })
})

// The model takes the confirm, and the draft's row can still read open: it learns of the confirm after the model does.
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
            landed({ memory, id: importId, row: "row-2", decision: RowDecision.fromFlags({ out: true }) }),
            ConfirmHeld.cases.Writing.make({})
          )
        const imports = yield* endpointsWith({ heldConfirm })
        const staged = yield* stage(tableOf({ fileName: "being-written.csv", lines: fiveLines })).pipe(as(marcus))
        const read = yield* imports.get({ params: { id: staged.id }, query: { row: [] } }).pipe(as(marcus))
        expect([read.change, read.status, O.isNone(read.result)]).toEqual([staged.change + 1, "Imported", true])
      })
    )

    it.effect(
      "is asked about with the change the draft itself is at",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | Effect.Error<ReturnType<typeof stage>>
        | Effect.Error<ReturnType<Effect.Success<typeof importsEndpoints>["get"]>>,
        Effect.Services<typeof importsEndpoints> | CatalogMemoryRef
      > {
        const memory = yield* CatalogMemoryRef
        const staged = yield* stage(tableOf({ fileName: "asked-about.csv", lines: fiveLines })).pipe(as(marcus))
        yield* landed({ memory, id: staged.id, row: "row-2", decision: RowDecision.fromFlags({ out: true }) })
        const asked = yield* Ref.make<ReadonlyArray<number>>([])
        const heldConfirm: ImportCommandsShape["heldConfirm"] = ({ change }) =>
          asked.pipe(Ref.update(A.append(change)), Effect.as(ConfirmHeld.cases.NotHeld.make({})))
        const imports = yield* endpointsWith({ heldConfirm })
        const read = yield* imports.get({ params: { id: staged.id }, query: { row: [] } }).pipe(as(marcus))
        expect(read.change).toBe(staged.change + 1)
        const changes = yield* Ref.get(asked)
        expect(A.dedupe(changes)).toEqual([read.change])
      })
    )
  })
})

// A page loaded again just after a press asks what became of it. The model answers nothing while it writes an import, so
// the answer comes from the rows alone.
// decision: 2026-12-25-a-press-the-app-accepted-is-finished-for-the-person
describe("what became of a press, asked by its id", () => {
  /** The model, busy: a read that asks it fails, or finds no import. */
  const busy = () => Effect.fail(unread)
  const pressOf = Effect.fnUntraced(function* (input: {
    readonly id: ImportId
    readonly commandId: ConfirmId
    readonly waits: boolean
  }): Effect.fn.Return<PressStanding, Effect.Error<ReturnType<Endpoints["press"]>>, Needs | CurrentActor> {
    const { id, commandId, waits } = input
    const imports = yield* endpointsWith({
      known: () => Effect.succeed(false),
      heldConfirm: busy,
      confirmInForce: busy,
      confirmWaits: (asked) => Effect.succeed(waits && asked.commandId === commandId)
    })
    return yield* imports.press({ params: { id, commandId } })
  })

  type AskFailure = Effect.Error<
    ReturnType<Endpoints["press"]> | ReturnType<typeof stage> | ReturnType<Endpoints["commit"]>
  >
  layer(App, { buildPerTest: true })("on an import of five rows", (it) => {
    it.effect(
      "is not received, then sent, then recorded, and another press is told from it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, AskFailure, Needs> {
        const { id } = yield* stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(as(marcus))
        const pressed = ConfirmRequest.make(confirmPress())
        const { commandId } = pressed
        const before = yield* pressOf({ id, commandId, waits: false }).pipe(as(marcus))
        const sent = yield* pressOf({ id, commandId, waits: true }).pipe(as(marcus))
        const imports = yield* importsEndpoints
        yield* imports.commit({ params: { id }, payload: pressed }).pipe(as(marcus))
        const recorded = yield* pressOf({ id, commandId, waits: true }).pipe(as(marcus))
        const other = yield* pressOf({
          id,
          commandId: ConfirmId.make(SecureRandom.uuidV4Unsafe()),
          waits: false
        }).pipe(as(marcus))
        expect([before, sent, recorded, other]).toEqual(["NotReceived", "Sent", "Recorded", "NotReceived"])
      })
    )

    it.effect(
      "is not told to another organization",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, AskFailure, Needs> {
        const { id } = yield* stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(as(marcus))
        const commandId = ConfirmId.make(SecureRandom.uuidV4Unsafe())
        const refused = yield* pressOf({ id, commandId, waits: true }).pipe(as(elena), Effect.flip, Effect.orDie)
        expect(refused).toBeInstanceOf(ImportNotFound)
      })
    )
  })
})

// The request that pressed Import can lose the model's answer. Whether the press was taken is then looked for by its id,
// so "nothing was written" is said only of a press that never left.
// decision: 2026-12-25-a-press-the-app-accepted-is-finished-for-the-person
describe("a confirm that failed on our side", () => {
  /** Marcus's new import, open. */
  const opened = stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(as(marcus), Effect.orDie)
  /** What Marcus's press on import `id` answers, where the model answers as `answers` says. */
  const pressedOver = Effect.fnUntraced(function* ({
    id,
    answers
  }: {
    readonly id: ImportId
    readonly answers: Partial<ImportCommandsShape>
  }): Effect.fn.Return<ImportView, Effect.Error<ReturnType<Endpoints["commit"]>>, Needs> {
    const imports = yield* endpointsWith(answers)
    return yield* imports.commit({ params: { id }, payload: ConfirmRequest.make(confirmPress()) }).pipe(as(marcus))
  })
  /** The model's confirm, which stands, with its answer lost on the way back. */
  const landsUnanswered = Effect.map(ImportCommands, (model): Partial<ImportCommandsShape> => ({
    confirm: (sent) => Effect.andThen(model.confirm(sent), Effect.fail(unanswered))
  }))
  type PressFailure = Effect.Error<ReturnType<typeof pressedOver>>
  const lost: ImportCommandsShape["confirm"] = () => Effect.fail(unanswered)

  layer(App, { buildPerTest: true })("the model's answer to the press lost", (it) => {
    it.effect(
      "is answered as imported, with its result, when the press landed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, Needs | CatalogMemoryRef> {
        const { id } = yield* opened
        const answers = yield* landsUnanswered
        const answered = yield* pressedOver({ id, answers })
        expect([answered.status, O.isSome(answered.result)]).toEqual(["Imported", true])
        const failed = yield* said("failed")
        expect(failed).toEqual([])
      })
    )

    it.effect(
      "is answered as imported on a reopened import too, by its own press and not the one before",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        ImportView | PressFailure | Effect.Error<ReturnType<Endpoints["reopen"]>>,
        Needs | CatalogMemoryRef
      > {
        const { id } = yield* opened
        yield* pressedOver({ id, answers: {} })
        const imports = yield* importsEndpoints
        yield* imports.reopen({ params: { id } }).pipe(as(marcus))
        // The press before stands, and says nothing of this one, which never arrived.
        const refused = yield* pressedOver({ id, answers: { confirm: lost } }).pipe(Effect.flip)
        expect(refused).toEqual(unread)
        const answers = yield* landsUnanswered
        const answered = yield* pressedOver({ id, answers })
        expect([answered.status, O.isSome(answered.result)]).toEqual(["Imported", true])
        const failed = yield* said("failed")
        expect(failed).toEqual([])
      })
    )

    it.effect(
      "is answered as being written when the model names the press in force and no row holds it yet",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, Needs | CatalogMemoryRef> {
        const { id } = yield* opened
        const named = yield* Ref.make(O.none<string>())
        const answered = yield* pressedOver({
          id,
          answers: {
            confirm: ({ commandId }) => Effect.andThen(Ref.set(named, O.some(commandId)), Effect.fail(unanswered)),
            confirmInForce: () => Ref.get(named),
            heldConfirm: () =>
              Effect.map(
                Ref.get(named),
                O.match({
                  onNone: () => ConfirmHeld.cases.NotHeld.make({}),
                  onSome: () => ConfirmHeld.cases.Writing.make({})
                })
              )
          }
        })
        expect([answered.status, O.isNone(answered.result)]).toEqual(["Imported", true])
        const failed = yield* said("failed")
        expect(failed).toEqual([])
      })
    )

    it.effect.each([
      { asked: "names no confirm", confirmInForce: () => Effect.succeedNone },
      { asked: "cannot be asked", confirmInForce: () => Effect.fail(unread) }
    ])(
      "fails as a read, and says nothing in Activity, when the model $asked",
      Effect.fnUntraced(function* ({ confirmInForce }): Effect.fn.Return<void, ImportView, Needs | CatalogMemoryRef> {
        const { id } = yield* opened
        const refused = yield* pressedOver({ id, answers: { confirm: lost, confirmInForce } }).pipe(Effect.flip)
        expect(refused).toEqual(unread)
        const failed = yield* said("failed")
        expect(failed).toEqual([])
      })
    )
  })

  layer(App, { buildPerTest: true })("a press that never left", (it) => {
    it.effect(
      "leaves its line in Activity, that nothing was written",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ImportView, Needs | CatalogMemoryRef> {
        const { id } = yield* opened
        const refused = yield* pressedOver({ id, answers: { confirm: () => Effect.fail(unread) } }).pipe(Effect.flip)
        expect(refused).toEqual(unread)
        const failed = yield* said("failed")
        expect(failed).toEqual(["Marcus Oyelaran: Import failed, nothing was written: five.csv"])
      })
    )
  })

  layer(App, { buildPerTest: true })("a press that was taken, and the import then not read", (it) => {
    /** The results' store, which refuses the first `times` reads of a result. */
    const failingFirst = Effect.fnUntraced(function* (
      times: number
    ): Effect.fn.Return<ImportResultStoreShape, never, ImportResultStore> {
      const results = yield* ImportResultStore
      const reads = yield* Ref.make(0)
      const latest: ImportResultStoreShape["latest"] = (asked) =>
        reads.pipe(
          Ref.getAndUpdate(Num.increment),
          Effect.flatMap((before) => (before < times ? Effect.fail(unread) : results.latest(asked)))
        )
      return ImportResultStore.of(Struct.assign(results, { latest }))
    })

    it.effect(
      "is read once more, and answered as imported",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, Needs | CatalogMemoryRef> {
        const { id } = yield* opened
        const results = yield* failingFirst(1)
        const answered = yield* pressedOver({ id, answers: {} }).pipe(Effect.provideService(ImportResultStore, results))
        expect([answered.status, O.isSome(answered.result)]).toEqual(["Imported", true])
      })
    )

    it.effect(
      "fails as a read the second time, and is never said to have failed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ImportView, Needs | CatalogMemoryRef> {
        const { id } = yield* opened
        const results = yield* failingFirst(2)
        const refused = yield* pressedOver({ id, answers: {} }).pipe(
          Effect.provideService(ImportResultStore, results),
          Effect.flip
        )
        expect(refused).toEqual(unread)
        const failed = yield* said("failed")
        const imported = yield* said("Imported items")
        expect([failed.length, imported.length]).toEqual([0, 1])
      })
    )
  })

  layer(App, { buildPerTest: true })("the list of open imports", (it) => {
    it.effect(
      "still lists every import when the model cannot be read for one of them",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Effect.Error<ReturnType<typeof stage>>, Needs> {
        const unreadable = yield* stage(tableOf({ fileName: "unread.csv", lines: fiveLines })).pipe(as(marcus))
        yield* stage(tableOf({ fileName: "read.csv", lines: fiveLines })).pipe(as(marcus))
        const heldConfirm: ImportCommandsShape["heldConfirm"] = (asked) =>
          asked.importId === unreadable.id ? Effect.fail(unread) : Effect.succeed(ConfirmHeld.cases.NotHeld.make({}))
        const imports = yield* endpointsWith({ heldConfirm })
        const listed = yield* imports.open().pipe(as(marcus))
        const names = A.map(listed.imports, (view) => view.fileName)
        expect(A.sort(names, Order.String)).toEqual(["read.csv", "unread.csv"])
      })
    )

    it.effect(
      "reads no file and counts nothing: it lists an import whose rows cannot be read, which its own read refuses",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ImportView | StorageUnavailable, Needs> {
        const view = yield* opened
        const inner = yield* ImportStore
        const table: ImportStoreShape["table"] = dual(2, (_draft: Draft, _organizationId: OrganizationId) =>
          Effect.fail(unread)
        )
        const commands = yield* ImportCommands
        const reviewed: ImportCommandsShape["reviewed"] = () => Effect.fail(unread)
        const imports = yield* importsEndpoints.pipe(
          Effect.provideService(ImportStore, ImportStore.of({ ...inner, table })),
          Effect.provideService(ImportCommands, ImportCommands.of({ ...commands, reviewed }))
        )
        const listed = yield* imports.open().pipe(as(marcus))
        expect(listed).toEqual({
          imports: [
            {
              id: view.id,
              fileName: view.fileName,
              startedBy: view.startedBy,
              createdAt: view.createdAt,
              rowCount: view.rowCount,
              change: pressOf(view.press).seen,
              history: [],
              itemsStored: false
            }
          ],
          older: 0
        })
        const read = yield* imports.get({ params: { id: view.id }, query: { row: [] } }).pipe(as(marcus), Effect.flip)
        expect(read).toEqual(unread)
      })
    )

    it.effect(
      "opens an import whose press could not be made, with its counts and no press",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Effect.Error<ReturnType<Endpoints["get"]>>, Needs> {
        const view = yield* opened
        const imports = yield* importsEndpoints
        const refused = vi.spyOn(crypto.subtle, "digest").mockRejectedValueOnce("refused")
        const read = yield* imports
          .get({ params: { id: view.id }, query: { row: [] } })
          .pipe(as(marcus), Effect.ensuring(Effect.sync(() => refused.mockRestore())))
        expect(pressOf(view.press).seen).toBe(view.change)
        expect(read.press).toEqual(O.none())
        expect(read.progress).toEqual(view.progress)
      })
    )

    it.effect(
      "says that items of an import are stored, and leaves out a confirm whose numbers are not",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ImportView | StorageUnavailable, Needs> {
        const view = yield* opened
        const inner = yield* ImportStore
        const results = yield* ImportResultStore
        const listOpen: ImportStoreShape["listOpen"] = (query) =>
          Effect.map(inner.listOpen(query), (listed) => ({
            ...listed,
            drafts: A.map(listed.drafts, (open) => Struct.assign(open, { itemsStored: true }))
          }))
        const history: ImportResultStoreShape["history"] = () =>
          Effect.succeed([
            StoredEvent.cases.Confirmed.make({
              confirm: "1f0c2f52-9c51-4c0e-8f0e-6f6f1a5f7a10",
              by: "Marcus",
              at: view.createdAt,
              counts: O.none(),
              writtenAt: O.none()
            })
          ])
        const imports = yield* importsEndpoints.pipe(
          Effect.provideService(ImportStore, ImportStore.of({ ...inner, listOpen })),
          Effect.provideService(ImportResultStore, ImportResultStore.of({ ...results, history }))
        )
        const listed = yield* imports.open().pipe(as(marcus))
        expect(listed.imports).toMatchObject([{ id: view.id, itemsStored: true, history: [] }])
      })
    )

    it.effect(
      "leaves out an import whose confirm is still being written",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Needs> {
        yield* opened
        const imports = yield* endpointsWith({ heldConfirm: beingWritten })
        const listed = yield* imports.open().pipe(as(marcus))
        expect(listed.imports).toEqual([])
      })
    )

    it.effect(
      "fails when the list itself cannot be read",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, OpenImports, Needs> {
        const inner = yield* ImportStore
        const listOpen: ImportStoreShape["listOpen"] = () => Effect.fail(unread)
        const imports = yield* importsEndpoints.pipe(
          Effect.provideService(ImportStore, ImportStore.of({ ...inner, listOpen }))
        )
        const refused = yield* imports.open().pipe(as(marcus), Effect.flip)
        expect(refused).toEqual(unread)
      })
    )
  })
})

// The request that pressed Take back can lose the model's answer. A take-back the model took is finished for the person,
// and "nothing was changed" is said only of a press that never left.
// decision: 2026-12-25-a-press-the-app-accepted-is-finished-for-the-person
describe("a take-back that failed on our side", () => {
  /** An import of Marcus's in force, its three items stored. */
  const inForce = Effect.gen(function* (): Effect.fn.Return<ImportView, never, Needs> {
    const view = yield* stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(as(marcus), Effect.orDie)
    const imports = yield* importsEndpoints
    return yield* imports
      .commit({ params: { id: view.id }, payload: ConfirmRequest.make(confirmPress()) })
      .pipe(as(marcus), Effect.orDie)
  })

  /** Marcus's press of Take back on import `id`, where the model's take-back is `takeBack`. */
  const pressedOver = Effect.fnUntraced(function* ({
    view,
    takeBack
  }: {
    readonly view: ImportView
    readonly takeBack: ImportCommandsShape["takeBack"]
  }): Effect.fn.Return<ImportView, Effect.Error<ReturnType<Endpoints["takeBack"]>>, Needs> {
    const imports = yield* endpointsWith({ takeBack })
    const payload = TakeBackRequest.make(Struct.assign(takeBackPress(), { seen: view.change }))
    return yield* imports.takeBack({ params: { id: view.id }, payload }).pipe(as(marcus))
  })

  /** The status a read answers, and how many items are stored: what the import really is by now. */
  const standsAs = Effect.fnUntraced(function* (
    id: ImportId
  ): Effect.fn.Return<readonly [string, number], never, Needs> {
    const imports = yield* importsEndpoints
    const read = yield* imports.get({ params: { id }, query: { row: [] } }).pipe(as(marcus), Effect.orDie)
    const stored = yield* storedOfActor().pipe(as(marcus), Effect.orDie)
    return [read.status, stored.length]
  })

  type PressFailure = Effect.Error<ReturnType<typeof pressedOver>>
  type PressNeeds = Needs | CatalogMemoryRef

  layer(App, { buildPerTest: true })("the model's answer to the press lost", (it) => {
    it.effect(
      "is sent again under the same id with the same counts, and taken then",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, PressNeeds> {
        const view = yield* inForce
        const model = yield* ImportCommands
        const sends = yield* Ref.make<ReadonlyArray<Parameters<ImportCommandsShape["takeBack"]>[0]>>([])
        const answered = yield* pressedOver({
          view,
          takeBack: (sent) =>
            sends.pipe(
              Ref.getAndUpdate(A.append(sent)),
              Effect.flatMap((before) =>
                A.isReadonlyArrayEmpty(before) ? Effect.fail(unanswered) : model.takeBack(sent)
              )
            )
        })
        expect(answered.status).toBe("TakenBack")
        const stands = yield* standsAs(view.id)
        expect(stands).toEqual(["TakenBack", 0])
        // Another id or other counts would be another press to the model.
        const all = yield* Ref.get(sends)
        expect(all.length).toBe(2)
        expect(A.drop(all, 1)).toEqual(A.take(all, 1))
        const failed = yield* said("failed")
        expect(failed).toEqual([])
      })
    )

    it.effect(
      "is answered as taken back, with one line in Activity, when it landed and no answer came",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, PressNeeds> {
        const view = yield* inForce
        const model = yield* ImportCommands
        const answered = yield* pressedOver({
          view,
          takeBack: (sent) => Effect.andThen(model.takeBack(sent), Effect.fail(unanswered))
        })
        expect(answered.status).toBe("TakenBack")
        const stands = yield* standsAs(view.id)
        expect(stands).toEqual(["TakenBack", 0])
        const back = yield* said("Took back an import")
        const failed = yield* said("failed")
        expect([back.length, failed.length]).toEqual([1, 0])
      })
    )

    it.effect(
      "is answered as the import stands when another tab confirmed it again meanwhile",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, PressNeeds> {
        const view = yield* inForce
        const params = { id: view.id }
        const model = yield* ImportCommands
        const other = yield* importsEndpoints
        const confirmedAgain = other
          .reopen({ params })
          .pipe(
            Effect.andThen(other.commit({ params, payload: ConfirmRequest.make(confirmPress()) })),
            as(marcus),
            Effect.orDie
          )
        const first = yield* Ref.make(true)
        const answered = yield* pressedOver({
          view,
          takeBack: (sent) =>
            first.pipe(
              Ref.getAndSet(false),
              Effect.flatMap((landing) =>
                landing
                  ? model.takeBack(sent).pipe(Effect.andThen(confirmedAgain), Effect.andThen(Effect.fail(unanswered)))
                  : Effect.fail(unanswered)
              )
            )
        })
        expect(answered.status).toBe("Imported")
        const stands = yield* standsAs(view.id)
        expect(stands).toEqual(["Imported", 3])
        const back = yield* said("Took back an import")
        const failed = yield* said("failed")
        expect([back.length, failed.length]).toEqual([1, 0])
      })
    )

    it.effect.each([
      { what: "its answer was lost", takeBack: () => Effect.fail(unanswered), type: "StorageUnavailable" },
      { what: "it died", takeBack: () => Effect.die(new TypeError("item SHH-9574")), type: "TypeError" }
    ])(
      "fails as a read, says nothing in Activity and logs the type alone, when nothing shows it was taken and $what",
      Effect.fnUntraced(function* ({ takeBack, type }): Effect.fn.Return<void, ImportView, PressNeeds> {
        const view = yield* inForce
        const { answer, lines } = yield* logging(pressedOver({ view, takeBack }).pipe(Effect.flip))
        expect(answer).toEqual(unread)
        expect(lines).toEqual([
          noted({ view, line: "A press was sent and lost its answer: nothing shows whether it was taken", type })
        ])
        const failed = yield* said("failed")
        expect(failed).toEqual([])
      })
    )
  })

  layer(App, { buildPerTest: true })("the count of changed items", (it) => {
    it.effect(
      "leaves the press's line in Activity when it could not be read, so nothing was sent",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ImportView, PressNeeds> {
        const view = yield* inForce
        const previews = yield* TakeBackPreviewStore
        const preview: TakeBackPreviewStoreShape["preview"] = dual(
          2,
          (..._asked: Parameters<TakeBackPreviewStoreShape["preview"]>) => Effect.fail(unread)
        )
        const sends = yield* Ref.make(0)
        const refused = yield* pressedOver({ view, takeBack: () => Ref.update(sends, Num.increment) }).pipe(
          Effect.provideService(TakeBackPreviewStore, TakeBackPreviewStore.of(Struct.assign(previews, { preview }))),
          Effect.flip
        )
        expect(refused).toEqual(unread)
        const sent = yield* Ref.get(sends)
        expect(sent).toBe(0)
        const failed = yield* said("failed")
        expect(failed).toEqual(["Marcus Oyelaran: Take-back failed, nothing was changed: five.csv"])
      })
    )

    it.effect(
      "leaves no failure line when the press had landed before and only the read of its second sending failed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ImportView, PressNeeds> {
        const view = yield* inForce
        const press = {
          params: { id: view.id },
          payload: TakeBackRequest.make(Struct.assign(takeBackPress(), { seen: view.change }))
        }
        const imports = yield* importsEndpoints
        yield* imports.takeBack(press).pipe(as(marcus), Effect.orDie)
        const store = yield* ImportStore
        const reads = yield* Ref.make(0)
        const find: ImportStoreShape["find"] = dual(2, (...asked: Parameters<ImportStoreShape["find"]>) =>
          reads.pipe(
            Ref.getAndUpdate(Num.increment),
            Effect.flatMap((before) => (before === 0 ? Effect.fail(unread) : store.find(...asked)))
          )
        )
        const once = yield* importsEndpoints.pipe(
          Effect.provideService(ImportStore, ImportStore.of(Struct.assign(store, { find })))
        )
        const answered = yield* once.takeBack(press).pipe(as(marcus), Effect.orDie)
        expect([answered.status, answered.alreadyTakenBack]).toEqual(["TakenBack", false])
        const failed = yield* said("failed")
        expect(failed).toEqual([])
      })
    )

    it.effect.each([
      { what: "the model holds it and its rows are behind", answer: Effect.succeedNone },
      { what: "the model cannot be read", answer: Effect.fail(unread) }
    ])(
      "leaves no failure line when only the read of its second sending failed, and $what",
      Effect.fnUntraced(function* ({ answer }): Effect.fn.Return<void, ImportView, PressNeeds> {
        const view = yield* inForce
        const store = yield* ImportStore
        const find: ImportStoreShape["find"] = dual(2, (..._asked: Parameters<ImportStoreShape["find"]>) =>
          Effect.fail(unread)
        )
        const imports = yield* endpointsWith({ confirmInForce: () => answer }).pipe(
          Effect.provideService(ImportStore, ImportStore.of(Struct.assign(store, { find })))
        )
        const payload = TakeBackRequest.make(Struct.assign(takeBackPress(), { seen: view.change }))
        const { answer: refused, lines } = yield* logging(
          imports.takeBack({ params: { id: view.id }, payload }).pipe(as(marcus), Effect.flip)
        )
        expect(refused).toEqual(unread)
        const line = "A press failed before it was sent, and may have been taken before"
        expect(lines).toEqual([noted({ view, line, type: "StorageUnavailable" })])
        const failed = yield* said("failed")
        expect(failed).toEqual([])
      })
    )

    it.effect(
      "is counted once more when an item counted as changed has left the import since",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PressFailure, PressNeeds> {
        const view = yield* inForce
        const model = yield* ImportCommands
        const first = yield* Ref.make(true)
        const answered = yield* pressedOver({
          view,
          takeBack: (sent) =>
            first.pipe(
              Ref.getAndSet(false),
              Effect.flatMap((refusing) =>
                refusing ? Effect.fail(MoreKeptThanInForce.make({})) : model.takeBack(sent)
              )
            )
        })
        expect(answered.status).toBe("TakenBack")
      })
    )

    it.effect(
      "asks for another try when the second count is refused too, and leaves no failure line",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ImportView, PressNeeds> {
        const view = yield* inForce
        const refused = yield* pressedOver({
          view,
          takeBack: () => Effect.fail(MoreKeptThanInForce.make({}))
        }).pipe(Effect.flip)
        expect(DraftBusy.is(refused) ? refused.detail : refused).toEqual(ReviewFailure.cases.Retry.make({}))
        const failed = yield* said("failed")
        expect(failed).toEqual([])
      })
    )
  })

  layer(App)("a read of an import in force", (it) => {
    it.effect(
      "still opens it, with its result, when the model cannot be read",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Effect.Error<ReturnType<Endpoints["get"]>>, PressNeeds> {
        const { id } = yield* inForce
        const imports = yield* endpointsWith({ confirmInForce: () => Effect.fail(unread) })
        const read = yield* imports.get({ params: { id }, query: { row: [] } }).pipe(as(marcus))
        expect([read.status, O.isSome(read.result)]).toEqual(["Imported", true])
      })
    )
  })
})

describe("the rows a confirm counts", () => {
  /** What the row counter holds for each outcome of the review. */
  const rowsCounted = Effect.forEach(
    ["ready", "needs_a_decision", "cannot_import", "left_out", "already_there"],
    (outcome) =>
      importRows.pipe(
        Meter.read({ "import.row.outcome": outcome }),
        Effect.map((state) => state.count)
      ),
    { concurrency: 1 }
  )

  layer(App, { buildPerTest: true })("on the row counter", (it) => {
    it.effect(
      "are the file's rows, once, when the model took the press, and none when it refused it",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        ImportView | Effect.Error<ReturnType<typeof stage>> | Effect.Error<ReturnType<Endpoints["commit"]>>,
        Needs
      > {
        const { id } = yield* stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(as(marcus))
        const pressed = { params: { id }, payload: ConfirmRequest.make(confirmPress()) }
        const refusing = yield* endpointsWith({ confirm: () => Effect.fail(ReviewMovedOn.make({ last: 4 })) })
        const before = yield* rowsCounted
        yield* refusing.commit(pressed).pipe(as(marcus), Effect.flip)
        const refused = yield* rowsCounted
        expect(refused).toEqual(before)
        const imports = yield* importsEndpoints
        yield* imports.commit(pressed).pipe(as(marcus))
        const after = yield* rowsCounted
        expect(A.zipWith(after, before, (now, then) => now - then)).toEqual([3, 0, 2, 0, 0])
      })
    )
  })
})
