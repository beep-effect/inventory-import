import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"
import * as TestConsole from "effect/testing/TestConsole"

import type { WorkflowTaskOptions } from "@alchemy.run/cloudflare/Workflows"
import { WorkflowStep } from "@alchemy.run/cloudflare/Workflows"
import * as Domain from "@alchemy.run/domain"
import type { MockInstance } from "vitest"
import { vi } from "vitest"

import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import type { ConfirmPlanStoreShape } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import {
  ConfirmPlanExpiryPage,
  ExpiringConfirmPlan
} from "@inventory/catalog-domain/Confirm/values/ExpiringConfirmPlan.value"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import { Invariant } from "@inventory/kernel/Invariant"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { KnowledgeModelStoresMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import { HostedModels, modelsOn, processReceiptKey } from "@inventory/model-app/Models"

import type { ConfirmPlanSweepLauncherShape } from "../src/ConfirmPlanSweep.host.ts"
import {
  ConfirmPlanSweepLauncher,
  ScheduledSweepFire,
  confirmPlanSweepCron,
  confirmPlanSweepLauncher,
  makeConfirmPlanSweep,
  startScheduledConfirmPlanSweep,
  sweepWith
} from "../src/ConfirmPlanSweep.host.ts"
import { CatalogTwins, PeopleStillIn } from "./support/binding.ts"
import { first, importId, missing, organizationId, second } from "./support/sweepPlans.ts"

const later = ExpiringConfirmPlan.make({
  organizationId,
  importId,
  commandId: ConfirmId.make("00000000-0000-4000-8000-000000000004"),
  stagedAt: DateTime.makeUnsafe(2),
  generation: "later"
})
const epoch = DateTime.makeUnsafe(0)
const day = Duration.days(1)
const cutoff = DateTime.addDuration(epoch, Duration.millis(10))
const afterFirstDay = DateTime.addDuration(cutoff, day)
const withinFirstDay = epoch.pipe(DateTime.addDuration(day), DateTime.subtractDuration(Duration.millis(1)))

const Hosted = modelsOn({
  platform: Domain.InMemory,
  sessions: PeopleStillIn,
  catalogStores: CatalogTwins,
  accessStores: AccessModelStoresMemory,
  knowledgeStores: KnowledgeModelStoresMemory,
  receipts: processReceiptKey
})

/** One store call: what was asked, and of which generation (empty for a page). */
interface Asked {
  // literal-case: names of ConfirmPlanStore methods recorded by the fake
  readonly operation: "expired" | "removeExpired"
  readonly generation: string
}

/** A store call the fixture may make fail, with how many times that call was made before. */
interface StoreCall extends Asked {
  readonly attempt: number
}

/** How many times the store was asked `asked`. */
const attemptsAt =
  (asked: Asked) =>
  (calls: ReadonlyArray<StoreCall>): number =>
    A.filter(calls, (call) => call.operation === asked.operation && call.generation === asked.generation).length

/** No store call fails. */
const noFault = (_call: StoreCall): O.Option<StorageUnavailable | Invariant> => O.none()

/** D1 failing in SQL, as the D1 store refuses it. */
const inSql = StorageUnavailable.make({ during: "Write" })

/** The sweep and the observations collected at its boundaries. */
interface SweepFixture {
  readonly cache: Ref.Ref<HashMap.HashMap<string, unknown>>
  readonly calls: Ref.Ref<ReadonlyArray<StoreCall>>
  /** Which store calls fail, and with what: the store's refusal fails the call, anything else is a defect. */
  readonly fault: Ref.Ref<(call: StoreCall) => O.Option<StorageUnavailable | Invariant>>
  readonly tasks: MockInstance<WorkflowStep["Service"]["do"]>
  readonly expired: MockInstance<ConfirmPlanStoreShape["expired"]>
  readonly reads: Ref.Ref<number>
  readonly remaining: Ref.Ref<ReadonlyArray<ExpiringConfirmPlan>>
  readonly run: Effect.Effect<void>
  readonly replay: Effect.Effect<void>
}

const fixtureWith = (build: typeof makeConfirmPlanSweep) =>
  Effect.fnUntraced(function* (
    pages: ReadonlyArray<ReadonlyArray<ExpiringConfirmPlan>>
  ): Effect.fn.Return<SweepFixture, never, HostedModels | ConfirmPlanStore> {
    const cache = yield* Ref.make(HashMap.empty<string, unknown>())
    const unexpected = Effect.fnUntraced(function* (): Effect.fn.Return<never> {
      return yield* Effect.die(Invariant.make({ message: "Unexpected workflow wait" }))
    })
    const step: WorkflowStep["Service"] = {
      do: Effect.fnUntraced(function* <T, E>({
        name,
        effect,
        retries
      }: WorkflowTaskOptions<T, never, never, E>): Effect.fn.Return<T, E> {
        // As the engine does: a typed failure runs the step again, up to its limit; a defect never does.
        const value = yield* O.match(O.fromUndefinedOr(retries), {
          onNone: () => effect,
          onSome: ({ limit }) => effect.pipe(Effect.retry({ times: limit }))
        })
        const copy = structuredClone(value)
        yield* Ref.update(cache, (saved) => HashMap.set(saved, name, copy))
        return copy
      }),
      sleep: unexpected,
      sleepUntil: unexpected,
      waitForEvent: unexpected
    }
    const tasks = vi.spyOn(step, "do")
    const reads = yield* Ref.make(0)
    const calls = yield* Ref.make<ReadonlyArray<StoreCall>>([])
    const fault = yield* Ref.make(noFault)
    /** Records a store call and fails where `fault` says it does. */
    const called = Effect.fnUntraced(function* (asked: Asked): Effect.fn.Return<void, StorageUnavailable> {
      const before = yield* Ref.get(calls)
      const call = { ...asked, attempt: attemptsAt(asked)(before) }
      yield* Ref.set(calls, A.append(before, call))
      const fails = yield* Ref.get(fault)
      return yield* O.match(fails(call), {
        onNone: () => Effect.void,
        onSome: (failure) => (StorageUnavailable.is(failure) ? Effect.fail(failure) : Effect.die(failure))
      })
    })
    const remaining = yield* Ref.make<ReadonlyArray<ExpiringConfirmPlan>>(A.flatten(pages))
    const models = yield* HostedModels
    const imports = Context.get(models.catalog, Import)
    yield* imports
      .import(
        Import.ref(importId),
        [ImportStaged.Event.make({ organizationId, fileName: "items.csv", rows: 1, columns: "by heading", by: "ana" })],
        { commandId: "stage-sweep-fixture" }
      )
      .pipe(Effect.orDie)
    const memory = yield* ConfirmPlanStore
    const store: ConfirmPlanStoreShape = {
      ...memory,
      expired: Effect.fnUntraced(function* (): Effect.fn.Return<
        ReadonlyArray<ExpiringConfirmPlan>,
        StorageUnavailable
      > {
        const index = yield* Ref.getAndUpdate(reads, Num.increment)
        yield* called({ operation: "expired", generation: "" })
        yield* TestClock.adjust(Duration.hours(1))
        return yield* Effect.fromOption(A.get(pages, index)).pipe(Effect.orDie)
      }),
      removeExpired: Effect.fnUntraced(function* (candidate): Effect.fn.Return<void, StorageUnavailable> {
        yield* called({ operation: "removeExpired", generation: candidate.generation })
        yield* Ref.update(
          remaining,
          A.filter((plan) => plan.generation !== candidate.generation)
        )
      })
    }
    const expired = vi.spyOn(store, "expired")
    const sweep = yield* build.pipe(Effect.provideService(ConfirmPlanStore, store))
    const run = sweep().pipe(Effect.provideService(WorkflowStep, step))
    const replay = Effect.gen(function* () {
      const saved = yield* Ref.get(cache)
      tasks.mockImplementation(({ name }) =>
        HashMap.get(saved, name).pipe(
          Effect.fromOption,
          Effect.mapError(() => Invariant.make({ message: `No saved workflow result for ${name}` })),
          Effect.orDie,
          Effect.map((value) => structuredClone(value))
        )
      )
      yield* run
    })
    return { cache, calls, fault, tasks, expired, reads, remaining, run, replay }
  })

const fixture = fixtureWith(makeConfirmPlanSweep)

/** The log lines since line `since` that include `words`. */
const linesSaying = Effect.fnUntraced(function* (said: {
  readonly since: number
  readonly words: string
}): Effect.fn.Return<ReadonlyArray<unknown>> {
  const lines = yield* TestConsole.logLines
  return A.filter(A.drop(lines, said.since), (line) => Str.includes(said.words)(String(line)))
})

/** The lines since `mark` that say the sweep stopped on a recorded result it could not read. */
const stoppedLines = Effect.fnUntraced(function* (mark: number): Effect.fn.Return<ReadonlyArray<unknown>> {
  const lines = yield* TestConsole.logLines
  return A.filter(A.drop(lines, mark), (line) => Str.includes("a step's recorded result no longer reads")(String(line)))
})

const storedPage: ReadonlyArray<ExpiringConfirmPlan.Encoded> = [
  {
    organizationId: first.organizationId,
    commandId: first.commandId,
    importId: first.importId,
    generation: first.generation,
    stagedAt: 0
  },
  {
    organizationId: second.organizationId,
    commandId: second.commandId,
    importId: second.importId,
    generation: second.generation,
    stagedAt: 1
  }
]

layer(Layer.merge(Hosted, ConfirmPlanStoreMemory))("confirm plan sweep", (it) => {
  it.effect(
    "leaves a closed plan alone and sweeps the next organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HostedModels | ConfirmPlanStore> {
      yield* afterFirstDay.pipe(DateTime.toEpochMillis, TestClock.setTime)
      const closed = ExpiringConfirmPlan.make(
        Struct.assign(missing, { organizationId: "org_closed", generation: "closed" })
      )
      const sweep = yield* fixtureWith(
        sweepWith({
          write: ({ organizationId, run }) =>
            organizationId === "org_closed" ? Effect.succeedNone : Effect.asSome(run)
        })
      )([[closed, second], []])
      yield* sweep.run
      const remaining = yield* Ref.get(sweep.remaining)
      expect(remaining).toEqual([closed])
      const calls = yield* Ref.get(sweep.calls)
      expect(attemptsAt({ operation: "removeExpired", generation: second.generation })(calls)).toBe(1)
    })
  )
  it.effect(
    "keeps the original cutoff and uses the last candidate of each page on fresh and replayed steps",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HostedModels | ConfirmPlanStore> {
      yield* afterFirstDay.pipe(DateTime.toEpochMillis, TestClock.setTime)
      const sweep = yield* fixture([[first, second], [later], []])
      yield* sweep.run
      const requests = A.map(sweep.expired.mock.calls, ([request]) => request)
      expect(requests).toEqual([
        ConfirmPlanExpiryPage.make({ before: cutoff, after: O.none(), take: 100 }),
        ConfirmPlanExpiryPage.make({
          before: cutoff,
          after: ExpiringConfirmPlan.makeOption(second),
          take: 100
        }),
        ConfirmPlanExpiryPage.make({
          before: cutoff,
          after: ExpiringConfirmPlan.makeOption(later),
          take: 100
        })
      ])
      const tasks = A.map(sweep.tasks.mock.calls, ([{ name }]) => name)
      expect(tasks).toEqual([
        "expiry cutoff",
        "expired page 0",
        "authorize and sweep first",
        "authorize and sweep second",
        "expired page 1",
        "authorize and sweep later",
        "expired page 2"
      ])
      const cached = yield* Ref.get(sweep.cache)
      expect(HashMap.get(cached, "expiry cutoff")).toEqual(O.some(10))
      expect(HashMap.get(cached, "expired page 0")).toEqual(O.some(storedPage))
      sweep.tasks.mockClear()
      sweep.expired.mockClear()
      yield* sweep.replay
      expect(A.map(sweep.tasks.mock.calls, ([{ name }]) => name)).toEqual(tasks)
      expect(sweep.expired).not.toHaveBeenCalled()
      const reads = yield* Ref.get(sweep.reads)
      expect(reads).toBe(3)
    })
  )

  it.effect(
    "resumes the first uncached page with the saved cutoff and the cached page's last candidate",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HostedModels | ConfirmPlanStore> {
      yield* afterFirstDay.pipe(DateTime.toEpochMillis, TestClock.setTime)
      const sweep = yield* fixture([[later], []])
      // The four persisted results are replayed before the first cache miss.
      sweep.tasks
        .mockReturnValueOnce(Effect.succeed(10))
        .mockReturnValueOnce(Effect.succeed(storedPage))
        .mockReturnValueOnce(Effect.void)
        .mockReturnValueOnce(Effect.void)
      yield* TestClock.adjust(Duration.hours(2))
      yield* sweep.run
      expect(sweep.expired.mock.calls[0]).toEqual([
        ConfirmPlanExpiryPage.make({
          before: cutoff,
          after: ExpiringConfirmPlan.makeOption(second),
          take: 100
        })
      ])
    })
  )

  it.effect(
    "floors the cutoff at zero within the first 24 hours after the epoch",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HostedModels | ConfirmPlanStore> {
      yield* withinFirstDay.pipe(DateTime.toEpochMillis, TestClock.setTime)
      const sweep = yield* fixture([[]])
      yield* sweep.run
      const requests = A.map(sweep.expired.mock.calls, ([request]) => request)
      expect(requests).toEqual([ConfirmPlanExpiryPage.make({ before: epoch, after: O.none(), take: 100 })])
    })
  )

  it.effect(
    "stops at a malformed replayed cutoff with a Warn line, before looking up expired plans",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HostedModels | ConfirmPlanStore> {
      const sweep = yield* fixture([[first]])
      const mark = (yield* TestConsole.logLines).length
      sweep.tasks.mockReturnValueOnce(Effect.succeed("10"))
      yield* sweep.run
      expect(A.map(sweep.tasks.mock.calls, ([{ name }]) => name)).toEqual(["expiry cutoff"])
      expect(sweep.expired).not.toHaveBeenCalled()
      const stopped = yield* stoppedLines(mark)
      expect(stopped).toHaveLength(1)
    })
  )

  it.effect(
    "stops at a malformed replayed page with a Warn line, before authorizing even its valid candidates",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HostedModels | ConfirmPlanStore> {
      const sweep = yield* fixture([[first, second]])
      const mark = (yield* TestConsole.logLines).length
      sweep.tasks
        .mockReturnValueOnce(Effect.succeed(10))
        .mockReturnValueOnce(Effect.succeed([first, Struct.assign(second, { generation: "" })]))
      yield* sweep.run
      expect(A.map(sweep.tasks.mock.calls, ([{ name }]) => name)).toEqual(["expiry cutoff", "expired page 0"])
      const remaining = yield* Ref.get(sweep.remaining)
      expect(remaining).toEqual([first, second])
      const stopped = yield* stoppedLines(mark)
      expect(stopped).toHaveLength(1)
    })
  )

  it.effect(
    "defers a candidate after terminal authorization failure and still fences the next one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HostedModels | ConfirmPlanStore> {
      yield* afterFirstDay.pipe(DateTime.toEpochMillis, TestClock.setTime)
      const sweep = yield* fixture([[missing, second], []])
      const mark = (yield* TestConsole.logLines).length
      yield* sweep.run
      const remaining = yield* Ref.get(sweep.remaining)
      expect(remaining).toEqual([missing])
      expect(A.map(sweep.tasks.mock.calls, ([{ name }]) => name)).toContain("authorize and sweep second")
      expect(sweep.tasks).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "authorize and sweep first",
          retries: { limit: 4, delay: "30 seconds", backoff: "exponential" }
        })
      )
      const lines = yield* TestConsole.logLines
      const warnings = A.filter(A.drop(lines, mark), (line) =>
        Str.includes("Confirm plan sweep will retry on a later run")(String(line))
      )
      expect(warnings).toHaveLength(1)
    })
  )

  it.effect(
    "runs a candidate's step again when D1 fails in SQL, and sweeps it once D1 answers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HostedModels | ConfirmPlanStore> {
      yield* afterFirstDay.pipe(DateTime.toEpochMillis, TestClock.setTime)
      const sweep = yield* fixture([[first, second], []])
      yield* Ref.set(sweep.fault, (call) =>
        call.operation === "removeExpired" && call.generation === "first" && call.attempt < 2 ? O.some(inSql) : O.none()
      )
      const mark = (yield* TestConsole.logLines).length
      yield* sweep.run
      const remaining = yield* Ref.get(sweep.remaining)
      expect(remaining).toEqual([])
      const calls = yield* Ref.get(sweep.calls)
      expect(attemptsAt({ operation: "removeExpired", generation: "first" })(calls)).toBe(3)
      const retried = yield* linesSaying({ since: mark, words: "failed in D1; the step tries again" })
      expect(retried).toHaveLength(2)
      const deferred = yield* linesSaying({ since: mark, words: "will retry on a later run" })
      expect(deferred).toHaveLength(0)
    })
  )

  it.effect(
    "leaves a candidate whose D1 kept failing through its retries for a later run, and sweeps the next",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HostedModels | ConfirmPlanStore> {
      yield* afterFirstDay.pipe(DateTime.toEpochMillis, TestClock.setTime)
      const sweep = yield* fixture([[first, second], []])
      yield* Ref.set(sweep.fault, (call) =>
        call.operation === "removeExpired" && call.generation === "first" ? O.some(inSql) : O.none()
      )
      const mark = (yield* TestConsole.logLines).length
      yield* sweep.run
      const remaining = yield* Ref.get(sweep.remaining)
      expect(remaining).toEqual([first])
      const calls = yield* Ref.get(sweep.calls)
      expect(attemptsAt({ operation: "removeExpired", generation: "first" })(calls)).toBe(5)
      const deferred = yield* linesSaying({ since: mark, words: "will retry on a later run" })
      expect(deferred).toHaveLength(1)
    })
  )

  it.effect(
    "stops the run at a defect that is not D1 failing in SQL, without trying it again or sweeping the next",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HostedModels | ConfirmPlanStore> {
      yield* afterFirstDay.pipe(DateTime.toEpochMillis, TestClock.setTime)
      // What the D1 store dies with when D1 cannot decode the rows it answered.
      const undecoded = Invariant.make({
        message: "ConfirmPlanStore.removeExpired: D1 could not decode the rows it answered"
      })
      const sweep = yield* fixture([[first, second], []])
      yield* Ref.set(sweep.fault, (call) =>
        call.operation === "removeExpired" && call.generation === "first" ? O.some(undecoded) : O.none()
      )
      const mark = (yield* TestConsole.logLines).length
      const exit = yield* Effect.exit(sweep.run)
      const cause = Exit.match(exit, { onSuccess: () => Cause.empty, onFailure: (failed) => failed })
      assertTrue(Cause.hasDies(cause), "the defect must stay a defect")
      expect(Cause.squash(cause)).toEqual(undecoded)
      const calls = yield* Ref.get(sweep.calls)
      expect(attemptsAt({ operation: "removeExpired", generation: "first" })(calls)).toBe(1)
      expect(attemptsAt({ operation: "removeExpired", generation: "second" })(calls)).toBe(0)
      const deferred = yield* linesSaying({ since: mark, words: "will retry on a later run" })
      expect(deferred).toHaveLength(0)
    })
  )

  it.effect(
    "stops at a page D1 kept failing to read with a Warn line that says so, and the next run sweeps again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HostedModels | ConfirmPlanStore> {
      yield* afterFirstDay.pipe(DateTime.toEpochMillis, TestClock.setTime)
      const sweep = yield* fixture([[first]])
      yield* Ref.set(sweep.fault, (call) => (call.operation === "expired" ? O.some(inSql) : O.none()))
      const mark = (yield* TestConsole.logLines).length
      yield* sweep.run
      expect(A.map(sweep.tasks.mock.calls, ([{ name }]) => name)).toEqual(["expiry cutoff", "expired page 0"])
      const stopped = yield* linesSaying({ since: mark, words: "D1 kept failing through the step's retries" })
      expect(stopped).toHaveLength(1)
      const remaining = yield* Ref.get(sweep.remaining)
      expect(remaining).toEqual([first])
    })
  )

  it.effect(
    "starts a confirm-plan sweep workflow instance with a deterministic id for each scheduled fire",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const created = yield* Ref.make<ReadonlyArray<string>>([])
      const launcher: ConfirmPlanSweepLauncherShape = confirmPlanSweepLauncher({
        create: ({ id }) => Ref.update(created, A.append(id))
      })
      const scheduledTime = DateTime.toEpochMillis(afterFirstDay)
      const controller: unknown = Object.create({
        get cron() {
          return confirmPlanSweepCron
        },
        get scheduledTime() {
          return scheduledTime
        }
      })
      yield* startScheduledConfirmPlanSweep(controller).pipe(Effect.provideService(ConfirmPlanSweepLauncher, launcher))
      yield* startScheduledConfirmPlanSweep(controller).pipe(Effect.provideService(ConfirmPlanSweepLauncher, launcher))
      const expected = ScheduledSweepFire.instanceId(
        ScheduledSweepFire.make({ cron: confirmPlanSweepCron, scheduledTime: afterFirstDay })
      )
      expect(expected).toBe(`confirm-plan-sweep-${scheduledTime}`)
      const ids = yield* Ref.get(created)
      expect(ids).toEqual([expected, expected])
    })
  )

  it.effect(
    "logs a warning and starts nothing when the scheduled controller payload fails to decode",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const created = yield* Ref.make<ReadonlyArray<string>>([])
      const launcher: ConfirmPlanSweepLauncherShape = confirmPlanSweepLauncher({
        create: ({ id }) => Ref.update(created, A.append(id))
      })
      const mark = (yield* TestConsole.logLines).length
      yield* startScheduledConfirmPlanSweep({ cron: "", scheduledTime: -1 }).pipe(
        Effect.provideService(ConfirmPlanSweepLauncher, launcher)
      )
      const ids = yield* Ref.get(created)
      expect(ids).toEqual([])
      const warnings = yield* linesSaying({ since: mark, words: "could not decode the scheduled fire" })
      expect(warnings).toHaveLength(1)
    })
  )
})
