/**
 * The finishing of cut-off confirms as the model Worker's cron runs it: a run that cannot read which confirms were cut
 * off ends without failing, and the next run looks again. One whose plan cannot be read stops none of the others. That a
 * run writes each confirm once is held on the real D1 by the app's own tests. Said plainly: a test of the cron's
 * program, not of the trigger firing.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { CatalogMemoryRef, ImportStoreMemory, SuggestionStoreMemory } from "@inventory/catalog-domain/Catalog.memory"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import type { ConfirmPlanStoreShape } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import type { FinishingNeeds } from "@inventory/catalog-domain/Confirm/CutOffConfirms.handler"
import { finishCutOffConfirms } from "@inventory/catalog-domain/Confirm/CutOffConfirms.handler"
import type { CutOffConfirmsShape } from "@inventory/catalog-domain/Confirm/CutOffConfirms.port"
import { CutOffConfirms } from "@inventory/catalog-domain/Confirm/CutOffConfirms.port"
import { CutOffConfirm } from "@inventory/catalog-domain/Confirm/values/CutOffConfirm.value"
import { Invariant } from "@inventory/kernel/Invariant"
import type { OrganizationRecordsShape } from "@inventory/kernel/OrganizationRecords"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import type { HostedModels } from "@inventory/model-app/Models"

import { finishConfirmsOnCron } from "../src/CutOffConfirms.host.ts"
import { Hosted } from "./support/catalog.ts"

const Stores = Layer.mergeAll(ImportStoreMemory, SuggestionStoreMemory, ConfirmPlanStoreMemory).pipe(
  Layer.provide(CatalogMemoryRef.layer),
  Layer.provideMerge(SecureRandom.layerWebCrypto)
)

const damaged = ConfirmId.make("00000000-0000-4000-8000-000000000001")
const sound = ConfirmId.make("00000000-0000-4000-8000-000000000002")

/** A confirm pressed by Marcus and cut off, as the schedule finds it. */
const cutOffAs = (confirm: ConfirmId) =>
  S.decodeEffect(CutOffConfirm)({
    organizationId: "org_prairie",
    importId: confirm,
    confirm,
    confirmedById: "mem_marcus",
    confirmedByName: "Marcus Oyelaran",
    confirmedOperator: null,
    confirmedAt: "2026-01-01T00:00:00.000Z",
    fileName: "items.csv",
    revision: 1
  })

layer(Layer.merge(Hosted, Stores))("the cut-off confirms on the model Worker's cron", (it) => {
  it.effect(
    "ends without failing when they cannot be read, and the next run reads them again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HostedModels | FinishingNeeds> {
      const asked = yield* Ref.make(0)
      const waiting: CutOffConfirmsShape["waiting"] = () => Effect.succeed([])
      const ofImport: CutOffConfirmsShape["ofImport"] = () => Effect.succeedNone
      const before: CutOffConfirmsShape["before"] = () =>
        Effect.andThen(Ref.update(asked, Num.increment), StorageUnavailable.make({ during: "Read" }))
      const unread = CutOffConfirms.of({ waiting, ofImport, before })
      // A failure would fail this test.
      yield* finishConfirmsOnCron().pipe(Effect.provideService(CutOffConfirms, unread))
      yield* finishConfirmsOnCron().pipe(Effect.provideService(CutOffConfirms, unread))
      const runs = yield* Ref.get(asked)
      expect(runs).toBe(2)
    })
  )

  it.effect(
    "goes on to the next one when a plan cannot be read, and leaves no write of the organization's unended",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | StorageUnavailable, FinishingNeeds> {
      const found = [yield* cutOffAs(damaged), yield* cutOffAs(sound)]
      const waiting: CutOffConfirmsShape["waiting"] = () => Effect.succeed([])
      const ofImport: CutOffConfirmsShape["ofImport"] = () => Effect.succeedNone
      const before: CutOffConfirmsShape["before"] = () => Effect.succeed(found)
      const asked = yield* Ref.make<ReadonlyArray<ConfirmId>>([])
      const get: ConfirmPlanStoreShape["get"] = ({ commandId }) =>
        Effect.andThen(
          Ref.update(asked, A.append(commandId)),
          commandId === damaged
            ? Effect.die(Invariant.make({ message: "The test's plan cannot be read" }))
            : Effect.succeedNone
        )
      const plans = yield* ConfirmPlanStore
      // The organization's records keep the ticket of a write that dies, and a ticket kept blocks closing it.
      const ended = yield* Ref.make<ReadonlyArray<boolean>>([])
      const write: OrganizationRecordsShape["write"] = ({ run }) =>
        run.pipe(
          Effect.onExit((exit) => Ref.update(ended, A.append(Exit.isSuccess(exit)))),
          Effect.asSome
        )
      const finished = yield* finishCutOffConfirms({ write }).pipe(
        Effect.provideService(CutOffConfirms, CutOffConfirms.of({ waiting, ofImport, before })),
        Effect.provideService(ConfirmPlanStore, ConfirmPlanStore.of(Struct.assign(plans, { get })))
      )
      const read = yield* Ref.get(asked)
      expect(read).toEqual([damaged, sound])
      const writes = yield* Ref.get(ended)
      expect(writes).toEqual([true, true])
      // Neither had a plan to be finished from.
      expect(finished).toBe(0)
    })
  )
})
