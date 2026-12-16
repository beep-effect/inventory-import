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
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import type * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import type * as Aggregate from "@alchemy.run/domain/Aggregate"
import type * as Event from "@alchemy.run/domain/Event"
import type * as DomainKey from "@alchemy.run/domain/Key"
import * as DomainProjection from "@alchemy.run/domain/Projection"
import type * as View from "@alchemy.run/domain/View"

import type { NamedProperty } from "./Expression.ts"
import { DomainKind, termOf } from "./Expression.ts"
import { AssertedBy as Stated, withSource } from "./Property.ts"
import type { Ontology, StoreKey } from "./Vocabulary.ts"
import { OntologyDefect } from "./internal/defect.ts"

/** A property's value is stated by an event of the aggregate it is a property of (`Ontology.on`). */
type AssertedBy = Stated & { readonly event: Event.Any }

/** A view with a schema of its state, which a property can be read from. */
type StatefulView = View.Any & { readonly State: S.Top }

/**
 * A property's value is read from the state of a view keyed by what it is a property of. `read` is given the view's
 * state: None when the state's own schema refuses it, else the value it gives, or None when there is no state or it
 * gives none and the value is taken back.
 */
class ReadFrom extends Data.TaggedClass("ReadFrom")<{
  readonly view: View.Any
  readonly read: (state: unknown) => O.Option<O.Option<unknown>>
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
  <W extends StatefulView, V>(
    view: W,
    value: (state: W["State"]["Type"]) => V
  ): <P extends AnyProperty>(self: P & Fits<P, V>) => P
  <P extends AnyProperty, W extends StatefulView, V>(
    self: P & Fits<P, V>,
    view: W,
    value: (state: W["State"]["Type"]) => V
  ): P
} = dual(3, <W extends StatefulView>(self: AnyProperty, view: W, value: (state: W["State"]["Type"]) => unknown) => {
  const isState = S.is(view.State)
  return withSource(
    self,
    new ReadFrom({
      view,
      read: (state) =>
        O.match(O.fromNullishOr(state), {
          onNone: () => O.some(O.none()),
          onSome: (known) => (isState(known) ? O.some(O.fromUndefinedOr(value(known))) : O.none())
        })
    })
  )
})

/**
 * A property of a projection, and where its values come from.
 *
 * @category models
 */
export interface Sourced {
  readonly property: AnyProperty
  readonly source: Source
}

/**
 * A projection that states an ontology's properties from one aggregate or view.
 *
 * @category models
 */
export type FactsProjection<
  Name extends string = string,
  S extends Aggregate.Any | View.Any = Aggregate.Any | View.Any
> = DomainProjection.ProjectionClass<Name, readonly [S], DomainKey.Any, ReadonlyArray<Event.Any>, readonly []> & {
  /** The properties the projection states. */
  readonly properties: ReadonlyArray<AnyProperty>
  /** Where each property's values come from, of this projection's source. */
  readonly sources: () => ReadonlyArray<Sourced>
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
    /** Where each property's values come from, of this projection's source only: other aggregates may state it too. */
    const sources = (): ReadonlyArray<Sourced> =>
      A.flatMap(properties, (property) =>
        A.map(A.filter(A.filter(property.sources, isSource), isOwn), (source) => ({ property, source }))
      )
    const events = (): ReadonlyArray<Event.Any> =>
      A.dedupeWith(
        A.flatMap(sources(), ({ source }) => (source instanceof ReadFrom ? [] : [source.event])),
        (a, b) => a === b
      )
    const source: Aggregate.Any | View.Any = from
    const projection = DomainProjection.make<Name, readonly [S], DomainKey.Any, ReadonlyArray<Event.Any>>(name, () => ({
      from: [from],
      key: isAggregate(source) ? source : source.definition.key,
      on: isAggregate(source) ? events() : emittedBy(source)
    }))
    return Object.assign(projection, { properties, sources })
  }
)

/**
 * One event of a projection's batch, as its handler reads it.
 *
 * @category models
 */
export interface Entry {
  readonly key: unknown
  /** The source event schema checks this value in statedBy before a property reads it. */
  readonly event: unknown
  readonly state: unknown
}

/**
 * A projection whose Layer is made from a handler of its batches of entries: what `Facts.toLayer` and `Lake.toLayer`
 * build. A projection of `@alchemy.run/domain` is one.
 *
 * @category models
 */
export interface Handled<I, E> {
  toLayer<Err, R>(build: Effect.Effect<DomainProjection.Handler<E>, Err, R>): Layer.Layer<I, Err, R>
  toLayer<Err, R>(
    build: Effect.Effect<DomainProjection.Handler<E>, Err, R>,
    options: DomainProjection.Options
  ): Layer.Layer<I, Err, R>
}

/**
 * A projection that says where each of its properties' values come from.
 *
 * @category models
 */
export interface Sourcing {
  readonly sources: () => ReadonlyArray<Sourced>
}

/**
 * The subject an entry is of: an aggregate key is a ref, a schema key the value itself.
 *
 * @category getters
 */
export const subjectOf = (key: unknown): unknown =>
  P.isObjectOrArray(key) ? (P.hasProperty(key, "id") ? key.id : undefined) : key

/**
 * What one property states of an entry.
 *
 * @category models
 */
export interface Statement {
  readonly property: AnyProperty
  /** The value its source gives the entry, or None when it gives none and the property's value is taken back. */
  readonly value: O.Option<unknown>
}

/**
 * What an entry states: each property whose source is the entry's event, or its view's state, with the value it gives.
 * An event or state its own schema refuses states nothing.
 *
 * @category getters
 */
export const statedBy =
  (sources: ReadonlyArray<Sourced>) =>
  (entry: Entry): ReadonlyArray<Statement> =>
    A.filterMap(
      A.filter(sources, ({ source }) => source instanceof ReadFrom || S.is(source.event)(entry.event)),
      Filter.fromPredicateOption(({ property, source }: Sourced) =>
        O.map(source instanceof ReadFrom ? source.read(entry.state) : source.read(entry.event), (value) => ({
          property,
          value
        }))
      )
    )

/**
 * The Layer of a `Facts.Projection`: it writes to the ontology's store, which the Layer requires. The store is the
 * projection's own, so a write it refuses is a defect, and the batch is retried.
 *
 * @category layers
 */
export const toLayer: {
  <Name extends string>(
    ontology: Ontology<Name, any>
  ): <I>(projection: Handled<I, Entry> & Sourcing) => Layer.Layer<I, never, StoreKey<Name>>
  <I, Name extends string>(
    projection: Handled<I, Entry> & Sourcing,
    ontology: Ontology<Name, any>
  ): Layer.Layer<I, never, StoreKey<Name>>
} = dual(
  2,
  <I, Name extends string>(
    projection: Handled<I, Entry> & Sourcing,
    ontology: Ontology<Name, any>
  ): Layer.Layer<I, never, StoreKey<Name>> =>
    projection.toLayer(
      Effect.gen(function* () {
        const store = yield* ontology.Store
        const stated = statedBy(projection.sources())
        /** The writes one entry makes: each property its event states, given its value or taken back. */
        const writesOf = (entry: Entry) =>
          A.map(stated(entry), ({ property, value }) =>
            O.match(value, {
              onNone: () => store.retract(property, subjectOf(entry.key), O.none()),
              onSome: (given) => store.assert(property, subjectOf(entry.key), given)
            })
          )
        return Effect.fn(function* (batch: ReadonlyArray<Entry>): Effect.fn.Return<void> {
          yield* Effect.forEach(
            A.flatMap(batch, writesOf),
            (write) =>
              write.pipe(
                Effect.catchTag("StoreError", (error) =>
                  Effect.die(
                    OntologyDefect.make({ message: "A projection's own store refused a write.", cause: O.some(error) })
                  )
                )
              ),
            { concurrency: 1, discard: true }
          )
        })
      })
    )
)
