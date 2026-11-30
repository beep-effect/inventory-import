/**
 * A question asked of a graph in memory: the graph is loaded into a fresh Oxigraph store as N-Triples and the query
 * runs. A SELECT comes back as the values of the variables asked for, in the order the query gives them (`ask`); an
 * ASK comes back as its boolean (`askWhether`). Each runner refuses what the other answers, so a SELECT is never read
 * as a yes and an ASK never as an empty table. Oxigraph does no reasoning, so a question answers only from the
 * triples it is given: a type a subclass gives is found only by a query that walks `rdfs:subClassOf*` over a graph
 * that holds the OWL file (decision 27).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import * as oxigraph from "oxigraph"

import { Triple } from "../../src/Graph.schema.ts"

/** A query Oxigraph does not run, or a result that is not the kind the runner answers with. */
export class NotAsked extends S.TaggedError<NotAsked, { readonly brand: unique symbol }>(
  "@inventory/ontology/test/support/ask/NotAsked"
)(
  "NotAsked",
  { reason: S.String.pipe(S.annotateKey({ description: "Why the query could not return the requested result" })) },
  { description: "A query that could not return the requested table or boolean" }
) {}
/** `NotAsked` on the wire. */
export declare namespace NotAsked {
  export interface Encoded {
    readonly _tag: "NotAsked"
    readonly reason: string
  }
}

const isSolution = (value: unknown): value is ReadonlyMap<string, { readonly value: string }> =>
  P.isObject(value) && "get" in value && P.isFunction(value.get)

/** What Oxigraph returns for `query` over `graph`, not yet told apart. */
const run: {
  (query: string): (graph: ReadonlyArray<Triple>) => Effect.Effect<unknown, NotAsked>
  (graph: ReadonlyArray<Triple>, query: string): Effect.Effect<unknown, NotAsked>
} = dual(
  2,
  Effect.fnUntraced(function* (graph: ReadonlyArray<Triple>, query: string): Effect.fn.Return<unknown, NotAsked> {
    const text = A.join(
      A.map(graph, (triple) => `${Triple.lineOf(triple)} .\n`),
      ""
    )
    const refused = (cause: unknown) => NotAsked.make({ reason: String(cause) })
    return yield* Effect.acquireUseRelease(
      Effect.try({ try: () => new oxigraph.Store(), catch: refused }),
      (store) =>
        Effect.try({
          try: (): unknown => {
            store.load(text, { format: "application/n-triples" })
            return store.query(query)
          },
          catch: refused
        }),
      (store) =>
        Effect.sync(() => {
          const dispose = Symbol.dispose in store ? store[Symbol.dispose] : undefined
          if (P.isFunction(dispose)) {
            dispose.call(store)
          }
        })
    )
  })
)

/** The rows a SELECT returns over `graph`: for each solution, the value of each of `variables`, unbound as "". */
export const ask: {
  (
    query: string,
    variables: ReadonlyArray<string>
  ): (graph: ReadonlyArray<Triple>) => Effect.Effect<ReadonlyArray<ReadonlyArray<string>>, NotAsked>
  (
    graph: ReadonlyArray<Triple>,
    query: string,
    variables: ReadonlyArray<string>
  ): Effect.Effect<ReadonlyArray<ReadonlyArray<string>>, NotAsked>
} = dual(
  3,
  Effect.fn("ask")(function* (
    graph: ReadonlyArray<Triple>,
    query: string,
    variables: ReadonlyArray<string>
  ): Effect.fn.Return<ReadonlyArray<ReadonlyArray<string>>, NotAsked> {
    const result = yield* run(graph, query)
    if (!A.isArray(result) || !A.every(result, isSolution)) {
      return yield* NotAsked.make({ reason: "the query returned no table of solutions" })
    }
    return A.map(result, (solution) =>
      A.map(variables, (variable) =>
        O.match(O.fromUndefinedOr(solution.get(variable)), { onNone: () => "", onSome: (term) => term.value })
      )
    )
  })
)

/** The answer an ASK gives over `graph`: true when its pattern has a solution there. */
export const askWhether: {
  (query: string): (graph: ReadonlyArray<Triple>) => Effect.Effect<boolean, NotAsked>
  (graph: ReadonlyArray<Triple>, query: string): Effect.Effect<boolean, NotAsked>
} = dual(
  2,
  Effect.fn("askWhether")(function* (graph: ReadonlyArray<Triple>, query: string): Effect.fn.Return<boolean, NotAsked> {
    const result = yield* run(graph, query)
    if (!P.isBoolean(result)) {
      return yield* NotAsked.make({ reason: "the query returned no boolean: it is not an ASK" })
    }
    return result
  })
)
