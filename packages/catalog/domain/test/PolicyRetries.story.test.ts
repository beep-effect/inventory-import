/**
 * Each policy's Layer tries a failed run again on its own schedule before the platform's redelivery (host-23). Each
 * policy here only starts a saga, so the step stubbed is that start: it dies twice and answers the third time. A story
 * per policy presses the command that triggers it and asserts the event recorded once, then that the start was tried
 * three times and started the run once, under the key the policy gives it. Said plainly: tests of what each policy does
 * with a hiccup, not a proof; a policy has no rule the prover reads.
 *
 * The one thing not to break: a start that fails is never dropped in silence. With the `retry` taken out of either
 * policy's Layer, its story fails on the policy's defect, as the memory host records one run and no redelivery.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as TestClock from "effect/testing/TestClock"

import * as Domain from "@alchemy.run/domain"
import type * as Saga from "@alchemy.run/domain/Saga"
import type { StoryFailure } from "@alchemy.run/domain/Story"
import { Story } from "@alchemy.run/domain/Story"
import { vi } from "vitest"

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ConfirmImport from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as ImportTakenBack from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import { CreateItems } from "@inventory/catalog-domain/Item/CreateItems.saga"
import { TakeBackItems } from "@inventory/catalog-domain/Item/TakeBackItems.saga"
import {
  TakeBackItemsOnTakenBack,
  TakeBackItemsOnTakenBackLive
} from "@inventory/catalog-domain/Item/TakeBackItemsOnTakenBack.policy"
import { WriteOnConfirm, WriteOnConfirmLive } from "@inventory/catalog-domain/Item/WriteOnConfirm.policy"
import { Invariant } from "@inventory/kernel/Invariant"

import { columnsByHeading } from "./columnTexts.ts"

/** The import and the two policies it triggers, each over a stubbed saga. */
class PolicyRetries extends Domain.Model("PolicyRetries", {
  aggregates: [Import],
  policies: [WriteOnConfirm, TakeBackItemsOnTakenBack]
}) {}

const organizationId = "org_prairie"
const ana = Actor.make({ organizationId, memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
const importId = ImportId.make("00000000-0000-4000-8000-000000000031")
const confirmId = ConfirmId.make("00000000-0000-4000-8000-000000000032")
const staged = ImportStaged.Event.make({
  organizationId,
  fileName: "items.csv",
  rows: 4,
  columns: columnsByHeading,
  by: "ana"
})
const confirmed = ImportConfirmed.Event.make({
  change: 1,
  plan: confirmId,
  by: "ana",
  created: 1,
  updated: 1,
  already: 1,
  notImported: 1
})

/** What a start is tried with, each try, and the keys of the runs it started. */
interface Starts {
  readonly tries: Ref.Ref<number>
  readonly started: Ref.Ref<ReadonlyArray<unknown>>
}

/** A run the stub hands back: it is never looked at, since a policy does not wait for a saga's result. */
const runOf = (executionId: string): Saga.Run<never, never> => ({
  executionId,
  status: Effect.never,
  result: Effect.never,
  signal: () => Effect.void,
  interrupt: Effect.void
})

/** A saga's client whose start dies on its first two tries (the workflow engine not reached) and starts on the third. */
const flaky = ({ tries, started }: Starts): Saga.Client<unknown, unknown, never, never> => {
  const start: Saga.Client<unknown, unknown, never, never>["start"] = Effect.fnUntraced(
    function* (key): Effect.fn.Return<Saga.Run<never, never>> {
      const tried = yield* Ref.updateAndGet(tries, Num.increment)
      if (tried <= 2)
        return yield* Effect.die(Invariant.make({ message: `the workflow engine was not reached (try ${tried})` }))
      yield* Ref.update(started, A.append<unknown>(key))
      return runOf(String(key))
    }
  )
  const get: Saga.Client<unknown, unknown, never, never>["get"] = (key) => runOf(String(key))
  return { start, get }
}

/** The client the model gives `WriteOnConfirm`, stubbed below. */
type CreateItemsShape = Context.Service.Shape<typeof CreateItems>

/** The client the model gives `TakeBackItemsOnTakenBack`, stubbed below. */
type TakeBackItemsShape = Context.Service.Shape<typeof TakeBackItems>

/** Fresh counts for one story. */
const starts: Effect.Effect<Starts> = Effect.all(
  { tries: Ref.make(0), started: Ref.make<ReadonlyArray<unknown>>([]) },
  { concurrency: 1 }
)

/**
 * WebCrypto's digest answered at once while a story runs. The model fingerprints each command sent with an id
 * (`sha256Object` of `alchemy/Util/sha256`, which `Model.ts` reads since 3b8fa1b) with `crypto.subtle.digest`, which
 * finishes on a worker thread, off the test clock: a story still waiting on it when `onTheClock` has moved its ten
 * seconds never sees its retries' waits pass. Every fingerprint is the same 32 bytes, so a story here does not tell one
 * id sent with two inputs (`CommandIdReused`) from a resend: none sends one. Put back when the story's scope closes.
 */
const digestAtOnce = Layer.effectDiscard(
  Effect.acquireRelease(
    Effect.sync(() => vi.spyOn(globalThis.crypto.subtle, "digest").mockResolvedValue(new ArrayBuffer(32))),
    (digest) => Effect.sync(() => digest.mockRestore())
  )
)

/** Both policies' Layers as the catalog writes them, each over its stubbed saga. */
const policiesOver = ({ create, takeBack }: { readonly create: Starts; readonly takeBack: Starts }) =>
  Layer.mergeAll(
    digestAtOnce,
    WriteOnConfirmLive.pipe(
      Layer.provide(
        Layer.sync(CreateItems, () => {
          const stub = flaky(create)
          const start: CreateItemsShape["start"] = stub.start
          const get: CreateItemsShape["get"] = stub.get
          return CreateItems.of({ start, get })
        })
      )
    ),
    TakeBackItemsOnTakenBackLive.pipe(
      Layer.provide(
        Layer.sync(TakeBackItems, () => {
          const stub = flaky(takeBack)
          const start: TakeBackItemsShape["start"] = stub.start
          const get: TakeBackItemsShape["get"] = stub.get
          return TakeBackItems.of({ start, get })
        })
      )
    )
  )

/** Run a story while its clock moves on, so the retry's waits pass without waiting in real time. */
const onTheClock = Effect.fnUntraced(function* <E>(story: Effect.Effect<void, E>): Effect.fn.Return<void, E> {
  const fiber = yield* Effect.forkChild(story)
  yield* Effect.repeat(TestClock.adjust("1 second"), { times: 10 })
  return yield* Fiber.join(fiber)
})

it.effect(
  "WriteOnConfirm: a start that dies twice is tried again, and the confirm starts its writing once",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
    const create = yield* starts
    const takeBack = yield* starts
    yield* onTheClock(
      Story.make(PolicyRetries, { layer: policiesOver({ create, takeBack }) })(
        Story.provide(CurrentActor, ana),
        Story.given(Import.ref(importId), staged),
        Story.when(
          ConfirmImport.Command.make({
            importId,
            planId: confirmId,
            seen: 0,
            planAt: 0,
            shown: "reviewed",
            plan: "reviewed",
            created: 1,
            updated: 1,
            already: 1,
            notImported: 1
          }),
          { commandId: confirmId }
        ),
        Story.then(Import.ref(importId), confirmed)
      )
    )
    const tried = yield* Ref.get(create.tries)
    const started = yield* Ref.get(create.started)
    const otherTried = yield* Ref.get(takeBack.tries)
    expect(tried).toBe(3)
    expect(started).toEqual([`${organizationId}/${confirmId}`])
    expect(otherTried).toBe(0)
  })
)

it.effect(
  "TakeBackItemsOnTakenBack: a start that dies twice is tried again, and the take-back starts its walk once",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
    const create = yield* starts
    const takeBack = yield* starts
    yield* onTheClock(
      Story.make(PolicyRetries, { layer: policiesOver({ create, takeBack }) })(
        Story.provide(CurrentActor, ana),
        Story.given(
          Import.ref(importId),
          staged,
          confirmed,
          ItemsWritten.Event.make({ plan: confirmId, created: 1, updated: 1, skipped: [] })
        ),
        Story.when(TakeBackImport.Command.make({ importId, seen: 1, kept: 0, keptReplaced: 0 })),
        Story.then(
          Import.ref(importId),
          ImportTakenBack.Event.make({
            change: 2,
            removed: 1,
            kept: 0,
            restored: 1,
            keptReplaced: 0,
            by: "ana",
            since: 0
          })
        )
      )
    )
    const tried = yield* Ref.get(takeBack.tries)
    const started = yield* Ref.get(takeBack.started)
    const otherTried = yield* Ref.get(create.tries)
    expect(tried).toBe(3)
    expect(started).toEqual([`takeback:${importId}:2`])
    expect(otherTried).toBe(0)
  })
)
