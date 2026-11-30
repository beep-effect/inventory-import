/**
 * The W3C terms a projection of a vocabulary may write, as one registry. The base terms are this package's own copy of
 * what `@beep/identity/Vocab` held as `CoreVocab` until beep-effect moved its terms to a generated registry (#3439),
 * which is not vendored here; a prefix is replaced whole, so the `owl` entry spreads the base terms before adding its
 * own. Gist names are not here: which gist classes a vocabulary admits is that vocabulary's choice, held in its own
 * `gist` projection.
 *
 * @packageDocumentation
 */

import type { Curie, VocabShape } from "@beep/identity/Vocab"

/** The W3C and schema.org terms a projection may name, by prefix: each namespace IRI and its local names. */
const W3cVocab = {
  dcat: {
    iri: "http://www.w3.org/ns/dcat#",
    terms: [
      "Catalog",
      "CatalogRecord",
      "DataService",
      "Dataset",
      "DatasetSeries",
      "Distribution",
      "Relationship",
      "Resource",
      "Role",
      "accessService",
      "accessURL",
      "bbox",
      "byteSize",
      "catalog",
      "centroid",
      "compressFormat",
      "contactPoint",
      "dataset",
      "distribution",
      "downloadURL",
      "endDate",
      "endpointDescription",
      "endpointURL",
      "first",
      "hadRole",
      "inCatalog",
      "inSeries",
      "keyword",
      "landingPage",
      "last",
      "mediaType",
      "next",
      "packageFormat",
      "prev",
      "qualifiedRelation",
      "record",
      "resource",
      "servesDataset",
      "service",
      "spatialResolutionInMeters",
      "startDate",
      "temporalResolution",
      "theme",
      "themeTaxonomy",
      "version"
    ] as const
  },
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
  },
  dcterms: {
    iri: "http://purl.org/dc/terms/",
    terms: [
      "Agent",
      "AgentClass",
      "BibliographicResource",
      "Box",
      "DCMIType",
      "DDC",
      "FileFormat",
      "Frequency",
      "IMT",
      "ISO3166",
      "ISO639-2",
      "ISO639-3",
      "Jurisdiction",
      "LCC",
      "LCSH",
      "LicenseDocument",
      "LinguisticSystem",
      "Location",
      "LocationPeriodOrJurisdiction",
      "MESH",
      "MediaType",
      "MediaTypeOrExtent",
      "MethodOfAccrual",
      "MethodOfInstruction",
      "NLM",
      "Period",
      "PeriodOfTime",
      "PhysicalMedium",
      "PhysicalResource",
      "Point",
      "Policy",
      "ProvenanceStatement",
      "RFC1766",
      "RFC3066",
      "RFC4646",
      "RFC5646",
      "RightsStatement",
      "SizeOrDuration",
      "Standard",
      "TGN",
      "UDC",
      "URI",
      "W3CDTF",
      "abstract",
      "accessRights",
      "accrualMethod",
      "accrualPeriodicity",
      "accrualPolicy",
      "alternative",
      "audience",
      "available",
      "bibliographicCitation",
      "conformsTo",
      "contributor",
      "coverage",
      "created",
      "creator",
      "date",
      "dateAccepted",
      "dateCopyrighted",
      "dateSubmitted",
      "description",
      "educationLevel",
      "extent",
      "format",
      "hasFormat",
      "hasPart",
      "hasVersion",
      "identifier",
      "instructionalMethod",
      "isFormatOf",
      "isPartOf",
      "isReferencedBy",
      "isReplacedBy",
      "isRequiredBy",
      "isVersionOf",
      "issued",
      "language",
      "license",
      "mediator",
      "medium",
      "modified",
      "provenance",
      "publisher",
      "references",
      "relation",
      "replaces",
      "requires",
      "rights",
      "rightsHolder",
      "source",
      "spatial",
      "subject",
      "tableOfContents",
      "temporal",
      "title",
      "type",
      "valid"
    ] as const
  },
  schema: {
    iri: "https://schema.org/",
    terms: [
      "Athlete",
      "CreativeWork",
      "Event",
      "Organization",
      "Person",
      "SportsTeam",
      "Thing",
      "URL",
      "birthDate",
      "knows",
      "memberOf",
      "name",
      "url"
    ] as const
  }
} as const satisfies VocabShape

/**
 * The registry the writer takes every predicate and type from: the W3C terms, plus `owl:disjointWith` and
 * `owl:versionIRI`, which they lack, and an `xsd` prefix holding only the datatypes a vocabulary states.
 * A datatype is added here by the slice that first writes it (`boolean` by the party slice, for its flags);
 * `owl:AllDisjointClasses` is not added, because a projection states disjointness as pairs.
 *
 * @example RdfVocab.xsd.terms // ["string", "dateTime", "boolean"]
 */
export const RdfVocab = {
  ...W3cVocab,
  owl: { iri: W3cVocab.owl.iri, terms: [...W3cVocab.owl.terms, "disjointWith", "versionIRI"] },
  xsd: { iri: "http://www.w3.org/2001/XMLSchema#", terms: ["string", "dateTime", "boolean"] }
} as const satisfies VocabShape

/** Runtime type of {@link RdfVocab}. */
export type RdfVocab = typeof RdfVocab

/** A CURIE the registry knows, such as `rdf:type`, `owl:disjointWith` or `xsd:dateTime`. */
export type RdfCurie = Curie<RdfVocab>

/** The literal datatypes a datatype property may state, the local names under `xsd`. */
export type XsdTerm = RdfVocab["xsd"]["terms"][number]
