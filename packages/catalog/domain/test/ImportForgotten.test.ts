/**
 * An import the catalog's model no longer holds, though it was staged through it (a server that keeps its models in
 * memory started again), and one stored from before the model: each is gone from the app, over the in-memory twins. The
 * one thing not to break: either reason is enough by itself, for every endpoint that takes the import's id and for both
 * lists, and an import the model holds stays in them. One removed while its file is read is gone too, and its file is
 * never answered as an empty one.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import { openImportsShown } from "@inventory/catalog-contract/Import/Import.read"
import { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { DownloadRequest, RemoveRequest } from "@inventory/catalog-contract/Import/Press.payload"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { CatalogMemoryRef } from "@inventory/catalog-domain/Catalog.memory"
import type { ImportCommandsShape } from "@inventory/catalog-domain/Import/ImportCommands.port"
import { ImportCommands } from "@inventory/catalog-domain/Import/ImportCommands.port"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import type { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import type { OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { catalogOverTwin } from "./modelOverTwin.ts"
import { as, confirmPress, fiveLines, marcus, stage, tableOf, takeBackPress } from "./support.ts"

type Endpoints = Effect.Success<typeof importsEndpoints>
type Needs = Effect.Services<typeof importsEndpoints>
type Failures =
  | Effect.Error<ReturnType<typeof stage>>
  | Effect.Error<ReturnType<Endpoints["commit"]>>
  | Effect.Error<ReturnType<Endpoints["open"]>>

const App = Layer.mergeAll(catalogOverTwin, SecureRandom.layerWebCrypto)

const gone = Result.fail(
  ImportNotFound.make({ detail: ReviewFailure.cases.MissingImport.make({}), organizationId: marcus.organizationId })
)

/** One import left open and one confirmed, by the endpoints of a server whose model holds both. */
const openAndConfirmed = Effect.fnUntraced(function* (): Effect.fn.Return<
  { readonly open: ImportId; readonly confirmed: ImportId },
  Failures,
  Needs
> {
  const imports = yield* importsEndpoints
  const confirmed = yield* stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(as(marcus))
  const payload = ConfirmRequest.make(confirmPress())
  yield* imports.commit({ params: { id: confirmed.id }, payload }).pipe(as(marcus))
  const open = yield* stage(tableOf({ fileName: "again.csv", lines: fiveLines })).pipe(as(marcus))
  return { open: open.id, confirmed: confirmed.id }
})

/** The ids in the two lists. */
const listed = Effect.fnUntraced(function* (
  imports: Endpoints
): Effect.fn.Return<{ readonly open: ReadonlyArray<string>; readonly past: ReadonlyArray<string> }, Failures, Needs> {
  const open = yield* imports.open().pipe(as(marcus))
  const past = yield* imports.confirmed().pipe(as(marcus))
  return { open: A.map(open.imports, ({ id }) => id), past: A.map(past, ({ id }) => id) }
})

/** The two reads of a file the store has. */
type FileReads = Pick<ImportStoreShape, "table" | "tableJson">

/** What the endpoints that read a file answer for a confirmed import, each asked while the store holds it. */
const fileReadsWith = Effect.fnUntraced(function* (input: {
  readonly reads: FileReads
  readonly holding: Effect.Effect<void>
  readonly id: ImportId
  readonly change: number
}): Effect.fn.Return<ReadonlyArray<unknown>, never, Needs | ImportStore> {
  const held = yield* ImportStore
  const store = ImportStore.of(Struct.assign(held, input.reads))
  const imports = yield* importsEndpoints.pipe(Effect.provideService(ImportStore, store))
  const params = { id: input.id }
  const payload = DownloadRequest.make({ commandId: SecureRandom.uuidV4Unsafe(), change: input.change })
  return yield* Effect.all(
    [
      Effect.andThen(input.holding, imports.table({ params })).pipe(as(marcus), Effect.result),
      Effect.andThen(input.holding, imports.tableJson({ params })).pipe(as(marcus), Effect.result),
      Effect.andThen(input.holding, imports.download({ params, payload })).pipe(as(marcus), Effect.result)
    ],
    { concurrency: 1 }
  )
})

/** What each endpoint that takes an import's id answers for `id`, by the endpoint's name. */
const answersFor = ({ imports, id }: { readonly imports: Endpoints; readonly id: ImportId }) => {
  const params = { id }
  const commandId = SecureRandom.uuidV4Unsafe()
  return Effect.all(
    {
      get: imports.get({ params, query: { row: [] } }),
      table: imports.table({ params }),
      tableJson: imports.tableJson({ params }),
      download: imports.download({ params, payload: DownloadRequest.make({ commandId, change: 0 }) }),
      commit: imports.commit({ params, payload: ConfirmRequest.make(confirmPress()) }),
      takeBack: imports.takeBack({ params, payload: takeBackPress() }),
      reopen: imports.reopen({ params }),
      remove: imports.remove({ params, payload: RemoveRequest.make({ commandId, seen: 0 }) })
    },
    { concurrency: 1, mode: "result" }
  ).pipe(as(marcus))
}

layer(App, { buildPerTest: true })("an import the app holds no longer", (it) => {
  it.effect(
    "is gone from every endpoint and both lists once the model forgot it, though it was staged through the model",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failures, Needs> {
      const { open, confirmed } = yield* openAndConfirmed()
      const holding = yield* importsEndpoints
      const before = yield* listed(holding)
      expect(before).toEqual({ open: [open], past: [confirmed] })

      const commands = yield* ImportCommands
      const known: ImportCommandsShape["known"] = () => Effect.succeed(false)
      const forgetful = ImportCommands.of(Struct.assign(commands, { known }))
      const imports = yield* importsEndpoints.pipe(Effect.provideService(ImportCommands, forgetful))
      const forOpen = yield* answersFor({ imports, id: open })
      expect(forOpen).toEqual(R.map(forOpen, () => gone))
      const forConfirmed = yield* answersFor({ imports, id: confirmed })
      expect(forConfirmed).toEqual(R.map(forConfirmed, () => gone))
      const after = yield* listed(imports)
      expect(after).toEqual({ open: [], past: [] })
    })
  )

  it.effect(
    "is not counted among the older open files either, where more are open than the list shows",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failures, Needs> {
      const files = A.makeBy(openImportsShown + 3, (n) => `open-${n}.csv`)
      yield* Effect.forEach(files, (fileName) => stage(tableOf({ fileName, lines: fiveLines })), {
        concurrency: 1,
        discard: true
      }).pipe(as(marcus))
      const holding = yield* importsEndpoints
      const before = yield* holding.open().pipe(as(marcus))
      expect([before.imports.length, before.older]).toEqual([openImportsShown, 3])

      const commands = yield* ImportCommands
      const known: ImportCommandsShape["known"] = () => Effect.succeed(false)
      const forgetful = ImportCommands.of(Struct.assign(commands, { known }))
      const imports = yield* importsEndpoints.pipe(Effect.provideService(ImportCommands, forgetful))
      const after = yield* imports.open().pipe(as(marcus))
      expect(after).toEqual({ imports: [], older: 0 })
    })
  )

  it.effect(
    "is gone when it was not staged through the model, where the model cannot say what it holds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failures, CatalogMemoryRef | Needs> {
      const { open, confirmed } = yield* openAndConfirmed()
      const memory = yield* CatalogMemoryRef
      yield* Ref.update(memory, (state) =>
        Struct.assign(state, {
          drafts: A.map(state.drafts, (entry) =>
            Struct.assign(entry, { draft: Struct.assign(entry.draft, { modelStaged: false }) })
          )
        })
      )
      const imports = yield* importsEndpoints
      const forOpen = yield* answersFor({ imports, id: open })
      expect(forOpen).toEqual(R.map(forOpen, () => gone))
      const forConfirmed = yield* answersFor({ imports, id: confirmed })
      expect(forConfirmed).toEqual(R.map(forConfirmed, () => gone))
    })
  )

  // Breaks when `table`, `tableJson` or `download` reads the file without `unlessRemoved`, or when the twin answers no rows for it.
  it.effect(
    "is gone when it was removed after it was found and before its file was read, and a failed read stays one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failures, CatalogMemoryRef | ImportStore | Needs> {
      const { confirmed: id } = yield* openAndConfirmed()
      const memory = yield* CatalogMemoryRef
      const store = yield* ImportStore
      const found = yield* store.find(id, marcus.organizationId)
      const { change } = yield* Effect.fromOption(found).pipe(Effect.orDie)
      const unread = StorageUnavailable.make({ during: "Read" })
      const fails = dual<
        (organizationId: OrganizationId) => (draft: Draft) => Effect.Effect<never, StorageUnavailable>,
        (draft: Draft, organizationId: OrganizationId) => Effect.Effect<never, StorageUnavailable>
      >(2, () => Effect.fail(unread))
      const failing: FileReads = { table: fails, tableJson: fails }
      const held = yield* Ref.get(memory)
      const asked = { id, change, holding: Ref.set(memory, held) }
      const kept = yield* fileReadsWith({ ...asked, reads: failing })
      expect(kept).toEqual([Result.fail(unread), Result.fail(unread), Result.fail(unread)])

      const removed = Ref.update(memory, (state) =>
        Struct.assign(state, { drafts: A.filter(state.drafts, ({ draft }) => draft.id !== id) })
      )
      const racing: FileReads = {
        table: dual(2, (draft: Draft, organizationId: OrganizationId) =>
          Effect.andThen(removed, store.table(draft, organizationId))
        ),
        tableJson: dual(2, (draft: Draft, organizationId: OrganizationId) =>
          Effect.andThen(removed, store.tableJson(draft, organizationId))
        )
      }
      const raced = yield* fileReadsWith({ ...asked, reads: racing })
      expect(raced).toEqual([gone, gone, gone])
    })
  )
})
