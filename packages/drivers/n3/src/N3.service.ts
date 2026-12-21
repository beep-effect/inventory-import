/**
 * {@link N3TurtleCodec} reads Turtle into `@beep/rdf` datasets and writes default-graph datasets
 * in a stable order. {@link N3TurtleCodecLive} provides the N3.js implementation.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type * as N3 from "n3"
import { DataFactory, Parser, Writer } from "n3"

import * as Rdf from "@beep/rdf/Rdf"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { N3TurtleCodecError } from "./N3.errors.ts"
import { $I } from "./internal/identity.ts"

const emptyPrefixMap = (): Rdf.PrefixMap => R.empty()

const PrefixMapWithEmptyDefault = Rdf.PrefixMap.pipe(
  S.withConstructorDefault(Effect.succeed(emptyPrefixMap())),
  S.withDecodingDefaultKey(Effect.succeed<Rdf.PrefixMap.Encoded>(R.empty()))
)

const BoundPrefixLabel = Rdf.PrefixLabel.pipe(
  $I.annotate("BoundPrefixLabel", {
    description: "A prefix label N3 reported that an RDF prefix map can hold."
  }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const ParsedPrefixMap = Rdf.PrefixMap.pipe(
  $I.annotate("ParsedPrefixMap", {
    description: "The prefixes a Turtle source declared, keyed by their labels."
  }),
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
)

/**
 * N3 Turtle parse request.
 *
 * **Details**
 *
 * Turtle source and optional base IRI for {@link N3TurtleCodecShape.parse}.
 * `baseIri`, when given, resolves the relative IRIs of the source.
 *
 * **Example** (Make a parse request)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { N3ParseTurtleRequest } from "@beep/n3/N3"
 *
 * const request = N3ParseTurtleRequest.make({ source: "@prefix ex: <https://example.test/> ." })
 * O.isNone(request.baseIri) // => true
 * ```
 *
 * @see {@link N3ParseTurtleRequest.Encoded} for the source text and optional base IRI
 * @category models
 */
export class N3ParseTurtleRequest extends S.Opaque<N3ParseTurtleRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    source: S.String,
    baseIri: S.OptionFromOptionalKey(S.NonEmptyString).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $I.annotate("N3ParseTurtleRequest", {
      description: "N3 Turtle parse request."
    })
  )
) {}

export declare namespace N3ParseTurtleRequest {
  /**
   * Wire shape of a {@link N3ParseTurtleRequest}.
   *
   * @see {@link N3ParseTurtleRequest} for the schema that decodes an omitted base IRI
   * @category models
   */
  export interface Encoded {
    readonly source: string
    readonly baseIri?: string
  }
}

/**
 * N3 Turtle parse result.
 *
 * **Details**
 *
 * Dataset and prefixes returned by {@link N3TurtleCodecShape.parse}.
 * `prefixes` holds the prefixes the source declared whose labels an RDF prefix map accepts, the default prefix
 * included; it is empty when none was declared.
 *
 * **Example** (Make an empty parse result)
 *
 * ```ts
 * import { N3ParseTurtleResult } from "@beep/n3/N3"
 * import { makeDataset } from "@beep/rdf/Rdf"
 *
 * const result = N3ParseTurtleResult.make({ dataset: makeDataset([]) })
 * result.prefixes // => {}
 * ```
 *
 * @see {@link N3ParseTurtleResult.Encoded} for the dataset and optional prefixes returned by the parser
 * @category models
 */
export class N3ParseTurtleResult extends S.Opaque<N3ParseTurtleResult, { readonly brand: unique symbol }>()(
  S.Struct({
    dataset: Rdf.Dataset,
    prefixes: PrefixMapWithEmptyDefault
  }).pipe(
    $I.annotate("N3ParseTurtleResult", {
      description: "N3 Turtle parse result."
    })
  )
) {}

export declare namespace N3ParseTurtleResult {
  /**
   * Wire shape of a {@link N3ParseTurtleResult}.
   *
   * @see {@link N3ParseTurtleResult} for the schema that decodes the parsed dataset and prefixes
   * @category models
   */
  export interface Encoded {
    readonly dataset: Rdf.Dataset.Encoded
    readonly prefixes?: Rdf.PrefixMap.Encoded
  }
}

/**
 * N3 Turtle serialize request.
 *
 * **Details**
 *
 * Dataset and prefixes for {@link N3TurtleCodecShape.serialize}. A named graph causes a {@link N3TurtleCodecError}.
 * `prefixes` are the prefixes the written Turtle declares and abbreviates with; none when left out.
 *
 * **Example** (Make a serialize request)
 *
 * ```ts
 * import * as HashSet from "effect/HashSet"
 *
 * import { N3SerializeTurtleRequest } from "@beep/n3/N3"
 * import { makeDataset } from "@beep/rdf/Rdf"
 *
 * const request = N3SerializeTurtleRequest.make({ dataset: makeDataset([]) })
 * HashSet.size(request.dataset.quads) // => 0
 * ```
 *
 * @see {@link N3SerializeTurtleRequest.Encoded} for the dataset and optional prefixes sent to the writer
 * @category models
 */
export class N3SerializeTurtleRequest extends S.Opaque<N3SerializeTurtleRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    dataset: Rdf.Dataset,
    prefixes: PrefixMapWithEmptyDefault
  }).pipe(
    $I.annotate("N3SerializeTurtleRequest", {
      description: "N3 Turtle serialize request."
    })
  )
) {}

export declare namespace N3SerializeTurtleRequest {
  /**
   * Wire shape of a {@link N3SerializeTurtleRequest}.
   *
   * @see {@link N3SerializeTurtleRequest} for the schema that decodes the dataset before writing
   * @category models
   */
  export interface Encoded {
    readonly dataset: Rdf.Dataset.Encoded
    readonly prefixes?: Rdf.PrefixMap.Encoded
  }
}

/**
 * N3 Turtle serialize result.
 *
 * **Details**
 *
 * Turtle text returned by {@link N3TurtleCodecShape.serialize}.
 *
 * **Example** (Make a serialize result)
 *
 * ```ts
 * import { N3SerializeTurtleResult } from "@beep/n3/N3"
 *
 * const result = N3SerializeTurtleResult.make({ source: "@prefix ex: <https://example.test/> ." })
 * result.source // => "@prefix ex: <https://example.test/> ."
 * ```
 *
 * @see {@link N3SerializeTurtleResult.Encoded} for the object containing the Turtle text
 * @category models
 */
export class N3SerializeTurtleResult extends S.Opaque<N3SerializeTurtleResult, { readonly brand: unique symbol }>()(
  S.Struct({
    source: S.String
  }).pipe(
    $I.annotate("N3SerializeTurtleResult", {
      description: "N3 Turtle serialize result."
    })
  )
) {}

export declare namespace N3SerializeTurtleResult {
  /**
   * Wire shape of a {@link N3SerializeTurtleResult}.
   *
   * @see {@link N3SerializeTurtleResult} for the schema that decodes the writer’s output
   * @category models
   */
  export interface Encoded {
    readonly source: string
  }
}

/**
 * The operations available through {@link N3TurtleCodec}.
 *
 * @category services
 */
export interface N3TurtleCodecShape {
  /**
   * Read a {@link N3ParseTurtleRequest} into a {@link N3ParseTurtleResult}.
   * Invalid input raises a {@link N3TurtleCodecError} with reason `ParseFailed`.
   */
  readonly parse: (request: N3ParseTurtleRequest) => Effect.Effect<N3ParseTurtleResult, N3TurtleCodecError>
  /**
   * Write a {@link N3SerializeTurtleRequest} as a {@link N3SerializeTurtleResult}.
   * A {@link N3TurtleCodecError} reports `UnsupportedGraph` or `SerializeFailed`.
   */
  readonly serialize: (request: N3SerializeTurtleRequest) => Effect.Effect<N3SerializeTurtleResult, N3TurtleCodecError>
}

const causeMessage =
  (fallback: string) =>
  (cause: unknown): string =>
    P.hasProperty(cause, "message") && P.isString(cause.message) ? cause.message : fallback

const parseMessage = causeMessage("N3 failed to parse Turtle input.")

const serializeMessage = causeMessage("N3 failed to serialize Turtle output.")

const parseFailure = (cause: unknown): N3TurtleCodecError =>
  N3TurtleCodecError.make({ reason: "ParseFailed", message: parseMessage(cause) })

const serializeFailure = (cause: unknown): N3TurtleCodecError =>
  N3TurtleCodecError.make({ reason: "SerializeFailed", message: serializeMessage(cause) })

const unsupportedTerm =
  (position: string) =>
  (termType: string): N3TurtleCodecError =>
    N3TurtleCodecError.make({
      reason: "ParseFailed",
      message: `Unsupported ${position} term type in Turtle input: ${termType}.`
    })

const languageWords = (refused: Rdf.LiteralFormRefused): string =>
  O.match(refused.language, {
    onNone: () => "",
    onSome: (language) => ` with language ${language}`
  })

const refusedLiteral = (refused: Rdf.LiteralFormRefused): N3TurtleCodecError =>
  N3TurtleCodecError.make({
    reason: "ParseFailed",
    message: `Unsupported literal form in Turtle input: datatype ${refused.datatype}${languageWords(refused)}.`
  })

const unsupportedGraph = (graph: Rdf.GraphTerm): N3TurtleCodecError =>
  N3TurtleCodecError.make({
    reason: "UnsupportedGraph",
    message: `Turtle serialization only supports default graph quads; found ${Rdf.serializeTerm(graph)}.`
  })

const literalParts = (literal: N3.Literal): Rdf.LiteralParts.Encoded =>
  Str.isNonEmpty(literal.language)
    ? { value: literal.value, datatype: literal.datatype.value, language: literal.language }
    : { value: literal.value, datatype: literal.datatype.value }

const fromN3Literal = (literal: N3.Literal): Effect.Effect<Rdf.Literal, N3TurtleCodecError> =>
  Rdf.Literal.fromParts(literalParts(literal)).pipe(Result.mapError(refusedLiteral), Effect.fromResult)

const fromN3Subject = (subject: N3.Quad_Subject): Effect.Effect<Rdf.Subject, N3TurtleCodecError> =>
  Match.value(subject).pipe(
    Match.discriminatorsExhaustive("termType")({
      NamedNode: (value) => Effect.succeed(Rdf.makeNamedNode(value.value)),
      BlankNode: (value) => Effect.succeed(Rdf.makeBlankNode(value.value)),
      Variable: (value) => Effect.fail(unsupportedTerm("subject")(value.termType))
    })
  )

const fromN3Predicate = (predicate: N3.Quad_Predicate): Effect.Effect<Rdf.NamedNode, N3TurtleCodecError> =>
  Match.value(predicate).pipe(
    Match.discriminatorsExhaustive("termType")({
      NamedNode: (value) => Effect.succeed(Rdf.makeNamedNode(value.value)),
      Variable: (value) => Effect.fail(unsupportedTerm("predicate")(value.termType))
    })
  )

const fromN3Object = (object: N3.Quad_Object): Effect.Effect<Rdf.ObjectTerm, N3TurtleCodecError> =>
  Match.value(object).pipe(
    Match.discriminatorsExhaustive("termType")({
      NamedNode: (value) => Effect.succeed(Rdf.makeNamedNode(value.value)),
      BlankNode: (value) => Effect.succeed(Rdf.makeBlankNode(value.value)),
      Literal: fromN3Literal,
      Variable: (value) => Effect.fail(unsupportedTerm("object")(value.termType))
    })
  )

const fromN3Graph = (graph: N3.Quad_Graph): Effect.Effect<Rdf.GraphTerm, N3TurtleCodecError> =>
  Match.value(graph).pipe(
    Match.discriminatorsExhaustive("termType")({
      NamedNode: (value) => Effect.succeed(Rdf.makeNamedNode(value.value)),
      BlankNode: (value) => Effect.succeed(Rdf.makeBlankNode(value.value)),
      DefaultGraph: () => Effect.succeed(Rdf.DefaultGraph.make({ termType: "DefaultGraph", value: "" })),
      Variable: (value) => Effect.fail(unsupportedTerm("graph")(value.termType))
    })
  )

const fromN3Quad = Effect.fn("N3.fromN3Quad")(function* (
  quad: N3.Quad
): Effect.fn.Return<Rdf.Quad, N3TurtleCodecError> {
  const subject = yield* fromN3Subject(quad.subject)
  const predicate = yield* fromN3Predicate(quad.predicate)
  const object = yield* fromN3Object(quad.object)
  const graph = yield* fromN3Graph(quad.graph)

  return Rdf.makeQuad(subject, predicate, Rdf.MakeQuadOptionsInput.make({ object, graph }))
})

const toN3Subject = (subject: Rdf.Subject): N3.Quad_Subject =>
  Rdf.Subject.match(subject, {
    NamedNode: (value) => DataFactory.namedNode(value.value),
    BlankNode: (value) => DataFactory.blankNode(value.value)
  })

const toN3Literal = (literal: Rdf.Literal): N3.Quad_Object =>
  Rdf.LiteralForm.match(literal.form, {
    Simple: () => DataFactory.literal(literal.value),
    Typed: (form) => DataFactory.literal(literal.value, DataFactory.namedNode(form.datatype.value)),
    LangTagged: (form) => DataFactory.literal(literal.value, form.language)
  })

const toN3Object = (object: Rdf.ObjectTerm): N3.Quad_Object =>
  Rdf.ObjectTerm.match(object, {
    NamedNode: (value) => DataFactory.namedNode(value.value),
    BlankNode: (value) => DataFactory.blankNode(value.value),
    Literal: toN3Literal
  })

const toN3Graph = (graph: Rdf.GraphTerm): Effect.Effect<N3.Quad_Graph, N3TurtleCodecError> =>
  Rdf.GraphTerm.match(graph, {
    DefaultGraph: () => Effect.succeed(DataFactory.defaultGraph()),
    NamedNode: () => Effect.fail(unsupportedGraph(graph)),
    BlankNode: () => Effect.fail(unsupportedGraph(graph))
  })

const toN3Quad = Effect.fn("N3.toN3Quad")(function* (quad: Rdf.Quad): Effect.fn.Return<N3.Quad, N3TurtleCodecError> {
  const graph = yield* toN3Graph(quad.graph)
  return DataFactory.quad(
    toN3Subject(quad.subject),
    DataFactory.namedNode(quad.predicate.value),
    toN3Object(quad.object),
    graph
  )
})

const byQuadLine: Order.Order<Rdf.Quad> = Order.mapInput(Order.String, Rdf.serializeQuad)

const parserOf = (request: N3ParseTurtleRequest): Parser =>
  O.match(request.baseIri, {
    onNone: () => new Parser({ format: "Turtle" }),
    onSome: (baseIRI) => new Parser({ format: "Turtle", baseIRI })
  })

const writerOf = (request: N3SerializeTurtleRequest): Writer =>
  new Writer({ format: "Turtle", prefixes: request.prefixes })

const endWriter = (writer: Writer): Effect.Effect<string, N3TurtleCodecError> =>
  Effect.callback<string, N3TurtleCodecError>((resume) => {
    writer.end((error, output) => {
      resume(
        O.match(O.fromNullishOr(error), {
          onNone: () => Effect.succeed(P.isString(output) ? output : ""),
          onSome: (cause) => Effect.fail(serializeFailure(cause))
        })
      )
    })
  })

const parseTurtle = Effect.fn("N3.parseTurtle")(function* (
  request: N3ParseTurtleRequest
): Effect.fn.Return<N3ParseTurtleResult, N3TurtleCodecError> {
  const bindings = MutableHashMap.empty<string, string>()
  const quads = yield* Effect.try({
    try: () =>
      parserOf(request).parse(request.source, null, (prefix, prefixNode) => {
        if (BoundPrefixLabel.is(prefix)) MutableHashMap.set(bindings, prefix, prefixNode.value)
      }),
    catch: parseFailure
  })
  const decoded = yield* Effect.forEach(quads, fromN3Quad, { concurrency: 1 })
  const prefixes = yield* ParsedPrefixMap.decodeEffect(R.fromEntries(bindings)).pipe(Effect.mapError(parseFailure))

  return N3ParseTurtleResult.make({ dataset: Rdf.makeDataset(decoded), prefixes })
})

const serializeTurtle = Effect.fn("N3.serializeTurtle")(function* (
  request: N3SerializeTurtleRequest
): Effect.fn.Return<N3SerializeTurtleResult, N3TurtleCodecError> {
  const sorted = request.dataset.quads.pipe(A.sort(byQuadLine))
  const quads = yield* Effect.forEach(sorted, toN3Quad, { concurrency: 1 })
  const writer = yield* Effect.try({
    try: () => {
      const opened = writerOf(request)
      opened.addQuads(quads)
      return opened
    },
    catch: serializeFailure
  })
  const source = yield* endWriter(writer)

  return N3SerializeTurtleResult.make({ source })
})

/**
 * The {@link N3TurtleCodecShape} operations read Turtle into `@beep/rdf` values and write them back.
 * Provide {@link N3TurtleCodecLive} to use N3.js.
 *
 * **Details**
 *
 * Writing sorts the quads by their canonical N-Quads line first, so one set of quads is written byte for byte the same
 * whatever order it was built in. Language tags are lowercased on reading, and a literal with a direction is refused.
 *
 * **Example** (Read one triple)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as HashSet from "effect/HashSet"
 *
 * import { N3ParseTurtleRequest, N3TurtleCodec, N3TurtleCodecLive } from "@beep/n3/N3"
 *
 * const source = '<https://example.test/a> <https://example.test/p> "x" .'
 * const program = N3TurtleCodec.use((codec) => codec.parse(N3ParseTurtleRequest.make({ source })))
 * const parsed = Effect.runSync(program.pipe(Effect.provide(N3TurtleCodecLive)))
 * HashSet.size(parsed.dataset.quads) // => 1
 * ```
 *
 * @category services
 */
export class N3TurtleCodec extends Context.Service<N3TurtleCodec, N3TurtleCodecShape>()($I.id("N3TurtleCodec")) {}

/**
 * The N3.js implementation of {@link N3TurtleCodec}.
 *
 * **Example** (Write an empty dataset)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { N3SerializeTurtleRequest, N3TurtleCodec, N3TurtleCodecLive } from "@beep/n3/N3"
 * import { makeDataset } from "@beep/rdf/Rdf"
 *
 * const request = N3SerializeTurtleRequest.make({ dataset: makeDataset([]) })
 * const program = N3TurtleCodec.use((codec) => codec.serialize(request))
 * Effect.runSync(program.pipe(Effect.provide(N3TurtleCodecLive))).source // => ""
 * ```
 *
 * @category layers
 */
export const N3TurtleCodecLive: Layer.Layer<N3TurtleCodec> = Layer.sync(N3TurtleCodec, () => {
  const parse: N3TurtleCodecShape["parse"] = parseTurtle
  const serialize: N3TurtleCodecShape["serialize"] = serializeTurtle
  return N3TurtleCodec.of({ parse, serialize })
})
