/**
 * The finishing of cut-off confirms as the model Worker's cron runs it: a run that cannot read which confirms were cut
 * off ends without failing, and the next run looks again. One whose plan cannot be read stops none of the others, however
 * many of them there are, and is said as an error once it has waited an hour. That a run writes each confirm once is held
 * on the real D1 by the app's own tests. Said plainly: a test of the cron's program, not of the trigger firing.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as Ref from "effect/Ref"
import * as References from "effect/References"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as TestClock from "effect/testing/TestClock"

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
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { Confirmed } from "@inventory/catalog-domain/Import/values/Confirmed.value"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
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

/** The cut-off confirms as the schedule reads them, `found` being all of them, the longest waiting first. */
const cutOffsOf = (found: ReadonlyArray<CutOffConfirm>) => {
  const waiting: CutOffConfirmsShape["waiting"] = () => Effect.succeed([])
  const ofImport: CutOffConfirmsShape["ofImport"] = () => Effect.succeedNone
  const countBefore: CutOffConfirmsShape["countBefore"] = () => Effect.succeed(found.length)
  const before: CutOffConfirmsShape["before"] = ({ skip, take }) => Effect.succeed(A.take(A.drop(found, skip), take))
  return CutOffConfirms.of({ waiting, ofImport, countBefore, before })
}

/** Sets the test's clock to a time of the day the confirms of `cutOffAs` were pressed, at its start. */
const at = (time: string) =>
  S.decodeEffect(S.DateTimeUtcFromString)(`2026-01-01T${time}.000Z`).pipe(
    Effect.map(DateTime.toEpochMillis),
    Effect.flatMap(TestClock.setTime)
  )

layer(Layer.merge(Hosted, Stores))("the cut-off confirms on the model Worker's cron", (it) => {
  it.effect(
    "ends without failing when they cannot be read, and the next run reads them again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HostedModels | FinishingNeeds> {
      const asked = yield* Ref.make(0)
      const waiting: CutOffConfirmsShape["waiting"] = () => Effect.succeed([])
      const ofImport: CutOffConfirmsShape["ofImport"] = () => Effect.succeedNone
      const countBefore: CutOffConfirmsShape["countBefore"] = () =>
        Effect.andThen(Ref.update(asked, Num.increment), StorageUnavailable.make({ during: "Read" }))
      const before: CutOffConfirmsShape["before"] = () => Effect.succeed([])
      const unread = CutOffConfirms.of({ waiting, ofImport, countBefore, before })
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
        Effect.provideService(CutOffConfirms, cutOffsOf(found)),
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

  it.effect(
    "tries one behind a hundred that always fail, a minute later, and finishes it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | StorageUnavailable, FinishingNeeds> {
      const failing = yield* Effect.forEach(
        A.makeBy(100, (one) => ConfirmId.make(`00000000-0000-4000-9000-${Str.padStart(12, "0")(`${one}`)}`)),
        cutOffAs,
        { concurrency: 1 }
      )
      const last = yield* cutOffAs(sound)
      const staged = StagedConfirmPlan.make({
        commandId: sound,
        seen: 0,
        shown: "shown",
        planAt: 0,
        digest: "shown",
        plan: ConfirmPlan.make({ draft: last.importId, rows: [] }),
        replacements: []
      })
      const get: ConfirmPlanStoreShape["get"] = ({ commandId }) =>
        commandId === sound ? Effect.succeedSome(staged) : StorageUnavailable.make({ during: "Read" })
      const plans = yield* ConfirmPlanStore
      const written = yield* Ref.make<ReadonlyArray<ConfirmId>>([])
      const commit: ImportStoreShape["commit"] = ({ confirm }) =>
        Effect.as(Ref.update(written, A.append(confirm)), Confirmed.cases.Confirmed.make({}))
      const imports = yield* ImportStore
      const run = finishCutOffConfirms().pipe(
        Effect.provideService(CutOffConfirms, cutOffsOf(A.append(failing, last))),
        Effect.provideService(ConfirmPlanStore, ConfirmPlanStore.of(Struct.assign(plans, { get }))),
        Effect.provideService(ImportStore, ImportStore.of(Struct.assign(imports, { commit })))
      )
      yield* at("00:02:00")
      const first = yield* run
      yield* at("00:03:00")
      const second = yield* run
      expect([first, second]).toEqual([0, 1])
      const confirms = yield* Ref.get(written)
      expect(confirms).toEqual([sound])
    })
  )

  it.effect(
    "says one still not finished after an hour as an error, naming the import and the press, and not before",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | StorageUnavailable,
      FinishingNeeds | Scope.Scope
    > {
      const stuck = yield* cutOffAs(damaged)
      const errors = MutableRef.make<ReadonlyArray<Readonly<Record<string, unknown>>>>([])
      const logger = Logger.make(({ fiber, logLevel }) => {
        if (logLevel !== "Error") return
        MutableRef.update(errors, (said) => A.append(said, fiber.getRef(References.CurrentLogAnnotations)))
      })
      const logging = yield* Layer.build(Logger.layer([logger]))
      const get: ConfirmPlanStoreShape["get"] = () => Effect.fail(StorageUnavailable.make({ during: "Read" }))
      const plans = yield* ConfirmPlanStore
      const run = finishCutOffConfirms().pipe(
        Effect.provideService(CutOffConfirms, cutOffsOf([stuck])),
        Effect.provideService(ConfirmPlanStore, ConfirmPlanStore.of(Struct.assign(plans, { get }))),
        Effect.provideContext(logging)
      )
      yield* at("00:59:00")
      yield* run
      expect(MutableRef.get(errors)).toEqual([])
      yield* at("01:01:00")
      yield* run
      expect(MutableRef.get(errors)).toMatchObject([{ "import.id": stuck.importId, "domain.correlation_id": damaged }])
    })
  )
})
