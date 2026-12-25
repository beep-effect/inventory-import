/**
 * The model's Worker put together in memory (tests-08): the Layer the Worker exports apart from its platform
 * (`modelsOn`: each model's `layer` with its real handler Layers, each view's `validate`), given `Domain.InMemory` and
 * built, with each served Api yielded once in process, so a model put together wrong dies here, with its reason by
 * name, and not on a page: the usage model, the catalog's, the access model's and the knowledge model's. And how the Worker hosts the usage
 * model (host-12): it takes over no Durable Object class from before Domain version 0. What it does not hold: the
 * Durable Objects host, a missing workflow engine (the memory host brings its own) and the classes a deploy declares
 * (the harness test's).
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type * as RpcMiddleware from "effect/rpc/RpcMiddleware"
import * as TestSchema from "effect/testing/TestSchema"

import * as Domain from "@alchemy.run/domain"
import {
  DefinitionError,
  LazyViewNeedsOneSource,
  UnvalidatedRead,
  WriterKeyMismatch
} from "@alchemy.run/domain/DefinitionError"
import type { ModelHost } from "@alchemy.run/domain/Platform"

import { AccessMemberApi } from "@inventory/access-domain/AccessMember.api"
import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import { AccessServerApi } from "@inventory/access-domain/AccessServer.api"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import type { SessionLookup } from "@inventory/kernel/SessionLookup"
import { KnowledgeModelStoresMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import { KnowledgeMember } from "@inventory/knowledge-domain/KnowledgeMember.api"
import { KnowledgeServer } from "@inventory/knowledge-domain/KnowledgeServer.api"
import { CatalogHosted } from "@inventory/model-app/CatalogHost"
import { HostedModels, modelsOn, processReceiptKey } from "@inventory/model-app/Models"
import type { Session } from "@inventory/usage-domain/Actor/Session.middleware"
import { Allowance } from "@inventory/usage-domain/Allowance/Allowance.aggregate"
import * as CallTaken from "@inventory/usage-domain/Allowance/events/CallTaken.event"
import { UsageServerApi } from "@inventory/usage-domain/Usage.api"
import { Usage } from "@inventory/usage-domain/Usage.model"
import { UsageMemberApi } from "@inventory/usage-domain/UsageMember.api"

import { UsageHosted, UsageReads, usageLayerOptions } from "../src/Usage.host.ts"
import { CatalogTwins, PeopleStillIn } from "./support/binding.ts"
import { saidPerCall } from "./support/throughBinding.ts"

/** Every served Api of the Worker, yielded once in process, each in its own model's context, on what `layer` builds. */
const servedOn = <E, R>(layer: Layer.Layer<HostedModels, E, R>) =>
  layer.pipe(
    Layer.build,
    Effect.flatMap(
      Effect.fnUntraced(function* (
        services: Context.Context<HostedModels>
      ): Effect.fn.Return<void, never, Scope.Scope | RpcMiddleware.ForClient<Session>> {
        const models = Context.get(services, HostedModels)
        yield* Effect.provideContext(
          Effect.gen(function* () {
            yield* UsageServerApi.clientInProcess
            yield* UsageMemberApi.clientInProcess
          }),
          models.usage
        )
        yield* Effect.provideContext(
          Effect.gen(function* () {
            yield* CatalogServerApi.clientInProcess
            yield* CatalogMemberApi.clientInProcess
          }),
          models.catalog
        )
        yield* Effect.provideContext(
          Effect.gen(function* () {
            yield* AccessServerApi.clientInProcess
            yield* AccessMemberApi.clientInProcess
          }),
          models.access
        )
        yield* Effect.provideContext(
          Effect.gen(function* () {
            yield* KnowledgeServer.clientInProcess
            yield* KnowledgeMember.clientInProcess
          }),
          models.knowledge
        )
      }, saidPerCall)
    ),
    Effect.scoped
  )

/** Why a build died, as a person reads it: the `Cause` printed, a `DefinitionError`'s reason by name. */
const whyOf = <A, E>(exit: Exit.Exit<A, E>) =>
  Exit.match(exit, { onFailure: (cause) => Cause.pretty(cause), onSuccess: () => "built" })

/** A trial entry of a stream keyed by text, not by the allowance. */
class TakenNoted extends Domain.Event("TakenNoted", { day: S.Int }, { description: "A call noted, by day" }) {}

/** A trial stream keyed by text. */
class TakenLog extends Domain.Stream(
  "TakenLog",
  { key: S.String, entries: [TakenNoted] },
  { description: "Trial: a stream keyed by text" }
) {}

/** A trial projection keyed by the allowance that writes the stream keyed by text: the mistake the build refuses. */
class TakenWriter extends Domain.Projection(
  "TakenWriter",
  { from: [Allowance], key: Allowance, on: [CallTaken.Event], writes: [TakenLog] },
  { description: "Trial: a projection keyed otherwise than the stream it writes" }
) {}

/** A trial model put together wrong. */
class Trial extends Domain.Model(
  "Trial",
  { aggregates: [Allowance], projections: [TakenWriter], streams: [TakenLog] },
  { description: "Trial: a model whose projection is keyed otherwise than its stream" }
) {}

const TrialWriterLive = TakenWriter.toLayer(
  Effect.succeed(Effect.fn("TakenWriter.write")(function* (): Effect.fn.Return<void> {}))
)

/** The count shared by the two trial views. */
class TrialCount extends S.Opaque<TrialCount, { readonly brand: unique symbol }>()(
  S.Struct({
    taken: S.Natural.pipe(
      S.annotateKey({ description: "The number of calls taken" }),
      S.withConstructorDefault(Effect.succeed(0))
    )
  }).annotate({ description: "The trial view's count of calls taken" })
) {
  static readonly take = (state: TrialCount): TrialCount => TrialCount.make({ taken: state.taken + 1 })

  static readonly decodeEffect = S.decodeEffect(TrialCount)
}

it("generates valid trial view counts", () => {
  new TestSchema.Asserts(TrialCount).arbitrary().verifyGeneration()
})

it.effect("refuses a negative trial view count", () =>
  TrialCount.decodeEffect({ taken: -1 }).pipe(
    Effect.flip,
    Effect.map((error) => expect(error).toBeInstanceOf(S.SchemaError))
  )
)

/** A trial view of the allowance's calls keyed by their day, a string: not keyed by the one aggregate it reads. */
class CallsByDay extends Domain.View(
  "CallsByDay",
  {
    from: [Allowance],
    key: S.String,
    keyOf: { CallTaken: ({ event }) => DateTime.formatIsoDateUtc(event.day) },
    state: TrialCount,
    initial: TrialCount.make({}),
    evolve: { CallTaken: TrialCount.take }
  },
  { description: "Trial: the calls of a day, keyed by the day" }
) {}

/** A trial model whose view keyed by a string is named to fill lazily: the mistake the build refuses. */
class LazyTrial extends Domain.Model(
  "LazyTrial",
  { aggregates: [Allowance], views: [CallsByDay] },
  { description: "Trial: a model that names a view keyed otherwise than its source as lazy" }
) {}

/** A trial refusal, so a view has something to refuse a read with. */
class DayRefused extends Domain.Rejection("DayRefused", {}, { description: "Trial: a read of the day refused" }) {}

/** A trial view that declares `rejects`: its reads are guarded, so it needs its `toLayer(validate)`. */
class GuardedDay extends Domain.View(
  "GuardedDay",
  {
    from: [Allowance],
    key: Allowance,
    rejects: [DayRefused],
    state: TrialCount,
    initial: TrialCount.make({}),
    evolve: { CallTaken: TrialCount.take }
  },
  { description: "Trial: a view that may refuse a read" }
) {}

/** A trial model hosted without its guarded view's validating Layer: the mistake the build refuses. */
class GuardedTrial extends Domain.Model(
  "GuardedTrial",
  { aggregates: [Allowance], views: [GuardedDay] },
  { description: "Trial: a model whose guarded view is hosted with no validate" }
) {}

describe("the model's Worker, put together in memory", () => {
  it("starts the trial count at zero and adds one per call", () => {
    const initial = TrialCount.make({})
    expect(initial.taken).toBe(0)
    expect(TrialCount.take(initial).taken).toBe(1)
  })

  it.effect(
    "serves every model API without adopting legacy data",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const told = yield* Ref.make(HashSet.empty<string>())
      // The memory host, with every model it is told to host written down as its name and whether it takes over data.
      const recording = Layer.effect(
        Domain.Platform,
        Effect.gen(function* () {
          const platform = yield* Domain.Platform
          return Domain.Platform.of({
            ...platform,
            model: Effect.fn("Domain.Platform.model")(function* (model): Effect.fn.Return<
              ModelHost,
              never,
              Scope.Scope
            > {
              yield* Ref.update(told, HashSet.add(`${model.modelName} legacyData=${model.legacyData}`))
              return yield* platform.model(model)
            })
          })
        })
      )
      const exit = yield* servedOn(
        modelsOn({
          platform: recording.pipe(Layer.provideMerge(Domain.InMemory)),
          sessions: PeopleStillIn,
          catalogStores: CatalogTwins,
          accessStores: AccessModelStoresMemory,
          knowledgeStores: KnowledgeModelStoresMemory,
          receipts: processReceiptKey
        })
      ).pipe(Effect.exit)
      expect(whyOf(exit)).toBe("built")
      const hosted = yield* Ref.get(told)
      expect(hosted).toEqual(
        HashSet.make(
          "Access legacyData=false",
          "Catalog legacyData=false",
          "Knowledge legacyData=false",
          "Usage legacyData=false",
          "Usernames legacyData=false"
        )
      )
    })
  )

  it.effect(
    "dies with the reason by name when a projection is keyed otherwise than the stream it writes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const exit = yield* Trial.layer(TrialWriterLive).pipe(
        Layer.provide(Domain.InMemory),
        Layer.build,
        Effect.scoped,
        Effect.exit
      )
      // The printed Cause says what is wrong, and the defect names the reason: a `DefinitionError` whose `reason` is it.
      expect(whyOf(exit)).toContain("Projection TakenWriter is keyed by Allowance, so it cannot write TakenLog")
      const defect = Exit.findDefect(exit).pipe(Result.getSuccess)
      expect(
        O.exists(defect, (error) => error instanceof DefinitionError && error.reason instanceof WriterKeyMismatch)
      ).toBe(true)
    })
  )

  it.effect(
    "dies UnvalidatedRead when a view that declares rejects is hosted without its validating Layer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      // The types refuse this first: `layer` asks for the view's validator among its handlers, and `Layer.empty`
      // provides none. Only that one argument is loosened, to reach what the build does when the types are got round;
      // the directive also holds the type-check's half, since it fails once the argument is accepted.
      // @ts-expect-error GuardedDay's validating Layer is left out on purpose
      const unvalidated = GuardedTrial.layer(Layer.empty)
      const exit = yield* unvalidated.pipe(Layer.provide(Domain.InMemory), Layer.build, Effect.scoped, Effect.exit)
      // Building the Layer dies, before any read is made: the printed Cause says what to provide.
      expect(whyOf(exit)).toContain("GuardedDay declares middleware or rejects, so it needs its Layer")
      const defect = Exit.findDefect(exit).pipe(Result.getSuccess)
      expect(
        O.exists(defect, (error) => error instanceof DefinitionError && error.reason instanceof UnvalidatedRead)
      ).toBe(true)
      // The same model with the view's `validate` provided builds.
      const validated = yield* GuardedTrial.layer(GuardedDay.toLayer(Effect.succeed(() => Effect.void))).pipe(
        Layer.provide(Domain.InMemory),
        Layer.build,
        Effect.scoped,
        Effect.exit
      )
      expect(whyOf(validated)).toBe("built")
    })
  )
})

class StartupSnapshot extends S.Opaque<StartupSnapshot, { readonly brand: unique symbol }>()(
  S.Struct({
    consumers: S.HashSet(S.String).pipe(
      S.annotateKey({ description: "The model's consumers" }),
      S.withConstructorDefault(Effect.succeed(HashSet.empty<string>()))
    ),
    backfilled: S.HashSet(S.String).pipe(
      S.annotateKey({ description: "Consumers selected for backfill" }),
      S.withConstructorDefault(Effect.succeed(HashSet.empty<string>()))
    ),
    legacyData: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the model adopts legacy data" }),
      S.withConstructorDefault(Effect.succeed(true))
    )
  }).annotate({ description: "Startup options recorded by the test platform" })
) {}

/**
 * The consumers `hosted` tells its platform about once every store is built, and those among them it asks the platform
 * to backfill, as a deploy would: on the memory host, with `start` written down.
 */
const startedWith = Effect.fnUntraced(function* <A, E, R>(
  hosted: Layer.Layer<A, E, R>
): Effect.fn.Return<
  StartupSnapshot,
  E,
  Exclude<
    Exclude<Exclude<Exclude<R, SessionLookup>, Domain.Platform>, Layer.Success<typeof Domain.InMemory>>,
    Scope.Scope
  >
> {
  const started = yield* Ref.make(StartupSnapshot.make({}))
  const recording = Layer.effect(
    Domain.Platform,
    Effect.gen(function* () {
      const platform = yield* Domain.Platform
      return Domain.Platform.of({
        ...platform,
        model: Effect.fn("Domain.Platform.model")(function* (model): Effect.fn.Return<ModelHost, never, Scope.Scope> {
          const host = yield* platform.model(model)
          return {
            ...host,
            start: (consumers, plans, backfill) =>
              Ref.set(
                started,
                StartupSnapshot.make({
                  consumers: HashSet.fromIterable(consumers),
                  backfilled: HashSet.fromIterable(backfill),
                  legacyData: model.legacyData
                })
              ).pipe(
                Effect.andThen(
                  O.match(O.fromUndefinedOr(host.start), {
                    onNone: () => Effect.void,
                    onSome: (start) => start(consumers, plans, backfill)
                  })
                )
              )
          }
        })
      })
    })
  )
  yield* hosted.pipe(
    Layer.provide(PeopleStillIn),
    Layer.provide(recording),
    Layer.provide(Domain.InMemory),
    Layer.build,
    Effect.scoped
  )
  return yield* Ref.get(started)
})

describe("how the Worker hosts the usage model", () => {
  it("takes over no earlier Durable Object class: its classes are its own", () => {
    expect(usageLayerOptions.legacyData).toBe(false)
  })

  it.effect(
    "fills the day's count lazily: a deploy that adds it, or bumps its version, starts no backfill of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asHosted = yield* startedWith(UsageHosted)
      // The views keyed by the allowance fill themselves; the deploy fills the cron's list and the ownership index.
      expect(asHosted.consumers).toEqual(
        HashSet.make("view:AllowanceToday@1", "view:AllowanceDays@1", "view:DaysToClose", "view:UsageRecords")
      )
      expect(asHosted.backfilled).toEqual(HashSet.make("view:DaysToClose", "view:UsageRecords"))
      // The bumped views rebuild in place even without an explicit lazy option.
      const byDefault = yield* startedWith(Usage.layer(UsageReads, { legacyData: false }))
      expect(byDefault.backfilled).toEqual(HashSet.make("view:DaysToClose", "view:UsageRecords"))
      const differentKey = yield* startedWith(LazyTrial.layer(Layer.empty))
      expect(differentKey.backfilled).toEqual(differentKey.consumers)
    })
  )

  it.effect(
    "could not name a view keyed by a string as lazy: the build dies LazyViewNeedsOneSource",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const exit = yield* LazyTrial.layer(Layer.empty, { lazy: ["CallsByDay"] }).pipe(
        Layer.provide(Domain.InMemory),
        Layer.build,
        Effect.scoped,
        Effect.exit
      )
      expect(whyOf(exit)).toContain("CallsByDay can't be lazy")
      const defect = Exit.findDefect(exit).pipe(Result.getSuccess)
      expect(
        O.exists(defect, (error) => error instanceof DefinitionError && error.reason instanceof LazyViewNeedsOneSource)
      ).toBe(true)
      // The same model with the view left out of `lazy` builds: the deploy fills it.
      const filledByTheDeploy = yield* LazyTrial.layer(Layer.empty).pipe(
        Layer.provide(Domain.InMemory),
        Layer.build,
        Effect.scoped,
        Effect.exit
      )
      expect(whyOf(filledByTheDeploy)).toBe("built")
    })
  )
})

describe("how the Worker hosts the catalog model", () => {
  it.effect(
    "registers ImportStatus without backfilling it or taking over legacy data, and fills ItemsSettled at the deploy that adds it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const hosted = yield* startedWith(CatalogHosted.pipe(Layer.provide(CatalogTwins)))
      expect(HashSet.has(hosted.consumers, "view:ImportStatus")).toBe(true)
      expect(HashSet.has(hosted.backfilled, "view:ImportStatus")).toBe(false)
      expect(HashSet.has(hosted.consumers, "view:ItemsSettled")).toBe(true)
      expect(HashSet.has(hosted.backfilled, "view:ItemsSettled")).toBe(true)
      expect(hosted.legacyData).toBe(false)
    })
  )
})

it("generates valid StartupSnapshot values", () => {
  new TestSchema.Asserts(StartupSnapshot).arbitrary().verifyGeneration()
})
