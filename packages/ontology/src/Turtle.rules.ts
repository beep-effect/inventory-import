/**
 * Reads a Turtle text with `n3`'s parser (decision 26): as what it states, blank nodes kept, for the gate that says
 * which constructs a generated file may hold; and as a graph, for the hand-written part of a fixture and for the
 * re-parse of what the writer wrote (report 14 sections 4.4, 6.2 and 6.3).
 *
 * **Details**
 *
 * Do not break: the parser is used only to read. No file is written through it, so that reading a file back runs
 * other code than writing it did. A text that does not parse is a `TurtleRefused` that carries the parser's own
 * words, the line among them; a blank node read as a graph is refused, never left out.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import * as N3 from "n3"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Iri, IriNode, ObjectNode, Triple } from "./Graph.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * A Turtle text that cannot be read.
 *
 * **Details**
 *
 * A Turtle text that cannot be read: it does not parse, or it is asked for as a graph and states something a graph
 * here never has.
 *
 * @see {@link TurtleRefused.Encoded} for the `_tag` and `reason` fields
 * @category errors
 */
export class TurtleRefused extends S.TaggedError<TurtleRefused, { readonly brand: unique symbol }>(
  $I.id("TurtleRefused")
)(
  "TurtleRefused",
  { reason: S.String.pipe(S.annotateKey({ description: "What the text holds that cannot be read, in one sentence" })) },
  { description: "A Turtle text that cannot be read." }
) {
  /** Translate the Turtle parser's rejection without changing the diagnostic. */
  static readonly fromParseError = (cause: unknown) =>
    TurtleRefused.make({ reason: `the text does not parse: ${Formatter.format(cause)}` })

  /** Translate an invalid parsed triple into the graph's diagnostic. */
  static readonly mapTripleDecodeError = Effect.mapError((cause: S.SchemaError) =>
    TurtleRefused.make({ reason: `the text states something no graph here holds: ${Formatter.format(cause)}` })
  )
}
export declare namespace TurtleRefused {
  /**
   * `TurtleRefused` on the wire.
   *
   * @see {@link TurtleRefused} for the schema that checks the `_tag` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TurtleRefused"
    readonly reason: string
  }
}

const ParsedKind = LiteralKit([...ObjectNode.discriminants, "Blank"]).pipe(
  $I.annotate("ParsedKind", { description: "A graph node or an unnamed Turtle node" })
)

/**
 * A node with no name of its own
 *
 * **Details**
 *
 * A node with no name of its own: Turtle's `[]`, `_:b` and the cells of a `( … )` list.
 *
 * @see {@link BlankNode.Encoded} for the `kind` and `id` fields
 * @category models
 */
export class BlankNode extends S.Opaque<BlankNode, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Blank"),
    id: S.String.pipe(S.annotateKey({ description: "The parser's label for it, meaningful within one text only" }))
  }).pipe($I.annotate("BlankNode", { description: "A node with no name of its own" }))
) {}
export declare namespace BlankNode {
  /**
   * `BlankNode` on the wire.
   *
   * @see {@link BlankNode} for the schema that checks the `kind` and `id` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Blank"
    readonly id: string
  }
}

const ParsedSubject = ParsedKind.pick(["Iri", "Blank"])
  .mapMembers(() =>
    Tuple.make(
      IriNode.annotateKey({ description: "A named subject" }).pipe(S.Opaque<IriNode>()),
      BlankNode.annotateKey({ description: "An unnamed subject" }).pipe(S.Opaque<BlankNode>())
    )
  )
  .pipe(
    S.toTaggedUnion("kind"),
    $I.annotate("ParsedSubject", { description: "An IRI or blank node in subject position" })
  )

/**
 * A subject or an object as a Turtle text states it
 *
 * **Details**
 *
 * An object as a Turtle text states it: one of a graph's three, or a blank node.
 *
 * @see {@link ParsedNode.Encoded} for the input alternatives `ObjectNode.Encoded` and `BlankNode.Encoded`
 * @category models
 */
export const ParsedNode = ParsedKind.mapMembers(() =>
  Tuple.make(
    ...ObjectNode.members,
    BlankNode.annotateKey({ description: "An unnamed object" }).pipe(S.Opaque<BlankNode>())
  )
).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("ParsedNode", { description: "A subject or an object as a Turtle text states it" })
)
export type ParsedNode = typeof ParsedNode.Type
export declare namespace ParsedNode {
  /**
   * `ParsedNode` on the wire.
   *
   * @see {@link ParsedNode} for the schema that distinguishes the cases `ObjectNode.Encoded` and `BlankNode.Encoded`
   * @category models
   */
  export type Encoded = ObjectNode.Encoded | BlankNode.Encoded
}

/**
 * One statement of a Turtle text
 *
 * **Details**
 *
 * One statement of a Turtle text, before anything is refused.
 *
 * @see {@link ParsedTriple.Encoded} for fields such as `subject` and `predicate`
 * @category models
 */
export class ParsedTriple extends S.Opaque<ParsedTriple, { readonly brand: unique symbol }>()(
  S.Struct({
    subject: ParsedSubject.pipe(S.annotateKey({ description: "What the statement is about: an IRI or a blank node" })),
    predicate: Iri.pipe(S.annotateKey({ description: "The property it states" })),
    object: ParsedNode.pipe(S.annotateKey({ description: "The thing, value, words or blank node it states" }))
  }).pipe($I.annotate("ParsedTriple", { description: "One statement of a Turtle text" }))
) {
  /** Convert a statement to a graph triple if neither end is a blank node. */
  static readonly toTripleOption = (triple: ParsedTriple): O.Option<Triple> =>
    ParsedSubject.guards.Iri(triple.subject) && !ParsedNode.guards.Blank(triple.object)
      ? Triple.makeOption({ subject: triple.subject.iri, predicate: triple.predicate, object: triple.object })
      : O.none()

  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}
export declare namespace ParsedTriple {
  /**
   * `ParsedTriple` on the wire.
   *
   * @see {@link ParsedTriple} for the schema that checks fields such as `subject` and `predicate`
   * @category models
   */
  export interface Encoded {
    readonly subject: IriNode.Encoded | BlankNode.Encoded
    readonly predicate: Iri.Encoded
    readonly object: ParsedNode.Encoded
  }
}

/** A resource term as the parser gives it, in the shape a Turtle subject decodes. */
const subjectOf = (term: N3.Quad["subject"] | N3.Quad["object"]): O.Option<ParsedTriple.Encoded["subject"]> => {
  if (term.termType === "NamedNode") {
    return O.some({ kind: "Iri", iri: term.value })
  }
  if (term.termType === "BlankNode") {
    return O.some({ kind: "Blank", id: term.value })
  }
  return O.none()
}

/** A term as the parser gives it: decoding lowers a language tag and checks it. */
const nodeOf = (term: N3.Quad["object"]): O.Option<ParsedNode.Encoded> => {
  if (term.termType === "Literal") {
    return O.some(
      Str.isEmpty(term.language)
        ? { kind: "Literal", value: term.value, datatype: term.datatype.value }
        : { kind: "Text", value: term.value, language: term.language }
    )
  }
  return subjectOf(term)
}

/**
 * Every statement a Turtle text makes, in the order written, its relative IRIs resolved against `base` with a
 * trailing slash. Each statement is decoded, so a language tag is lowered here. It fails when the text does not
 * parse, with the parser's message, and when a statement is none `ParsedTriple` decodes.
 *
 * @category converting
 */
export const parseTurtle: {
  /**
   * Data-last. Parsing Turtle statements that may contain blank nodes.
   *
   * **Example** (Parsing Turtle statements that may contain blank nodes)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { parseTurtle } from "./Turtle.rules.ts"
   *
   * const statements = await Effect.runPromise(parseTurtle("[] <p> <o> .")("https://example.org"))
   * statements.length // => 1
   * ```
   */
  (text: string): (base: string) => Effect.Effect<ReadonlyArray<ParsedTriple>, TurtleRefused>
  /**
   * Data-first. Parsing Turtle statements that may contain blank nodes.
   *
   * **Example** (Parsing Turtle statements that may contain blank nodes)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { parseTurtle } from "./Turtle.rules.ts"
   *
   * const statements = await Effect.runPromise(parseTurtle("https://example.org", "[] <p> <o> ."))
   * statements.length // => 1
   * ```
   */
  (base: string, text: string): Effect.Effect<ReadonlyArray<ParsedTriple>, TurtleRefused>
} = dual(
  2,
  Effect.fnUntraced(function* (
    base: string,
    text: string
  ): Effect.fn.Return<ReadonlyArray<ParsedTriple>, TurtleRefused> {
    const quads = yield* Effect.try({
      try: () => new N3.Parser({ baseIRI: `${base}/`, format: "text/turtle" }).parse(text),
      catch: TurtleRefused.fromParseError
    })
    return yield* Effect.forEach(
      quads,
      Effect.fnUntraced(function* (quad): Effect.fn.Return<ParsedTriple, TurtleRefused> {
        const subject = subjectOf(quad.subject)
        const object = nodeOf(quad.object)
        if (O.isNone(subject) || O.isNone(object) || quad.predicate.termType !== "NamedNode") {
          return yield* TurtleRefused.make({ reason: "the text states a quoted triple or a variable" })
        }
        return yield* ParsedTriple.decodeEffect({
          subject: subject.value,
          predicate: quad.predicate.value,
          object: object.value
        }).pipe(TurtleRefused.mapTripleDecodeError)
      }),
      { concurrency: 1 }
    )
  })
)

/**
 * The statements as a graph, when none of them holds a blank node.
 *
 * **Example** (Refusing a blank subject)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import { asGraph, parseTurtle } from "./Turtle.rules.ts"
 *
 * const statements = await Effect.runPromise(parseTurtle("https://example.org", "[] <p> <o> ."))
 * O.isNone(asGraph(statements)) // => true
 * ```
 *
 * @category converting
 */
export const asGraph = (parsed: ReadonlyArray<ParsedTriple>): O.Option<ReadonlyArray<Triple>> =>
  O.all(A.map(parsed, ParsedTriple.toTripleOption))

/**
 * The triples a Turtle text states, as a graph. It fails when the text does not parse or holds a blank node.
 *
 * @category converting
 */
export const readTurtle: {
  /**
   * Data-last. Reading one named triple.
   *
   * **Example** (Reading one named triple)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { readTurtle } from "./Turtle.rules.ts"
   *
   * const graph = await Effect.runPromise(readTurtle("<s> <p> <o> .")("https://example.org"))
   * graph.length // => 1
   * ```
   */
  (text: string): (base: string) => Effect.Effect<ReadonlyArray<Triple>, TurtleRefused>
  /**
   * Data-first. Reading one named triple.
   *
   * **Example** (Reading one named triple)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { readTurtle } from "./Turtle.rules.ts"
   *
   * const graph = await Effect.runPromise(readTurtle("https://example.org", "<s> <p> <o> ."))
   * graph.length // => 1
   * ```
   */
  (base: string, text: string): Effect.Effect<ReadonlyArray<Triple>, TurtleRefused>
} = dual(
  2,
  Effect.fnUntraced(function* (base: string, text: string): Effect.fn.Return<ReadonlyArray<Triple>, TurtleRefused> {
    const parsed = yield* parseTurtle(base, text)
    const graph = asGraph(parsed)
    if (O.isNone(graph)) {
      return yield* TurtleRefused.make({ reason: "the text holds a blank node, which a graph here never has" })
    }
    return graph.value
  })
)
