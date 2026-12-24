/**
 * The projector (report 14 sections 2, 6.1 and 8; report 12 section 3): the vocabulary becomes the triples of the
 * OWL file and of the SKOS file, and a graph becomes those of a fixture file, each with the header, the prefixes and
 * the order the writer needs to turn it into bytes.
 *
 * **Details**
 *
 * Do not break: the projector states only what the vocabulary holds. A class is a name, its labels, its definition,
 * its one parent and its category parents (decision 12); a property its domain, where it ranges over a class or a
 * datatype its range, and the gist property it sits under (decision 16); a gist class a name, a link and the pairs
 * gist states; a gist property its declaration alone, never gist's domain or range (decision 16). Decision 16 also
 * copies a gist property's own gist parent, which the metamodel cannot represent yet, so the projector
 * omits that triple. A retired term keeps its words, gains `owl:deprecated true`, its successor and the
 * version, and loses every logical axiom, a retired concept's class assertion included (decision 33).
 * No kind tag, identity criterion, scope or ratification is written (decision 19). Nothing here writes an inverse, a
 * characteristic, a key, a restriction or a sameness: the vocabulary has no field for one, and gate 3 refuses each in
 * a file. A property that ranges over a scheme gets no `rdfs:range` (section 2.2), and a concept that is also an
 * individual is typed in the OWL file and described in the SKOS file, so no file holds a punned IRI (section 2.4).
 *
 * decision: 2026-11-26-defer-gist-property-parent-triples
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { Concept, XsdDatatype } from "@beep/vocabulary/Model"
import { Deprecation, GistProperty, ParentLink, RangeTarget, Vocabulary } from "@beep/vocabulary/Model"
import { RdfVocab } from "@beep/vocabulary/Rdf"

import { catalogAxioms } from "@inventory/kernel/Terms"

import { Iri, Triple, byCodePoint, link, literal, text } from "./Graph.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * The namespaces of the W3C vocabularies a generated file may name, by prefix, from the one registry.
 *
 * @category constants
 */
export const w3 = {
  rdf: RdfVocab.rdf.iri,
  rdfs: RdfVocab.rdfs.iri,
  owl: RdfVocab.owl.iri,
  skos: RdfVocab.skos.iri,
  dcterms: RdfVocab.dcterms.iri,
  xsd: RdfVocab.xsd.iri
} as const

/**
 * The IRI of a W3C term the registry holds. A name the registry lacks does not compile.
 *
 * @category getters
 */
export const term: {
  /**
   * Data-last. The IRI of a W3C term the registry holds.
   *
   * **Example** (The IRI of a W3C term the registry holds)
   *
   * ```ts
   * import { term } from "./Project.rules.ts"
   *
   * term("Class")("owl") // => "http://www.w3.org/2002/07/owl#Class"
   * ```
   */
  <P extends keyof typeof w3>(local: RdfVocab[P]["terms"][number]): (prefix: P) => Iri
  /**
   * Data-first. The IRI of a W3C term the registry holds.
   *
   * **Example** (The IRI of a W3C term the registry holds)
   *
   * ```ts
   * import { term } from "./Project.rules.ts"
   *
   * term("owl", "Class") // => "http://www.w3.org/2002/07/owl#Class"
   * ```
   */
  <P extends keyof typeof w3>(prefix: P, local: RdfVocab[P]["terms"][number]): Iri
} = dual(2, <P extends keyof typeof w3>(prefix: P, local: RdfVocab[P]["terms"][number]): Iri => `${w3[prefix]}${local}`)

/** Expand an XSD datatype CURIE through the RDF registry.
 *
 * @category converting
 */
export const datatypeIri = (datatype: XsdDatatype): Iri => `${w3.xsd}${Str.slice(Str.length("xsd:"))(datatype)}`

/**
 * The ordered statements and declarations of a Turtle file
 *
 * **Details**
 *
 * What the writer turns into one file: its two comment lines, every prefix it may use, its subjects in sections, and
 * the order a subject's predicates are written in. A predicate outside that order is refused by the writer.
 *
 * @see {@link Projection.Encoded} for fields such as `header` and `prefixes`
 * @category models
 */
export class Projection extends S.Opaque<Projection, { readonly brand: unique symbol }>()(
  S.Struct({
    header: S.Tuple([
      S.String.annotateKey({ description: "The generation command and its sources" }),
      S.String.annotateKey({ description: "The ontology name and version" })
    ]).pipe(S.annotateKey({ description: "The two comment lines" })),
    prefixes: S.Record(
      S.String.annotateKey({ description: "The prefix written before the colon" }),
      Iri.annotateKey({ description: "The namespace abbreviated by the prefix" })
    ).pipe(S.annotateKey({ description: "Namespaces by prefix" })),
    sections: S.Array(
      S.Array(Triple.annotateKey({ description: "One triple in a section" }).pipe(S.Opaque<Triple>())).annotateKey({
        description: "One section of the file"
      })
    ).annotateKey({ description: "Triples grouped into ordered sections" }),
    predicates: S.Array(Iri.annotateKey({ description: "One predicate in the writing order" })).pipe(
      S.annotateKey({ description: "The order of predicates within each subject" })
    )
  }).pipe($I.annotate("Projection", { description: "The ordered statements and declarations of a Turtle file" }))
) {
  /** Every triple of a projection, section after section. */
  static readonly triplesOf = (projection: Projection): ReadonlyArray<Triple> => A.flatten(projection.sections)
}
export declare namespace Projection {
  /**
   * `Projection` on the wire.
   *
   * @see {@link Projection} for the schema that checks fields such as `header` and `prefixes`
   * @category models
   */
  export interface Encoded {
    readonly header: readonly [string, string]
    readonly prefixes: R.ReadonlyRecord<string, Iri.Encoded>
    readonly sections: ReadonlyArray<ReadonlyArray<Triple.Encoded>>
    readonly predicates: ReadonlyArray<Iri.Encoded>
  }
}

export declare namespace ProjectContext {
  /**
   * The vocabulary and CURIE prefix used to identify terms on the wire.
   *
   * @see {@link ProjectContext} for the schema that checks the `vocabulary` and `prefix` fields
   * @category models
   */
  export interface Encoded {
    readonly vocabulary: Vocabulary.Encoded
    readonly prefix: string
  }
}

/**
 * Vocabulary and prefix for a projection
 *
 * @see {@link ProjectContext.Encoded} for the `vocabulary` and `prefix` fields
 * @category models
 */
export class ProjectContext extends S.Opaque<ProjectContext, { readonly brand: unique symbol }>()(
  S.Struct({
    vocabulary: Vocabulary.annotateKey({ description: "The vocabulary whose terms are projected or lifted" }).pipe(
      S.Opaque<Vocabulary>()
    ),
    prefix: S.String.pipe(S.annotateKey({ description: "The prefix of the vocabulary's CURIEs" }))
  }).pipe($I.annotate("ProjectContext", { description: "Vocabulary and prefix for a projection" }))
) {
  /** The registry namespaces and the context's two vocabulary namespaces, by prefix. */
  static readonly prefixesOf = (context: ProjectContext): R.ReadonlyRecord<string, Iri> => ({
    ...w3,
    gist: context.vocabulary.gist.namespace,
    [context.prefix]: context.vocabulary.namespace
  })
}

/**
 * The vocabulary and prefix fields shared by projections and the record lift.
 *
 * @category constants
 */
export const projectFields = ProjectContext.fields

/** The language every label and definition is written in (decision 11). */
const language = "en"

/** The name the files carry: the last segment of the base IRI. */
const nameOf = (vocabulary: Vocabulary): string => A.lastNonEmpty(Str.split("/")(vocabulary.base))

const versionOf = (version: Vocabulary["version"]): string => `${version.major}.${version.minor}.${version.patch}`

const headerOf: {
  (sources: string): (vocabulary: Vocabulary) => readonly [string, string]
  (vocabulary: Vocabulary, sources: string): readonly [string, string]
} = dual(2, (vocabulary: Vocabulary, sources: string): readonly [string, string] => [
  `GENERATED by bun run beep ontology write from ${sources}. Do not edit.`,
  `${nameOf(vocabulary)} ontology ${versionOf(vocabulary.version)}`
])

/**
 * The IRI of the OWL document: the namespace without its final slash, so its version IRI begins with the namespace.
 *
 * **Example** (Getting the OWL document IRI)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { threadContext } from "./Thread.rules.ts"
 * import { ontologyIri } from "./Project.rules.ts"
 *
 * const { vocabulary } = await Effect.runPromise(threadContext)
 * ontologyIri(vocabulary) // => `${vocabulary.base}/ontology`
 * ```
 *
 * @category getters
 */
export const ontologyIri = (vocabulary: Vocabulary): Iri => Str.slice(0, -1)(vocabulary.namespace)

/**
 * The IRI of the SKOS document.
 *
 * **Example** (Getting the SKOS document IRI)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { threadContext } from "./Thread.rules.ts"
 * import { taxonomyIri } from "./Project.rules.ts"
 *
 * const { vocabulary } = await Effect.runPromise(threadContext)
 * taxonomyIri(vocabulary) // => `${vocabulary.base}/taxonomy`
 * ```
 *
 * @category getters
 */
export const taxonomyIri = (vocabulary: Vocabulary): Iri => `${vocabulary.base}/taxonomy`

/** A document node: its type, its version IRI and its version, as section 8 writes them. */
const documentTriples: {
  (vocabulary: Vocabulary): (document: Iri) => ReadonlyArray<Triple>
  (document: Iri, vocabulary: Vocabulary): ReadonlyArray<Triple>
} = dual(2, (document: Iri, vocabulary: Vocabulary): ReadonlyArray<Triple> => {
  const version = versionOf(vocabulary.version)
  return [
    link(document, term("rdf", "type"), term("owl", "Ontology")),
    link(document, term("owl", "versionIRI"), `${document}/${version}`),
    literal(document, term("owl", "versionInfo"), version, term("xsd", "string"))
  ]
})

type Described = {
  readonly prefLabel: string
  readonly altLabels: ReadonlyArray<string>
  readonly definition: string
}

/** A term's words: one label, its other names, its definition, each in English. */
const wordsOf: {
  (described: Described): (subject: Iri) => ReadonlyArray<Triple>
  (subject: Iri, described: Described): ReadonlyArray<Triple>
} = dual(2, (subject: Iri, described: Described): ReadonlyArray<Triple> => [
  text(subject, term("skos", "prefLabel"), described.prefLabel, language),
  ...A.map(described.altLabels, (label) => text(subject, term("skos", "altLabel"), label, language)),
  text(subject, term("skos", "definition"), described.definition, language)
])

/**
 * A retired term's three statements (decision 33): `owl:deprecated true`, the successor named at that retirement, and
 * the version as a history note, which also says why when nothing replaces it. Its words are kept elsewhere; its
 * logical axioms are left out by the caller.
 */
const retirementOf: {
  (deprecation: Deprecation, successor: (key: string) => Iri): (subject: Iri) => ReadonlyArray<Triple>
  (subject: Iri, deprecation: Deprecation, successor: (key: string) => Iri): ReadonlyArray<Triple>
} = dual(3, (subject: Iri, deprecation: Deprecation, successor: (key: string) => Iri): ReadonlyArray<Triple> => {
  const since = versionOf(deprecation.since)
  return [
    literal(subject, term("owl", "deprecated"), "true", term("xsd", "boolean")),
    ...Deprecation.match(deprecation, {
      Replaced: (retired) => [
        link(subject, term("dcterms", "isReplacedBy"), successor(retired.replacedBy)),
        text(subject, term("skos", "historyNote"), `Deprecated in ${since}.`, language)
      ],
      Withdrawn: (retired) => [
        text(subject, term("skos", "historyNote"), `Deprecated in ${since}. ${retired.reason}`, language)
      ]
    })
  ]
})

/**
 * A term's logical axioms while it is live, or its three retirement statements once it is retired: a retired term
 * states no parent, category parent, domain, range or gist link (decision 33).
 */
const liveOrRetired: {
  (
    deprecation: O.Option<Deprecation>,
    successor: (key: string) => Iri,
    axioms: () => ReadonlyArray<Triple>
  ): (subject: Iri) => ReadonlyArray<Triple>
  (
    subject: Iri,
    deprecation: O.Option<Deprecation>,
    successor: (key: string) => Iri,
    axioms: () => ReadonlyArray<Triple>
  ): ReadonlyArray<Triple>
} = dual(
  4,
  (
    subject: Iri,
    deprecation: O.Option<Deprecation>,
    successor: (key: string) => Iri,
    axioms: () => ReadonlyArray<Triple>
  ): ReadonlyArray<Triple> =>
    O.match(deprecation, { onNone: axioms, onSome: (retired) => retirementOf(subject, retired, successor) })
)

/**
 * Every retirement the OWL file states: of a class, a property or a concept. A scheme's is not among them: the OWL
 * file writes no scheme, and only the SKOS file says a scheme is retired.
 */
const owlDeprecationsOf = (vocabulary: Vocabulary): ReadonlyArray<Deprecation> =>
  A.getSomes([
    ...R.collect(vocabulary.classes, (_key, entry) => entry.deprecation),
    ...R.collect(vocabulary.objectProperties, (_key, entry) => entry.deprecation),
    ...R.collect(vocabulary.datatypeProperties, (_key, entry) => entry.deprecation),
    ...A.flatMap(R.values(vocabulary.schemes), (scheme) =>
      R.collect(scheme.concepts, (_key, concept) => concept.deprecation)
    )
  ])

/**
 * A concept's IRI: the namespace, its scheme's key and its notation (decision 10).
 *
 * @category constructors
 */
export const conceptIri: {
  /**
   * Data-last. Building the IRI for the admin role concept.
   *
   * **Example** (Building the IRI for the admin role concept)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { threadContext } from "./Thread.rules.ts"
   * import { conceptIri } from "./Project.rules.ts"
   *
   * const { vocabulary } = await Effect.runPromise(threadContext)
   * conceptIri("MemberRoleScheme", "admin")(vocabulary) // => `${vocabulary.namespace}MemberRoleScheme-admin`
   * ```
   */
  (scheme: string, notation: string): (vocabulary: Vocabulary) => Iri
  /**
   * Data-first. Building the IRI for the admin role concept.
   *
   * **Example** (Building the IRI for the admin role concept)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { threadContext } from "./Thread.rules.ts"
   * import { conceptIri } from "./Project.rules.ts"
   *
   * const { vocabulary } = await Effect.runPromise(threadContext)
   * conceptIri(vocabulary, "MemberRoleScheme", "admin") // => `${vocabulary.namespace}MemberRoleScheme-admin`
   * ```
   */
  (vocabulary: Vocabulary, scheme: string, notation: string): Iri
} = dual(
  3,
  (vocabulary: Vocabulary, scheme: string, notation: string): Iri => `${vocabulary.namespace}${scheme}-${notation}`
)

/** A concept's retirement statements, its successor a concept of the same scheme; nothing while it is live. */
const retiredOnly: {
  (
    scheme: string,
    notation: string,
    deprecation: O.Option<Deprecation>
  ): (vocabulary: Vocabulary) => ReadonlyArray<Triple>
  (vocabulary: Vocabulary, scheme: string, notation: string, deprecation: O.Option<Deprecation>): ReadonlyArray<Triple>
} = dual(
  4,
  (
    vocabulary: Vocabulary,
    scheme: string,
    notation: string,
    deprecation: O.Option<Deprecation>
  ): ReadonlyArray<Triple> =>
    liveOrRetired(
      conceptIri(vocabulary, scheme, notation),
      deprecation,
      (successor) => conceptIri(vocabulary, scheme, successor),
      () => []
    )
)

/**
 * The predicates of the OWL file, in the order section 6.3's table lists them: the order a subject's statements are
 * written in, and the only predicates the file may state.
 *
 * @category constants
 */
export const owlPredicates: ReadonlyArray<Iri> = [
  term("rdf", "type"),
  term("rdfs", "subClassOf"),
  term("rdfs", "subPropertyOf"),
  term("rdfs", "domain"),
  term("rdfs", "range"),
  term("owl", "disjointWith"),
  term("owl", "versionIRI"),
  term("owl", "versionInfo"),
  term("dcterms", "source"),
  term("skos", "prefLabel"),
  term("skos", "altLabel"),
  term("skos", "definition"),
  // Decision 33: a retired term's three statements. `owl:deprecated` is OWL's own annotation property.
  term("owl", "deprecated"),
  term("dcterms", "isReplacedBy"),
  term("skos", "historyNote")
]

/**
 * The predicates of the SKOS file, in the order section 6.3's table lists them: the order a subject's statements are
 * written in, and the only predicates the file may state.
 *
 * @category constants
 */
export const skosPredicates: ReadonlyArray<Iri> = [
  term("rdf", "type"),
  term("owl", "versionIRI"),
  term("owl", "versionInfo"),
  term("skos", "prefLabel"),
  term("skos", "altLabel"),
  term("skos", "definition"),
  term("skos", "notation"),
  term("skos", "inScheme"),
  term("skos", "topConceptOf"),
  // Decision 33: the taxonomy alone says which codes are retired.
  term("owl", "deprecated"),
  term("dcterms", "isReplacedBy"),
  term("skos", "historyNote")
]

/** A file's own part of its projection: its sections, in order, and the predicates they may state, in order. */
type FileProjection = {
  readonly sections: ReadonlyArray<ReadonlyArray<Triple>>
  readonly predicates: ReadonlyArray<Iri>
}

/**
 * The projection of the vocabulary as one of its files: the header names the source, the prefixes are the context's,
 * and the file's own rule gives the rest.
 */
const vocabularyProjection = (
  file: (vocabulary: Vocabulary) => FileProjection
): {
  (source: string): (context: ProjectContext) => Projection
  (context: ProjectContext, source: string): Projection
} =>
  dual(2, (context: ProjectContext, source: string): Projection =>
    Projection.make({
      header: headerOf(context.vocabulary, source),
      prefixes: ProjectContext.prefixesOf(context),
      ...file(context.vocabulary)
    })
  )

/** One concept of a scheme, with its IRI. */
type ConceptAt = {
  readonly subject: Iri
  readonly scheme: string
  readonly notation: string
  readonly concept: Concept
}

/** The triples of every concept of every scheme, each as `of` says them, the concept's IRI given. */
const conceptTriples: {
  (of: (at: ConceptAt) => ReadonlyArray<Triple>): (vocabulary: Vocabulary) => ReadonlyArray<Triple>
  (vocabulary: Vocabulary, of: (at: ConceptAt) => ReadonlyArray<Triple>): ReadonlyArray<Triple>
} = dual(2, (vocabulary: Vocabulary, of: (at: ConceptAt) => ReadonlyArray<Triple>): ReadonlyArray<Triple> =>
  A.flatMap(R.toEntries(vocabulary.schemes), ([scheme, entry]) =>
    A.flatMap(R.toEntries(entry.concepts), ([notation, concept]) =>
      of({ subject: conceptIri(vocabulary, scheme, notation), scheme, notation, concept })
    )
  )
)

/** The OWL file's sections and predicates, as `owlProjection` writes them. */
const owlFile = (vocabulary: Vocabulary): FileProjection => {
  const inv = (key: string): Iri => `${vocabulary.namespace}${key}`
  const gist = (name: string): Iri => `${vocabulary.gist.namespace}${name}`
  const document = ontologyIri(vocabulary)
  const type = term("rdf", "type")
  const retirements = owlDeprecationsOf(vocabulary)
  // The two annotation properties of a retirement are declared only by a file that states one, so a vocabulary with
  // no retired term, or whose only retired term is a scheme, writes the file it wrote before decision 33 was built.
  // `owl:deprecated` is OWL's own.
  const annotations = A.map(
    [
      term("skos", "prefLabel"),
      term("skos", "altLabel"),
      term("skos", "definition"),
      term("dcterms", "source"),
      ...(A.isReadonlyArrayNonEmpty(retirements) ? [term("skos", "historyNote")] : []),
      ...(A.some(retirements, Deprecation.guards.Replaced) ? [term("dcterms", "isReplacedBy")] : [])
    ],
    (property) => link(property, type, term("owl", "AnnotationProperty"))
  )
  const gistClasses = [
    ...A.flatMap(R.toEntries(vocabulary.gist.classes), ([name, entry]) => [
      link(gist(name), type, term("owl", "Class")),
      ...O.match(entry.parent, {
        onNone: () => [],
        onSome: (parent) => [link(gist(name), term("rdfs", "subClassOf"), gist(parent))]
      })
    ]),
    // A pair is written once, from the IRI that sorts first.
    ...A.map(vocabulary.gist.disjointPairs, ([one, other]) => {
      const [first, second] =
        byCodePoint(gist(one), gist(other)) < 0 ? [gist(one), gist(other)] : [gist(other), gist(one)]
      return link(first, term("owl", "disjointWith"), second)
    })
  ]
  const classes = A.flatMap(R.toEntries(vocabulary.classes), ([key, entry]) => [
    link(inv(key), type, term("owl", "Class")),
    ...wordsOf(inv(key), entry),
    ...liveOrRetired(inv(key), entry.deprecation, inv, () => [
      ...ParentLink.match(entry.parent, {
        Gist: (parent) => [link(inv(key), term("rdfs", "subClassOf"), gist(parent.name))],
        Local: (parent) => [link(inv(key), term("rdfs", "subClassOf"), inv(parent.key))],
        None: () => []
      }),
      // Decision 12: each category the class also falls under is one more `rdfs:subClassOf`, beside its one parent.
      ...A.map(entry.categoryParents, (category) => link(inv(key), term("rdfs", "subClassOf"), inv(category)))
    ])
  ])
  const domainOf: {
    (domain: O.Option<string>): (key: string) => ReadonlyArray<Triple>
    (key: string, domain: O.Option<string>): ReadonlyArray<Triple>
  } = dual(2, (key: string, domain: O.Option<string>): ReadonlyArray<Triple> =>
    O.match(domain, { onNone: () => [], onSome: (named) => [link(inv(key), term("rdfs", "domain"), inv(named))] })
  )
  const gistParentOf: {
    (parent: O.Option<{ readonly name: string }>): (key: string) => ReadonlyArray<Triple>
    (key: string, parent: O.Option<{ readonly name: string }>): ReadonlyArray<Triple>
  } = dual(2, (key: string, parent: O.Option<{ readonly name: string }>): ReadonlyArray<Triple> =>
    O.match(parent, {
      onNone: () => [],
      onSome: (named) => [link(inv(key), term("rdfs", "subPropertyOf"), gist(named.name))]
    })
  )
  // Decision 16: a gist property is declared, so the OWL file says what the sub-property link points at, and no more:
  // gist's domain and range stay in the module for rule C9. Each sits among the properties of its kind.
  const gistRelations = A.flatMap(R.toEntries(vocabulary.gist.properties), ([name, entry]) =>
    GistProperty.guards.Object(entry) ? [link(gist(name), type, term("owl", "ObjectProperty"))] : []
  )
  const gistAttributes = A.flatMap(R.toEntries(vocabulary.gist.properties), ([name, entry]) =>
    GistProperty.guards.Datatype(entry) ? [link(gist(name), type, term("owl", "DatatypeProperty"))] : []
  )
  const objectProperties = [
    ...gistRelations,
    ...A.flatMap(R.toEntries(vocabulary.objectProperties), ([key, entry]) => [
      link(inv(key), type, term("owl", "ObjectProperty")),
      ...wordsOf(inv(key), entry),
      ...liveOrRetired(inv(key), entry.deprecation, inv, () => [
        ...domainOf(key, entry.domain),
        ...RangeTarget.match(entry.range, {
          External: ({ key: name }) =>
            name === "Unspecified" ? [] : [link(inv(key), term("rdfs", "range"), gist(name))],
          Class: (range) => [link(inv(key), term("rdfs", "range"), inv(range.key))],
          // Section 2.2: a concept of a scheme is no class, so no range is written.
          Scheme: () => []
        }),
        ...gistParentOf(key, entry.subPropertyOf)
      ])
    ])
  ]
  const datatypeProperties = [
    ...gistAttributes,
    // OWL 2 DL needs an explicit declaration for calendar days outside its built-in datatype map.
    ...(R.some(vocabulary.datatypeProperties, (entry) => entry.datatype === "xsd:date")
      ? [link(term("xsd", "date"), type, term("rdfs", "Datatype"))]
      : []),
    ...A.flatMap(R.toEntries(vocabulary.datatypeProperties), ([key, entry]) => [
      link(inv(key), type, term("owl", "DatatypeProperty")),
      ...wordsOf(inv(key), entry),
      ...liveOrRetired(inv(key), entry.deprecation, inv, () => [
        ...domainOf(key, entry.domain),
        link(inv(key), term("rdfs", "range"), datatypeIri(entry.datatype)),
        ...gistParentOf(key, entry.subPropertyOf)
      ])
    ])
  ]
  // A retired concept is still an individual a stored code names: it stays a named individual and states its
  // retirement here as in the SKOS file (report 12 section 3). Its typing by the class it is also an instance of is a
  // class assertion, a logical axiom of OWL 2, so it goes with the others (decision 33).
  const catalog = R.has(vocabulary.classes, "InventoryItemSpecification")
  const axioms = catalog
    ? [
        ...A.map(catalogAxioms.disjoint, ([left, right]) => link(inv(left), term("owl", "disjointWith"), inv(right))),
        ...A.flatMap(R.toEntries(catalogAxioms.individuals), ([id, individual]) => [
          link(inv(id), type, term("owl", "NamedIndividual")),
          link(inv(id), type, inv(individual.type)),
          text(inv(id), term("skos", "prefLabel"), individual.label, language),
          text(inv(id), term("skos", "definition"), individual.definition, language)
        ]),
        ...R.collect(catalogAxioms.dimensions, (unit, dimension) =>
          link(
            conceptIri(vocabulary, "UnitOfMeasureCodeScheme", unit),
            inv("hasDimension"),
            conceptIri(vocabulary, "MeasurementDimensionScheme", dimension)
          )
        )
      ]
    : []
  const individuals = conceptTriples(vocabulary, ({ subject, scheme, concept }) => [
    ...(scheme === "MeasurementDimensionScheme" ? [link(subject, type, gist("Aspect"))] : []),
    link(subject, type, term("owl", "NamedIndividual")),
    ...liveOrRetired(
      subject,
      concept.deprecation,
      (successor) => conceptIri(vocabulary, scheme, successor),
      () =>
        O.match(concept.alsoInstanceOf, {
          onNone: () => [],
          onSome: (key) => [link(subject, type, inv(key))]
        })
    )
  ])
  return {
    sections: [
      [...documentTriples(document, vocabulary), link(document, term("dcterms", "source"), vocabulary.gist.versionIri)],
      annotations,
      gistClasses,
      classes,
      objectProperties,
      datatypeProperties,
      individuals,
      axioms
    ],
    predicates: catalog ? [...owlPredicates, inv("hasDimension")] : owlPredicates
  }
}

/**
 * The OWL file (section 8): the document, the annotation properties it uses (four, and the two of a retirement when it
 * states one), the gist classes with their links and pairs, the vocabulary's classes and properties with each gist
 * property among those of its kind, and every concept as a named individual, typed by its class where it is also an
 * instance of one and is live.
 *
 * @category converting
 */
export const owlProjection: {
  /**
   * Data-last. Projecting the vocabulary as OWL.
   *
   * **Example** (Projecting the vocabulary as OWL)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { threadContext } from "./Thread.rules.ts"
   * import { ProjectContext, owlProjection } from "./Project.rules.ts"
   *
   * const context = ProjectContext.make(await Effect.runPromise(threadContext))
   * owlProjection("packages/kernel/src/Terms.vocab.ts")(context).sections.length // => 8
   * ```
   */
  (source: string): (context: ProjectContext) => Projection
  /**
   * Data-first. Projecting the vocabulary as OWL.
   *
   * **Example** (Projecting the vocabulary as OWL)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { threadContext } from "./Thread.rules.ts"
   * import { ProjectContext, owlProjection } from "./Project.rules.ts"
   *
   * const context = ProjectContext.make(await Effect.runPromise(threadContext))
   * owlProjection(context, "packages/kernel/src/Terms.vocab.ts").sections.length // => 8
   * ```
   */
  (context: ProjectContext, source: string): Projection
} = vocabularyProjection(owlFile)

/** The SKOS file's sections and predicates, as `skosProjection` writes them. */
const skosFile = (vocabulary: Vocabulary): FileProjection => {
  const inv = (key: string): Iri => `${vocabulary.namespace}${key}`
  const type = term("rdf", "type")
  // A retired scheme or concept keeps its notation, its scheme and its words, so a stored code still resolves; the
  // taxonomy alone says which codes are retired (report 12 section 3).
  const schemes = A.flatMap(R.toEntries(vocabulary.schemes), ([key, entry]) => [
    link(inv(key), type, term("skos", "ConceptScheme")),
    ...wordsOf(inv(key), entry),
    ...liveOrRetired(inv(key), entry.deprecation, inv, () => [])
  ])
  const concepts = conceptTriples(vocabulary, ({ subject, scheme, notation, concept }) => [
    link(subject, type, term("skos", "Concept")),
    ...wordsOf(subject, concept),
    literal(subject, term("skos", "notation"), notation, term("xsd", "string")),
    link(subject, term("skos", "inScheme"), inv(scheme)),
    link(subject, term("skos", "topConceptOf"), inv(scheme)),
    ...retiredOnly(vocabulary, scheme, notation, concept.deprecation)
  ])
  return {
    sections: [documentTriples(taxonomyIri(vocabulary), vocabulary), schemes, concepts],
    predicates: skosPredicates
  }
}

/**
 * The SKOS file (section 8): the document, the schemes, and each concept with its notation, its scheme and its words.
 * Every concept is a top concept of its scheme: the vocabulary states no broader one.
 *
 * @category converting
 */
export const skosProjection: {
  /**
   * Data-last. Projecting the vocabulary as SKOS.
   *
   * **Example** (Projecting the vocabulary as SKOS)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { threadContext } from "./Thread.rules.ts"
   * import { ProjectContext, skosProjection } from "./Project.rules.ts"
   *
   * const context = ProjectContext.make(await Effect.runPromise(threadContext))
   * skosProjection("packages/kernel/src/Terms.vocab.ts")(context).sections.length // => 3
   * ```
   */
  (source: string): (context: ProjectContext) => Projection
  /**
   * Data-first. Projecting the vocabulary as SKOS.
   *
   * **Example** (Projecting the vocabulary as SKOS)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { threadContext } from "./Thread.rules.ts"
   * import { ProjectContext, skosProjection } from "./Project.rules.ts"
   *
   * const context = ProjectContext.make(await Effect.runPromise(threadContext))
   * skosProjection(context, "packages/kernel/src/Terms.vocab.ts").sections.length // => 3
   * ```
   */
  (context: ProjectContext, source: string): Projection
} = vocabularyProjection(skosFile)

/**
 * A graph as a file: one section, its predicates `rdf:type` and then the vocabulary's own properties by IRI.
 *
 * @category converting
 */
export const graphProjection: {
  /**
   * Data-last. Projecting a graph from fixture and member sources.
   *
   * **Example** (Projecting a graph from fixture and member sources)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { threadContext } from "./Thread.rules.ts"
   * import { ProjectContext, graphProjection } from "./Project.rules.ts"
   *
   * const context = ProjectContext.make(await Effect.runPromise(threadContext))
   * graphProjection("fixture.ttl", [])(context).sections.length // => 1
   * ```
   */
  (sources: string, graph: ReadonlyArray<Triple>): (context: ProjectContext) => Projection
  /**
   * Data-first. Projecting a graph from fixture and member sources.
   *
   * **Example** (Projecting a graph from fixture and member sources)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { threadContext } from "./Thread.rules.ts"
   * import { ProjectContext, graphProjection } from "./Project.rules.ts"
   *
   * const context = ProjectContext.make(await Effect.runPromise(threadContext))
   * graphProjection(context, "fixture.ttl", []).sections.length // => 1
   * ```
   */
  (context: ProjectContext, sources: string, graph: ReadonlyArray<Triple>): Projection
} = dual(3, (context: ProjectContext, sources: string, graph: ReadonlyArray<Triple>): Projection => {
  const { vocabulary } = context
  const properties = A.map(
    [...R.keys(vocabulary.objectProperties), ...R.keys(vocabulary.datatypeProperties)],
    (key): Iri => `${vocabulary.namespace}${key}`
  )
  return Projection.make({
    header: headerOf(vocabulary, sources),
    prefixes: ProjectContext.prefixesOf(context),
    sections: [graph],
    predicates: [term("rdf", "type"), ...A.sort(properties, byCodePoint)]
  })
})
