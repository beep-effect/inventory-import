/**
 * An ontology's facts from a `@alchemy.run/domain` model: say which event states each property (`Ontology.on`), or
 * which view's state it is read from (`Facts.readFrom`), and a projection keeps the ontology's store up to date. What a
 * reader must not break: a projection reads only the sources of its own aggregate or view, and a write its store
 * refuses is a named defect, so the batch is retried.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import type * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"

import type * as Aggregate from "@alchemy.run/domain/Aggregate"
import type * as Event from "@alchemy.run/domain/Event"
import * as DomainProjection from "@alchemy.run/domain/Projection"
import type * as View from "@alchemy.run/domain/View"

import type { NamedProperty } from "./Expression.ts"
import { DomainKind, termOf } from "./Expression.ts"
import { AssertedBy as Stated, withSource } from "./Property.ts"
import type { Ontology, StoreKey } from "./Vocabulary.ts"
import { OntologyDefect } from "./internal/defect.ts"

/** A property's value is stated by an event of the aggregate it is a property of (`Ontology.on`). */
type AssertedBy = Stated & { readonly event: Event.Any }

/** A property's value is read from the state of a view keyed by what it is a property of. */
class ReadFrom extends Data.TaggedClass("ReadFrom")<{
  readonly view: View.Any
  readonly value: (state: never) => unknown
}> {}

type Source = AssertedBy | ReadFrom

const isSource = (u: unknown): u is Source => u instanceof Stated || u instanceof ReadFrom

const isAggregate = (source: Aggregate.Any | View.Any): source is Aggregate.Any => DomainKind.is.Aggregate(source.kind)

type AnyProperty = NamedProperty<string, any, any>

/** Refuses a value that is not of the property's range. */
type Fits<P extends AnyProperty, V> = [Exclude<V, undefined>] extends [P["Range"]] ? unknown : never

/**
 * The property is read from a view's state: after each event the view emits, the view's key has the value `value`
 * returns of its state, or no value when it returns `undefined`. Use it for what must be computed, such as a total. A
 * view that declares its own `events` is read only when it emits one.
 *
 * **Example** (An account's outflow today, from the view that sums it)
 *
 * ```ts
 * export class OutflowToday extends Ontology.Property("OutflowToday", Account, Cents).pipe(
 *   Ontology.functional,
 *   Facts.readFrom(DailyOutflow, (state) => state.total)
 * ) {}
 * ```
 *
 * @category combinators
 */
export const readFrom: {
  <W extends View.Any, V>(
    view: W,
    value: (state: View.StateOf<W>) => V
  ): <P extends AnyProperty>(self: P & Fits<P, V>) => P
  <P extends AnyProperty, W extends View.Any, V>(self: P & Fits<P, V>, view: W, value: (state: View.StateOf<W>) => V): P
} = dual(3, (self: AnyProperty, view: View.Any, value: (state: never) => unknown) =>
  withSource(self, new ReadFrom({ view, value }))
)

type KeyOf<S> = S extends Aggregate.Any ? S : S extends View.Any ? View.KeyOf<S> : never

/**
 * A projection that states an ontology's properties from one aggregate or view.
 *
 * @category models
 */
export type FactsProjection<
  Name extends string = string,
  S extends Aggregate.Any | View.Any = Aggregate.Any | View.Any
> = DomainProjection.ProjectionClass<Name, readonly [S], KeyOf<S>, ReadonlyArray<Event.Any>, readonly []> & {
  /** The properties the projection states. */
  readonly properties: ReadonlyArray<AnyProperty>
  /** Where each property's values come from, of this projection's source. */
  readonly sources: () => ReadonlyArray<{
    readonly property: AnyProperty
    readonly source: Source
  }>
}

/** The events a view hands on: the ones it declares, or else every one it applies. */
const emittedBy = (view: View.Any): ReadonlyArray<Event.Any> =>
  A.match(A.flatten(A.fromNullishOr(view.definition.events)), {
    onNonEmpty: (declared): ReadonlyArray<Event.Any> => declared,
    onEmpty: () => {
      const applied = A.flatMap(A.fromNullishOr(view.definition.evolve), R.keys)
      const from = (source: Aggregate.Any | View.Any): ReadonlyArray<Event.Any> =>
        isAggregate(source) ? source.definition.events : emittedBy(source)
      return A.filter(A.flatMap(view.definition.from, from), (event) => A.contains(applied, event.tag))
    }
  })

/**
 * A projection that keeps properties up to date from one aggregate, or one view: for each event, it states the value
 * each property's `on` or `readFrom` gives. List it in the model's `projections`, and provide its Layer with
 * `Facts.toLayer`.
 *
 * **Example** (The facts an account's events state)
 *
 * ```ts
 * export class AccountFacts extends Facts.Projection("AccountFacts", {
 *   from: Account,
 *   properties: [HeldBy, Balance]
 * }) {}
 *
 * export const AccountFactsLive = Facts.toLayer(AccountFacts, BankOntology)
 * ```
 *
 * @category constructors
 */
export const Projection: {
  <S extends Aggregate.Any | View.Any>(given: {
    readonly from: S
    readonly properties: ReadonlyArray<AnyProperty>
  }): <const Name extends string>(name: Name) => FactsProjection<Name, S>
  <const Name extends string, S extends Aggregate.Any | View.Any>(
    name: Name,
    given: { readonly from: S; readonly properties: ReadonlyArray<AnyProperty> }
  ): FactsProjection<Name, S>
} = dual(
  2,
  <const Name extends string, S extends Aggregate.Any | View.Any>(
    name: Name,
    given: { readonly from: S; readonly properties: ReadonlyArray<AnyProperty> }
  ): FactsProjection<Name, S> => {
    const { from } = given
    const properties = A.map(given.properties, (p): AnyProperty => termOf(p))
    const isOwn = (source: Source): boolean =>
      source instanceof ReadFrom
        ? source.view === from
        : isAggregate(from) && A.contains(from.definition.events, source.event)
    // A property may also be stated by other aggregates: only this source's are read here.
    const sources = (): ReadonlyArray<{ readonly property: AnyProperty; readonly source: Source }> =>
      A.flatMap(properties, (property) =>
        A.map(A.filter(A.filter(property.sources, isSource), isOwn), (source) => ({ property, source }))
      )
    const events = (): ReadonlyArray<Event.Any> =>
      A.dedupeWith(
        A.flatMap(sources(), ({ source }) => (source instanceof ReadFrom ? [] : [source.event])),
        (a, b) => a === b
      )
    const projection = DomainProjection.make(name, () => ({
      from: [from],
      key: (isAggregate(from) ? from : from.definition.key) as never,
      on: isAggregate(from) ? events() : emittedBy(from)
    })) as unknown as FactsProjection<Name, S>
    return Object.assign(projection, { properties, sources })
  }
)

/** One event of a projection's batch, as its handler reads it. */
interface Entry {
  readonly key: unknown
  readonly event: { readonly _tag: string }
  readonly state: unknown
}

/** The subject an entry is of: an aggregate key is a ref, a schema key the value itself. */
const subjectOf = (key: unknown): unknown =>
  P.isObjectOrArray(key) ? (P.hasProperty(key, "id") ? key.id : undefined) : key

/**
 * The Layer of a `Facts.Projection`: it writes to the ontology's store, which the Layer requires.
 *
 * @category layers
 */
export const toLayer: {
  <Name extends string>(
    ontology: Ontology<Name, any>
  ): <
    P extends DomainProjection.Any & {
      readonly sources: FactsProjection["sources"]
      readonly toLayer: (build: never) => unknown
    }
  >(
    projection: P
  ) => Layer.Layer<DomainProjection.Identifier<P>, never, StoreKey<Name>>
  <
    P extends DomainProjection.Any & {
      readonly sources: FactsProjection["sources"]
      readonly toLayer: (build: never) => unknown
    },
    Name extends string
  >(
    projection: P,
    ontology: Ontology<Name, any>
  ): Layer.Layer<DomainProjection.Identifier<P>, never, StoreKey<Name>>
} = dual(
  2,
  <
    P extends DomainProjection.Any & {
      readonly sources: FactsProjection["sources"]
      readonly toLayer: (build: never) => unknown
    },
    Name extends string
  >(
    projection: P,
    ontology: Ontology<Name, any>
  ) =>
    (projection as unknown as FactsProjection).toLayer(
      Effect.gen(function* () {
        const store = yield* ontology.Store
        const sources = projection.sources()
        /** The writes one entry makes: each property its event states, given its value or taken back. */
        const writesOf = ({ event, key, state }: Entry) =>
          A.map(
            A.filter(sources, ({ source }) => source instanceof ReadFrom || source.event.tag === event._tag),
            ({ property, source }) => {
              const value =
                source instanceof ReadFrom
                  ? O.flatMap(O.fromNullishOr(state), (known) => O.fromUndefinedOr(source.value(known as never)))
                  : O.fromUndefinedOr(source.value(event as never))
              return O.match(value, {
                onNone: () => store.retract(property, subjectOf(key), O.none()),
                onSome: (given) => store.assert(property, subjectOf(key), given)
              })
            }
          )
        return Effect.fn(function* (batch: ReadonlyArray<Entry>): Effect.fn.Return<void> {
          yield* Effect.forEach(
            A.flatMap(batch, writesOf),
            (write) =>
              // The store is this projection's own: a write it refuses is a defect, and is retried.
              write.pipe(
                Effect.catchTag("StoreError", (error) =>
                  Effect.die(
                    OntologyDefect.make({ message: "A projection's own store refused a write.", cause: O.some(error) })
                  )
                )
              ),
            { concurrency: 1, discard: true }
          )
        }) as never
      })
    ) as Layer.Layer<DomainProjection.Identifier<P>, never, StoreKey<Name>>
)
