/**
 * Attributed operation runs: every run of a wrapped {@link Operation} records one `prov:Activity`, on success and on
 * a typed failure.
 *
 * **Details**
 *
 * {@link withActivity} is a Writer: it mints the activity id from the start-time facts before the run, provides
 * {@link CurrentActivity} to the run, and returns the value with a one-record log, or fails with a
 * {@link LoggedFailure} that still carries the failed record. {@link composeLogged} joins two logged arrows: the
 * downstream run starts no earlier than every upstream activity ended, through {@link ActivityFloor}, so a generated
 * entity is never used before it was generated, under any clock.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Reducer from "effect/Reducer"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Digest from "effect/crypto/Digest"

import { ActivityOutcome, ActivityRecord } from "@beep/jsonc/ActivityRecord"
import { ActivityStart, ActivityStartFields, mintActivityId } from "@beep/jsonc/ActivityStart"
import type { PreimageMintError } from "@beep/jsonc/Mint"
import * as Span from "@beep/observability/Span"
import type { TermIri } from "@beep/rdf/Term"
import type { ActivityId, ContentHash } from "@beep/schema/ContentHash"

import {
  ActivityGeneratedCountAttribute,
  ActivityIdAttribute,
  ActivityOutcomeAttribute,
  ActivityUsedCountAttribute,
  OperationTermAttribute
} from "./NlpProcessingInstruments.schema.ts"
import type { Operation } from "./Operation.ts"
import { $I } from "./internal/identity.ts"

/**
 * The start-time facts an attributed run states
 *
 * **Details**
 *
 * Its pin, its prompt digest and the entities it reads. The operation term and the start time come from the arrow
 * and the clock, so a caller cannot state either.
 *
 * **Example** (State the facts of an engine run)
 *
 * ```ts
 * import * as HashSet from "effect/HashSet"
 * import * as O from "effect/Option"
 *
 * import { ActivityPin } from "@beep/jsonc/ActivityStart"
 * import { ActivityFacts } from "@beep/nlp-processing/Activity"
 *
 * const facts = ActivityFacts.make({
 *   pin: ActivityPin.cases.Engine.make({ engine: "wink", edition: "1.0.0" }),
 *   promptDigest: O.none(),
 *   used: HashSet.empty()
 * })
 *
 * HashSet.size(facts.used)
 * // => 0
 * ```
 *
 * @see {@link ActivityFacts.Encoded} for fields such as `pin` and `promptDigest`
 * @category models
 */
export class ActivityFacts extends S.Opaque<ActivityFacts, { readonly brand: unique symbol }>()(
  S.Struct({
    pin: ActivityStartFields.pin,
    promptDigest: ActivityStartFields.promptDigest,
    used: ActivityStartFields.used
  }).pipe($I.annotate("ActivityFacts", { description: "The start-time facts an attributed run states" }))
) {}

export declare namespace ActivityFacts {
  /**
   * `ActivityFacts` as it is encoded.
   *
   * @see {@link ActivityFacts} for the schema that checks fields such as `pin` and `promptDigest`
   * @category models
   */
  export interface Encoded {
    readonly pin:
      | { readonly _tag: "Engine"; readonly engine: string; readonly edition: string }
      | { readonly _tag: "Model"; readonly model: string; readonly version: string }
    readonly promptDigest?: `sha256:${string}`
    readonly used: ReadonlyArray<`sha256:${string}`>
  }
}

/**
 * How {@link withActivity} reads an operation's facts and the entities its output generated.
 *
 * @category models
 */
export interface ActivityDescriptor<A, B, EF = never, RF = never> {
  readonly facts: (input: A) => Effect.Effect<ActivityFacts, EF, RF>
  readonly generated: (output: B) => Iterable<ContentHash>
}

/**
 * What a run reads of the activity it executes under: its id, its start, and a clock that never goes back.
 *
 * **Details**
 *
 * `stamp` reads the clock and returns a time no earlier than the activity's start or any earlier stamp, recording
 * it, so stamps within one activity never decrease. A run reads its generation times through `stamp`.
 *
 * @category services
 */
export interface CurrentActivityShape {
  readonly id: ActivityId
  readonly stamp: Effect.Effect<DateTime.Utc>
  readonly start: ActivityStart
}

/**
 * The activity a wrapped run executes under; only {@link withActivity} provides it.
 *
 * @category services
 */
export class CurrentActivity extends Context.Service<CurrentActivity, CurrentActivityShape>()(
  $I.id("CurrentActivity")
) {}

/**
 * The earliest time the next attributed run may start; `None` by default.
 *
 * **Example** (Read the default floor)
 *
 * ```ts
 * import * as Context from "effect/Context"
 * import * as O from "effect/Option"
 *
 * import { ActivityFloor } from "@beep/nlp-processing/Activity"
 *
 * Context.empty().pipe(Context.get(ActivityFloor), O.isNone)
 * // => true
 * ```
 *
 * @category services
 */
export const ActivityFloor = Context.Reference<O.Option<DateTime.Utc>>($I.id("ActivityFloor"), {
  defaultValue: O.none
})

/**
 * The schema of a value paired with the activities that produced it; its type, `Logged<B>`, is that pair.
 *
 * **Details**
 *
 * The schema is unnamed: a caller that publishes it names it in its own declaration.
 *
 * **Example** (Build a logged number schema)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { Logged } from "@beep/nlp-processing/Activity"
 *
 * Logged(S.Finite).fields.value === S.Finite
 * // => true
 * ```
 *
 * @category constructors
 */
export const Logged = <Value extends S.Top>(value: Value) => S.Struct({ value, activities: S.HashSet(ActivityRecord) })

export type Logged<B> = S.Struct.Type<{
  readonly value: S.Codec<B>
  readonly activities: S.HashSet<typeof ActivityRecord>
}>

/**
 * The schema of a logged failure: the typed error and the activities that started, the failed one included; its
 * type, `LoggedFailure<E>`, is that typed failure with its activities.
 *
 * **Details**
 *
 * The schema is unnamed: a caller that publishes it names it in its own declaration.
 *
 * **Example** (Build a logged failure schema)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { LoggedFailure } from "@beep/nlp-processing/Activity"
 *
 * LoggedFailure(S.String).fields.error === S.String
 * // => true
 * ```
 *
 * @category constructors
 */
export const LoggedFailure = <Error extends S.Top>(error: Error) =>
  S.TaggedStruct("LoggedFailure", { error, activities: S.HashSet(ActivityRecord) })

export type LoggedFailure<E> = S.Struct.Type<{
  readonly _tag: S.Literal<"LoggedFailure">
  readonly error: S.Codec<E>
  readonly activities: S.HashSet<typeof ActivityRecord>
}>

const AnyLoggedFailure = LoggedFailure(S.Any)

const loggedFailure = <E>(parts: {
  readonly error: E
  readonly activities: HashSet.HashSet<ActivityRecord>
}): LoggedFailure<E> => AnyLoggedFailure.make({ error: parts.error, activities: parts.activities })

/**
 * Joins activity logs by set union.
 *
 * **Example** (Join two empty logs)
 *
 * ```ts
 * import * as HashSet from "effect/HashSet"
 *
 * import { ActivityLogReducer } from "@beep/nlp-processing/Activity"
 *
 * HashSet.size(ActivityLogReducer.combine(HashSet.empty(), HashSet.empty()))
 * // => 0
 * ```
 *
 * @category combinators
 */
export const ActivityLogReducer: Reducer.Reducer<HashSet.HashSet<ActivityRecord>> = Reducer.make<
  HashSet.HashSet<ActivityRecord>
>((self, that) => HashSet.union(self, that), HashSet.empty())

const unstarted = <E>(error: E): LoggedFailure<E> => loggedFailure({ error, activities: HashSet.empty() })

const latestEnd = (activities: HashSet.HashSet<ActivityRecord>): O.Option<DateTime.Utc> =>
  HashSet.reduce(activities, O.none<DateTime.Utc>(), (latest, record) =>
    latest.pipe(O.match({ onNone: () => record.ended, onSome: DateTime.max(record.ended) }), O.some)
  )

/**
 * Wrap an operation so every run records one `prov:Activity`.
 *
 * **Details**
 *
 * The facts and the id come before the run; their failures carry an empty log. The run's typed failure carries the
 * `Failed` record; a defect or an interruption records nothing. `ended` is no earlier than `started` or any stamp, so
 * a clock that steps backwards never fails a run. The run's span, `Operation.run`, carries the operation term, the
 * activity id, how many entities the run used and generated, and how it ended.
 *
 * **Example** (Attribute a counting run)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as HashSet from "effect/HashSet"
 * import * as O from "effect/Option"
 *
 * import { ActivityPin } from "@beep/jsonc/ActivityStart"
 * import { ActivityFacts, withActivity } from "@beep/nlp-processing/Activity"
 * import { pure } from "@beep/nlp-processing/Operation"
 * import { iri } from "@beep/rdf/Registry"
 * import { TermIri } from "@beep/rdf/Term"
 *
 * const count = pure({ name: TermIri.make(iri("operation:Tokenize")), f: (text: string) => text.length })
 * const attributed = withActivity<string, number>({
 *   facts: () =>
 *     Effect.succeed(
 *       ActivityFacts.make({
 *         pin: ActivityPin.cases.Engine.make({ engine: "wink", edition: "1.0.0" }),
 *         promptDigest: O.none(),
 *         used: HashSet.empty()
 *       })
 *     ),
 *   generated: () => []
 * })(count)
 *
 * attributed.name === count.name
 * // => true
 * ```
 *
 * @category combinators
 */
export const withActivity =
  <A, B, EF = never, RF = never>(descriptor: ActivityDescriptor<A, B, EF, RF>) =>
  <E, R>(
    operation: Operation<A, B, E, R>
  ): Operation<
    A,
    Logged<B>,
    LoggedFailure<E | EF | PreimageMintError>,
    Exclude<R, CurrentActivity> | RF | Digest.Digest
  > => ({
    name: operation.name,
    run: Effect.fn("Operation.run")(function* (
      input: A
    ): Effect.fn.Return<
      Logged<B>,
      LoggedFailure<E | EF | PreimageMintError>,
      Exclude<R, CurrentActivity> | RF | Digest.Digest
    > {
      const facts = yield* Effect.mapError(descriptor.facts(input), unstarted)
      const floor = yield* ActivityFloor
      const now = yield* DateTime.now
      const started = O.match(floor, { onNone: () => now, onSome: DateTime.max(now) })
      const start = ActivityStart.make({
        operation: operation.name,
        pin: facts.pin,
        promptDigest: facts.promptDigest,
        used: facts.used,
        started
      })
      const id = yield* Effect.mapError(mintActivityId(start), unstarted)
      const lastStamp = yield* Ref.make(started)
      const stamp = Effect.flatMap(DateTime.now, (at) => Ref.updateAndGet(lastStamp, DateTime.max(at)))
      const result = yield* Effect.suspend(() => operation.run(input)).pipe(
        Effect.provideService(CurrentActivity, CurrentActivity.of({ id, start, stamp })),
        Effect.result
      )
      const ended = yield* stamp
      const record = ActivityRecord.make({
        id,
        start,
        generated: Result.match(result, {
          onFailure: () => HashSet.empty<ContentHash>(),
          onSuccess: (value) => HashSet.fromIterable(descriptor.generated(value))
        }),
        ended,
        outcome: Result.isSuccess(result) ? ActivityOutcome.Enum.Completed : ActivityOutcome.Enum.Failed
      })
      yield* Span.note({
        [OperationTermAttribute]: operation.name,
        [ActivityIdAttribute]: record.id,
        [ActivityUsedCountAttribute]: HashSet.size(start.used),
        [ActivityGeneratedCountAttribute]: HashSet.size(record.generated),
        [ActivityOutcomeAttribute]: record.outcome
      })
      const activities = HashSet.make(record)
      return yield* Result.match(result, {
        onFailure: (error) => Effect.fail(loggedFailure({ error, activities })),
        onSuccess: (value) => Effect.succeed<Logged<B>>({ value, activities })
      })
    })
  })

/**
 * Compose two logged arrows: run `f`, then `g` on its value no earlier than every activity of `f` ended, and join
 * both logs.
 *
 * **Details**
 *
 * A failure of `g` carries `f`'s log joined with its own. The composite is a derived view: it takes the name given
 * and records no activity of its own.
 *
 * @category combinators
 */
export const composeLogged: {
  /**
   * Data-last: the downstream arrow and the composite's name first, for a pipe.
   *
   * **Example** (Chain two attributed steps, in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import * as HashSet from "effect/HashSet"
   * import * as O from "effect/Option"
   *
   * import { ActivityPin } from "@beep/jsonc/ActivityStart"
   * import { ActivityFacts, composeLogged, withActivity } from "@beep/nlp-processing/Activity"
   * import { pure } from "@beep/nlp-processing/Operation"
   * import { iri } from "@beep/rdf/Registry"
   * import { TermIri } from "@beep/rdf/Term"
   *
   * const attribute = withActivity<string, string>({
   *   facts: () =>
   *     Effect.succeed(
   *       ActivityFacts.make({
   *         pin: ActivityPin.cases.Engine.make({ engine: "wink", edition: "1.0.0" }),
   *         promptDigest: O.none(),
   *         used: HashSet.empty()
   *       })
   *     ),
   *   generated: () => []
   * })
   * const trim = attribute(pure({ name: TermIri.make(iri("operation:Trim")), f: (text: string) => text }))
   * const exclaim = attribute(pure({ name: TermIri.make(iri("operation:Tokenize")), f: (text: string) => `${text}!` }))
   *
   * pipe(trim, composeLogged(exclaim, trim.name)).name === trim.name
   * // => true
   * ```
   */
  <B, C, E, R>(
    g: Operation<B, Logged<C>, LoggedFailure<E>, R>,
    name: TermIri
  ): <A>(f: Operation<A, Logged<B>, LoggedFailure<E>, R>) => Operation<A, Logged<C>, LoggedFailure<E>, R>
  /**
   * Data-first: both arrows and the composite's name.
   *
   * **Example** (Chain two attributed steps)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as HashSet from "effect/HashSet"
   * import * as O from "effect/Option"
   *
   * import { ActivityPin } from "@beep/jsonc/ActivityStart"
   * import { ActivityFacts, composeLogged, withActivity } from "@beep/nlp-processing/Activity"
   * import { pure } from "@beep/nlp-processing/Operation"
   * import { iri } from "@beep/rdf/Registry"
   * import { TermIri } from "@beep/rdf/Term"
   *
   * const attribute = withActivity<string, string>({
   *   facts: () =>
   *     Effect.succeed(
   *       ActivityFacts.make({
   *         pin: ActivityPin.cases.Engine.make({ engine: "wink", edition: "1.0.0" }),
   *         promptDigest: O.none(),
   *         used: HashSet.empty()
   *       })
   *     ),
   *   generated: () => []
   * })
   * const trim = attribute(pure({ name: TermIri.make(iri("operation:Trim")), f: (text: string) => text }))
   * const exclaim = attribute(pure({ name: TermIri.make(iri("operation:Tokenize")), f: (text: string) => `${text}!` }))
   *
   * composeLogged(trim, exclaim, exclaim.name).name === exclaim.name
   * // => true
   * ```
   */
  <A, B, C, E, R>(
    f: Operation<A, Logged<B>, LoggedFailure<E>, R>,
    g: Operation<B, Logged<C>, LoggedFailure<E>, R>,
    name: TermIri
  ): Operation<A, Logged<C>, LoggedFailure<E>, R>
} = dual(
  3,
  <A, B, C, E, R>(
    f: Operation<A, Logged<B>, LoggedFailure<E>, R>,
    g: Operation<B, Logged<C>, LoggedFailure<E>, R>,
    name: TermIri
  ): Operation<A, Logged<C>, LoggedFailure<E>, R> => ({
    name,
    run: (input) =>
      Effect.flatMap(
        Effect.suspend(() => f.run(input)),
        (first) => {
          const downstream = Effect.suspend(() => g.run(first.value))
          const floored = first.activities.pipe(
            latestEnd,
            O.match({
              onNone: () => downstream,
              onSome: (floor) => Effect.provideService(downstream, ActivityFloor, O.some(floor))
            })
          )
          return Effect.mapBoth(floored, {
            onFailure: (failure): LoggedFailure<E> =>
              loggedFailure({
                error: failure.error,
                activities: ActivityLogReducer.combine(first.activities, failure.activities)
              }),
            onSuccess: (second): Logged<C> => ({
              value: second.value,
              activities: ActivityLogReducer.combine(first.activities, second.activities)
            })
          })
        }
      )
  })
)
