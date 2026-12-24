/**
 * A graph in memory: triples whose subject and predicate are IRIs and whose object is an IRI, a literal with a
 * datatype, or a text in one language. It is what the lift and the projector return, what a Turtle file is read
 * into, and what the questions are asked of (report 14 sections 4 and 6).
 *
 * **Details**
 *
 * Do not break: a graph is a set. Two graphs are compared by `linesOf`, never by position, and a triple has no blank
 * node: nothing here writes one, and a file that holds one is refused when it is read as a graph. Order is by code
 * point, never by locale, so the same graph sorts the same on every machine.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual, pipe } from "effect/Function"
import * as Order from "effect/Order"
import type * as Ordering from "effect/Ordering"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "./internal/identity.ts"

/**
 * An absolute IRI
 *
 * **Details**
 *
 * An absolute IRI, with none of the characters Turtle refuses between `<` and `>`: no control character or space,
 * and none of `<>"{}|^` or the backtick and backslash.
 *
 * @see {@link Iri.Encoded} for the iri supplied as a string
 * @category models
 */
export const Iri = S.String.check(S.isPattern(/^https?:\/\/[!#-;=?-[\]_a-z~-\uFFFF]+$/), S.isMaxLength(600)).pipe(
  $I.annotate("Iri", { description: "An absolute IRI" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema),
    is: S.is(schema)
  }))
)
export type Iri = typeof Iri.Type
export declare namespace Iri {
  /**
   * `Iri` on the wire.
   *
   * @see {@link Iri} for the schema that checks the iri supplied as a string
   * @category models
   */
  export type Encoded = string
}

const NodeKind = LiteralKit(["Iri", "Literal", "Text"]).pipe(
  $I.annotate("NodeKind", { description: "An IRI, a typed literal, or language-tagged text" })
)

/**
 * An object that is a thing
 *
 * **Details**
 *
 * An object that is a thing: another node of the graph, or a concept.
 *
 * @see {@link IriNode.Encoded} for the `kind` and `iri` fields
 * @category models
 */
export class IriNode extends S.Opaque<IriNode, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Iri"),
    iri: Iri.pipe(S.annotateKey({ description: "The thing's IRI" }))
  }).pipe($I.annotate("IriNode", { description: "An object that is a thing" }))
) {}
export declare namespace IriNode {
  /**
   * `IriNode` on the wire.
   *
   * @see {@link IriNode} for the schema that checks the `kind` and `iri` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Iri"
    readonly iri: Iri.Encoded
  }
}

/**
 * An object that is a value
 *
 * **Details**
 *
 * An object that is a value: its text and the datatype that says how to read it.
 *
 * @see {@link LiteralNode.Encoded} for fields such as `kind` and `value`
 * @category models
 */
export class LiteralNode extends S.Opaque<LiteralNode, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Literal"),
    value: S.String.check(S.isMaxLength(4000)).pipe(S.annotateKey({ description: "The value as written" })),
    datatype: Iri.pipe(S.annotateKey({ description: "The datatype's IRI" }))
  }).pipe($I.annotate("LiteralNode", { description: "An object that is a value" }))
) {}
export declare namespace LiteralNode {
  /**
   * `LiteralNode` on the wire.
   *
   * @see {@link LiteralNode} for the schema that checks fields such as `kind` and `value`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Literal"
    readonly value: string
    readonly datatype: Iri.Encoded
  }
}

/**
 * An object that is words in one language
 *
 * **Details**
 *
 * An object that is words for a person: a label or a definition, and the language it is written in.
 *
 * @see {@link TextNode.Encoded} for fields such as `kind` and `value`
 * @category models
 */
export class TextNode extends S.Opaque<TextNode, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Text"),
    value: S.String.check(S.isMaxLength(4000)).pipe(S.annotateKey({ description: "The words as written" })),
    language: S.String.pipe(
      S.annotateKey({ description: "The language tag in lower case, such as en: decoding lowers one written EN" }),
      S.decodeTo(S.String.check(S.isPattern(/^[a-z]{2,3}(?:-[a-z0-9]{1,8})*$/)), SchemaTransformation.toLowerCase())
    )
  }).pipe($I.annotate("TextNode", { description: "An object that is words in one language" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}
export declare namespace TextNode {
  /**
   * `TextNode` on the wire.
   *
   * @see {@link TextNode} for the schema that checks fields such as `kind` and `value`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Text"
    readonly value: string
    readonly language: string
  }
}

/**
 * Text between two quotes as Turtle and N-Triples both write it: `\\`, `"`, newline, carriage return and tab escaped.
 *
 * **Example** (Escaping quotation marks in graph text)
 *
 * ```ts
 * import { quoted } from "./Graph.schema.ts"
 *
 * quoted('a "b"') // => 'a \\"b\\"'
 * ```
 *
 * @category formatting
 */
export const quoted = (value: string): string =>
  pipe(
    value,
    Str.replaceAll("\\", "\\\\"),
    Str.replaceAll('"', '\\"'),
    Str.replaceAll("\n", "\\n"),
    Str.replaceAll("\r", "\\r"),
    Str.replaceAll("\t", "\\t")
  )

/**
 * The object of a triple
 *
 * **Details**
 *
 * What a {@link Triple} says of its subject: a thing, a value, or words.
 *
 * @see {@link ObjectNode.Encoded} for the input alternatives including `IriNode.Encoded` and `LiteralNode.Encoded`
 * @category models
 */
export const ObjectNode = NodeKind.mapMembers(() =>
  Tuple.make(
    IriNode.annotateKey({ description: "A named thing" }).pipe(S.Opaque<IriNode>()),
    LiteralNode.annotateKey({ description: "A value with a datatype" }).pipe(S.Opaque<LiteralNode>()),
    TextNode.annotateKey({ description: "Words with a language tag" }).pipe(S.Opaque<TextNode>())
  )
).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("ObjectNode", { description: "The object of a triple" }),
  withStatics((schema) => ({
    objectLine: (object: IriNode | LiteralNode | TextNode): string =>
      schema.match(object, {
        Iri: (node) => `<${node.iri}>`,
        Literal: (node) => `"${quoted(node.value)}"^^<${node.datatype}>`,
        Text: (node) => `"${quoted(node.value)}"@${node.language}`
      })
  }))
)
export type ObjectNode = typeof ObjectNode.Type
export declare namespace ObjectNode {
  /**
   * `ObjectNode` on the wire.
   *
   * @see {@link ObjectNode} for the schema that distinguishes the cases including `IriNode.Encoded` and `LiteralNode.Encoded`
   * @category models
   */
  export type Encoded = IriNode.Encoded | LiteralNode.Encoded | TextNode.Encoded
}

/**
 * One statement of a graph
 *
 * **Details**
 *
 * One statement: subject, predicate, object.
 *
 * @see {@link Triple.Encoded} for fields such as `subject` and `predicate`
 * @category models
 */
export class Triple extends S.Opaque<Triple, { readonly brand: unique symbol }>()(
  S.Struct({
    subject: Iri.pipe(S.annotateKey({ description: "What the statement is about" })),
    predicate: Iri.pipe(S.annotateKey({ description: "The property it states" })),
    object: ObjectNode.pipe(S.annotateKey({ description: "The thing or value it states" }))
  }).pipe($I.annotate("Triple", { description: "One statement of a graph" }))
) {
  /** The canonical N-Triples line, without its final dot. */
  static readonly lineOf = (triple: Triple): string =>
    `<${triple.subject}> <${triple.predicate}> ${ObjectNode.objectLine(triple.object)}`
}
export declare namespace Triple {
  /**
   * `Triple` on the wire.
   *
   * @see {@link Triple} for the schema that checks fields such as `subject` and `predicate`
   * @category models
   */
  export interface Encoded {
    readonly subject: Iri.Encoded
    readonly predicate: Iri.Encoded
    readonly object: ObjectNode.Encoded
  }
}

/**
 * A triple whose object is a thing.
 *
 * @category constructors
 */
export const link: {
  /**
   * Data-last. Linking a member to a tenant.
   *
   * **Example** (Linking a member to a tenant)
   *
   * ```ts
   * import { link, Triple } from "./Graph.schema.ts"
   *
   * const triple = link("https://example.org/membershipIn", "https://example.org/tenant")("https://example.org/member")
   * Triple.lineOf(triple) // => "<https://example.org/member> <https://example.org/membershipIn> <https://example.org/tenant>"
   * ```
   */
  (predicate: Iri, object: Iri): (subject: Iri) => Triple
  /**
   * Data-first. Linking a member to a tenant.
   *
   * **Example** (Linking a member to a tenant)
   *
   * ```ts
   * import { link, Triple } from "./Graph.schema.ts"
   *
   * const triple = link("https://example.org/member", "https://example.org/membershipIn", "https://example.org/tenant")
   * Triple.lineOf(triple) // => "<https://example.org/member> <https://example.org/membershipIn> <https://example.org/tenant>"
   * ```
   */
  (subject: Iri, predicate: Iri, object: Iri): Triple
} = dual(3, (subject: Iri, predicate: Iri, object: Iri): Triple =>
  Triple.make({ subject, predicate, object: IriNode.make({ iri: object }) })
)

/**
 * A triple whose object is a value of one datatype.
 *
 * @category constructors
 */
export const literal: {
  /**
   * Data-last. Stating an ontology version.
   *
   * **Example** (Stating an ontology version)
   *
   * ```ts
   * import { literal } from "./Graph.schema.ts"
   *
   * const version = literal("https://example.org/version", "0.1.0", "http://www.w3.org/2001/XMLSchema#string")("https://example.org/ontology")
   * version.object.kind // => "Literal"
   * ```
   */
  (predicate: Iri, value: string, datatype: Iri): (subject: Iri) => Triple
  /**
   * Data-first. Stating an ontology version.
   *
   * **Example** (Stating an ontology version)
   *
   * ```ts
   * import { literal } from "./Graph.schema.ts"
   *
   * const version = literal("https://example.org/ontology", "https://example.org/version", "0.1.0", "http://www.w3.org/2001/XMLSchema#string")
   * version.object.kind // => "Literal"
   * ```
   */
  (subject: Iri, predicate: Iri, value: string, datatype: Iri): Triple
} = dual(4, (subject: Iri, predicate: Iri, value: string, datatype: Iri): Triple =>
  Triple.make({ subject, predicate, object: LiteralNode.make({ value, datatype }) })
)

/**
 * A triple whose object is words in one language.
 *
 * @category constructors
 */
export const text: {
  /**
   * Data-last. Giving a member an English label.
   *
   * **Example** (Giving a member an English label)
   *
   * ```ts
   * import { text, Triple } from "./Graph.schema.ts"
   *
   * const label = text("https://example.org/label", "Member", "en")("https://example.org/member")
   * Triple.lineOf(label) // => '<https://example.org/member> <https://example.org/label> "Member"@en'
   * ```
   */
  (predicate: Iri, value: string, language: string): (subject: Iri) => Triple
  /**
   * Data-first. Giving a member an English label.
   *
   * **Example** (Giving a member an English label)
   *
   * ```ts
   * import { text, Triple } from "./Graph.schema.ts"
   *
   * const label = text("https://example.org/member", "https://example.org/label", "Member", "en")
   * Triple.lineOf(label) // => '<https://example.org/member> <https://example.org/label> "Member"@en'
   * ```
   */
  (subject: Iri, predicate: Iri, value: string, language: string): Triple
} = dual(4, (subject: Iri, predicate: Iri, value: string, language: string): Triple =>
  Triple.make({ subject, predicate, object: TextNode.make({ value, language }) })
)

/** A text's code points, one for each character. */
const pointsOf = (text: string): ReadonlyArray<number> =>
  A.filterMap(text, Filter.fromPredicateOption(Str.codePointAt(0)))

/** Code points compared one by one, then by length: the shorter of two texts that agree so far comes first. */
const byPoints = A.makeOrder(Order.Number)

/**
 * Text ordered by code point: the order of the characters' numbers, the same on every machine and in every locale.
 * A plain `<` compares UTF-16 units, which puts a character outside the basic plane before some inside it.
 *
 * @category constants
 */
export const byCodePoint: {
  /**
   * Data-last. Ordering supplementary characters by Unicode code point.
   *
   * **Example** (Ordering supplementary characters by Unicode code point)
   *
   * ```ts
   * import { byCodePoint } from "./Graph.schema.ts"
   *
   * byCodePoint("\uE000")("😀") // => 1
   * ```
   */
  (that: string): (self: string) => Ordering.Ordering
  /**
   * Data-first. Ordering supplementary characters by Unicode code point.
   *
   * **Example** (Ordering supplementary characters by Unicode code point)
   *
   * ```ts
   * import { byCodePoint } from "./Graph.schema.ts"
   *
   * byCodePoint("😀", "\uE000") // => 1
   * ```
   */
  (self: string, that: string): Ordering.Ordering
} = dual(2, (self: string, that: string): Ordering.Ordering => byPoints(pointsOf(self), pointsOf(that)))

/**
 * A graph as the sorted lines of its distinct triples. Two graphs hold the same statements exactly when their lines
 * are equal, whatever order and however often each was written.
 *
 * **Example** (Deduplicating a repeated statement)
 *
 * ```ts
 * import { link, linesOf } from "./Graph.schema.ts"
 *
 * const triple = link("https://example.org/member", "https://example.org/membershipIn", "https://example.org/tenant")
 * linesOf([triple, triple]).length // => 1
 * ```
 *
 * @category converting
 */
export const linesOf = (graph: ReadonlyArray<Triple>): ReadonlyArray<string> =>
  A.sort(A.dedupe(A.map(graph, Triple.lineOf)), byCodePoint)

/**
 * The triples of `graph` that `other` does not hold.
 *
 * @category getters
 */
export const without: {
  /**
   * Data-last. Removing a triple already present in the other graph.
   *
   * **Example** (Removing a triple already present in the other graph)
   *
   * ```ts
   * import { link, without } from "./Graph.schema.ts"
   *
   * const triple = link("https://example.org/member", "https://example.org/membershipIn", "https://example.org/tenant")
   * without([triple])([triple]).length // => 0
   * ```
   */
  (other: ReadonlyArray<Triple>): (graph: ReadonlyArray<Triple>) => ReadonlyArray<Triple>
  /**
   * Data-first. Removing a triple already present in the other graph.
   *
   * **Example** (Removing a triple already present in the other graph)
   *
   * ```ts
   * import { link, without } from "./Graph.schema.ts"
   *
   * const triple = link("https://example.org/member", "https://example.org/membershipIn", "https://example.org/tenant")
   * without([triple], [triple]).length // => 0
   * ```
   */
  (graph: ReadonlyArray<Triple>, other: ReadonlyArray<Triple>): ReadonlyArray<Triple>
} = dual(2, (graph: ReadonlyArray<Triple>, other: ReadonlyArray<Triple>): ReadonlyArray<Triple> => {
  const held = A.map(other, Triple.lineOf)
  return A.filter(graph, (triple) => !A.contains(held, Triple.lineOf(triple)))
})
