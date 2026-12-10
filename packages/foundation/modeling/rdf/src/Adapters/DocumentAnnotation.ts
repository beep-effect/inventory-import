/**
 * Typed OA document annotation profile composing SPAR types and PROV attribution.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { IRIReference } from "@beep/iri/Iri"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { PoPattern } from "@beep/schema/PatternOntology"

import { iri } from "../Registry.ts"
import { CITO_NAMESPACE, CITO_TERMS } from "../Vocab/Cito.ts"
import { DEO_NAMESPACE, DEO_TERMS } from "../Vocab/Deo.ts"
import { DOCO_NAMESPACE, DOCO_TERMS } from "../Vocab/Doco.ts"
import { FABIO_NAMESPACE, FABIO_TERMS } from "../Vocab/Fabio.ts"
import { PROV_NAMESPACE } from "../Vocab/Prov.ts"
import { RDF_NAMESPACE } from "../Vocab/Rdf.ts"
import { $I } from "../internal/identity.ts"
import { WebAnnotationFragmentSelector } from "./WebAnnotation.ts"

const documentPatternIri = iri("document:pattern")
const documentCitationIri = iri("document:citation")

/**
 * JSON-LD context for the OA/SPAR/PROV document profile.
 *
 * **Example** (Read the profile context)
 *
 * ```ts
 * import { DOCUMENT_ANNOTATION_CONTEXT } from "@beep/rdf/Adapters/DocumentAnnotation"
 *
 * DOCUMENT_ANNOTATION_CONTEXT[0] // => "http://www.w3.org/ns/anno.jsonld"
 * ```
 *
 * @category constants
 */
export const DOCUMENT_ANNOTATION_CONTEXT = [
  "http://www.w3.org/ns/anno.jsonld",
  {
    rdf: RDF_NAMESPACE,
    prov: PROV_NAMESPACE,
    discourseType: { "@id": "rdf:type", "@type": "@id" },
    pattern: documentPatternIri,
    citation: documentCitationIri,
    subject: { "@id": "rdf:subject", "@type": "@id" },
    predicate: { "@id": "rdf:predicate", "@type": "@id" },
    object: { "@id": "rdf:object", "@type": "@id" },
    wasAttributedTo: { "@id": "prov:wasAttributedTo", "@type": "@id" },
    wasGeneratedBy: { "@id": "prov:wasGeneratedBy", "@type": "@id" }
  }
] as const

const $Doc = $I.create("Adapters/DocumentAnnotation")
const DocoTerm = LiteralKit(DOCO_TERMS)
const DeoTerm = LiteralKit(DEO_TERMS)
const FabioTerm = LiteralKit(FABIO_TERMS)
const CitoTerm = LiteralKit(CITO_TERMS)
const DeoType = S.TemplateLiteral([DEO_NAMESPACE, DeoTerm]).pipe(
  $Doc.annotate("DeoType", { description: "Curated DEO discourse class IRI." })
)
const StructuralType = S.Union([S.TemplateLiteral([DOCO_NAMESPACE, DocoTerm]), DeoType]).pipe(
  $Doc.annotate("StructuralType", { description: "Curated DOCO or DEO type of the annotated node." })
)
const DocumentType = S.TemplateLiteral([FABIO_NAMESPACE, FabioTerm]).pipe(
  $Doc.annotate("DocumentType", { description: "Curated FaBiO type of the containing document." })
)
const CitationPredicate = S.TemplateLiteral([CITO_NAMESPACE, CitoTerm]).pipe(
  $Doc.annotate("CitationPredicate", { description: "Curated CiTO predicate carried by a citation statement." })
)
const optionalIri = S.OptionFromOptionalKey(IRIReference).pipe(S.withConstructorDefault(Effect.succeedNone))

type DocoIri = `${typeof DOCO_NAMESPACE}${(typeof DOCO_TERMS)[number]}`
type DeoIri = `${typeof DEO_NAMESPACE}${(typeof DEO_TERMS)[number]}`
type FabioIri = `${typeof FABIO_NAMESPACE}${(typeof FABIO_TERMS)[number]}`
type CitoIri = `${typeof CITO_NAMESPACE}${(typeof CITO_TERMS)[number]}`

/**
 * RDF statement carrying an optional citation intent without inference.
 *
 * **Example** (Decode a citation statement)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { DocumentCitation } from "@beep/rdf/Adapters/DocumentAnnotation"
 *
 * const decoded = Effect.runSync(
 *   S.decodeUnknownEffect(DocumentCitation)({
 *     type: "rdf:Statement",
 *     subject: "https://example.org/revision",
 *     predicate: "http://purl.org/spar/cito/citesAsEvidence",
 *     object: "https://example.org/source"
 *   })
 * )
 * decoded.predicate // => "http://purl.org/spar/cito/citesAsEvidence"
 * ```
 *
 * @category models
 */
export class DocumentCitation extends S.Opaque<DocumentCitation, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: W3C RDF CURIE
    type: S.tag("rdf:Statement"),
    subject: IRIReference,
    predicate: CitationPredicate,
    object: IRIReference
  }).pipe(
    $Doc.annotate("DocumentCitation", {
      description: "RDF statement carrying an optional citation intent without inference."
    })
  )
) {}

export declare namespace DocumentCitation {
  /**
   * Wire shape of a {@link DocumentCitation}.
   *
   * @category models
   */
  export interface Encoded {
    readonly type: "rdf:Statement"
    readonly subject: IRIReference.Encoded
    readonly predicate: CitoIri
    readonly object: IRIReference.Encoded
  }
}

/**
 * SPAR structural/document typing with per-instance refinement and PROV.
 *
 * **Details**
 *
 * The first type is DOCO or DEO; the second is FaBiO. A pattern refinement
 * belongs to this annotation instance and does not modify syntax constructor
 * annotations. PROV attribution and generation refer to external resources.
 *
 * **Example** (Decode a multi-pattern title)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { DocumentAnnotationBody } from "@beep/rdf/Adapters/DocumentAnnotation"
 *
 * const decoded = Effect.runSync(
 *   S.decodeUnknownEffect(DocumentAnnotationBody)({
 *     type: ["http://purl.org/spar/doco/Title", "http://purl.org/spar/fabio/Report"],
 *     pattern: "block"
 *   })
 * )
 * decoded.type[0] // => "http://purl.org/spar/doco/Title"
 * ```
 *
 * @category models
 */
export class DocumentAnnotationBody extends S.Opaque<DocumentAnnotationBody, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.Tuple([StructuralType, DocumentType]),
    discourseType: S.OptionFromOptionalKey(DeoType).pipe(S.withConstructorDefault(Effect.succeedNone)),
    pattern: S.OptionFromOptionalKey(PoPattern).pipe(S.withConstructorDefault(Effect.succeedNone)),
    citation: S.OptionFromOptionalKey(DocumentCitation).pipe(S.withConstructorDefault(Effect.succeedNone)),
    wasAttributedTo: optionalIri,
    wasGeneratedBy: optionalIri
  }).pipe(
    $Doc.annotate("DocumentAnnotationBody", {
      description: "SPAR structural/document typing with per-instance refinement and PROV."
    })
  )
) {}

export declare namespace DocumentAnnotationBody {
  /**
   * Wire shape of a {@link DocumentAnnotationBody}.
   *
   * @category models
   */
  export interface Encoded {
    readonly type: readonly [DocoIri | DeoIri, FabioIri]
    readonly discourseType?: DeoIri
    readonly pattern?: PoPattern
    readonly citation?: DocumentCitation.Encoded
    readonly wasAttributedTo?: IRIReference.Encoded
    readonly wasGeneratedBy?: IRIReference.Encoded
  }
}

class NodeTarget extends S.Opaque<NodeTarget, { readonly brand: unique symbol }>()(
  S.Struct({
    source: IRIReference,
    type: S.tag("SpecificResource"),
    selector: WebAnnotationFragmentSelector
  }).pipe(
    $Doc.annotate("NodeTarget", {
      description: "Web Annotation SpecificResource target selecting a document fragment."
    })
  )
) {}

/**
 * OA document annotation with stable node selector and SPAR/PROV body.
 *
 * **Details**
 *
 * Use the revision resource IRI as target source and an Md section-fold node id
 * (`md-v1/b/N`) as the FragmentSelector value; the Markdown package checks the
 * block-path grammar where the selector resolves to an Md node. The context pins
 * the OA context and defines SPAR, RDF statement and PROV properties explicitly.
 *
 * **Example** (Decode a revision annotation)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { DocumentAnnotation } from "@beep/rdf/Adapters/DocumentAnnotation"
 *
 * const decoded = Effect.runSync(
 *   S.decodeUnknownEffect(DocumentAnnotation)({
 *     id: "https://example.org/annotation/1",
 *     type: "Annotation",
 *     target: {
 *       type: "SpecificResource",
 *       source: "https://example.org/revision/1",
 *       selector: { type: "FragmentSelector", value: "md-v1/b/2" }
 *     },
 *     body: { type: ["http://purl.org/spar/doco/Title", "http://purl.org/spar/fabio/Report"] }
 *   })
 * )
 * decoded.target.selector.value // => "md-v1/b/2"
 * ```
 *
 * @category models
 */
export class DocumentAnnotation extends S.Opaque<DocumentAnnotation, { readonly brand: unique symbol }>()(
  S.Struct({
    "@context": S.Tuple([
      // literal-case: W3C Web Annotation JSON-LD context IRI
      S.Literal("http://www.w3.org/ns/anno.jsonld"),
      S.Struct({
        // literal-case: W3C RDF namespace IRI
        rdf: S.tag("http://www.w3.org/1999/02/22-rdf-syntax-ns#"),
        // literal-case: W3C PROV namespace IRI
        prov: S.tag("http://www.w3.org/ns/prov#"),
        // literal-case: W3C RDF/JSON-LD keyword
        discourseType: S.Struct({ "@id": S.tag("rdf:type"), "@type": S.tag("@id") }),
        pattern: S.tag(documentPatternIri),
        citation: S.tag(documentCitationIri),
        // literal-case: W3C RDF/JSON-LD keyword
        subject: S.Struct({ "@id": S.tag("rdf:subject"), "@type": S.tag("@id") }),
        // literal-case: W3C RDF/JSON-LD keyword
        predicate: S.Struct({ "@id": S.tag("rdf:predicate"), "@type": S.tag("@id") }),
        // literal-case: W3C RDF/JSON-LD keyword
        object: S.Struct({ "@id": S.tag("rdf:object"), "@type": S.tag("@id") }),
        // literal-case: W3C PROV/JSON-LD keyword
        wasAttributedTo: S.Struct({ "@id": S.tag("prov:wasAttributedTo"), "@type": S.tag("@id") }),
        // literal-case: W3C PROV/JSON-LD keyword
        wasGeneratedBy: S.Struct({ "@id": S.tag("prov:wasGeneratedBy"), "@type": S.tag("@id") })
      })
    ]).pipe(
      S.withConstructorDefault(Effect.succeed(DOCUMENT_ANNOTATION_CONTEXT)),
      S.withDecodingDefaultKey(Effect.succeed(DOCUMENT_ANNOTATION_CONTEXT))
    ),
    id: IRIReference,
    type: S.tag("Annotation"),
    target: NodeTarget,
    body: DocumentAnnotationBody
  }).pipe(
    $Doc.annotate("DocumentAnnotation", {
      description: "OA document annotation with stable node selector and SPAR/PROV body."
    })
  )
) {}

export declare namespace DocumentAnnotation {
  /**
   * Plain OA JSON-LD representation accepted and emitted by the annotation codec.
   *
   * @category models
   */
  export interface Encoded {
    readonly "@context"?: typeof DOCUMENT_ANNOTATION_CONTEXT
    readonly id: IRIReference.Encoded
    readonly type: "Annotation"
    readonly target: {
      readonly source: IRIReference.Encoded
      readonly type: "SpecificResource"
      readonly selector: WebAnnotationFragmentSelector.Encoded
    }
    readonly body: DocumentAnnotationBody.Encoded
  }
}
