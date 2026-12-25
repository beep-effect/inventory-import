/**
 * The finishing of cut-off confirms as the model Worker's cron runs it: a run that cannot read which confirms were cut
 * off ends without failing, and the next run looks again. That a run writes each confirm once is held on the real D1
 * by the app's own tests. Said plainly: a test of the cron's program, not of the trigger firing.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as Ref from "effect/Ref"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { CatalogMemoryRef, ImportStoreMemory, SuggestionStoreMemory } from "@inventory/catalog-domain/Catalog.memory"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import type { FinishingNeeds } from "@inventory/catalog-domain/Confirm/CutOffConfirms.handler"
import type { CutOffConfirmsShape } from "@inventory/catalog-domain/Confirm/CutOffConfirms.port"
import { CutOffConfirms } from "@inventory/catalog-domain/Confirm/CutOffConfirms.port"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import type { HostedModels } from "@inventory/model-app/Models"

import { finishConfirmsOnCron } from "../src/CutOffConfirms.host.ts"
import { Hosted } from "./support/catalog.ts"

const Stores = Layer.mergeAll(ImportStoreMemory, SuggestionStoreMemory, ConfirmPlanStoreMemory).pipe(
  Layer.provide(CatalogMemoryRef.layer),
  Layer.provideMerge(SecureRandom.layerWebCrypto)
)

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
})
