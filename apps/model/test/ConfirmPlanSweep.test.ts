import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Str from "effect/String"
import * as TestClock from "effect/testing/TestClock"
import * as TestConsole from "effect/testing/TestConsole"

import { WorkflowStep } from "@alchemy.run/cloudflare/Workflows"
import * as Domain from "@alchemy.run/domain"
import type { MockInstance } from "vitest"
import { vi } from "vitest"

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
import { HostedModels, modelsOn } from "@inventory/model-app/Models"

import { makeConfirmPlanSweep } from "../src/ConfirmPlanSweep.host.ts"
import { CatalogTwins, PeopleStillIn } from "./support/binding.ts"
import { first, importId, missing, organizationId, second } from "./support/sweepPlans.ts"

const later = ExpiringConfirmPlan.make({
  organizationId,
  importId,
  commandId: ConfirmId.make("00000000-0000-4000-8000-000000000004"),
  stagedAt: 2,
  generation: "later"
})
const day = Duration.toMillis(Duration.days(1))

const Hosted = modelsOn({ platform: Domain.InMemory, sessions: PeopleStillIn, catalogStores: CatalogTwins })

/** The sweep and the observations collected at its boundaries. */
interface SweepFixture {
  readonly cache: Ref.Ref<HashMap.HashMap<string, unknown>>
  readonly tasks: MockInstance<WorkflowStep["Service"]["do"]>
  readonly expired: MockInstance<ConfirmPlanStoreShape["expired"]>
  readonly reads: Ref.Ref<number>
  readonly remaining: Ref.Ref<ReadonlyArray<ExpiringConfirmPlan>>
  readonly run: Effect.Effect<void>
  readonly replay: Effect.Effect<void>
}

const fixture = Effect.fnUntraced(function* (
  pages: ReadonlyArray<ReadonlyArray<ExpiringConfirmPlan>>
): Effect.fn.Return<SweepFixture, never, HostedModels | ConfirmPlanStore> {
  const cache = yield* Ref.make(HashMap.empty<string, unknown>())
  const unexpected = Effect.fnUntraced(function* (): Effect.fn.Return<never> {
    return yield* Effect.die(Invariant.make({ message: "Unexpected workflow wait" }))
  })
  const step: WorkflowStep["Service"] = {
    do: Effect.fnUntraced(function* <T, E>({
      name,
      effect
    }: {
      readonly name: string
      readonly effect: Effect.Effect<T, E>
    }): Effect.fn.Return<T, E> {
      const value = yield* effect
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
    expired: Effect.fnUntraced(function* (): Effect.fn.Return<ReadonlyArray<ExpiringConfirmPlan>> {
      const index = yield* Ref.getAndUpdate(reads, (count) => count + 1)
      yield* TestClock.adjust(Duration.hours(1))
      return yield* Effect.fromOption(A.get(pages, index)).pipe(Effect.orDie)
    }),
    removeExpired: Effect.fnUntraced(function* (candidate): Effect.fn.Return<void> {
      yield* Ref.update(
        remaining,
        A.filter((plan) => plan.generation !== candidate.generation)
      )
    })
  }
  const expired = vi.spyOn(store, "expired")
  const sweep = yield* makeConfirmPlanSweep.pipe(Effect.provideService(ConfirmPlanStore, store))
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
  return { cache, tasks, expired, reads, remaining, run, replay }
})

/** The lines since `mark` that say the sweep stopped on a recorded result it could not read. */
const stoppedLines = Effect.fnUntraced(function* (mark: number): Effect.fn.Return<ReadonlyArray<unknown>> {
  const lines = yield* TestConsole.logLines
  return A.filter(A.drop(lines, mark), (line) => Str.includes("a step's recorded result no longer reads")(String(line)))
})

layer(Layer.merge(Hosted, ConfirmPlanStoreMemory))("confirm plan sweep", (it) => {
  it.effect(
    "keeps the original cutoff and uses the last candidate of each page on fresh and replayed steps",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HostedModels | ConfirmPlanStore> {
      yield* TestClock.setTime(day + 10)
      const sweep = yield* fixture([[first, second], [later], []])
      yield* sweep.run
      const requests = A.map(sweep.expired.mock.calls, ([request]) => request)
      expect(requests).toEqual([
        ConfirmPlanExpiryPage.make({ before: 10, after: O.none(), take: 100 }),
        ConfirmPlanExpiryPage.make({ before: 10, after: ExpiringConfirmPlan.makeOption(second), take: 100 }),
        ConfirmPlanExpiryPage.make({ before: 10, after: ExpiringConfirmPlan.makeOption(later), take: 100 })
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
      expect(HashMap.get(cached, "expired page 0")).toEqual(O.some([first, second]))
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
      yield* TestClock.setTime(day + 10)
      const sweep = yield* fixture([[later], []])
      // The four persisted results are replayed before the first cache miss.
      sweep.tasks
        .mockReturnValueOnce(Effect.succeed(10))
        .mockReturnValueOnce(Effect.succeed([first, second]))
        .mockReturnValueOnce(Effect.void)
        .mockReturnValueOnce(Effect.void)
      yield* TestClock.adjust(Duration.hours(2))
      yield* sweep.run
      expect(sweep.expired.mock.calls[0]).toEqual([
        ConfirmPlanExpiryPage.make({ before: 10, after: ExpiringConfirmPlan.makeOption(second), take: 100 })
      ])
    })
  )

  it.effect(
    "floors the cutoff at zero within the first 24 hours after the epoch",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HostedModels | ConfirmPlanStore> {
      yield* TestClock.setTime(day - 1)
      const sweep = yield* fixture([[]])
      yield* sweep.run
      const requests = A.map(sweep.expired.mock.calls, ([request]) => request)
      expect(requests).toEqual([ConfirmPlanExpiryPage.make({ before: 0, after: O.none(), take: 100 })])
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
        .mockReturnValueOnce(Effect.succeed([first, { ...second, generation: "" }]))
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
      yield* TestClock.setTime(day + 10)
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
})
