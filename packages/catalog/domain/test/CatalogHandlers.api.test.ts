/**
 * `Catalog.layer(CatalogHandlers)` built as a host builds it: on `Domain.InMemory`, with the twins of the catalog's
 * model ports (`CatalogModelPorts`: the member record, the draft rows and the item rows), and a staging sent through
 * the server's Api in process. And the same model built with a guarded read's `validate` left out of the handlers,
 * which the library refuses when the Layer is built (`UnvalidatedRead`, raised at
 * `node_modules/@alchemy.run/domain/src/Model.ts:1018-1025`). That case is a type error first, since `CatalogHandlers`
 * is annotated with what the model asks of it, so the test reaches the run-time refusal past a `@ts-expect-error`,
 * which also fails the type-check of this file the day leaving the validator out stops being a type error. Said plainly: a test of
 * the Layer as built, not a proof. The one thing not to break: the type of `CatalogHandlers` is the check that a
 * handler of the model reaches nothing outside its ports, and only the type-check holds that, not this test.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"

import * as Domain from "@alchemy.run/domain"
import { DefinitionError, UnvalidatedRead } from "@alchemy.run/domain/DefinitionError"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { suggestionPassTwins } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"

import { DraftRowsLive } from "../src/Draft/DraftRows.projection.ts"
import { ImportActsLive } from "../src/Draft/ImportActs.stream.ts"
import { ImportReviewLive } from "../src/Draft/ImportReview.query.ts"
import { MyStepUnderLive } from "../src/Draft/MyStepUnder.query.ts"
import { MyStepsLive } from "../src/Draft/MySteps.query.ts"
import { CreateItemsLive } from "../src/Item/CreateItems.saga.ts"
import { ItemRowsLive } from "../src/Item/ItemRows.projection.ts"
import { WriteOnConfirmLive } from "../src/Item/WriteOnConfirm.policy.ts"
import { columnsByHeading } from "./columnTexts.ts"
import { EveryoneStillIn, sessionAs } from "./session.ts"

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")
const ana: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "ana",
  name: "Ana",
  role: "editor",
  agent: O.none()
})

/** The catalog's model ports, each by its memory twin: what a host gives in place of D1 and the member table. */
const ports = Layer.mergeAll(
  EveryoneStillIn,
  Layer.provideMerge(HeldItemsMemory, itemRowsMemory),
  draftRowsMemory,
  suggestionPassTwins,
  Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)
)

/** The model as a host builds it from a Layer of handlers: on the memory platform, over the ports' twins. */
const hostedWith = (handlers: typeof CatalogHandlers) =>
  handlers.pipe(Catalog.layer, Layer.provide(Domain.InMemory), Layer.provide(ports))

/** Every handler of `CatalogHandlers` but `ImportStatusLive`, the `validate` of the guarded view `ImportStatus`. */
const withoutImportStatus = Layer.mergeAll(
  ImportActsLive,
  ItemRowsLive,
  DraftRowsLive,
  ImportReviewLive,
  MyStepsLive,
  MyStepUnderLive,
  CreateItemsLive,
  WriteOnConfirmLive
)

/** What a Layer's build died with, as plain data: a definition error's reason and what it names, or the defect itself. */
const diedWith = (defect: unknown): unknown =>
  defect instanceof DefinitionError && defect.reason instanceof UnvalidatedRead
    ? { died: defect._tag, reason: defect.reason._tag, entity: defect.reason.entity }
    : defect

/** What a build that did not die reads as. */
const nothingDied: unknown = { died: "nothing" }

describe("Catalog.layer(CatalogHandlers), built on the memory platform over the ports' twins", () => {
  it.effect(
    "a staging sent through the server's Api in process is answered, its event recorded",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const model = yield* Layer.build(CatalogHandlers.pipe(hostedWith))
      const built = yield* Layer.build(
        CatalogServerApi.layerClientInProcess.pipe(
          Layer.provide(Layer.merge(sessionAs(ana), Layer.succeedContext(model)))
        )
      )
      const server = Context.get(built, CatalogServerApi.Client)
      yield* server.BeginUpload({ uploadId: importId, rows: 3, pieces: 1 }).pipe(Effect.orDie)
      const receipt = yield* server
        .StageImport({ importId, fileName: "items.csv", rows: 3, columns: columnsByHeading }, { consistency: "strong" })
        .pipe(Effect.catchTag("NotUploading", Effect.die))
      // The import's stream first, then the upload it was staged from, finished in the same write.
      expect(receipt.commits).toEqual([
        { stream: receipt.stream, version: 1 },
        { stream: `Upload/${importId}`, version: 2 }
      ])
      const life = yield* Context.get(model, Import).get(Import.ref(importId))
      expect(life).toEqual(
        ImportState.Open.make({
          organizationId: "org_prairie",
          rows: 3,
          columns: columnsByHeading,
          changes: 0,
          matching: 0
        })
      )
    })
  )

  it.effect(
    "with the guarded view's validate left out, building the model dies UnvalidatedRead naming the view",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      // @ts-expect-error A type error first: the model's Layer must be given `ImportStatus`'s validator.
      const unvalidated = withoutImportStatus.pipe(hostedWith)
      const died = yield* Layer.build(unvalidated).pipe(
        Effect.as(nothingDied),
        Effect.catchDefect((defect) => Effect.succeed(diedWith(defect)))
      )
      expect(died).toEqual({ died: "DefinitionError", reason: "UnvalidatedRead", entity: "ImportStatus" })
    })
  )
})
