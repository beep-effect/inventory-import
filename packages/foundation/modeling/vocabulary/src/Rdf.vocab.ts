/**
 * The RDF vocabulary registry used by the pointer helpers.
 *
 * @packageDocumentation
 */

import type { Curie, VocabShape } from "./Vocab.ts"

/** The W3C terms a projection may name, by prefix: each namespace IRI and its local names. */
// literal-case: W3C local names (rdf, rdfs, skos, owl), written into the projected Turtle as written
const W3cVocab = {
  rdf: {
    iri: "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
    terms: [
      "Alt",
      "Bag",
      "HTML",
      "List",
      "Property",
      "Seq",
      "Statement",
      "XMLLiteral",
      "first",
      "langString",
      "nil",
      "object",
      "predicate",
      "rest",
      "subject",
      "type",
      "value"
    ] as const
  },
  rdfs: {
    iri: "http://www.w3.org/2000/01/rdf-schema#",
    terms: [
      "Class",
      "Container",
      "ContainerMembershipProperty",
      "Datatype",
      "Literal",
      "Resource",
      "comment",
      "domain",
      "isDefinedBy",
      "label",
      "member",
      "range",
      "seeAlso",
      "subClassOf",
      "subPropertyOf"
    ] as const
  },
  skos: {
    iri: "http://www.w3.org/2004/02/skos/core#",
    terms: [
      "Collection",
      "Concept",
      "ConceptScheme",
      "OrderedCollection",
      "altLabel",
      "broadMatch",
      "broader",
      "broaderTransitive",
      "changeNote",
      "closeMatch",
      "definition",
      "editorialNote",
      "exactMatch",
      "example",
      "hasTopConcept",
      "hiddenLabel",
      "historyNote",
      "inScheme",
      "mappingRelation",
      "member",
      "memberList",
      "narrowMatch",
      "narrower",
      "narrowerTransitive",
      "notation",
      "note",
      "prefLabel",
      "related",
      "relatedMatch",
      "scopeNote",
      "semanticRelation",
      "topConceptOf"
    ] as const
  },
  owl: {
    iri: "http://www.w3.org/2002/07/owl#",
    terms: [
      "AnnotationProperty",
      "AsymmetricProperty",
      "Class",
      "DatatypeProperty",
      "FunctionalProperty",
      "InverseFunctionalProperty",
      "IrreflexiveProperty",
      "NamedIndividual",
      "Nothing",
      "ObjectProperty",
      "Ontology",
      "ReflexiveProperty",
      "SymmetricProperty",
      "Thing",
      "TransitiveProperty",
      "backwardCompatibleWith",
      "deprecated",
      "equivalentClass",
      "equivalentProperty",
      "imports",
      "incompatibleWith",
      "inverseOf",
      "priorVersion",
      "sameAs",
      "versionInfo"
    ] as const
  }
} as const satisfies VocabShape

/**
 * The registry the writer takes every predicate and type from: the W3C terms, plus `owl:disjointWith` and
 * `owl:versionIRI`, which they lack, an `xsd` prefix holding only the datatypes a vocabulary states, and a `dcterms`
 * prefix holding only the two annotations a projection writes (a generated file's source, a retired term's successor).
 * A datatype or an annotation is added here by the slice that first writes it (`boolean` by the party slice, for its
 * flags); `owl:AllDisjointClasses` is not added, because a projection states disjointness as pairs.
 *
 * **Details**
 *
 * Runtime type of `RdfVocab`.
 *
 * **Example** (Listing the XML Schema terms used by the reference)
 *
 * ```ts
 * import { RdfVocab } from "@beep/vocabulary/Rdf"
 *
 * RdfVocab.xsd.terms // => ["string", "dateTime", "boolean", "decimal", "integer", "date", "double"]
 * ```
 *
 * @category constants
 */
// literal-case: W3C and Dublin Core local names, written into the projected Turtle as written
export const RdfVocab = {
  ...W3cVocab,
  owl: { iri: W3cVocab.owl.iri, terms: [...W3cVocab.owl.terms, "disjointWith", "versionIRI"] },
  xsd: {
    iri: "http://www.w3.org/2001/XMLSchema#",
    terms: ["string", "dateTime", "boolean", "decimal", "integer", "date", "double"]
  },
  dcterms: { iri: "http://purl.org/dc/terms/", terms: ["isReplacedBy", "source"] }
} as const satisfies VocabShape

export type RdfVocab = typeof RdfVocab

/**
 * A CURIE the registry knows, such as `rdf:type`, `owl:disjointWith` or `xsd:dateTime`.
 *
 * @category models
 */
export type RdfCurie = Curie<RdfVocab>

/**
 * The literal datatypes a datatype property may state, the local names under `xsd`.
 *
 * @category models
 */
export type XsdTerm = RdfVocab["xsd"]["terms"][number]
