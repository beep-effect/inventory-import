/**
 * Gates 1, 2 and 3 on the generated files (report 14 sections 6.1 to 6.3), as pure functions: the first line where
 * a committed text differs from the projected one; the triples a text holds and the writer was not given, and the
 * other way round; and every statement of a file that is outside what that file may hold.
 *
 * **Details**
 *
 * Do not break: gate 3's two lists per file are its own, written here and not taken from the projector's order of
 * predicates, so a predicate or a type the projector starts to write is refused until it is added here on purpose.
 * The lists hold no sameness, no key, no inverse, no characteristic and no restriction: those are the constructs by
 * which a reasoner could conclude that two tenants are one organization (the fifth forbidden conclusion), and each is
 * a finding the moment a file states it. A gist subject is a class or a property the vocabulary's gist list holds, and
 * carries only its declaration and, for a class, its parent and pairs: never gist's words (decision 14), domain or
 * range (decision 16). The metamodel has no field for a gist property's own parent, so the gate refuses that triple.
 * The gate works on parsed statements.
 *
 * decision: 2026-11-26-defer-gist-property-parent-triples
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import * as Filter from "effect/Filter"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { GistProperty, Vocabulary } from "@beep/vocabulary/Model"

import { catalogAxioms } from "@inventory/kernel/Terms"

import type { Iri } from "./Graph.schema.ts"
import { Triple } from "./Graph.schema.ts"
import { ontologyIri, owlPredicates, skosPredicates, taxonomyIri, term, w3 } from "./Project.rules.ts"
import { ParsedNode, ParsedTriple } from "./Turtle.rules.ts"
import { $I } from "./internal/identity.ts"

/**
 * Which generated file a text is
 *
 * **Details**
 *
 * Which of the three generated files a text is: each has its own lists.
 *
 * @see {@link FileKind.Encoded} for the input alternatives including `"Owl"` and `"Skos"`
 * @category models
 */
export const FileKind = LiteralKit(["Owl", "Skos", "Graph"]).pipe(
  $I.annotate("FileKind", { description: "Which generated file a text is" })
)
export type FileKind = typeof FileKind.Type
export declare namespace FileKind {
  /**
   * `FileKind` on the wire.
   *
   * @see {@link FileKind} for the schema that distinguishes the cases including `"Owl"` and `"Skos"`
   * @category models
   */
  export type Encoded = "Owl" | "Skos" | "Graph"
}

// ---------------------------------------------------------------------------------------------------------------
// Gate 1, byte-compare
// ---------------------------------------------------------------------------------------------------------------

/**
 * The first line at which two texts differ
 *
 * **Details**
 *
 * The first line at which two texts differ, counted from one, with each text's line there.
 *
 * @see {@link Difference.Encoded} for fields such as `line` and `projected`
 * @category models
 */
export class Difference extends S.Opaque<Difference, { readonly brand: unique symbol }>()(
  S.Struct({
    line: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(S.annotateKey({ description: "The line's number, from one" })),
    projected: S.String.pipe(
      S.annotateKey({ description: "The line as the projector writes it now; empty past its end" })
    ),
    committed: S.String.pipe(S.annotateKey({ description: "The line as committed; empty past its end" }))
  }).pipe($I.annotate("Difference", { description: "The first line at which two texts differ" }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
}
export declare namespace Difference {
  /**
   * `Difference` on the wire.
   *
   * @see {@link Difference} for the schema that checks fields such as `line` and `projected`
   * @category models
   */
  export interface Encoded {
    readonly line: number
    readonly projected: string
    readonly committed: string
  }
}

/**
 * Gate 1: none when the committed text is the projected one byte for byte, else the first line that differs. A text
 * that ends without its final newline, or with one more, differs at that line.
 *
 * @category getters
 */
export const firstDifference: {
  /**
   * Data-last. Comparing identical texts.
   *
   * **Example** (Comparing identical texts)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { firstDifference } from "./Constructs.rules.ts"
   *
   * firstDifference("one\ntwo")("one\ntwo") // => O.none()
   * ```
   */
  (committed: string): (projected: string) => O.Option<Difference>
  /**
   * Data-first. Comparing identical texts.
   *
   * **Example** (Comparing identical texts)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { firstDifference } from "./Constructs.rules.ts"
   *
   * firstDifference("one\ntwo", "one\ntwo") // => O.none()
   * ```
   */
  (projected: string, committed: string): O.Option<Difference>
} = dual(2, (projected: string, committed: string): O.Option<Difference> => {
  if (projected === committed) {
    return O.none()
  }
  const ours = Str.split("\n")(projected)
  const theirs = Str.split("\n")(committed)
  // A file that ends before the other has no line there: it reads as empty text in the difference.
  const lineAt: {
    (index: number): (lines: ReadonlyArray<string>) => string
    (lines: ReadonlyArray<string>, index: number): string
  } = dual(2, (lines: ReadonlyArray<string>, index: number): string =>
    O.match(A.get(lines, index), { onNone: () => "", onSome: identity })
  )
  return O.map(
    A.findFirstIndex(
      A.makeBy(Math.max(ours.length, theirs.length), (at) => at),
      (at) => !Eq.equals(A.get(ours, at), A.get(theirs, at))
    ),
    (index) => Difference.make({ line: index + 1, projected: lineAt(ours, index), committed: lineAt(theirs, index) })
  )
})

/**
 * What gate 1 tells the person who changed a term: the file, the first line that differs, and the command that
 * writes the files again.
 *
 * @category formatting
 */
export const differenceSentence: {
  /**
   * Data-last. Reporting the first differing line.
   *
   * **Example** (Reporting the first differing line)
   *
   * ```ts
   * import * as Str from "effect/String"
   * import { Difference, differenceSentence } from "./Constructs.rules.ts"
   *
   * const difference = Difference.make({ line: 51, committed: "old", projected: "new" })
   * const report = differenceSentence(difference)("generated/inventory.owl.ttl")
   * Str.includes("at line 51")(report) // => true
   * ```
   */
  (difference: Difference): (path: string) => string
  /**
   * Data-first. Reporting the first differing line.
   *
   * **Example** (Reporting the first differing line)
   *
   * ```ts
   * import * as Str from "effect/String"
   * import { Difference, differenceSentence } from "./Constructs.rules.ts"
   *
   * const difference = Difference.make({ line: 51, committed: "old", projected: "new" })
   * const report = differenceSentence("generated/inventory.owl.ttl", difference)
   * Str.includes("at line 51")(report) // => true
   * ```
   */
  (path: string, difference: Difference): string
} = dual(
  2,
  (path: string, difference: Difference): string =>
    `packages/ontology/${path} differs from what the projector writes at line ${difference.line}: committed \`${difference.committed}\`, projected \`${difference.projected}\`. Run \`bun run beep ontology write\` and commit the files.`
)

// ---------------------------------------------------------------------------------------------------------------
// Gate 2, re-parse
// ---------------------------------------------------------------------------------------------------------------

/**
 * How a text read back differs from what was written
 *
 * **Details**
 *
 * How a text read back differs from what the writer was given, each triple as its line.
 *
 * @see {@link Reparse.Encoded} for the `missing` and `extra` fields
 * @category models
 */
export class Reparse extends S.Opaque<Reparse, { readonly brand: unique symbol }>()(
  S.Struct({
    missing: S.Array(S.String.annotateKey({ description: "One missing triple as a line" })).pipe(
      S.annotateKey({ description: "Given to the writer and not in the text" })
    ),
    extra: S.Array(S.String.annotateKey({ description: "One extra triple as a line" })).pipe(
      S.annotateKey({ description: "In the text and not given to the writer" })
    )
  }).pipe($I.annotate("Reparse", { description: "How a text read back differs from what was written" }))
) {}
export declare namespace Reparse {
  /**
   * `Reparse` on the wire.
   *
   * @see {@link Reparse} for the schema that checks the `missing` and `extra` fields
   * @category models
   */
  export interface Encoded {
    readonly missing: ReadonlyArray<string>
    readonly extra: ReadonlyArray<string>
  }
}

/**
 * Gate 2: the triples a text holds, read back, against the triples the writer was given. Both lists are empty when
 * the round trip holds.
 *
 * @category getters
 */
export const reparse: {
  /**
   * Data-last. Checking a successful round trip.
   *
   * **Example** (Checking a successful round trip)
   *
   * ```ts
   * import { reparse } from "./Constructs.rules.ts"
   * import { link } from "./Graph.schema.ts"
   *
   * const triple = link("https://example.org/member", "https://example.org/membershipIn", "https://example.org/tenant")
   * const result = reparse([triple])([triple])
   * result.missing.length + result.extra.length // => 0
   * ```
   */
  (readBack: ReadonlyArray<Triple>): (given: ReadonlyArray<Triple>) => Reparse
  /**
   * Data-first. Checking a successful round trip.
   *
   * **Example** (Checking a successful round trip)
   *
   * ```ts
   * import { reparse } from "./Constructs.rules.ts"
   * import { link } from "./Graph.schema.ts"
   *
   * const triple = link("https://example.org/member", "https://example.org/membershipIn", "https://example.org/tenant")
   * const result = reparse([triple], [triple])
   * result.missing.length + result.extra.length // => 0
   * ```
   */
  (given: ReadonlyArray<Triple>, readBack: ReadonlyArray<Triple>): Reparse
} = dual(2, (given: ReadonlyArray<Triple>, readBack: ReadonlyArray<Triple>): Reparse => {
  const written = A.dedupe(A.map(given, Triple.lineOf))
  const read = A.dedupe(A.map(readBack, Triple.lineOf))
  return Reparse.make({ missing: A.difference(written, read), extra: A.difference(read, written) })
})

// ---------------------------------------------------------------------------------------------------------------
// Gate 3, forbidden constructs and the namespace guard
// ---------------------------------------------------------------------------------------------------------------

/**
 * The list or guard of gate 3 a statement is outside
 *
 * **Details**
 *
 * What gate 3 holds a statement to: the predicate list, the type list, the namespace guard, or no blank node.
 *
 * @see {@link ConstructRule.Encoded} for the input alternatives including `"Predicate"` and `"Type"`
 * @category models
 */
export const ConstructRule = LiteralKit(["Predicate", "Type", "Namespace", "Blank"]).pipe(
  $I.annotate("ConstructRule", { description: "The list or guard of gate 3 a statement is outside" })
)
export type ConstructRule = typeof ConstructRule.Type
export declare namespace ConstructRule {
  /**
   * `ConstructRule` on the wire.
   *
   * @see {@link ConstructRule} for the schema that distinguishes the cases including `"Predicate"` and `"Type"`
   * @category models
   */
  export type Encoded = "Predicate" | "Type" | "Namespace" | "Blank"
}

/**
 * One statement a generated file may not hold
 *
 * **Details**
 *
 * One statement a file may not hold: which list or guard refuses it, and the IRI or node it refuses.
 *
 * @see {@link ConstructFinding.Encoded} for fields such as `rule` and `about`
 * @category models
 */
export class ConstructFinding extends S.Opaque<ConstructFinding, { readonly brand: unique symbol }>()(
  S.Struct({
    rule: ConstructRule.pipe(S.annotateKey({ description: "The list or guard that refuses it" })),
    about: S.String.pipe(S.annotateKey({ description: "The IRI or blank node that is refused" })),
    detail: S.String.pipe(S.annotateKey({ description: "What is wrong, in one sentence" }))
  }).pipe($I.annotate("ConstructFinding", { description: "One statement a generated file may not hold" }))
) {}
export declare namespace ConstructFinding {
  /**
   * `ConstructFinding` on the wire.
   *
   * @see {@link ConstructFinding} for the schema that checks fields such as `rule` and `about`
   * @category models
   */
  export interface Encoded {
    readonly rule: ConstructRule.Encoded
    readonly about: string
    readonly detail: string
  }
}

/**
 * The parsed file and vocabulary inspected by gate 3
 *
 * **Details**
 *
 * What gate 3 reads beside the statements: the decoded vocabulary.
 *
 * @see {@link ConstructInput.Encoded} for fields such as `kind` and `vocabulary`
 * @category models
 */
export class ConstructInput extends S.Opaque<ConstructInput, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: FileKind.pipe(S.annotateKey({ description: "Which generated file is inspected" })),
    vocabulary: Vocabulary.annotateKey({ description: "The vocabulary the statements may name" }).pipe(
      S.Opaque<Vocabulary>()
    ),
    statements: S.Array(
      ParsedTriple.annotateKey({ description: "One parsed statement" }).pipe(S.Opaque<ParsedTriple>())
    ).pipe(S.annotateKey({ description: "Statements of the parsed file" }))
  }).pipe($I.annotate("ConstructInput", { description: "The parsed file and vocabulary inspected by gate 3" }))
) {}
export declare namespace ConstructInput {
  /**
   * `ConstructInput` on the wire.
   *
   * @see {@link ConstructInput} for the schema that checks fields such as `kind` and `vocabulary`
   * @category models
   */
  export interface Encoded {
    readonly kind: FileKind.Encoded
    readonly vocabulary: Vocabulary.Encoded
    readonly statements: ReadonlyArray<ParsedTriple.Encoded>
  }
}

const found: {
  (rule: ConstructRule, detail: string): (about: string) => ConstructFinding
  (about: string, rule: ConstructRule, detail: string): ConstructFinding
} = dual(3, (about: string, rule: ConstructRule, detail: string): ConstructFinding =>
  ConstructFinding.make({ rule, about, detail })
)

/**
 * Section 6.3's table, one row a file: the predicates the file may state, and what it may give as the object of
 * `rdf:type`.
 */
const allowedOf: {
  (kind: FileKind): (vocabulary: Vocabulary) => {
    readonly predicates: ReadonlyArray<Iri>
    readonly types: ReadonlyArray<Iri>
  }
  (
    vocabulary: Vocabulary,
    kind: FileKind
  ): {
    readonly predicates: ReadonlyArray<Iri>
    readonly types: ReadonlyArray<Iri>
  }
} = dual(2, (vocabulary: Vocabulary, kind: FileKind) =>
  FileKind.match(kind, {
    Owl: () => ({
      predicates: R.has(vocabulary.objectProperties, "hasDimension")
        ? [...owlPredicates, vocabulary.namespace + "hasDimension"]
        : owlPredicates,
      types: [
        term("owl", "Ontology"),
        term("owl", "Class"),
        term("owl", "ObjectProperty"),
        term("owl", "DatatypeProperty"),
        term("owl", "AnnotationProperty"),
        term("owl", "NamedIndividual"),
        ...(R.has(vocabulary.classes, "Currency")
          ? [vocabulary.namespace + "Currency", vocabulary.gist.namespace + "Aspect"]
          : []),
        ...A.dedupe(
          A.flatMap(R.values(vocabulary.schemes), (scheme) =>
            A.filterMap(
              R.values(scheme.concepts),
              Filter.fromPredicateOption((concept) =>
                O.map(concept.alsoInstanceOf, (key) => `${vocabulary.namespace}${key}`)
              )
            )
          )
        )
      ]
    }),
    Skos: () => ({
      predicates: skosPredicates,
      types: [term("owl", "Ontology"), term("skos", "ConceptScheme"), term("skos", "Concept")]
    }),
    Graph: () => ({
      predicates: [
        term("rdf", "type"),
        ...A.map(
          [...R.keys(vocabulary.objectProperties), ...R.keys(vocabulary.datatypeProperties)],
          (key) => `${vocabulary.namespace}${key}`
        )
      ],
      types: A.map(R.keys(vocabulary.classes), (key) => `${vocabulary.namespace}${key}`)
    })
  })
)

/** Every local name the vocabulary holds: its classes, properties and schemes, and each concept. */
const termsOf = (vocabulary: Vocabulary): ReadonlyArray<string> => [
  ...R.keys(vocabulary.classes),
  ...(R.has(vocabulary.classes, "Currency") ? R.keys(catalogAxioms.individuals) : []),
  ...R.keys(vocabulary.objectProperties),
  ...R.keys(vocabulary.datatypeProperties),
  ...R.keys(vocabulary.schemes),
  ...A.flatMap(R.toEntries(vocabulary.schemes), ([scheme, entry]) =>
    A.map(R.keys(entry.concepts), (notation) => `${scheme}-${notation}`)
  )
]

/**
 * Gate 3: every statement of one file that is outside its predicate list, its type list or the namespace guard, and
 * every blank node. None when the file holds only what it may.
 *
 * **Example** (Checking the statements in an OWL file)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { threadContext } from "./Thread.rules.ts"
 * import { ConstructInput, constructFindings } from "./Constructs.rules.ts"
 * import { generatedFiles } from "./Generated.data.ts"
 * import { parseTurtle } from "./Turtle.rules.ts"
 *
 * const { vocabulary } = await Effect.runPromise(threadContext)
 * const [owl] = await Effect.runPromise(generatedFiles())
 * const statements = await Effect.runPromise(parseTurtle(vocabulary.base, owl.text))
 * constructFindings(ConstructInput.make({ kind: "Owl", vocabulary, statements })).length // => 0
 * ```
 *
 * @category getters
 */
export const constructFindings = (input: ConstructInput): ReadonlyArray<ConstructFinding> => {
  const { kind, vocabulary, statements } = input
  const type = term("rdf", "type")
  const source = term("dcterms", "source")
  const { predicates, types } = allowedOf(vocabulary, kind)
  const terms = termsOf(vocabulary)
  const under = (namespace: string) => (iri: string) => Str.startsWith(namespace)(iri)
  const underBase = (iri: string): boolean => iri === vocabulary.base || under(`${vocabulary.base}/`)(iri)
  const known = (iri: string): boolean =>
    underBase(iri) || under(vocabulary.gist.namespace)(iri) || R.some(w3, (namespace) => under(namespace)(iri))
  const annotationHomes = [w3.skos, w3.dcterms]
  const document = FileKind.match(kind, {
    Owl: () => O.some(ontologyIri(vocabulary)),
    Skos: () => O.some(taxonomyIri(vocabulary)),
    Graph: () => O.none<Iri>()
  })
  // Only a graph places nodes: the records' data and the fixtures, each under its own folder of the base.
  const nodeHomes = FileKind.match(kind, {
    Owl: (): ReadonlyArray<string> => [],
    Skos: (): ReadonlyArray<string> => [],
    Graph: (): ReadonlyArray<string> => [`${vocabulary.base}/data/`, `${vocabulary.base}/fixture/`]
  })
  const isType: {
    (object: Iri): (statement: ParsedTriple) => boolean
    (statement: ParsedTriple, object: Iri): boolean
  } = dual(
    2,
    (statement: ParsedTriple, object: Iri): boolean =>
      statement.predicate === type && ParsedNode.guards.Iri(statement.object) && statement.object.iri === object
  )
  // A term of the vocabulary's own namespace is one the vocabulary holds.
  const termFindings = (subject: Iri): ReadonlyArray<ConstructFinding> =>
    A.contains(terms, Str.slice(vocabulary.namespace.length)(subject))
      ? []
      : [found(subject, "Namespace", "the subject is under the vocabulary's namespace and is no term it holds")]
  // Any other gist subject is a class on the projection list, carrying a type of class, a parent or a pair only.
  const gistClassFindings = (input: {
    readonly statement: ParsedTriple
    readonly subject: Iri
    readonly name: string
  }): ReadonlyArray<ConstructFinding> => {
    const { statement, subject, name } = input
    const carries =
      isType(statement, term("owl", "Class")) ||
      statement.predicate === term("rdfs", "subClassOf") ||
      statement.predicate === term("owl", "disjointWith")
    return [
      ...(R.has(vocabulary.gist.classes, name)
        ? []
        : [found(subject, "Namespace", "the gist subject is not on the vocabulary's projection list")]),
      ...(carries
        ? []
        : [found(subject, "Namespace", "a gist subject carries a type of class, a parent or a pair only")])
    ]
  }
  // A subject under gist's namespace. A gist property is declared as the kind the list gives it, and states nothing
  // else (decision 16); a subject the statement types neither a relation nor an attribute is a class on the list.
  const gistFindings = (input: {
    readonly statement: ParsedTriple
    readonly subject: Iri
  }): ReadonlyArray<ConstructFinding> => {
    const { statement, subject } = input
    const name = Str.slice(vocabulary.gist.namespace.length)(subject)
    const asProperty = R.get(vocabulary.gist.properties, name)
    if (isType(statement, term("owl", "ObjectProperty"))) {
      return O.exists(asProperty, GistProperty.guards.Object)
        ? []
        : [found(subject, "Namespace", "the gist subject typed a relation is no relation on the gist list")]
    }
    if (isType(statement, term("owl", "DatatypeProperty"))) {
      return O.exists(asProperty, GistProperty.guards.Datatype)
        ? []
        : [found(subject, "Namespace", "the gist subject typed an attribute is no attribute on the gist list")]
    }
    return gistClassFindings({ statement, subject, name })
  }
  // A SKOS or Dublin Core subject is an annotation property and no more.
  const annotationFindings = (input: {
    readonly statement: ParsedTriple
    readonly subject: Iri
  }): ReadonlyArray<ConstructFinding> =>
    isType(input.statement, term("owl", "AnnotationProperty"))
      ? []
      : [
          found(
            input.subject,
            "Namespace",
            "a SKOS or Dublin Core subject is declared an annotation property and no more"
          )
        ]
  // Any other subject is the file's document or a node under one of the graph's homes.
  const placedFindings = (subject: Iri): ReadonlyArray<ConstructFinding> => {
    const placed = O.contains(document, subject) || A.some(nodeHomes, (home) => under(home)(subject))
    return placed ? [] : [found(subject, "Namespace", "the subject is no term, no document and no node of the graph")]
  }
  // Only this exact declaration may use a registry datatype as its subject.
  const declaresDate = kind === "Owl" && R.some(vocabulary.datatypeProperties, (entry) => entry.datatype === "xsd:date")
  const subjectFindings: {
    (subject: Iri): (statement: ParsedTriple) => ReadonlyArray<ConstructFinding>
    (statement: ParsedTriple, subject: Iri): ReadonlyArray<ConstructFinding>
  } = dual(2, (statement: ParsedTriple, subject: Iri): ReadonlyArray<ConstructFinding> => {
    if (under(vocabulary.namespace)(subject)) return termFindings(subject)
    if (under(vocabulary.gist.namespace)(subject)) return gistFindings({ statement, subject })
    if (A.some(annotationHomes, (namespace) => under(namespace)(subject)))
      return annotationFindings({ statement, subject })
    return placedFindings(subject)
  })
  // Each blank node the statement holds, as its subject or its object.
  const blankFindings = (statement: ParsedTriple): ReadonlyArray<ConstructFinding> =>
    A.map(A.filter([statement.subject, statement.object], ParsedNode.guards.Blank), (node) =>
      found(`_:${node.id}`, "Blank", "the file holds a blank node")
    )
  // A predicate outside the file's list.
  const predicateFindings = (statement: ParsedTriple): ReadonlyArray<ConstructFinding> =>
    A.contains(predicates, statement.predicate)
      ? []
      : [found(statement.predicate, "Predicate", "the predicate is not one this file may state")]
  // A type outside the file's list.
  const typeFindings = (statement: ParsedTriple): ReadonlyArray<ConstructFinding> => {
    const object = statement.object
    return statement.predicate === type && !(ParsedNode.guards.Iri(object) && A.contains(types, object.iri))
      ? [found(ParsedNode.guards.Iri(object) ? object.iri : "", "Type", "the type is not one this file may give")]
      : []
  }
  // Every IRI is under the base, gist's namespace or a registry namespace, except the one object dcterms:source
  // may take: the version of gist the vocabulary projects from. Any other host there is refused like anywhere else.
  const irisOf = (statement: ParsedTriple): ReadonlyArray<string> => {
    const { subject, object } = statement
    return [
      ...(ParsedNode.guards.Iri(subject) ? [subject.iri] : []),
      statement.predicate,
      ...(ParsedNode.guards.Iri(object) &&
      !(statement.predicate === source && object.iri === vocabulary.gist.versionIri)
        ? [object.iri]
        : []),
      ...(ParsedNode.guards.Literal(object) ? [object.datatype] : [])
    ]
  }
  // Each IRI of the statement under no namespace a generated file may name.
  const hostFindings = (statement: ParsedTriple): ReadonlyArray<ConstructFinding> =>
    A.map(
      A.filter(irisOf(statement), (iri) => !known(iri)),
      (iri) => found(iri, "Namespace", "the IRI is under no namespace a generated file may name")
    )
  // A W3C term is named as an object in two places only: the type of a subject, held to the type list above, and
  // a datatype as a range. Anywhere else it makes a term of ours a kind of a construct the file may not state:
  // a property under sameness, a class under a restriction.
  const borrowedFindings = (statement: ParsedTriple): ReadonlyArray<ConstructFinding> => {
    const object = statement.object
    return ParsedNode.guards.Iri(object) &&
      statement.predicate !== type &&
      R.some(w3, (namespace) => under(namespace)(object.iri)) &&
      !(statement.predicate === term("rdfs", "range") && under(w3.xsd)(object.iri))
      ? [
          found(
            object.iri,
            "Namespace",
            "a W3C term is an object only as a type, or as a datatype a property ranges over"
          )
        ]
      : []
  }
  return A.flatMap(statements, (statement) => {
    const subject = statement.subject
    if (
      declaresDate &&
      ParsedNode.guards.Iri(subject) &&
      subject.iri === term("xsd", "date") &&
      isType(statement, term("rdfs", "Datatype"))
    )
      return []
    const subjects = ParsedNode.guards.Iri(subject) ? subjectFindings(statement, subject.iri) : []
    return [
      ...blankFindings(statement),
      ...predicateFindings(statement),
      ...typeFindings(statement),
      ...subjects,
      ...hostFindings(statement),
      ...borrowedFindings(statement)
    ]
  })
}
