/**
 * The file of the rows not imported, made by the endpoint over the in-memory twins: it holds the rows the Result step
 * lists, it is refused while the import's items are still being written, it never holds an earlier confirm's rows, and it
 * is recorded only when it is given.
 *
 * @packageDocumentation
 */

import { describe, expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import * as English from "@beep/locale/English"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { DraftBusy, DraftMoved } from "@inventory/catalog-contract/Import/Import.rejection"
import { DownloadRequest } from "@inventory/catalog-contract/Import/Press.payload"
import { stampFor } from "@inventory/catalog-contract/Import/values/CatalogStamp.value"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { OutcomeReason, RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { CatalogMemoryRef, catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
import type { ImportResultStoreShape } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { ImportResultStore } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import type { StoredResult } from "@inventory/catalog-domain/Draft/values/StoredResult.value"
import {
  FixedCounts,
  NotConfirmedResult,
  WritingResult,
  WrittenResult
} from "@inventory/catalog-domain/Draft/values/StoredResult.value"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { ActivityId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { as, confirmPress, fiveLines, marcus, stage, tableOf } from "./support.ts"

type Endpoints = Effect.Success<typeof importsEndpoints>

const App = Layer.mergeAll(catalogMemory, SecureRandom.layerWebCrypto)

/** Who and when the model holds of the confirm in force at `view`, under that confirm's id. */
const stampOf = Effect.fnUntraced(function* ({
  history
}: ImportView): Effect.fn.Return<
  Pick<WritingResult, "confirm" | "importedBy" | "importedAt">,
  Cause.NoSuchElementError
> {
  const { batchId } = yield* Effect.fromOption(A.findLast(history, ImportEvent.guards.Confirmed))
  return { confirm: batchId, importedBy: marcus.name, importedAt: DateTime.makeUnsafe("2026-12-25T09:00:00.000Z") }
})

/** A row the model lists as not imported, with a reason today's tables do not hold. */
const listed = RowOutcome.cases.NotImported.make({
  rowNumber: 3,
  part: O.none(),
  sku: "AAA-0002",
  name: "Steel Bolt",
  reason: OutcomeReason.cases.AsWritten.make({ text: "The reason the Result step lists." }),
  decidedBy: DecidedBy.cases.Nobody.make({})
})

/** The endpoints of a server whose model answers `latest` for the import, and gives no page of rows. */
const endpointsWhere = (held: StoredResult) => {
  const latest: ImportResultStoreShape["latest"] = () => Effect.succeed(held)
  const outcomes: ImportResultStoreShape["outcomes"] = () => Effect.succeed({ entries: [], cursor: null })
  const fixed: ImportResultStoreShape["fixed"] = () => Effect.succeedNone
  const history: ImportResultStoreShape["history"] = () => Effect.succeed([])
  return importsEndpoints.pipe(
    Effect.provideService(ImportResultStore, ImportResultStore.of({ latest, fixed, outcomes, history }))
  )
}

/** The five lines, confirmed: two of them cannot be imported. */
const confirmed = Effect.fnUntraced(function* (): Effect.fn.Return<
  ImportView,
  Effect.Error<ReturnType<typeof stage>> | Effect.Error<ReturnType<Endpoints["commit"]>>,
  Effect.Services<typeof importsEndpoints>
> {
  const imports = yield* importsEndpoints
  const staged = yield* stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(as(marcus))
  return yield* imports
    .commit({ params: { id: staged.id }, payload: ConfirmRequest.make(confirmPress()) })
    .pipe(as(marcus))
})

/** A new press of the download at the place `view` shows. */
const pressAt = ({ change, revision }: ImportView) =>
  DownloadRequest.make({ commandId: SecureRandom.uuidV4Unsafe(), change, revision })

/** The downloads and the audit lines recorded under the press. */
const recordedFor = Effect.fnUntraced(function* (
  commandId: string
): Effect.fn.Return<readonly [number, number], never, CatalogMemoryRef> {
  const memory = yield* CatalogMemoryRef
  const { activity, downloads } = yield* Ref.get(memory)
  return [
    A.countBy(downloads, (line) => line.id === commandId),
    A.countBy(activity, (line) => line.id === commandId)
  ] as const
})

type Failures =
  | Effect.Error<ReturnType<typeof confirmed>>
  | Effect.Error<ReturnType<Endpoints["reopen"]>>
  | S.SchemaError
  | Effect.Error<ReturnType<Endpoints["download"]>>
  | Effect.Success<ReturnType<Endpoints["download"]>>
type Needs = Effect.Services<typeof importsEndpoints> | CatalogMemoryRef

describe("the file of the rows not imported", () => {
  layer(App, { buildPerTest: true })("made by the download", (it) => {
    it.effect(
      "is refused while the import's items are still being written, and nothing is recorded",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failures, Needs> {
        const view = yield* confirmed()
        const stamp = yield* stampOf(view)
        const imports = yield* endpointsWhere(WritingResult.make(stamp))
        const payload = pressAt(view)
        const refused = yield* imports.download({ params: { id: view.id }, payload }).pipe(as(marcus), Effect.flip)
        expect(refused).toEqual(
          DraftBusy.make({ detail: ReviewFailure.cases.StillWritingDownload.make({ fileName: "five.csv" }) })
        )
        const recorded = yield* recordedFor(payload.commandId)
        expect(recorded).toEqual([0, 0])
      })
    )

    it.effect(
      "holds the rows the Result step lists where today's table says otherwise",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failures, Needs> {
        const view = yield* confirmed()
        const stamp = yield* stampOf(view)
        const created = RowOutcome.cases.Created.make({
          rowNumber: 2,
          part: O.none(),
          sku: "AAA-0001",
          name: "Oak Crate"
        })
        const imports = yield* endpointsWhere(
          WrittenResult.make({
            ...stamp,
            outcomes: [created, listed],
            fixed: FixedCounts.make({ rows: 0, cells: 0 })
          })
        )
        const payload = pressAt(view)
        const csv = yield* imports.download({ params: { id: view.id }, payload }).pipe(as(marcus))
        expect(csv).toBe(
          "\uFEFFsku,name,description,category,uom,unit_cost,quantity_on_hand,Row,Why it was not imported\r\n" +
            "AAA-0002,Steel Bolt,,components,BX,3,200,3,The reason the Result step lists.\r\n"
        )
        const recorded = yield* recordedFor(payload.commandId)
        expect(recorded).toEqual([1, 1])
      })
    )

    it.effect(
      "is made as before for an import the model has no confirm of",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failures, Needs> {
        const view = yield* confirmed()
        const params = { id: view.id }
        const today = yield* importsEndpoints
        const known = yield* today.download({ params, payload: pressAt(view) }).pipe(as(marcus))
        expect(known).toContain("AAA-0004")
        expect(known).toContain("AAA-0005")
        const imports = yield* endpointsWhere(NotConfirmedResult.make({}))
        const csv = yield* imports.download({ params, payload: pressAt(view) }).pipe(as(marcus))
        expect(csv).toBe(known)
      })
    )

    it.effect(
      "holds the rows of the confirm in force where the model still holds an earlier one",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failures, Needs> {
        const first = yield* confirmed()
        const stamp = yield* stampOf(first)
        const params = { id: first.id }
        const today = yield* importsEndpoints
        yield* today.reopen({ params }).pipe(as(marcus))
        const again = yield* today.commit({ params, payload: ConfirmRequest.make(confirmPress()) }).pipe(as(marcus))
        const known = yield* today.download({ params, payload: pressAt(again) }).pipe(as(marcus))
        expect(known).toContain("AAA-0004")
        expect(known).toContain("AAA-0005")
        const digest = yield* Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(known)))
        const csvHash = yield* S.encodeEffect(S.Uint8ArrayFromHex)(new Uint8Array(digest))
        const earlier = [
          WrittenResult.make({ ...stamp, outcomes: [listed], fixed: FixedCounts.make({ rows: 0, cells: 0 }) }),
          WritingResult.make(stamp)
        ]
        yield* Effect.forEach(
          earlier,
          Effect.fnUntraced(function* (held: StoredResult): Effect.fn.Return<void, Failures, Needs> {
            const imports = yield* endpointsWhere(held)
            const payload = pressAt(again)
            const csv = yield* imports.download({ params, payload }).pipe(as(marcus))
            expect(csv).toBe(known)
            const memory = yield* CatalogMemoryRef
            const { downloads } = yield* Ref.get(memory)
            const recorded = A.filter(downloads, (line) => line.id === payload.commandId)
            expect(recorded).toMatchObject([{ fact: { change: O.some(again.change), rows: 2, csvHash } }])
          }),
          { concurrency: 1 }
        )
      })
    )

    it.effect(
      "is refused at a change the import is not at, though the revision is the same",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failures, Needs> {
        const view = yield* confirmed()
        const imports = yield* importsEndpoints
        const payload = DownloadRequest.make(Struct.assign(pressAt(view), { change: view.change + 1 }))
        const refused = yield* imports.download({ params: { id: view.id }, payload }).pipe(as(marcus), Effect.flip)
        expect(refused).toEqual(
          DraftMoved.make({
            change: view.change,
            revision: view.revision,
            detail: ReviewFailure.cases.MovedDownload.make({})
          })
        )
      })
    )

    it.effect(
      "is recorded where the import stands at every number the fact names, and at least one is named",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failures, Needs | ImportStore> {
        const view = yield* confirmed()
        const store = yield* ImportStore
        const hashes = stampFor(English.words.tag)
        const recordedAt = Effect.fnUntraced(function* (named: {
          readonly change: O.Option<number>
          readonly revision: O.Option<number>
        }): Effect.fn.Return<boolean, StorageUnavailable> {
          const createdAt = yield* DateTime.now
          const audit = Activity.make({
            id: ActivityId.make(SecureRandom.uuidV4Unsafe()),
            organizationId: marcus.organizationId,
            actorId: marcus.id,
            actorName: marcus.name,
            action: "Downloaded",
            detail: "",
            agent: O.none(),
            createdAt
          })
          const fact = ActivityFact.cases.Downloaded.make(
            Struct.assign(Struct.assign(hashes, named), {
              importId: view.id,
              fileName: view.fileName,
              rows: 2,
              csvHash: hashes.catalogHash
            })
          )
          return yield* store.recordDownload({ audit, fact })
        })
        const revision = O.some(view.revision)
        const both = yield* recordedAt({ change: O.some(view.change), revision })
        const behind = yield* recordedAt({ change: O.some(view.change + 1), revision })
        const revisionOnly = yield* recordedAt({ change: O.none(), revision })
        const neither = yield* recordedAt({ change: O.none(), revision: O.none() })
        expect([both, behind, revisionOnly, neither]).toEqual([true, false, true, false])
      })
    )
  })
})
