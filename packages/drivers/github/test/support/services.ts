/**
 * Running a service of this package over scripted HTTP or recorded fixtures, with the repository every test acts on,
 * and the readers and assertions those runs share.
 *
 * **Details**
 *
 * A scripted run drives the live client (real route interpolation, classification and pagination) over canned HTTP;
 * a fixture run answers from `GitHubClient.layerFixture` and keeps every call it served. Both put {@link REPO} in
 * context.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import type { GitHubFixtures, RecordedCall } from "@beep/github/GitHubClient"
import { GitHubClient } from "@beep/github/GitHubClient"
import type { GitHubError, GitHubErrorKind } from "@beep/github/GitHubError"
import { Repo } from "@beep/github/Repo"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import type { Recorded, Reply, ScriptedFetch } from "./fixtures.ts"
import { defectMessage } from "./fixtures.ts"
import { REPO, harness } from "./harness.ts"

/**
 * The recorded responses a fixture run answers from, without the recorder of served calls.
 *
 * @category models
 */
export type Fixtures = Omit<GitHubFixtures.Encoded, "record">

/**
 * A fixture's `record` that appends each call the fixture serves to `log`, the suite's own array.
 *
 * @category constructors
 */
export const appendTo =
  (log: Array<RecordedCall>) =>
  (call: RecordedCall): void => {
    log.push(call)
  }

interface Over<I> {
  readonly service: Layer.Layer<I, never, GitHubClient>
}

const overScript = <I>(given: Over<I> & { readonly replies: ReadonlyArray<Reply> }) => {
  const { script, base } = harness(given.replies)
  return { script, layer: given.service.pipe(Layer.provideMerge(base)) }
}

const overFixtures = <I>(given: Over<I> & { readonly fixtures: Fixtures }) => {
  const requested: Array<RecordedCall> = []
  const base = Layer.mergeAll(
    GitHubClient.layerFixture({ ...given.fixtures, record: appendTo(requested) }),
    Repo.layer(REPO)
  )
  return { requested, layer: given.service.pipe(Layer.provideMerge(base)) }
}

/**
 * One test of a resource service over scripted HTTP: its name, the service layer, the replies and the body.
 *
 * @category models
 */
export interface ResourceCase<I, E> {
  readonly name: string
  readonly layer: Layer.Layer<I, never, GitHubClient>
  readonly replies: ReadonlyArray<Reply>
  readonly use: (script: ScriptedFetch) => Effect.Effect<void, E, I | GitHubClient | Repo>
}

/**
 * Run one resource-service test against the live client over `replies`, with {@link REPO} in context.
 *
 * @category constructors
 */
export const resourceCase = <I, E>(test: ResourceCase<I, E>): void => {
  const { script, layer } = overScript({ service: test.layer, replies: test.replies })
  it.layer(layer, { timeout: "30 seconds" })((it) => {
    it.effect(test.name, () => test.use(script))
  })
}

/**
 * One test of a resource service over recorded fixtures: its name, the service layer, the fixtures and the body,
 * which is handed every call the fixture served.
 *
 * @category models
 */
export interface FixtureCase<I, E> {
  readonly name: string
  readonly layer: Layer.Layer<I, never, GitHubClient>
  readonly fixtures: Fixtures
  readonly use: (requested: ReadonlyArray<RecordedCall>) => Effect.Effect<void, E, I | GitHubClient | Repo>
}

/**
 * Run one resource-service test against `GitHubClient.layerFixture`, with {@link REPO} in context.
 *
 * @category constructors
 */
export const fixtureCase = <I, E>(test: FixtureCase<I, E>): void => {
  const { requested, layer } = overFixtures({ service: test.layer, fixtures: test.fixtures })
  it.layer(layer, { timeout: "30 seconds" })((it) => {
    it.effect(test.name, () => test.use(requested))
  })
}

/**
 * What a scripted run needs: the service's live layer, the replies, and the program.
 *
 * @category models
 */
export interface ScriptRun<Service, A, E> {
  /** The service's live layer, built over the scripted client. */
  readonly service: Layer.Layer<Service, never, GitHubClient>
  /** The replies the scripted transport answers with, in order. */
  readonly replies: ReadonlyArray<Reply>
  /** The program to run against the service and {@link REPO}. */
  readonly effect: Effect.Effect<A, E, Service | GitHubClient | Repo>
}

/**
 * What a scripted run gave back: the program's value, and what the scripted transport recorded.
 *
 * @category models
 */
export interface ScriptRan<A> {
  /** What the program returned. */
  readonly value: A
  /** What the scripted transport recorded. */
  readonly script: ScriptedFetch
}

/**
 * Run a program against a service built over the live client on scripted HTTP, for {@link REPO}.
 *
 * @category constructors
 */
export const runOverScript = Effect.fnUntraced(function* <Service, A, E>(
  given: ScriptRun<Service, A, E>
): Effect.fn.Return<ScriptRan<A>, E> {
  const { script, layer } = overScript(given)
  const value = yield* Layer.build(layer).pipe(
    Effect.flatMap((context) => given.effect.pipe(Effect.provideContext(context))),
    Effect.scoped
  )
  return { value, script }
})

/**
 * What a fixture run needs: the service's live layer, the program, and the recorded responses.
 *
 * @category models
 */
export interface FixtureRun<Service, A, E> {
  /** The service's live layer, built over the fixture client. */
  readonly service: Layer.Layer<Service, never, GitHubClient>
  /** The program to run against the service and {@link REPO}. */
  readonly effect: Effect.Effect<A, E, Service | GitHubClient | Repo>
  /** Recorded single responses, keyed by route. */
  readonly request: NonNullable<GitHubFixtures.Encoded["request"]>
  /** Recorded collections, keyed by route. */
  readonly paginate: NonNullable<GitHubFixtures.Encoded["paginate"]>
}

/**
 * What a fixture run gave back: the program's value, and the calls the fixture served, in order.
 *
 * @category models
 */
export interface FixtureRan<A> {
  /** What the program returned. */
  readonly value: A
  /** Every call the fixture served, in order. */
  readonly requested: ReadonlyArray<RecordedCall>
  /** The route of each served call, in order. */
  readonly routes: ReadonlyArray<string>
}

/**
 * Run a program against a service built over recorded responses, for {@link REPO}.
 *
 * @category constructors
 */
export const runOverFixture = Effect.fnUntraced(function* <Service, A, E>(
  given: FixtureRun<Service, A, E>
): Effect.fn.Return<FixtureRan<A>, E, Scope.Scope> {
  const { requested, layer } = overFixtures({
    service: given.service,
    fixtures: { request: given.request, paginate: given.paginate }
  })
  const context = yield* Layer.build(layer)
  const value = yield* Effect.provideContext(given.effect, context)
  return { value, requested, routes: A.map(requested, (call) => call.route) }
})

/**
 * A runner of programs against one service built over recorded responses: {@link runOverFixture} with the
 * service's layer given once.
 *
 * **Details**
 *
 * Each resource's tests hold one runner, so a test passes only its program and the responses it needs.
 *
 * @category constructors
 */
export const fixtureRunnerFor =
  <Service>(service: Layer.Layer<Service, never, GitHubClient>) =>
  <A, E>(given: Omit<FixtureRun<Service, A, E>, "service">): Effect.Effect<FixtureRan<A>, E, Scope.Scope> =>
    runOverFixture({ service, ...given })

/**
 * Encode each value of a list with one schema, in order: what a test compares a decoded listing against.
 *
 * @category constructors
 */
export const encodedAll = <A, I>(schema: S.ConstraintCodec<A, I>) => {
  const encode = S.encodeEffect(schema)
  return (values: ReadonlyArray<A>): Effect.Effect<ReadonlyArray<I>, S.SchemaError> =>
    Effect.forEach(values, (value) => encode(value), { concurrency: 1 })
}

/**
 * Run `effect` over `layer`, built for this run alone and released when the run ends.
 *
 * **Details**
 *
 * The layer is built in a scope of its own, so a test that needs a layer of its making (a fixture client, a logger
 * that collects warnings) provides it without `Effect.provide`, which would leave the layer's lifetime to the
 * caller's scope.
 *
 * @category combinators
 */
export const overLayer: {
  <I, LE>(layer: Layer.Layer<I, LE>): <A, E>(effect: Effect.Effect<A, E, I>) => Effect.Effect<A, E | LE>
  <A, E, I, LE>(effect: Effect.Effect<A, E, I>, layer: Layer.Layer<I, LE>): Effect.Effect<A, E | LE>
} = dual(2, <A, E, I, LE>(effect: Effect.Effect<A, E, I>, layer: Layer.Layer<I, LE>): Effect.Effect<A, E | LE> =>
  Layer.build(layer).pipe(
    Effect.flatMap((context) => effect.pipe(Effect.provideContext(context))),
    Effect.scoped
  )
)

/**
 * An effect that needs a `Repo` given {@link REPO}, for a double's member checked outside a layer.
 *
 * @category combinators
 */
export const withRepo = <A, E>(effect: Effect.Effect<A, E, Repo>): Effect.Effect<A, E> =>
  effect.pipe(Effect.provideService(Repo, REPO))

/**
 * The message of the defect `effect` dies with once {@link REPO} is provided; the test fails when it does not die.
 *
 * @category getters
 */
export const unstubbedMessage = <A, E>(
  effect: Effect.Effect<A, E, Repo>
): Effect.Effect<string, Exit.Exit<A, E> | S.SchemaError> => effect.pipe(withRepo, defectMessage)

/**
 * The call the scripted transport recorded at `index`; the test fails when there is none.
 *
 * @category getters
 */
export const callAt: {
  (index: number): (self: ScriptedFetch) => Recorded
  (self: ScriptedFetch, index: number): Recorded
} = dual(2, (self: ScriptedFetch, index: number): Recorded => O.getOrThrow(A.get(self.calls, index)))

/**
 * The recorded fixture call at `index`; the test fails when there is none.
 *
 * @category getters
 */
export const requestedAt: {
  (index: number): (self: ReadonlyArray<RecordedCall>) => RecordedCall
  (self: ReadonlyArray<RecordedCall>, index: number): RecordedCall
} = dual(2, (self: ReadonlyArray<RecordedCall>, index: number): RecordedCall => O.getOrThrow(A.get(self, index)))

const SentBody = S.fromJsonString(S.Record(S.String, S.Unknown)).pipe(
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

/**
 * The JSON object a recorded call sent as its body.
 *
 * @category getters
 */
export const sentBody = (call: Recorded): Effect.Effect<{ readonly [x: string]: unknown }, S.SchemaError> =>
  SentBody.decodeUnknownEffect(call.body)

/**
 * An operation expected to fail as a `GitHubError` of one kind, under one operation name.
 *
 * @category models
 */
export interface ExpectedFailure<A> {
  readonly effect: Effect.Effect<A, GitHubError, Repo>
  readonly kind: GitHubErrorKind
  readonly operation: string
}

/**
 * Run `expected.effect`, and assert it fails with the expected kind and operation; it gives the failure back for
 * further assertions.
 *
 * @category constructors
 */
export const assertFailsWith = Effect.fnUntraced(function* <A>(
  expected: ExpectedFailure<A>
): Effect.fn.Return<GitHubError, A, Repo> {
  const error = yield* Effect.flip(expected.effect)
  assert.strictEqual(error.kind, expected.kind)
  assert.strictEqual(error.operation, expected.operation)
  return error
})

/**
 * A value, and the schema that writes it as JSON text and reads it back.
 *
 * @category models
 */
export interface JsonCase<A, I> {
  readonly schema: S.Codec<A, I>
  readonly value: A
}

const jsonText = <A, I>(schema: S.Codec<A, I>) =>
  S.fromJsonString(schema).pipe(
    withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec), encodeEffect: S.encodeEffect(codec) }))
  )

/**
 * Write `json.value` as JSON text through its schema and read it back.
 *
 * @category constructors
 */
export const viaJson = Effect.fnUntraced(function* <A, I>(json: JsonCase<A, I>): Effect.fn.Return<A, S.SchemaError> {
  const codec = jsonText(json.schema)
  const text = yield* codec.encodeEffect(json.value)
  return yield* codec.decodeEffect(text)
})

/**
 * Write `json.value` as JSON text through its schema.
 *
 * @category constructors
 */
export const toJsonText = Effect.fnUntraced(function* <A, I>(
  json: JsonCase<A, I>
): Effect.fn.Return<string, S.SchemaError> {
  return yield* jsonText(json.schema).encodeEffect(json.value)
})
