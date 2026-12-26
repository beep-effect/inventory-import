/**
 * A confirm or take-back that dies on our side leaves its audit line, "Import failed, nothing was written" or
 * "TakeBackFailed", with the file's name, who tried and the reference (decisions
 * "failed-confirm-in-activity" and "failed-activity-words" of the observability packet). The one thing not to break:
 * the line is there only when nothing was written, a refusal leaves none, and the person still gets the failure as it
 * was. Over the in-memory twins, which die where a test says; a model that cannot be reached, on D1, is in the app's
 * WorkerFaults slow test.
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
import { dual } from "effect/Function"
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
  DraftBusy,
  DraftMoved,
  ImportNotFound,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { AlreadyImported } from "@inventory/catalog-contract/Import/Import.rejection"
import { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ModelAllowance } from "@inventory/catalog-domain/Answer/ModelAllowance.port"
import { CatalogMemoryRef, catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
import type { ImportCommandsShape } from "@inventory/catalog-domain/Import/ImportCommands.port"
import { ImportCommands } from "@inventory/catalog-domain/Import/ImportCommands.port"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import type { TakeBackPreviewStoreShape } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
import { TakeBackPreviewStore } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
import { Forbidden } from "@inventory/kernel/AccessError"
import { activityActionWord } from "@inventory/kernel/Activity"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { modelOverTwin } from "./modelOverTwin.ts"
import { as, confirmPress, fiveLines, marcus, priya, stage, storedOfActor, tableOf, takeBackPress } from "./support.ts"

/** The defect a press dies with here: a bug on our side, as a D1 query that throws would be. */
class Broken extends S.TaggedError<Broken, { readonly brand: unique symbol }>()("Broken", { message: S.String }) {
  static readonly is = S.is(this)
}
declare namespace Broken {
  export interface Encoded {
    readonly _tag: "Broken"
    readonly message: string
  }
}

/** Where a press dies: on what it reads before it is sent, once it is stored (its answer lost), or not at all. */
type Breaks = {
  readonly commit: "Unsent" | "Stored" | "No"
  readonly takeBack: "Unsent" | "No"
  readonly line: boolean
}
const intact: Breaks = { commit: "No", takeBack: "No", line: false }
const breaks = MutableRef.make<Breaks>(intact)
const breaking = (next: Partial<Breaks>) => Effect.sync(() => MutableRef.set(breaks, { ...intact, ...next }))
beforeEach(() => MutableRef.set(breaks, intact))

const died = (what: string) => Effect.die(Broken.make({ message: what }))

// The twin, but it dies where `breaks` says: a confirm on the reading of its choices.
const BreakingStore = Layer.effect(
  ImportStore,
  Effect.gen(function* () {
    const inner = yield* ImportStore
    const choices: ImportStoreShape["choices"] = (draft) =>
      Effect.suspend(() =>
        MutableRef.get(breaks).commit === "Unsent" ? died("the confirm's choices failed") : inner.choices(draft)
      )
    const failed: ImportStoreShape["failed"] = (write) =>
      Effect.suspend(() => (MutableRef.get(breaks).line ? died("the failure's line failed") : inner.failed(write)))
    const recordDownload: ImportStoreShape["recordDownload"] = inner.recordDownload
    const startedUpload: ImportStoreShape["startedUpload"] = inner.startedUpload
    const beginUpload: ImportStoreShape["beginUpload"] = inner.beginUpload
    const findUpload: ImportStoreShape["findUpload"] = inner.findUpload
    const putChunk: ImportStoreShape["putChunk"] = inner.putChunk
    const uploadChunks: ImportStoreShape["uploadChunks"] = inner.uploadChunks
    const finishUpload: ImportStoreShape["finishUpload"] = inner.finishUpload
    const discardUpload: ImportStoreShape["discardUpload"] = inner.discardUpload
    const find: ImportStoreShape["find"] = inner.find
    const listOpen: ImportStoreShape["listOpen"] = inner.listOpen
    const listPast: ImportStoreShape["listPast"] = inner.listPast
    const removePastTheModel: ImportStoreShape["removePastTheModel"] = inner.removePastTheModel
    const decisions: ImportStoreShape["decisions"] = inner.decisions
    const createdRows: ImportStoreShape["createdRows"] = inner.createdRows
    const finishReopen: ImportStoreShape["finishReopen"] = inner.finishReopen
    const table: ImportStoreShape["table"] = inner.table
    const storedAmong: ImportStoreShape["storedAmong"] = inner.storedAmong
    const fixed: ImportStoreShape["fixed"] = inner.fixed
    const history: ImportStoreShape["history"] = inner.history
    const takeBackState: ImportStoreShape["takeBackState"] = inner.takeBackState
    const takeBackCounts: ImportStoreShape["takeBackCounts"] = inner.takeBackCounts
    const outcomes: ImportStoreShape["outcomes"] = inner.outcomes
    const items: ImportStoreShape["items"] = inner.items
    const commit: ImportStoreShape["commit"] = inner.commit
    const takeBack: ImportStoreShape["takeBack"] = inner.takeBack
    const confirmFailed: ImportStoreShape["confirmFailed"] = inner.confirmFailed
    return ImportStore.of({
      recordDownload,
      startedUpload,
      beginUpload,
      findUpload,
      putChunk,
      uploadChunks,
      finishUpload,
      discardUpload,
      find,
      listOpen,
      listPast,
      removePastTheModel,
      decisions,
      choices,
      createdRows,
      finishReopen,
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
      confirmFailed,
      failed
    })
  })
)

// The counts a take-back is sent with, which die where `breaks` says.
const BreakingPreviews = Layer.effect(
  TakeBackPreviewStore,
  Effect.gen(function* () {
    const inner = yield* TakeBackPreviewStore
    const preview: TakeBackPreviewStoreShape["preview"] = dual(2, (self: string, organizationId: OrganizationId) =>
      Effect.suspend(() =>
        MutableRef.get(breaks).takeBack === "Unsent"
          ? died("the take-back's counts failed")
          : inner.preview(self, organizationId)
      )
    )
    return TakeBackPreviewStore.of({ preview })
  })
)

// The model's commands, whose answer to a confirm it took is lost where `breaks` says.
const BreakingCommands = Layer.effect(
  ImportCommands,
  Effect.gen(function* () {
    const inner = yield* ImportCommands
    const confirm: ImportCommandsShape["confirm"] = (input) =>
      Effect.suspend(() =>
        MutableRef.get(breaks).commit === "Stored"
          ? Effect.andThen(inner.confirm(input), died("the confirm's answer was lost"))
          : inner.confirm(input)
      )
    const known: ImportCommandsShape["known"] = inner.known
    const confirmInForce: ImportCommandsShape["confirmInForce"] = inner.confirmInForce
    const press: ImportCommandsShape["press"] = inner.press
    const takeBack: ImportCommandsShape["takeBack"] = inner.takeBack
    const heldConfirm: ImportCommandsShape["heldConfirm"] = inner.heldConfirm
    const reopen: ImportCommandsShape["reopen"] = inner.reopen
    const remove: ImportCommandsShape["remove"] = inner.remove
    return ImportCommands.of({
      known,
      confirmInForce,
      press,
      confirm,
      takeBack,
      heldConfirm,
      reopen,
      remove
    })
  })
)

const App = Layer.mergeAll(
  Layer.merge(BreakingPreviews, BreakingCommands).pipe(
    Layer.provideMerge(modelOverTwin),
    Layer.provideMerge(BreakingStore),
    Layer.provideMerge(catalogMemory)
  ),
  SecureRandom.layerWebCrypto
)

const trail = CatalogMemoryRef.pipe(
  Effect.flatMap(Ref.get),
  Effect.map((state) => state.activity)
)
const failedLines = Effect.map(
  trail,
  A.filter((line) => Str.includes("failed")(activityActionWord(line.action)))
)
/** The defect a failed exit carries, if it is one of ours. */
const brokenOf = <A, E>(exit: Exit.Exit<A, E>) =>
  Exit.findDefect(exit).pipe(
    Result.getSuccess,
    O.filter(Broken.is),
    O.map((broken) => broken.message)
  )

describe("a confirm or take-back that dies on our side", () => {
  layer(App, { buildPerTest: true })("over the twins", (it) => {
    it.effect(
      "a confirm that dies leaves 'Import failed, nothing was written', stores nothing, and still dies as it did",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        FileProblem | Forbidden | UploadNotFound | ImportNotFound | Cause.NoSuchElementError | StorageUnavailable,
        Effect.Services<typeof importsEndpoints> | ModelAllowance | CatalogMemoryRef
      > {
        const imports = yield* importsEndpoints
        const view = yield* stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(as(marcus))
        const params = { id: view.id }
        yield* breaking({ commit: "Unsent" })
        const exit = yield* imports
          .commit({
            params,
            payload: ConfirmRequest.make(confirmPress())
          })
          .pipe(as(marcus), Effect.exit)
        yield* breaking(intact)
        // The caller gets the same failure: the press's own defect, nothing in its place.
        expect(brokenOf(exit)).toEqual(O.some("the confirm's choices failed"))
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
        const logged = yield* TestConsole.logLines.pipe(
          Effect.zip(TestConsole.errorLines),
          Effect.map(([out, err]) => A.map(A.appendAll(out, err), (line) => Formatter.format(line)))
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
        const stored = yield* storedOfActor().pipe(as(marcus))
        const still = yield* imports.get({ query: { row: [] }, params }).pipe(as(marcus))
        const imported = yield* Effect.map(
          trail,
          A.filter((line) => line.action === "ImportedItems")
        )
        expect([stored.length, still.status, still.revision, imported.length]).toEqual([0, "Open", view.revision, 0])
      })
    )

    it.effect(
      "a confirm that dies once it is stored is answered as imported, with its own line and no failure line",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | Cause.NoSuchElementError
        | StorageUnavailable
        | AlreadyImported
        | DraftBusy
        | DraftMoved
        | ImportNotFound,
        Effect.Services<typeof importsEndpoints> | ModelAllowance | CatalogMemoryRef
      > {
        const imports = yield* importsEndpoints
        const view = yield* stage(tableOf({ fileName: "after.csv", lines: fiveLines })).pipe(as(marcus))
        const before = yield* failedLines
        yield* breaking({ commit: "Stored" })
        const answered = yield* imports
          .commit({
            params: { id: view.id },
            payload: ConfirmRequest.make(confirmPress())
          })
          .pipe(as(marcus))
        expect(answered.status).toBe("Imported")
        expect((yield* failedLines).length).toBe(before.length)
        const imported = yield* Effect.map(
          trail,
          A.filter((line) => line.action === "ImportedItems" && Str.includes("after.csv")(line.detail))
        )
        expect(imported.length).toBe(1)
        expect((yield* storedOfActor().pipe(as(marcus))).length).toBeGreaterThan(0)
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
        | DraftMoved
        | Cause.NoSuchElementError
        | StorageUnavailable,
        Effect.Services<typeof importsEndpoints> | ModelAllowance | CatalogMemoryRef
      > {
        const imports = yield* importsEndpoints
        const view = yield* stage(tableOf({ fileName: "back.csv", lines: fiveLines })).pipe(as(marcus))
        const params = { id: view.id }
        const confirmed = yield* imports
          .commit({
            params,
            payload: ConfirmRequest.make(confirmPress())
          })
          .pipe(as(marcus))
        assertTrue(O.isSome(confirmed.result))
        expect(confirmed.result.value.created).toBe(3)
        const created = A.map(A.filter(confirmed.result.value.rows, RowOutcome.guards.Created), (row) => row.sku)
        expect(created).toEqual(["AAA-0001", "AAA-0002", "AAA-0003"])
        const allBefore = yield* storedOfActor().pipe(as(marcus))
        const storedBefore = A.filter(allBefore, (item) => A.contains(created, item.sku))
        const itemIds = A.map(storedBefore, (item) => item.id)
        expect(A.dedupe(itemIds)).toHaveLength(3)
        const before = yield* failedLines
        yield* breaking({ takeBack: "Unsent" })
        const exit = yield* imports.takeBack({ params, payload: takeBackPress() }).pipe(as(marcus), Effect.exit)
        expect(brokenOf(exit)).toEqual(O.some("the take-back's counts failed"))
        yield* breaking(intact)
        const after = yield* failedLines
        const added = A.drop(after, before.length)
        expect(A.map(added, (line) => [activityActionWord(line.action), line.detail, line.actorName])).toEqual([
          ["Take-back failed, nothing was changed", "back.csv", "Marcus Oyelaran"]
        ])
        expect(A.map(added, (line) => O.isSome(line.reference))).toEqual([true])
        const allAfter = yield* storedOfActor().pipe(as(marcus))
        const storedAfter = A.filter(allAfter, (item) => A.contains(itemIds, item.id))
        const still = yield* imports.get({ query: { row: [] }, params }).pipe(as(marcus))
        expect([storedAfter, still.status]).toEqual([storedBefore, "Imported"])
      })
    )

    it.effect(
      "a refusal leaves no failure line: a second confirm, a viewer's confirm and take-back",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | AlreadyImported
        | DraftBusy
        | DraftMoved
        | ImportNotFound
        | ImportView
        | Cause.NoSuchElementError
        | StorageUnavailable,
        Effect.Services<typeof importsEndpoints> | ModelAllowance | CatalogMemoryRef
      > {
        const imports = yield* importsEndpoints
        const view = yield* stage(tableOf({ fileName: "refused.csv", lines: fiveLines })).pipe(as(marcus))
        const params = { id: view.id }
        const before = yield* failedLines
        const confirm = Effect.suspend(() => imports.commit({ params, payload: ConfirmRequest.make(confirmPress()) }))
        const viewer = yield* Effect.flip(confirm.pipe(as(priya)))
        expect(viewer).toBeInstanceOf(Forbidden)
        yield* confirm.pipe(as(marcus))
        const again = yield* Effect.flip(confirm.pipe(as(marcus)))
        expect(again).toBeInstanceOf(AlreadyImported)
        const back = yield* Effect.flip(imports.takeBack({ params, payload: takeBackPress() }).pipe(as(priya)))
        expect(back).toBeInstanceOf(Forbidden)
        expect((yield* failedLines).length).toBe(before.length)
      })
    )

    it.effect(
      "a line that cannot be written is let go: the caller still gets the press's own failure",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        FileProblem | Forbidden | UploadNotFound | Cause.NoSuchElementError | StorageUnavailable,
        Effect.Services<typeof importsEndpoints> | ModelAllowance | CatalogMemoryRef
      > {
        const imports = yield* importsEndpoints
        const view = yield* stage(tableOf({ fileName: "twice.csv", lines: fiveLines })).pipe(as(marcus))
        const before = yield* failedLines
        yield* breaking({ commit: "Unsent", line: true })
        const logged = MutableRef.make<ReadonlyArray<Logger.Options<unknown>>>([])
        const logger = Logger.make((entry) => MutableRef.update(logged, (entries) => A.append(entries, entry)))
        const exit = yield* Effect.gen(function* () {
          const logging = yield* Layer.build(Logger.layer([logger]))
          return yield* imports
            .commit({
              params: { id: view.id },
              payload: ConfirmRequest.make(confirmPress())
            })
            .pipe(as(marcus), Effect.provideContext(logging), Effect.exit)
        }).pipe(Effect.scoped)
        expect(brokenOf(exit)).toEqual(O.some("the confirm's choices failed"))
        expect((yield* failedLines).length).toBe(before.length)
        const warnings = logged.pipe(
          MutableRef.get,
          A.filter(({ message }) =>
            Str.includes("The audit line of a failed write could not be written")(Formatter.format(message))
          )
        )
        expect(A.map(warnings, ({ logLevel }) => logLevel)).toEqual(["Warn"])
      })
    )
  })
})
