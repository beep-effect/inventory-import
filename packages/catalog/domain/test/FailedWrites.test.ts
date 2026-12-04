/**
 * A confirm or take-back that dies on our side leaves its audit line, "Import failed, nothing was written" or
 * "TakeBackFailed", with the file's name, who tried and the reference (decisions
 * "failed-confirm-in-activity" and "failed-activity-words" of the observability packet). The one thing not to break:
 * the line is there only when nothing was written, a refusal leaves none, and the person still gets the failure as it
 * was. Over the in-memory twins, with a store whose writes die when a test says; the same on D1 is in the app's
 * FailedWrites slow test.
 *
 * @packageDocumentation
 */

import { describe, expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as TestConsole from "effect/testing/TestConsole"

import { beforeEach } from "vitest"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type {
  AcceptsTakenBack,
  AlreadyImported,
  DraftBusy,
  ImportNotFound,
  RevisionAhead,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { DraftMoved } from "@inventory/catalog-contract/Import/Import.rejection"
import { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { Answerer } from "@inventory/catalog-domain/Answer/Answerer.port"
import type { ModelAllowance } from "@inventory/catalog-domain/Answer/ModelAllowance.port"
import { CatalogMemoryRef, catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import type { ItemStore } from "@inventory/catalog-domain/Item/ItemStore.port"
import { itemsEndpoints } from "@inventory/catalog-domain/Item/Items.handler"
import type { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import { Forbidden } from "@inventory/kernel/AccessError"
import { activityActionWord } from "@inventory/kernel/Activity"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { as, confirmPress, fiveLines, marcus, priya, stage, tableOf, takeBackPress } from "./support.ts"

/** The defect a write dies with here: a bug on our side, as a D1 batch that throws would be. */
class Broken extends S.TaggedError<Broken, { readonly brand: unique symbol }>()("Broken", { message: S.String }) {}
declare namespace Broken {
  export interface Encoded {
    readonly _tag: "Broken"
    readonly message: string
  }
}

/** Where each write dies: before it is stored, after it is stored (its answer lost), or not at all. */
type Breaks = {
  readonly commit: "Before" | "After" | "No"
  readonly takeBack: "Before" | "No"
  readonly line: boolean
}
const intact: Breaks = { commit: "No", takeBack: "No", line: false }
const breaks = MutableRef.make<Breaks>(intact)
const breaking = (next: Partial<Breaks>) => Effect.sync(() => MutableRef.set(breaks, { ...intact, ...next }))
beforeEach(() => MutableRef.set(breaks, intact))

const died = (what: string) => Effect.die(Broken.make({ message: what }))

// The twin, but each write dies where `breaks` says.
const BreakingStore = Layer.effect(
  ImportStore,
  Effect.gen(function* () {
    const inner = yield* ImportStore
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
    const decide: ImportStoreShape["decide"] = inner.decide
    const choices: ImportStoreShape["choices"] = inner.choices
    const matchColumn: ImportStoreShape["matchColumn"] = inner.matchColumn
    const createdRows: ImportStoreShape["createdRows"] = inner.createdRows
    const reopen: ImportStoreShape["reopen"] = inner.reopen
    const changes: ImportStoreShape["changes"] = inner.changes
    const table: ImportStoreShape["table"] = inner.table
    const storedAmong: ImportStoreShape["storedAmong"] = inner.storedAmong
    const fixed: ImportStoreShape["fixed"] = inner.fixed
    const history: ImportStoreShape["history"] = inner.history
    const takeBackState: ImportStoreShape["takeBackState"] = inner.takeBackState
    const takeBackCounts: ImportStoreShape["takeBackCounts"] = inner.takeBackCounts
    const outcomes: ImportStoreShape["outcomes"] = inner.outcomes
    const items: ImportStoreShape["items"] = inner.items
    const commit: ImportStoreShape["commit"] = (write) =>
      Effect.suspend(() => {
        const how = MutableRef.get(breaks).commit
        if (how === "Before") return died("the confirm's write failed")
        if (how === "After") return Effect.andThen(inner.commit(write), died("the confirm's answer was lost"))
        return inner.commit(write)
      })
    const takeBack: ImportStoreShape["takeBack"] = (write) =>
      Effect.suspend(() =>
        MutableRef.get(breaks).takeBack === "Before" ? died("the take-back's write failed") : inner.takeBack(write)
      )
    const confirmFailed: ImportStoreShape["confirmFailed"] = inner.confirmFailed
    const failed: ImportStoreShape["failed"] = (write) =>
      Effect.suspend(() => (MutableRef.get(breaks).line ? died("the failure's line failed") : inner.failed(write)))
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
      decide,
      choices,
      matchColumn,
      createdRows,
      reopen,
      changes,
      table,
      storedAmong,
      fixed,
      history,
      takeBackState,
      takeBackCounts,
      outcomes,
      items,
      commit,
      takeBack,
      failed,
      confirmFailed
    })
  })
)

const App = Layer.mergeAll(Layer.provideMerge(BreakingStore, catalogMemory), SecureRandom.layerWebCrypto)

const trail = Effect.map(Effect.flatMap(CatalogMemoryRef, Ref.get), (state) => state.activity)
const failedLines = Effect.map(
  trail,
  A.filter((line) => Str.includes("failed")(activityActionWord(line.action)))
)
const none = { set: {}, clear: [] }
/** The defect a failed exit carries, if it is one of ours. */
const brokenOf = <A, E>(exit: Exit.Exit<A, E>) =>
  Exit.findDefect(exit).pipe(
    Result.getSuccess,
    O.filter(S.is(Broken)),
    O.map((broken) => broken.message)
  )

describe("a confirm or take-back that dies on our side", () => {
  layer(App, { buildPerTest: true })("over the twins", (it) => {
    it.effect(
      "a confirm that dies leaves 'Import failed, nothing was written', stores nothing, and still dies as it did",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        FileProblem | Forbidden | UploadNotFound | ImportNotFound | Cause.NoSuchElementError | StorageUnavailable,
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
        yield* breaking({ commit: "Before" })
        const exit = yield* imports
          .commit({
            params,
            payload: ConfirmRequest.make(
              { ...confirmPress(), ...none, revision: view.revision, madeOn: {} },
              { disableChecks: true }
            )
          })
          .pipe(as(marcus), Effect.exit)
        // The caller gets the same failure: the write's own defect, nothing in its place.
        expect(brokenOf(exit)).toEqual(O.some("the confirm's write failed"))
        const lines = yield* failedLines
        expect(
          A.map(lines, (line) => [
            activityActionWord(line.action),
            line.detail,
            line.actorName,
            line.actorId,
            line.organizationId
          ])
        ).toEqual([["Import failed, nothing was written", "five.csv", "Marcus Oyelaran", "mem_marcus", "org_prairie"]])
        // The reference is the request's trace id: 32 hex digits.
        expect(A.map(lines, (line) => O.exists(line.reference, (id) => /^[0-9a-f]{32}$/.test(id)))).toEqual([true])
        // And it leads somewhere: one log line says the same words and carries the same reference.
        const logged = yield* Effect.map(Effect.zip(TestConsole.logLines, TestConsole.errorLines), ([out, err]) =>
          A.map(A.appendAll(out, err), (line) => Formatter.format(line))
        )
        // The pretty logger prints the words and the annotations as lines of one entry.
        expect(A.filter(logged, Str.includes("Import failed, nothing was written")).length).toBe(1)
        expect(
          A.map(
            lines,
            (line) => A.filter(logged, (text) => O.exists(line.reference, (id) => Str.includes(id)(text))).length
          )
        ).toEqual([1])
        // Nothing was written: no item, the import open at the revision it had, no line for an import.
        const stored = yield* items.list().pipe(as(marcus))
        const still = yield* imports.get({ query: { row: [] }, params }).pipe(as(marcus))
        const imported = yield* Effect.map(
          trail,
          A.filter((line) => line.action === "ImportedItems")
        )
        expect([stored.length, still.status, still.revision, imported.length]).toEqual([0, "Open", view.revision, 0])
      })
    )

    it.effect(
      "a confirm that dies after its write was stored leaves no failure line: its own line is there",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        FileProblem | Forbidden | UploadNotFound | Cause.NoSuchElementError | StorageUnavailable,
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
        const view = yield* stage(tableOf({ fileName: "after.csv", lines: fiveLines })).pipe(as(marcus))
        const before = yield* failedLines
        yield* breaking({ commit: "After" })
        const exit = yield* imports
          .commit({
            params: { id: view.id },
            payload: ConfirmRequest.make(
              { ...confirmPress(), ...none, revision: view.revision, madeOn: {} },
              { disableChecks: true }
            )
          })
          .pipe(as(marcus), Effect.exit)
        expect(brokenOf(exit)).toEqual(O.some("the confirm's answer was lost"))
        expect((yield* failedLines).length).toBe(before.length)
        const imported = yield* Effect.map(
          trail,
          A.filter((line) => line.action === "ImportedItems" && Str.includes("after.csv")(line.detail))
        )
        expect(imported.length).toBe(1)
        expect((yield* items.list().pipe(as(marcus))).length).toBeGreaterThan(0)
      })
    )

    it.effect(
      "a take-back that dies leaves 'TakeBackFailed' and changes nothing",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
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
        const view = yield* stage(tableOf({ fileName: "back.csv", lines: fiveLines })).pipe(as(marcus))
        const params = { id: view.id }
        const confirmed = yield* imports
          .commit({
            params,
            payload: ConfirmRequest.make(
              { ...confirmPress(), ...none, revision: view.revision, madeOn: {} },
              { disableChecks: true }
            )
          })
          .pipe(as(marcus))
        assertTrue(O.isSome(confirmed.result))
        expect(confirmed.result.value.created).toBe(3)
        const created = A.map(A.filter(confirmed.result.value.rows, RowOutcome.guards.Created), (row) => row.sku)
        expect(created).toEqual(["AAA-0001", "AAA-0002", "AAA-0003"])
        const allBefore = yield* items.list().pipe(as(marcus))
        const storedBefore = A.filter(allBefore, (item) => A.contains(created, item.sku))
        const itemIds = A.map(storedBefore, (item) => item.id)
        expect(A.dedupe(itemIds)).toHaveLength(3)
        const before = yield* failedLines
        yield* breaking({ takeBack: "Before" })
        const exit = yield* imports.takeBack({ params, payload: takeBackPress() }).pipe(as(marcus), Effect.exit)
        expect(brokenOf(exit)).toEqual(O.some("the take-back's write failed"))
        const after = yield* failedLines
        const added = A.drop(after, before.length)
        expect(A.map(added, (line) => [activityActionWord(line.action), line.detail, line.actorName])).toEqual([
          ["Take-back failed, nothing was changed", "back.csv", "Marcus Oyelaran"]
        ])
        expect(A.map(added, (line) => O.isSome(line.reference))).toEqual([true])
        const allAfter = yield* items.list().pipe(as(marcus))
        const storedAfter = A.filter(allAfter, (item) => A.contains(itemIds, item.id))
        const still = yield* imports.get({ query: { row: [] }, params }).pipe(as(marcus))
        expect([storedAfter, still.status]).toEqual([storedBefore, "Imported"])
      })
    )

    it.effect(
      "a refusal leaves no failure line: a confirm on a moved draft, a viewer's confirm and take-back",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        FileProblem | Forbidden | UploadNotFound | ImportView | Cause.NoSuchElementError | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer | CatalogMemoryRef
      > {
        const imports = yield* importsEndpoints
        const view = yield* stage(tableOf({ fileName: "refused.csv", lines: fiveLines })).pipe(as(marcus))
        const params = { id: view.id }
        const before = yield* failedLines
        const moved = yield* Effect.flip(
          imports
            .commit({
              params,
              payload: ConfirmRequest.make(
                { ...confirmPress(), ...none, revision: view.revision - 1, madeOn: {} },
                { disableChecks: true }
              )
            })
            .pipe(as(marcus))
        )
        expect(moved).toBeInstanceOf(DraftMoved)
        const viewer = yield* Effect.flip(
          imports
            .commit({
              params,
              payload: ConfirmRequest.make(
                { ...confirmPress(), ...none, revision: view.revision, madeOn: {} },
                { disableChecks: true }
              )
            })
            .pipe(as(priya))
        )
        expect(viewer).toBeInstanceOf(Forbidden)
        const back = yield* Effect.flip(imports.takeBack({ params, payload: takeBackPress() }).pipe(as(priya)))
        expect(back).toBeInstanceOf(Forbidden)
        expect((yield* failedLines).length).toBe(before.length)
      })
    )

    it.effect(
      "a line that cannot be written is let go: the caller still gets the write's own failure",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        FileProblem | Forbidden | UploadNotFound | Cause.NoSuchElementError | StorageUnavailable,
        SecureRandom.SecureRandom | ImportStore | SuggestionStore | ModelAllowance | Answerer | CatalogMemoryRef
      > {
        const imports = yield* importsEndpoints
        const view = yield* stage(tableOf({ fileName: "twice.csv", lines: fiveLines })).pipe(as(marcus))
        const before = yield* failedLines
        yield* breaking({ commit: "Before", line: true })
        const logged = MutableRef.make<ReadonlyArray<Logger.Options<unknown>>>([])
        const logger = Logger.make((entry) => MutableRef.update(logged, (entries) => A.append(entries, entry)))
        const exit = yield* Effect.gen(function* () {
          const logging = yield* Layer.build(Logger.layer([logger]))
          return yield* imports
            .commit({
              params: { id: view.id },
              payload: ConfirmRequest.make(
                { ...confirmPress(), ...none, revision: view.revision, madeOn: {} },
                { disableChecks: true }
              )
            })
            .pipe(as(marcus), Effect.provideContext(logging), Effect.exit)
        }).pipe(Effect.scoped)
        expect(brokenOf(exit)).toEqual(O.some("the confirm's write failed"))
        expect((yield* failedLines).length).toBe(before.length)
        const warnings = A.filter(MutableRef.get(logged), ({ message }) =>
          Str.includes("The audit line of a failed write could not be written")(Formatter.format(message))
        )
        expect(A.map(warnings, ({ logLevel }) => logLevel)).toEqual(["Warn"])
      })
    )
  })
})
