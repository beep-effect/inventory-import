/**
 * The SPARQL query service backed by Oxigraph's WebAssembly store: it loads a dataset into a store, runs one SELECT,
 * ASK or CONSTRUCT query over it and reads the answer back into `@beep/rdf` terms. The engine is imported on the first
 * query, never when the module is.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import type * as Oxigraph from "oxigraph"

import * as Rdf from "@beep/rdf/Rdf"
import type { SparqlQueryResult, SparqlQueryServiceShape } from "@beep/semantic-web/services/sparql-query"
import {
  SparqlAskResult,
  SparqlConstructResult,
  SparqlQueryError,
  SparqlQueryProfile,
  SparqlQueryRequest,
  SparqlQueryService,
  SparqlSelectResult
} from "@beep/semantic-web/services/sparql-query"

import { OxigraphSparqlError, OxigraphSparqlErrorReason } from "./Oxigraph.errors.ts"

type OxigraphModule = typeof Oxigraph

type QueryAnswer = ReturnType<Oxigraph.Store["query"]>

type AnswerRow = Extract<QueryAnswer, ReadonlyArray<unknown>>[number]

type Stores = MutableHashMap.MutableHashMap<Rdf.Dataset, Oxigraph.Store>

const driverError =
  (failure: { readonly reason: OxigraphSparqlErrorReason; readonly fallback: string }) =>
  (cause: unknown): OxigraphSparqlError =>
    OxigraphSparqlError.make({
      reason: failure.reason,
      message: P.hasProperty(cause, "message") && P.isString(cause.message) ? cause.message : failure.fallback
    })

const unsupportedResult = (message: string): OxigraphSparqlError =>
  OxigraphSparqlError.make({ reason: "UnsupportedResult", message })

const unsupportedTerm =
  (position: string) =>
  (term: { readonly termType: string }): OxigraphSparqlError =>
    unsupportedResult(`Oxigraph returned a ${term.termType} as ${position}, which an RDF quad cannot hold.`)

const semanticError = (error: OxigraphSparqlError): SparqlQueryError =>
  SparqlQueryError.make({
    reason: OxigraphSparqlErrorReason.is.UnsupportedResult(error.reason) ? "UnsupportedProfile" : "Unimplemented",
    message: error.message
  })

const loadOxigraph: Effect.Effect<OxigraphModule, OxigraphSparqlError> = Effect.tryPromise({
  try: () => import("oxigraph"),
  catch: driverError({ reason: "ImportFailed", fallback: "Failed to import oxigraph WASM package." })
}).pipe(
  Effect.filterOrFail(
    (module) => P.isFunction(module.Store),
    () => OxigraphSparqlError.make({ reason: "AdapterInvariant", message: "Invalid oxigraph module." })
  )
)

/** A named node and a blank node, each written as the engine's own term. */
interface ToNodeArms {
  readonly NamedNode: (value: { readonly value: string }) => ReturnType<OxigraphModule["namedNode"]>
  readonly BlankNode: (value: { readonly value: string }) => ReturnType<OxigraphModule["blankNode"]>
}

const toNodeArms = (module: OxigraphModule): ToNodeArms => ({
  NamedNode: (value) => module.namedNode(value.value),
  BlankNode: (value) => module.blankNode(value.value)
})

const toOxigraphSubject =
  (module: OxigraphModule) =>
  (subject: Rdf.Subject): Oxigraph.Quad_Subject =>
    Rdf.Subject.match(subject, toNodeArms(module))

const toOxigraphLiteral =
  (module: OxigraphModule) =>
  (literal: Rdf.Literal): Oxigraph.Quad_Object =>
    Rdf.LiteralForm.match(literal.form, {
      Simple: () => module.literal(literal.value),
      Typed: (form) => module.literal(literal.value, module.namedNode(form.datatype.value)),
      LangTagged: (form) => module.literal(literal.value, form.language)
    })

const toOxigraphObject =
  (module: OxigraphModule) =>
  (object: Rdf.ObjectTerm): Oxigraph.Quad_Object =>
    Rdf.ObjectTerm.match(object, {
      ...toNodeArms(module),
      Literal: toOxigraphLiteral(module)
    })

const toOxigraphGraph =
  (module: OxigraphModule) =>
  (graph: Rdf.GraphTerm): Oxigraph.Quad_Graph =>
    Rdf.GraphTerm.match(graph, {
      DefaultGraph: () => module.defaultGraph(),
      ...toNodeArms(module)
    })

const toOxigraphQuad =
  (module: OxigraphModule) =>
  (quad: Rdf.Quad): Oxigraph.Quad =>
    module.quad(
      toOxigraphSubject(module)(quad.subject),
      module.namedNode(quad.predicate.value),
      toOxigraphObject(module)(quad.object),
      toOxigraphGraph(module)(quad.graph)
    )

const refusedLiteral = (refused: Rdf.LiteralFormRefused): OxigraphSparqlError =>
  unsupportedResult(`Oxigraph returned a literal with no RDF literal form: datatype ${refused.datatype}.`)

const literalParts = (literal: Oxigraph.Literal): Rdf.LiteralParts.Encoded =>
  Str.isNonEmpty(literal.language)
    ? { value: literal.value, datatype: literal.datatype.value, language: literal.language }
    : { value: literal.value, datatype: literal.datatype.value }

const fromOxigraphLiteral = (literal: Oxigraph.Literal): Result.Result<Rdf.Literal, OxigraphSparqlError> =>
  Rdf.Literal.fromParts(literalParts(literal)).pipe(Result.mapError(refusedLiteral))

/** The arms every reader of a node shares: a named node and a blank node, each read as itself. */
const nodeArms = {
  NamedNode: (value: { readonly value: string }): Result.Result<Rdf.NamedNode, OxigraphSparqlError> =>
    Result.succeed(Rdf.makeNamedNode(value.value)),
  BlankNode: (value: { readonly value: string }): Result.Result<Rdf.BlankNode, OxigraphSparqlError> =>
    Result.succeed(Rdf.makeBlankNode(value.value))
}

/** The default graph, read as itself. */
const readDefaultGraph = (): Result.Result<Rdf.DefaultGraph, OxigraphSparqlError> =>
  Result.succeed(Rdf.DefaultGraph.make({ termType: "DefaultGraph", value: "" }))

const fromOxigraphSubject = (subject: Oxigraph.Quad_Subject): Result.Result<Rdf.Subject, OxigraphSparqlError> =>
  Match.value(subject).pipe(
    Match.discriminatorsExhaustive("termType")({
      ...nodeArms,
      Quad: (value) => Result.fail(unsupportedTerm("a subject")(value)),
      Variable: (value) => Result.fail(unsupportedTerm("a subject")(value))
    })
  )

const fromOxigraphPredicate = (predicate: Oxigraph.Quad_Predicate): Result.Result<Rdf.NamedNode, OxigraphSparqlError> =>
  Match.value(predicate).pipe(
    Match.discriminatorsExhaustive("termType")({
      NamedNode: nodeArms.NamedNode,
      Variable: (value) => Result.fail(unsupportedTerm("a predicate")(value))
    })
  )

const fromOxigraphObject = (object: Oxigraph.Quad_Object): Result.Result<Rdf.ObjectTerm, OxigraphSparqlError> =>
  Match.value(object).pipe(
    Match.discriminatorsExhaustive("termType")({
      ...nodeArms,
      Literal: fromOxigraphLiteral,
      Quad: (value) => Result.fail(unsupportedTerm("an object")(value)),
      Variable: (value) => Result.fail(unsupportedTerm("an object")(value))
    })
  )

const fromOxigraphGraph = (graph: Oxigraph.Quad_Graph): Result.Result<Rdf.GraphTerm, OxigraphSparqlError> =>
  Match.value(graph).pipe(
    Match.discriminatorsExhaustive("termType")({
      ...nodeArms,
      DefaultGraph: readDefaultGraph,
      Variable: (value) => Result.fail(unsupportedTerm("a graph")(value))
    })
  )

const fromOxigraphTerm = (term: Oxigraph.Term): Result.Result<Rdf.Term, OxigraphSparqlError> =>
  Match.value(term).pipe(
    Match.discriminatorsExhaustive("termType")({
      ...nodeArms,
      Literal: fromOxigraphLiteral,
      DefaultGraph: readDefaultGraph,
      Quad: (value) => Result.fail(unsupportedTerm("a binding")(value)),
      Variable: (value) => Result.fail(unsupportedTerm("a binding")(value))
    })
  )

const fromOxigraphQuad = (quad: Oxigraph.Quad): Result.Result<Rdf.Quad, OxigraphSparqlError> =>
  Result.all({
    subject: fromOxigraphSubject(quad.subject),
    predicate: fromOxigraphPredicate(quad.predicate),
    object: fromOxigraphObject(quad.object),
    graph: fromOxigraphGraph(quad.graph)
  }).pipe(
    Result.map(({ subject, predicate, object, graph }) =>
      Rdf.makeQuad(subject, predicate, Rdf.MakeQuadOptionsInput.make({ object, graph }))
    )
  )

// A row of a SELECT answer is a binding of variable names to terms; a CONSTRUCT answer's row is a quad.
const isQuadRow = (row: AnswerRow): row is Oxigraph.Quad => P.hasProperty(row, "termType")

const bindingRow = (row: AnswerRow): Result.Result<Record<string, Rdf.Term>, OxigraphSparqlError> => {
  if (isQuadRow(row)) {
    return Result.fail(unsupportedResult("Oxigraph returned an invalid SELECT binding row."))
  }
  const bound = A.fromIterable(row)
  const entries = A.map(bound, ([variable, value]) =>
    Result.map(fromOxigraphTerm(value), (term) => Tuple.make(variable, term))
  )
  return pipe(entries, Result.all, Result.map(R.fromEntries))
}

const constructedQuad = (row: AnswerRow): Result.Result<Rdf.Quad, OxigraphSparqlError> =>
  isQuadRow(row)
    ? fromOxigraphQuad(row)
    : Result.fail(unsupportedResult("Oxigraph returned a binding row where CONSTRUCT quads were expected."))

const selectResult = (answer: QueryAnswer): Effect.Effect<SparqlSelectResult, OxigraphSparqlError> => {
  if (!A.isArray(answer)) {
    return Effect.fail(unsupportedResult("Oxigraph did not return SELECT bindings."))
  }
  const rows = A.map(answer, bindingRow)
  return pipe(
    rows,
    Result.all,
    Result.map((valid) => SparqlSelectResult.make({ profile: "Select", rows: valid })),
    Effect.fromResult
  )
}

const constructResult = (answer: QueryAnswer): Effect.Effect<SparqlConstructResult, OxigraphSparqlError> => {
  if (!A.isArray(answer)) {
    return Effect.fail(unsupportedResult("Oxigraph did not return CONSTRUCT quads."))
  }
  const quads = A.map(answer, constructedQuad)
  return pipe(
    quads,
    Result.all,
    Result.map((valid) => SparqlConstructResult.make({ profile: "Construct", dataset: Rdf.makeDataset(valid) })),
    Effect.fromResult
  )
}

const askResult = (answer: QueryAnswer): Effect.Effect<SparqlAskResult, OxigraphSparqlError> =>
  P.isBoolean(answer)
    ? Effect.succeed(SparqlAskResult.make({ profile: "Ask", value: answer }))
    : Effect.fail(unsupportedResult("Oxigraph did not return an ASK boolean."))

const loadStore = Effect.fn("Oxigraph.loadStore")(function* (
  dataset: Rdf.Dataset
): Effect.fn.Return<Oxigraph.Store, OxigraphSparqlError> {
  const module = yield* loadOxigraph
  const store = yield* Effect.try({
    try: () => new module.Store(),
    catch: driverError({ reason: "AdapterInvariant", fallback: "Failed to construct Oxigraph store." })
  })
  const toQuad = toOxigraphQuad(module)
  yield* Effect.forEach(
    dataset.quads,
    (quad) =>
      Effect.try({
        try: () => store.add(toQuad(quad)),
        catch: driverError({ reason: "DatasetLoadFailed", fallback: "Failed to load a quad into Oxigraph." })
      }),
    { concurrency: 1, discard: true }
  )
  return store
})

// Each layer keeps the store of the latest dataset it was asked about, so repeated queries over one dataset load it
// once and a long-lived service holds one store, not one per dataset it has seen.
const storeFor =
  (stores: Stores) =>
  (dataset: Rdf.Dataset): Effect.Effect<Oxigraph.Store, OxigraphSparqlError> =>
    stores.pipe(
      MutableHashMap.get(dataset),
      O.match({
        onSome: Effect.succeed,
        onNone: () =>
          loadStore(dataset).pipe(
            Effect.tap((store) =>
              Effect.sync(() => {
                MutableHashMap.clear(stores)
                MutableHashMap.set(stores, dataset, store)
              })
            )
          )
      })
    )

const runQuery =
  (stores: Stores) =>
  (request: SparqlQueryRequest): Effect.Effect<SparqlQueryResult, OxigraphSparqlError> =>
    storeFor(stores)(request.dataset).pipe(
      Effect.flatMap((store) =>
        Effect.try({
          try: () => store.query(request.query, { use_default_graph_as_union: true }),
          catch: driverError({ reason: "QueryFailed", fallback: "Oxigraph failed to execute the SPARQL query." })
        })
      ),
      Effect.flatMap((answer) =>
        SparqlQueryProfile.match(request.profile, {
          Select: (): Effect.Effect<SparqlQueryResult, OxigraphSparqlError> => selectResult(answer),
          Ask: (): Effect.Effect<SparqlQueryResult, OxigraphSparqlError> => askResult(answer),
          Construct: (): Effect.Effect<SparqlQueryResult, OxigraphSparqlError> => constructResult(answer)
        })
      )
    )

/**
 * The SPARQL query service backed by Oxigraph's WebAssembly store.
 *
 * **When to use**
 *
 * Where a program asks for `SparqlQueryService` and needs its queries answered; the contract's own layer refuses
 * every query.
 *
 * **Details**
 *
 * The `oxigraph` package is imported on the first query, so browser and worker bundles can import this layer without
 * starting WebAssembly. Queries see the union of every graph as their default graph. Each build of the layer keeps
 * the store of the latest dataset it was asked about: repeated queries over one dataset load it once, and a new
 * dataset replaces the store instead of adding a second. An answer whose shape does not match the query's profile, or
 * that holds a term an RDF quad cannot (a variable, a quoted triple), fails with `UnsupportedProfile`; any other
 * failure is `Unimplemented`.
 *
 * **Example** (Ask whether a dataset holds a statement)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 *
 * import { OxigraphSparqlQueryServiceLive } from "@beep/oxigraph/OxigraphSparql"
 * import { makeDataset, makeLiteral, makeNamedNode, makeQuad } from "@beep/rdf/Rdf"
 * import { SparqlQueryRequest, SparqlQueryService } from "@beep/semantic-web/services/sparql-query"
 *
 * const alice = makeNamedNode("https://example.test/alice")
 * const dataset = makeDataset([makeQuad(alice, makeNamedNode("https://example.test/name"), makeLiteral("Alice"))])
 * const request = SparqlQueryRequest.make({ query: "ASK { ?s ?p ?o }", profile: "Ask", dataset })
 * const program = SparqlQueryService.use((service) => service.execute(request))
 * Effect.isEffect(program) // => true
 * // The application provides the layer once, where it runs the program.
 * Layer.isLayer(OxigraphSparqlQueryServiceLive) // => true
 * ```
 *
 * @category layers
 */
export const OxigraphSparqlQueryServiceLive: Layer.Layer<SparqlQueryService> = Layer.sync(SparqlQueryService, () => {
  const run = runQuery(MutableHashMap.empty<Rdf.Dataset, Oxigraph.Store>())
  const execute: SparqlQueryServiceShape["execute"] = Effect.fn("OxigraphSparqlQueryService.execute")(function* (
    request: SparqlQueryRequest
  ): Effect.fn.Return<SparqlQueryResult, SparqlQueryError> {
    return yield* run(request).pipe(Effect.mapError(semanticError))
  })
  return SparqlQueryService.of({ execute })
})
