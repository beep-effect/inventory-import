/**
 * The OA and NIF adapter of `@beep/annotation`: an annotation document over
 * the five OA kinds written as a W3C Web Annotation dataset, and third-party
 * OA input read back into one.
 *
 * **Details**
 *
 * The codec supports one declared profile ({@link OaProfileClass},
 * {@link OaProfileProperty}) and writes NIF for `Sentence` and `Word` on
 * export only ({@link NifExportTerm}). Offsets are Unicode code points on the
 * wire and UTF-16 code units in the document. Every annotation, occurrence,
 * run and native activity prints as its instance IRI, so the encoder's output
 * is ground. Every generation is one run entity
 * `<run> prov:specializationOf <annotation>`, with its stated time and its
 * activity on the run.
 *
 * - {@link encodeOa} writes a document and its imported activities.
 * - {@link decodeOa} reads third-party input: it mints every key from the
 *   content it reads, rejects the annotations the profile cannot take into a
 *   residual with their reasons, and attributes unattributed annotations to
 *   the import activity.
 * - {@link normalize} is the profile projection of an input in the encoder's
 *   form, written as rules over quads apart from both, so two implementations
 *   are compared: `encode(decode(s))` and `normalize(s)` are one quad set.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { constant, dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Match from "effect/Match"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import type * as Digest from "effect/crypto/Digest"

import { IRI, IRIReference } from "@beep/iri/Iri"
import type { PreimageMintError } from "@beep/jsonc/Mint"
import { definePreimage } from "@beep/jsonc/Mint"
import type { WebAnnotationAnchorRefused } from "@beep/rdf/Adapters/WebAnnotation"
import {
  WebAnnotationSelector,
  WebAnnotationTarget,
  WebAnnotationTextPositionSelector,
  WebAnnotationTextQuoteSelector,
  textAnchorToWebAnnotationTarget,
  webAnnotationTargetToTextAnchor
} from "@beep/rdf/Adapters/WebAnnotation"
import type { CanonicalizationLimitExceeded } from "@beep/rdf/Canonical"
import { DatasetDigest, canonicalDigest } from "@beep/rdf/Canonical"
import { instanceHash, instanceIri } from "@beep/rdf/InstanceIri"
import * as Rdf from "@beep/rdf/Rdf"
import { iri, mint } from "@beep/rdf/Registry"
import { TermIri } from "@beep/rdf/Term"
import { ActivityId, ContentHash, DomainTag } from "@beep/schema/ContentHash"
import { LiteralKit } from "@beep/schema/LiteralKit"
import type { OccurrenceId } from "@beep/text/Occurrence"
import { Anchored, mintOccurrenceId } from "@beep/text/Occurrence"
import { convertPosition } from "@beep/text/OffsetUnit"
import { SourceTextIdentity } from "@beep/text/SourceTextIdentity"
import type { VerifiedSourceText } from "@beep/text/VerifiedTextAnchor"
import {
  VerifyTextAnchorAgainstVerifiedSourceInput,
  toTextAnchorVerificationReceipt,
  verifyTextAnchorAgainstVerifiedSource
} from "@beep/text/VerifiedTextAnchor"

import { makeDocumentCodec } from "../AnnotationDocument.ts"
import type { AnnotationId } from "../AnnotationId.schema.ts"
import { mintRunEntityId } from "../Generation.ts"
import type { Annotation, KindName } from "../Kind.ts"
import { mintAnnotationId } from "../Kind.ts"
import { Mention, OaDocument, OaKinds, Paragraph, Sentence, Title, Word } from "../Kinds.schema.ts"
import { merge } from "../Merge.ts"
import { $I } from "../internal/identity.ts"

/**
 * The classes of the declared OA profile.
 *
 * **Details**
 *
 * Nothing outside these classes is read into a document.
 *
 * **Example** (Check a profile class)
 *
 * ```ts
 * import { OaProfileClass } from "@beep/annotation/rdf/OaCodec"
 *
 * OaProfileClass.is("oa:TextQuoteSelector") // => true
 * OaProfileClass.is("oa:FragmentSelector") // => false
 * ```
 *
 * @see {@link OaProfileClass.Encoded} for the annotation classes in the profile
 * @category models
 */
// literal-case: these are W3C OA and PROV CURIEs, spelled as the registry declares them.
export const OaProfileClass = LiteralKit([
  "oa:Annotation",
  "oa:SpecificResource",
  "oa:TextPositionSelector",
  "oa:TextQuoteSelector",
  "prov:Activity"
]).pipe($I.annotate("OaProfileClass", { description: "The classes of the declared OA profile." }))

export type OaProfileClass = typeof OaProfileClass.Type

export declare namespace OaProfileClass {
  /**
   * A profile class CURIE as it is written.
   *
   * @see {@link OaProfileClass} for the schema that checks the annotation classes in the profile
   * @category models
   */
  export type Encoded =
    | "oa:Annotation"
    | "oa:SpecificResource"
    | "oa:TextPositionSelector"
    | "oa:TextQuoteSelector"
    | "prov:Activity"
}

/**
 * The properties of the declared OA profile.
 *
 * **Example** (Check a profile property)
 *
 * ```ts
 * import { OaProfileProperty } from "@beep/annotation/rdf/OaCodec"
 *
 * OaProfileProperty.is("prov:specializationOf") // => true
 * OaProfileProperty.is("oa:refinedBy") // => false
 * ```
 *
 * @see {@link OaProfileProperty.Encoded} for the annotation properties in the profile
 * @category models
 */
// literal-case: these are W3C OA, PROV, DC and AS CURIEs, spelled as the registry declares them.
export const OaProfileProperty = LiteralKit([
  "oa:hasTarget",
  "oa:hasSource",
  "oa:hasSelector",
  "oa:hasBody",
  "oa:start",
  "oa:end",
  "oa:exact",
  "oa:prefix",
  "oa:suffix",
  "rdf:type",
  "dcterms:creator",
  "dcterms:created",
  "as:generator",
  "prov:wasGeneratedBy",
  "prov:specializationOf",
  "prov:generatedAtTime"
]).pipe($I.annotate("OaProfileProperty", { description: "The properties of the declared OA profile." }))

export type OaProfileProperty = typeof OaProfileProperty.Type

export declare namespace OaProfileProperty {
  /**
   * A profile property CURIE as it is written.
   *
   * @see {@link OaProfileProperty} for the schema that checks the annotation properties in the profile
   * @category models
   */
  export type Encoded =
    | "oa:hasTarget"
    | "oa:hasSource"
    | "oa:hasSelector"
    | "oa:hasBody"
    | "oa:start"
    | "oa:end"
    | "oa:exact"
    | "oa:prefix"
    | "oa:suffix"
    | "rdf:type"
    | "dcterms:creator"
    | "dcterms:created"
    | "as:generator"
    | "prov:wasGeneratedBy"
    | "prov:specializationOf"
    | "prov:generatedAtTime"
}

/**
 * The export-only NIF vocabulary of the OA codec.
 *
 * **Details**
 *
 * The NIF terms the encoder writes for the `Sentence` and `Word` kinds and
 * their source context. The decoder sends every `nif:` triple to the residual.
 *
 * **Example** (Check a NIF export term)
 *
 * ```ts
 * import { NifExportTerm } from "@beep/annotation/rdf/OaCodec"
 *
 * NifExportTerm.is("nif:Context") // => true
 * NifExportTerm.is("nif:isString") // => false
 * ```
 *
 * @see {@link NifExportTerm.Encoded} for the NIF terms available to the exporter
 * @category models
 */
// literal-case: these are NIF Core CURIEs, spelled as the registry declares them.
export const NifExportTerm = LiteralKit([
  "nif:Context",
  "nif:Sentence",
  "nif:Word",
  "nif:beginIndex",
  "nif:endIndex",
  "nif:anchorOf",
  "nif:referenceContext"
]).pipe($I.annotate("NifExportTerm", { description: "The export-only NIF vocabulary of the OA codec." }))

export type NifExportTerm = typeof NifExportTerm.Type

export declare namespace NifExportTerm {
  /**
   * A NIF export CURIE as it is written.
   *
   * @see {@link NifExportTerm} for the schema that checks the NIF terms available to the exporter
   * @category models
   */
  export type Encoded =
    | "nif:Context"
    | "nif:Sentence"
    | "nif:Word"
    | "nif:beginIndex"
    | "nif:endIndex"
    | "nif:anchorOf"
    | "nif:referenceContext"
}

/**
 * A third-party activity, creator or generator, kept as the input named it.
 *
 * **Details**
 *
 * A `prov:wasGeneratedBy` activity IRI, a `dcterms:creator` agent or an
 * `as:generator` agent. Its `ActivityId` is the `imported-activity/v1` hash of
 * the encoded case ({@link mintImportedActivityId}). A time the input stated
 * belongs to the generation, not to the activity.
 *
 * **Example** (Make an imported creator)
 *
 * ```ts
 * import { ImportedActivity } from "@beep/annotation/rdf/OaCodec"
 * import { IRI } from "@beep/iri/Iri"
 *
 * const creator = ImportedActivity.cases.Creator.make({ agent: IRI.make("https://example.org/agent/1") })
 * ImportedActivity.guards.Creator(creator) // => true
 * ```
 *
 * @see {@link ImportedActivity.Encoded} for the input alternatives including `Activity.Encoded` and `Creator.Encoded`
 * @category models
 */
export const ImportedActivity = S.TaggedUnion({
  Activity: { iri: IRI.annotateKey({ description: "The activity IRI as the input wrote it." }) },
  Creator: { agent: IRI.annotateKey({ description: "The dcterms:creator agent as the input wrote it." }) },
  Generator: { agent: IRI.annotateKey({ description: "The as:generator agent as the input wrote it." }) }
}).pipe(
  $I.annotate("ImportedActivity", {
    description: "A third-party activity, creator or generator, kept as the input named it."
  })
)

export type ImportedActivity = typeof ImportedActivity.Type

export declare namespace ImportedActivity {
  /**
   * The `Activity` case.
   *
   * @category models
   */
  export type Activity = Extract<ImportedActivity, { readonly _tag: "Activity" }>
  /**
   * The `Activity` case, encoded.
   *
   * @category models
   */
  export namespace Activity {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Activity"
      readonly iri: IRI.Encoded
    }
  }
  /**
   * The `Creator` case.
   *
   * @category models
   */
  export type Creator = Extract<ImportedActivity, { readonly _tag: "Creator" }>
  /**
   * The `Creator` case, encoded.
   *
   * @category models
   */
  export namespace Creator {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Creator"
      readonly agent: IRI.Encoded
    }
  }
  /**
   * The `Generator` case.
   *
   * @category models
   */
  export type Generator = Extract<ImportedActivity, { readonly _tag: "Generator" }>
  /**
   * The `Generator` case, encoded.
   *
   * @category models
   */
  export namespace Generator {
    /**
     * The value as it is written, encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Generator"
      readonly agent: IRI.Encoded
    }
  }
  /**
   * An imported activity as it is written, encoded.
   *
   * @see {@link ImportedActivity} for the schema that distinguishes the cases including `Activity.Encoded` and `Creator.Encoded`
   * @category models
   */
  export type Encoded = Activity.Encoded | Creator.Encoded | Generator.Encoded
}

/**
 * The `imported-activity/v1` preimage over one encoded
 * {@link ImportedActivity}, with its committed golden vector.
 *
 * **Example** (Read the domain tag)
 *
 * ```ts
 * import { ImportedActivityPreimage } from "@beep/annotation/rdf/OaCodec"
 *
 * ImportedActivityPreimage.domainTag // => "imported-activity/v1"
 * ```
 *
 * @category models
 */
export const ImportedActivityPreimage = definePreimage({
  domainTag: DomainTag.make("imported-activity/v1"),
  schema: S.Tuple([ImportedActivity]),
  golden: {
    preimage: [ImportedActivity.cases.Activity.make({ iri: IRI.make("https://example.org/activity/1") })],
    hash: ContentHash.make("sha256:9924f029d9bb4a3a0788bb5c915176e98210d3b4bbd604efd8b2dfc65b6de8fa")
  }
})

/**
 * The import activity of one decode of third-party OA input.
 *
 * **Details**
 *
 * The activity a decode attributes unattributed annotations to. Its id is the
 * `import-activity/v2` hash of the input's canonical `DatasetDigest` alone
 * ({@link mintImportActivityId}), which the codec computes; `importedAt`
 * stays outside every id and every quad, so two imports of one dataset share
 * one id and {@link normalize} depends on the input only.
 *
 * **Example** (Make an import activity)
 *
 * ```ts
 * import { ImportActivity } from "@beep/annotation/rdf/OaCodec"
 * import * as DateTime from "effect/DateTime"
 *
 * const imported = ImportActivity.make({ importedAt: DateTime.makeUnsafe(0) })
 * DateTime.toEpochMillis(imported.importedAt) // => 0
 * ```
 *
 * @see {@link ImportActivity.Encoded} for the `importedAt` field
 * @category models
 */
export class ImportActivity extends S.Opaque<ImportActivity, { readonly brand: unique symbol }>()(
  S.Struct({
    importedAt: S.DateTimeUtcFromMillis.annotateKey({ description: "When the import ran; outside every id." })
  }).pipe($I.annotate("ImportActivity", { description: "The import activity of one decode of third-party OA input." }))
) {}

export declare namespace ImportActivity {
  /**
   * An import activity as it is written, its time in epoch milliseconds.
   *
   * @see {@link ImportActivity} for the schema that checks the `importedAt` field
   * @category models
   */
  export interface Encoded {
    readonly importedAt: number
  }
}

/**
 * The `import-activity/v2` preimage over the input's canonical dataset
 * digest, with its committed golden vector.
 *
 * **Example** (Read the domain tag)
 *
 * ```ts
 * import { ImportActivityPreimage } from "@beep/annotation/rdf/OaCodec"
 *
 * ImportActivityPreimage.domainTag // => "import-activity/v2"
 * ```
 *
 * @category models
 */
export const ImportActivityPreimage = definePreimage({
  domainTag: DomainTag.make("import-activity/v2"),
  schema: S.Tuple([DatasetDigest]),
  golden: {
    preimage: ["sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"],
    hash: ContentHash.make("sha256:9215bcc3db199a3fe273addef7a10334b9e5c3fa1d5eac7e408db8b03bbf2590")
  }
})

/**
 * Mint the id of an imported activity under `imported-activity/v1`.
 *
 * **Details**
 *
 * Requires core's `Digest.Digest` service.
 *
 * **Example** (Mint the golden imported activity)
 *
 * ```ts
 * import { ImportedActivity, mintImportedActivityId } from "@beep/annotation/rdf/OaCodec"
 * import { IRI } from "@beep/iri/Iri"
 * import * as Effect from "effect/Effect"
 *
 * const id = mintImportedActivityId(
 *   ImportedActivity.cases.Activity.make({ iri: IRI.make("https://example.org/activity/1") })
 * )
 * Effect.isEffect(id) // => true
 * ```
 *
 * @category constructors
 */
export const mintImportedActivityId = Effect.fn("ImportedActivity.mint")(function* (
  activity: ImportedActivity
): Effect.fn.Return<ActivityId, PreimageMintError, Digest.Digest> {
  const hash = yield* ImportedActivityPreimage.mint([activity])
  return ActivityId.make(hash)
})

/**
 * Mint the id of an import activity under `import-activity/v2`, from the
 * canonical digest of the dataset it imported.
 *
 * **Details**
 *
 * Requires core's `Digest.Digest` service.
 *
 * **Example** (Mint an import activity id)
 *
 * ```ts
 * import { mintImportActivityId } from "@beep/annotation/rdf/OaCodec"
 * import { DatasetDigest } from "@beep/rdf/Canonical"
 * import { ContentHash } from "@beep/schema/ContentHash"
 * import * as Effect from "effect/Effect"
 * import * as Str from "effect/String"
 *
 * const digest = DatasetDigest.make(ContentHash.make(`sha256:${Str.repeat(64)("b")}`))
 * Effect.isEffect(mintImportActivityId(digest)) // => true
 * ```
 *
 * @category constructors
 */
export const mintImportActivityId = Effect.fn("ImportActivity.mint")(function* (
  datasetDigest: DatasetDigest
): Effect.fn.Return<ActivityId, PreimageMintError, Digest.Digest> {
  const hash = yield* ImportActivityPreimage.mint([datasetDigest])
  return ActivityId.make(hash)
})

/**
 * Why one third-party annotation was rejected.
 *
 * **Details**
 *
 * - `OtherSource`: a target names another `oa:hasSource`.
 * - `UnknownKind`: its kind type is not one OA kind.
 * - `BodyRefused`: its body is not the one its kind reads.
 * - `TargetRefused`: it has no target, or a target whose selectors do not
 *   give one verified anchor.
 * - `TimeConflict`: one subject states two times, or one (content, activity)
 *   pair is given two times.
 *
 * **Example** (Check a rejection reason)
 *
 * ```ts
 * import { OaAnnotationRefusal } from "@beep/annotation/rdf/OaCodec"
 *
 * OaAnnotationRefusal.is("TimeConflict") // => true
 * OaAnnotationRefusal.is("time-conflict") // => false
 * ```
 *
 * @see {@link OaAnnotationRefusal.Encoded} for the input alternatives including `"OtherSource"` and `"UnknownKind"`
 * @category models
 */
export const OaAnnotationRefusal = LiteralKit([
  "OtherSource",
  "UnknownKind",
  "BodyRefused",
  "TargetRefused",
  "TimeConflict"
]).pipe($I.annotate("OaAnnotationRefusal", { description: "Why one third-party annotation was rejected." }))

export type OaAnnotationRefusal = typeof OaAnnotationRefusal.Type

export declare namespace OaAnnotationRefusal {
  /**
   * A rejection reason as it is written.
   *
   * @see {@link OaAnnotationRefusal} for the schema that distinguishes the cases including `"OtherSource"` and `"UnknownKind"`
   * @category models
   */
  export type Encoded = "OtherSource" | "UnknownKind" | "BodyRefused" | "TargetRefused" | "TimeConflict"
}

/**
 * One rejected third-party annotation and its reason.
 *
 * **Details**
 *
 * Its triples are in the residual.
 *
 * **Example** (Make a rejection)
 *
 * ```ts
 * import { OaRejection } from "@beep/annotation/rdf/OaCodec"
 * import * as Rdf from "@beep/rdf/Rdf"
 *
 * const rejection = OaRejection.make({
 *   subject: Rdf.makeNamedNode("https://example.org/annotation/1"),
 *   reason: "UnknownKind"
 * })
 * rejection.reason // => "UnknownKind"
 * ```
 *
 * @see {@link OaRejection.Encoded} for the `subject` and `reason` fields
 * @see {@link OaImport} for the residual containing the rejected triples
 * @see {@link OaAnnotationRefusal} for the reason an annotation was refused
 * @category models
 */
export class OaRejection extends S.Opaque<OaRejection, { readonly brand: unique symbol }>()(
  S.Struct({
    subject: Rdf.Term.annotateKey({ description: "The rejected annotation's subject in the input." }),
    reason: OaAnnotationRefusal.annotateKey({ description: "Why the annotation was rejected." })
  }).pipe($I.annotate("OaRejection", { description: "One rejected third-party annotation and its reason." }))
) {}

export declare namespace OaRejection {
  /**
   * A rejection as it is written.
   *
   * @see {@link OaRejection} for the schema that checks the `subject` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly subject: Rdf.Term.Encoded
    readonly reason: OaAnnotationRefusal.Encoded
  }
}

/**
 * Why the OA encoder refused a document.
 *
 * **Details**
 *
 * `CaptureMismatch` when the given text is not the document's capture, or an
 * anchor's quote is not the text it ranges over; the other three are the
 * code-point conversion refusals of `@beep/text`, which verified anchors never
 * meet.
 *
 * **Example** (Check an encode refusal)
 *
 * ```ts
 * import { OaEncodeRefusal } from "@beep/annotation/rdf/OaCodec"
 *
 * OaEncodeRefusal.is("SplitBoundary") // => true
 * ```
 *
 * @see {@link OaEncodeRefusal.Encoded} for the input alternatives including `"CaptureMismatch"` and `"SplitBoundary"`
 * @category models
 */
export const OaEncodeRefusal = LiteralKit(["CaptureMismatch", "SplitBoundary", "OutOfRange", "IllFormedText"]).pipe(
  $I.annotate("OaEncodeRefusal", { description: "Why the OA encoder refused a document." })
)

export type OaEncodeRefusal = typeof OaEncodeRefusal.Type

export declare namespace OaEncodeRefusal {
  /**
   * An encode refusal as it is written.
   *
   * @see {@link OaEncodeRefusal} for the schema that checks the `"CaptureMismatch" | "SplitBoundary" | "OutOfRange" | "IllFormedText"` input
   * @category models
   */
  export type Encoded = "CaptureMismatch" | "SplitBoundary" | "OutOfRange" | "IllFormedText"
}

/**
 * An annotation document the OA encoder cannot write over the given text.
 *
 * **Example** (Make an encode refusal)
 *
 * ```ts
 * import { OaEncodeRefused } from "@beep/annotation/rdf/OaCodec"
 *
 * OaEncodeRefused.make({ reason: "CaptureMismatch" }).reason // => "CaptureMismatch"
 * ```
 *
 * @see {@link OaEncodeRefused.Encoded} for the `_tag` and `reason` fields
 * @see {@link OaEncodeRefusal} for which condition prevented encoding
 * @category errors
 */
export class OaEncodeRefused extends S.TaggedError<OaEncodeRefused, { readonly brand: unique symbol }>(
  $I.id("OaEncodeRefused")
)(
  "OaEncodeRefused",
  { reason: OaEncodeRefusal },
  { description: "An annotation document the OA encoder cannot write over the given text." }
) {}

export declare namespace OaEncodeRefused {
  /**
   * An encode refusal as it is written.
   *
   * @see {@link OaEncodeRefused} for the schema that checks the `_tag` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "OaEncodeRefused"
    readonly reason: OaEncodeRefusal.Encoded
  }
}

/**
 * An OA document read from third-party input, its imported activities, residual and rejections.
 *
 * **Details**
 *
 * The imported activities are those the document's generations name. The
 * residual holds every input quad the document does not carry: the triples
 * outside the profile (every `nif:` triple and every quad in a named graph
 * included) and every quad a rejected annotation reaches (its own, its
 * targets' and selectors', its runs' and the typing of its activities), even
 * when an accepted annotation that shares a target or an activity carries it
 * too. Nothing is dropped silently.
 *
 * {@link ImportedActivity} describes an imported activity. Each {@link OaRejection} records why an annotation was refused.
 *
 * **Example** (Read an import's parts)
 *
 * ```ts
 * import { OaImport } from "@beep/annotation/rdf/OaCodec"
 *
 * typeof OaImport.make // => "function"
 * ```
 *
 * @see {@link OaImport.Encoded} for fields such as `document` and `importedActivities`
 * @see {@link OaDocument} for the document containing the accepted annotations
 * @category models
 */
export class OaImport extends S.Opaque<OaImport, { readonly brand: unique symbol }>()(
  S.Struct({
    document: OaDocument,
    importedActivities: S.HashMap(ActivityId, ImportedActivity).annotateKey({
      description: "The imported activities the document's generations name, keyed by imported-activity/v1."
    }),
    residual: Rdf.Dataset,
    rejected: S.Array(OaRejection).annotateKey({ description: "The rejected annotations, ordered by subject." })
  }).pipe(
    $I.annotate("OaImport", {
      description: "An OA document read from third-party input, its imported activities, residual and rejections."
    })
  )
) {}

export declare namespace OaImport {
  /**
   * An import as it is written.
   *
   * @see {@link OaImport} for the schema that checks fields such as `document` and `importedActivities`
   * @category models
   */
  export interface Encoded {
    readonly document: OaDocument.Encoded
    readonly importedActivities: HashMap.HashMap<`sha256:${string}`, ImportedActivity.Encoded>
    readonly residual: Rdf.Dataset.Encoded
    readonly rejected: ReadonlyArray<OaRejection.Encoded>
  }
}

class ReadAnchorUnverified extends S.TaggedError<ReadAnchorUnverified, { readonly brand: unique symbol }>(
  $I.id("ReadAnchorUnverified")
)(
  "ReadAnchorUnverified",
  {},
  { description: "An anchor read from a target the verified text it was read against does not verify." }
) {}

class AcceptedPartRefused extends S.TaggedError<AcceptedPartRefused, { readonly brand: unique symbol }>(
  $I.id("AcceptedPartRefused")
)("AcceptedPartRefused", {}, { description: "The accepted annotations of one generation do not assemble." }) {}

class AcceptedPartsDisagree extends S.TaggedError<AcceptedPartsDisagree, { readonly brand: unique symbol }>(
  $I.id("AcceptedPartsDisagree")
)("AcceptedPartsDisagree", {}, { description: "The assembled parts of one decode do not merge." }) {}

class CodePointsUnavailable extends S.TaggedError<CodePointsUnavailable, { readonly brand: unique symbol }>(
  $I.id("CodePointsUnavailable")
)("CodePointsUnavailable", {}, { description: "A verified anchor has no code-point range over its text." }) {}

class OaAnnotationRejected extends S.TaggedError<OaAnnotationRejected, { readonly brand: unique symbol }>(
  $I.id("OaAnnotationRejected")
)(
  "OaAnnotationRejected",
  { reason: OaAnnotationRefusal },
  { description: "One third-party annotation the shared reading rule rejects." }
) {}

const node = (value: string): Rdf.NamedNode => Rdf.makeNamedNode(value)

const term = (curie: OaProfileClass | OaProfileProperty | NifExportTerm): Rdf.NamedNode => node(iri(curie))

const V = {
  type: term("rdf:type"),
  Annotation: term("oa:Annotation"),
  SpecificResource: term("oa:SpecificResource"),
  TextPositionSelector: term("oa:TextPositionSelector"),
  TextQuoteSelector: term("oa:TextQuoteSelector"),
  Activity: term("prov:Activity"),
  hasTarget: term("oa:hasTarget"),
  hasSource: term("oa:hasSource"),
  hasSelector: term("oa:hasSelector"),
  hasBody: term("oa:hasBody"),
  start: term("oa:start"),
  end: term("oa:end"),
  exact: term("oa:exact"),
  prefix: term("oa:prefix"),
  suffix: term("oa:suffix"),
  creator: term("dcterms:creator"),
  created: term("dcterms:created"),
  generator: term("as:generator"),
  wasGeneratedBy: term("prov:wasGeneratedBy"),
  specializationOf: term("prov:specializationOf"),
  generatedAtTime: term("prov:generatedAtTime"),
  Context: term("nif:Context"),
  beginIndex: term("nif:beginIndex"),
  endIndex: term("nif:endIndex"),
  anchorOf: term("nif:anchorOf"),
  referenceContext: term("nif:referenceContext")
}

/**
 * The NIF class each export-only segmentation kind is also written as, keyed
 * by annotation kind.
 *
 * **Example** (Read the NIF class of a sentence)
 *
 * ```ts
 * import { nifClassOf } from "@beep/annotation/rdf/OaCodec"
 *
 * nifClassOf.Sentence.termType // => "NamedNode"
 * ```
 *
 * @category constants
 */
export const nifClassOf: { readonly Sentence: Rdf.NamedNode; readonly Word: Rdf.NamedNode } = {
  Sentence: term("nif:Sentence"),
  Word: term("nif:Word")
}

const nifClassFor = Match.type<{ readonly _tag: string }>().pipe(
  Match.tags(R.map(nifClassOf, (nifClass) => () => nifClass)),
  Match.option
)

const xsdInteger = iri("xsd:integer")
const xsdDateTime = iri("xsd:dateTime")

const instanceSegment = (hash: ContentHash): string => Str.replace("sha256:", "sha256-")(hash)

const instanceNode = (hash: ContentHash): Rdf.NamedNode => node(instanceIri(hash))

const positionSelectorNode = (occurrence: OccurrenceId): Rdf.NamedNode =>
  node(mint("instance", [instanceSegment(occurrence), "position"]))

const quoteSelectorNode = (occurrence: OccurrenceId): Rdf.NamedNode =>
  node(mint("instance", [instanceSegment(occurrence), "quote"]))

const integerLiteral = (value: number): Rdf.Literal => Rdf.Literal.typed(`${value}`, xsdInteger)

const stringLiteral = (value: string): Rdf.Literal => Rdf.makeLiteral(value)

// An xsd:dateTime year has four or more digits and no `+`, where ECMAScript writes six digits and a sign.
const ExpandedIsoYear = /^\+?(-?)0*(\d{4,}-)/

const timeLiteral = (at: DateTime.Utc): Rdf.Literal =>
  Rdf.Literal.typed(at.pipe(DateTime.formatIso, Str.replace(ExpandedIsoYear, "$1$2")), xsdDateTime)

const quad = Rdf.makeQuad

const sameCapture = S.toEquivalence(SourceTextIdentity)

type OaAnnotation = Annotation<typeof OaKinds>

type OaKindName = KindName<typeof OaKinds>

type CodecOptions = { readonly source: IRI; readonly text: VerifiedSourceText }

type DecodeOptions = CodecOptions & { readonly importActivity: ImportActivity }

type EncodeInput = {
  readonly document: OaDocument
  readonly importedActivities: HashMap.HashMap<ActivityId, ImportedActivity>
}

type DecodeError = PreimageMintError | CanonicalizationLimitExceeded

const mentionClassOf = Match.type<OaAnnotation>().pipe(
  Match.tag("Mention", (mention) => mention.body.class),
  Match.option
)

const generatedBy = (generation: {
  readonly run: Rdf.NamedNode
  readonly activity: Rdf.NamedNode
}): ReadonlyArray<Rdf.Quad> => [
  quad(generation.run, V.wasGeneratedBy, generation.activity),
  quad(generation.activity, V.type, V.Activity)
]

const importedQuads = (run: Rdf.NamedNode): ((activity: ImportedActivity) => ReadonlyArray<Rdf.Quad>) =>
  ImportedActivity.match({
    Activity: ({ iri: activity }) => generatedBy({ run, activity: node(activity) }),
    Creator: ({ agent }) => [quad(run, V.creator, node(agent))],
    Generator: ({ agent }) => [quad(run, V.generator, node(agent))]
  })

const runQuads = (written: {
  readonly run: Rdf.NamedNode
  readonly content: Rdf.NamedNode
  readonly at: O.Option<DateTime.Utc>
  readonly activity: ActivityId
  readonly imported: O.Option<ImportedActivity>
}): ReadonlyArray<Rdf.Quad> => [
  quad(written.run, V.specializationOf, written.content),
  ...written.at.pipe(
    A.fromOption,
    A.map((at) => quad(written.run, V.generatedAtTime, timeLiteral(at)))
  ),
  ...O.match(written.imported, {
    onNone: () => generatedBy({ run: written.run, activity: instanceNode(written.activity) }),
    onSome: importedQuads(written.run)
  })
]

type WireTarget = {
  readonly id: OccurrenceId
  readonly source: Rdf.NamedNode
  readonly start: number
  readonly end: number
  readonly exact: string
}

const targetSelectorQuads = (target: WireTarget): ReadonlyArray<Rdf.Quad> => {
  const occurrence = instanceNode(target.id)
  const position = positionSelectorNode(target.id)
  const quote = quoteSelectorNode(target.id)
  return [
    quad(occurrence, V.type, V.SpecificResource),
    quad(occurrence, V.hasSource, target.source),
    quad(occurrence, V.hasSelector, position),
    quad(occurrence, V.hasSelector, quote),
    quad(position, V.type, V.TextPositionSelector),
    quad(position, V.start, integerLiteral(target.start)),
    quad(position, V.end, integerLiteral(target.end)),
    quad(quote, V.type, V.TextQuoteSelector),
    quad(quote, V.exact, stringLiteral(target.exact))
  ]
}

const nifQuads = (nif: WireTarget & { readonly nifClass: Rdf.NamedNode }): ReadonlyArray<Rdf.Quad> => {
  const occurrence = instanceNode(nif.id)
  return [
    quad(occurrence, V.type, nif.nifClass),
    quad(occurrence, V.beginIndex, integerLiteral(nif.start)),
    quad(occurrence, V.endIndex, integerLiteral(nif.end)),
    quad(occurrence, V.anchorOf, stringLiteral(nif.exact)),
    quad(occurrence, V.referenceContext, nif.source),
    quad(nif.source, V.type, V.Context)
  ]
}

const annotationTypeQuadsFor = (kinds: typeof OaKinds) => {
  const kindIriOf = Match.type<{ readonly _tag: string }>().pipe(
    Match.tags(R.map(kinds, (kind) => () => kind.iri)),
    Match.option
  )
  return (typed: { readonly subject: Rdf.NamedNode; readonly annotation: OaAnnotation }): ReadonlyArray<Rdf.Quad> => [
    quad(typed.subject, V.type, V.Annotation),
    ...kindIriOf(typed.annotation).pipe(
      A.fromOption,
      A.map((kindIri) => quad(typed.subject, V.type, node(kindIri)))
    ),
    ...mentionClassOf(typed.annotation).pipe(
      A.fromOption,
      A.map((klass) => quad(typed.subject, V.hasBody, node(klass)))
    )
  ]
}

const encodeRefused = (reason: OaEncodeRefusal): OaEncodeRefused => OaEncodeRefused.make({ reason })

const fromAnchorRefused = (refused: WebAnnotationAnchorRefused): OaEncodeRefused =>
  encodeRefused(OaEncodeRefusal.is(refused.reason) ? refused.reason : "CaptureMismatch")

const isPosition = WebAnnotationSelector.guards.TextPositionSelector

const isQuote = WebAnnotationSelector.guards.TextQuoteSelector

type OaEncoder = {
  /**
   * Data-last: write any document over one source IRI and verified text.
   */
  (options: CodecOptions): (input: EncodeInput) => Result.Result<Rdf.Dataset, OaEncodeRefused>
  /**
   * Data-first: write one document over its source IRI and verified text.
   */
  (input: EncodeInput, options: CodecOptions): Result.Result<Rdf.Dataset, OaEncodeRefused>
}

/**
 * Write an annotation document over the OA kinds, with its imported
 * activities, as a ground Web Annotation dataset over `options.source`.
 *
 * **Details**
 *
 * Per annotation: `rdf:type oa:Annotation` and its kind IRI, `oa:hasBody`
 * the class of a `Mention`, and `oa:hasTarget` each target occurrence. Each
 * occurrence is an `oa:SpecificResource` on the source with a code-point
 * `oa:TextPositionSelector` and an `oa:TextQuoteSelector`, and for a
 * `Sentence` or `Word` the NIF triples on the source as `nif:Context`. Each
 * generation is a run entity with its stated time; a generation whose
 * activity is in `importedActivities` writes that activity, creator or
 * generator as the input named it, and any other writes the instance IRI of
 * its `ActivityId`, the import activity included. The encoder it returns is
 * dual: data-first `(input, options)` or data-last `(options)(input)`.
 *
 * **Gotchas**
 *
 * A target whose quote is not the slice it ranges over is refused as
 * `CaptureMismatch`: its receipts are not over this text.
 *
 * An anchors row no annotation targets is not written, so
 * `decode(encode(d)) = d` holds for documents whose every row is a target,
 * as `restrictToOa` leaves them. An imported activity IRI in the instance
 * form reads back as the native id it prints.
 *
 * **Example** (Make the encoder of the OA kinds)
 *
 * ```ts
 * import { encodeOa } from "@beep/annotation/rdf/OaCodec"
 * import { OaKinds } from "@beep/annotation/Kinds"
 *
 * typeof encodeOa(OaKinds) // => "function"
 * ```
 *
 * @category converting
 */
export const encodeOa = (kinds: typeof OaKinds): OaEncoder => {
  const annotationTypeQuads = annotationTypeQuadsFor(kinds)
  return dual(2, (input: EncodeInput, options: CodecOptions): Result.Result<Rdf.Dataset, OaEncodeRefused> => {
    const { document, importedActivities } = input
    if (!sameCapture(options.text.source, document.text)) {
      return Result.fail(encodeRefused("CaptureMismatch"))
    }
    const source = node(options.source)
    const wireSource = IRIReference.make(options.source)
    const sourceText = options.text.sourceText
    const annotations = HashMap.toEntries(document.annotations)
    const used = HashSet.fromIterable(A.flatMap(annotations, ([, annotation]) => A.fromIterable(annotation.targets)))
    const rows = document.anchors.pipe(
      HashMap.toEntries,
      A.filter(([id]) => HashSet.has(used, id))
    )
    return Result.all(
      A.map(rows, ([id, row]) =>
        textAnchorToWebAnnotationTarget(row.receipt.anchor, { source: wireSource, sourceText }).pipe(
          Result.map((target) => [id, target] as const),
          Result.mapError(fromAnchorRefused)
        )
      )
    ).pipe(
      Result.map((targets) => {
        const wireOf = HashMap.fromIterable(
          A.map(
            targets,
            ([id, target]) =>
              [
                id,
                A.map(
                  A.zip(A.filter(target.selector, isPosition), A.filter(target.selector, isQuote)),
                  ([position, quote]): WireTarget => ({
                    id,
                    source,
                    start: position.start,
                    end: position.end,
                    exact: quote.exact
                  })
                )
              ] as const
          )
        )
        const targetQuads = wireOf.pipe(
          HashMap.values,
          A.fromIterable,
          A.flatMap((wire) => A.flatMap(wire, targetSelectorQuads))
        )
        const annotationQuads = A.flatMap(annotations, ([id, annotation]) => {
          const subject = instanceNode(id)
          const targetIds = A.fromIterable(annotation.targets)
          return [
            ...annotationTypeQuads({ subject, annotation }),
            ...A.map(targetIds, (target) => quad(subject, V.hasTarget, instanceNode(target))),
            ...A.flatMap(A.fromOption(nifClassFor(annotation)), (nifClass) =>
              A.flatMap(targetIds, (target) =>
                wireOf.pipe(
                  HashMap.get(target),
                  A.fromOption,
                  A.flatten,
                  A.flatMap((wire) => nifQuads({ ...wire, nifClass }))
                )
              )
            )
          ]
        })
        const attributionQuads = A.flatMap(HashMap.toEntries(document.attribution), ([id, generations]) =>
          A.flatMap(A.fromIterable(generations), (generation) =>
            runQuads({
              run: instanceNode(generation.run),
              content: instanceNode(id),
              at: generation.at,
              activity: generation.activity,
              imported: HashMap.get(importedActivities, generation.activity)
            })
          )
        )
        return Rdf.makeDataset([...targetQuads, ...annotationQuads, ...attributionQuads])
      })
    )
  })
}

type Index = {
  readonly about: (subject: string) => ReadonlyArray<Rdf.Quad>
  readonly runsOf: (annotation: string) => ReadonlyArray<Rdf.Quad>
  readonly annotations: ReadonlyArray<Rdf.Subject>
}

const keyOf = Rdf.serializeTerm

const isDefaultGraph = (q: Rdf.Quad): boolean => q.graph.termType === "DefaultGraph"

const isNode =
  (expected: Rdf.NamedNode) =>
  (candidate: Rdf.Term): boolean =>
    Rdf.NamedNode.is(candidate) && candidate.value === expected.value

const hasPredicate =
  (predicate: Rdf.NamedNode) =>
  (q: Rdf.Quad): boolean =>
    isNode(predicate)(q.predicate)

const bySubjectKey = Order.mapInput(Order.String, keyOf)

const indexOf = (dataset: Rdf.Dataset): Index => {
  const quads = dataset.quads.pipe(
    A.filter(isDefaultGraph),
    A.map((q) => [Rdf.serializeQuad(q), q] as const),
    HashMap.fromIterable,
    HashMap.values,
    A.fromIterable
  )
  const typed = A.filter(quads, (q) => isNode(V.type)(q.predicate) && isNode(V.Annotation)(q.object))
  const bySubject = A.groupBy(quads, (q) => keyOf(q.subject))
  const runsOf = A.groupBy(A.filter(quads, hasPredicate(V.specializationOf)), (q) => keyOf(q.object))
  return {
    about: (subject) => R.get(bySubject, subject).pipe(A.fromOption, A.flatten),
    runsOf: (annotation) => R.get(runsOf, annotation).pipe(A.fromOption, A.flatten),
    annotations: pipe(
      A.map(typed, (q) => [keyOf(q.subject), q.subject] as const),
      HashMap.fromIterable,
      HashMap.values,
      A.fromIterable,
      A.sort(bySubjectKey)
    )
  }
}

const statementsAbout: {
  (subject: string, predicate: Rdf.NamedNode): (index: Index) => ReadonlyArray<Rdf.Quad>
  (index: Index, subject: string, predicate: Rdf.NamedNode): ReadonlyArray<Rdf.Quad>
} = dual(3, (index: Index, subject: string, predicate: Rdf.NamedNode): ReadonlyArray<Rdf.Quad> =>
  A.filter(index.about(subject), hasPredicate(predicate))
)

const single = <Value>(values: ReadonlyArray<Value>): O.Option<Value> =>
  A.isReadonlyArrayEmpty(A.drop(values, 1)) ? A.head(values) : O.none()

const atMostOne = <Value>(values: ReadonlyArray<Value>): Result.Result<O.Option<Value>, void> =>
  A.isReadonlyArrayEmpty(A.drop(values, 1)) ? Result.succeed(A.head(values)) : Result.failVoid

const literalValue = (q: Rdf.Quad): O.Option<string> =>
  O.some(q.object).pipe(
    O.filter(Rdf.Literal.is),
    O.map((literal) => literal.value)
  )

const NaturalLexical = /^(?:0|[1-9]\d*)$/

const decodeNatural = S.decodeUnknownOption(S.Natural)

const naturalOf = (q: Rdf.Quad): O.Option<number> =>
  literalValue(q).pipe(
    O.filter((value) => NaturalLexical.test(value)),
    O.flatMap((value) => decodeNatural(Number(value)))
  )

// The xsd:dateTime lexical space: a year of four or more digits, an optional fraction and an optional zone.
const DateTimeLexical = /^(-?)([1-9]\d{3,}|0\d{3})(-\d{2}-\d{2})(T\d{2}:\d{2}:\d{2})((?:\.\d+)?)(Z|[+-]\d{2}:\d{2}|)$/

const ecmaYear = (year: number): string =>
  Num.between(year, { minimum: 0, maximum: 9999 })
    ? Str.padStart(4, "0")(`${year}`)
    : `${year < 0 ? "-" : "+"}${Str.padStart(6, "0")(`${Math.abs(year)}`)}`

const instantOf = (lexical: string): O.Option<DateTime.Utc> =>
  Str.match(DateTimeLexical)(lexical).pipe(
    O.flatMap((groups) =>
      O.all([
        A.get(groups, 1),
        A.get(groups, 2),
        A.get(groups, 3),
        A.get(groups, 4),
        A.get(groups, 5),
        A.get(groups, 6)
      ])
    ),
    O.flatMap(([sign, digits, date, clock, fraction, zone]) => {
      const day = `${ecmaYear(Number(`${sign}${digits}`))}${date}`
      const millis = Str.padEnd(3, "0")(Str.slice(1, 4)(fraction))
      const offset = Str.isEmpty(zone) ? "Z" : zone
      return O.filter(DateTime.make(`${day}${clock}.${millis}${offset}`), () =>
        O.exists(DateTime.make(`${day}T00:00:00Z`), (midnight) => DateTime.formatIsoDateUtc(midnight) === day)
      )
    })
  )

const timeOf = (q: Rdf.Quad): O.Option<DateTime.Utc> =>
  O.some(q.object).pipe(
    O.filter(Rdf.Literal.is),
    O.filter((literal) => Rdf.Literal.datatypeOf(literal).value === xsdDateTime),
    O.flatMap((literal) => instantOf(literal.value))
  )

type StatedTime = {
  readonly conflict: boolean
  readonly at: O.Option<DateTime.Utc>
  readonly quads: ReadonlyArray<Rdf.Quad>
}

const statedTime = (statements: ReadonlyArray<Rdf.Quad>): StatedTime => {
  const read = (predicate: Rdf.NamedNode): ReadonlyArray<readonly [Rdf.Quad, DateTime.Utc]> =>
    A.flatMap(A.filter(statements, hasPredicate(predicate)), (q: Rdf.Quad) =>
      timeOf(q).pipe(
        A.fromOption,
        A.map((at) => [q, at] as const)
      )
    )
  const generated = read(V.generatedAtTime)
  const created = read(V.created)
  const times = A.dedupeWith(
    A.map(A.isReadonlyArrayNonEmpty(generated) ? generated : created, ([, at]) => at),
    DateTime.Equivalence
  )
  return {
    conflict: A.isReadonlyArrayNonEmpty(A.drop(times, 1)),
    at: A.head(times),
    quads: A.map(A.appendAll(generated, created), ([q]) => q)
  }
}

type ReadGeneration = {
  readonly activity: ActivityId
  readonly imported: O.Option<ImportedActivity>
  readonly at: O.Option<DateTime.Utc>
}

type Statement = {
  readonly generation: ReadGeneration
  readonly quads: ReadonlyArray<Rdf.Quad>
}

const namedObjects = (statements: ReadonlyArray<Rdf.Quad>): ReadonlyArray<readonly [Rdf.Quad, Rdf.NamedNode]> =>
  A.flatMap(statements, (q) => A.map(A.filter([q.object], Rdf.NamedNode.is), (object) => [q, object] as const))

const importedStatement = (stated: {
  readonly activity: ImportedActivity
  readonly at: O.Option<DateTime.Utc>
  readonly quads: ReadonlyArray<Rdf.Quad>
}): Effect.Effect<Statement, PreimageMintError, Digest.Digest> =>
  Effect.map(mintImportedActivityId(stated.activity), (id): Statement => ({
    generation: { activity: id, imported: O.some(stated.activity), at: stated.at },
    quads: stated.quads
  }))

const readStatements = Effect.fnUntraced(function* (request: {
  readonly index: Index
  readonly subject: string
  readonly at: O.Option<DateTime.Utc>
}): Effect.fn.Return<ReadonlyArray<Statement>, PreimageMintError, Digest.Digest> {
  const { index, subject, at } = request
  const activities = yield* Effect.forEach(
    namedObjects(statementsAbout(index, subject, V.wasGeneratedBy)),
    ([q, activity]) => {
      const typing = A.filter(statementsAbout(index, keyOf(activity), V.type), (t) => isNode(V.Activity)(t.object))
      return O.match(instanceHash(activity.value), {
        onNone: () =>
          importedStatement({
            activity: ImportedActivity.cases.Activity.make({ iri: activity.value }),
            at,
            quads: [q, ...typing]
          }),
        onSome: (hash) =>
          Effect.succeed<Statement>({
            generation: { activity: ActivityId.make(hash), imported: O.none(), at },
            quads: [q, ...typing]
          })
      })
    },
    { concurrency: 1 }
  )
  const creators = yield* Effect.forEach(
    namedObjects(statementsAbout(index, subject, V.creator)),
    ([q, agent]) =>
      importedStatement({ activity: ImportedActivity.cases.Creator.make({ agent: agent.value }), at, quads: [q] }),
    { concurrency: 1 }
  )
  const generators = yield* Effect.forEach(
    namedObjects(statementsAbout(index, subject, V.generator)),
    ([q, agent]) =>
      importedStatement({ activity: ImportedActivity.cases.Generator.make({ agent: agent.value }), at, quads: [q] }),
    { concurrency: 1 }
  )
  return [...activities, ...creators, ...generators]
})

const reject = (reason: OaAnnotationRefusal): OaAnnotationRejected => OaAnnotationRejected.make({ reason })

const refuseTarget = (): OaAnnotationRejected => reject("TargetRefused")

type ReadTarget = {
  readonly id: OccurrenceId
  readonly row: Anchored
  readonly quads: ReadonlyArray<Rdf.Quad>
}

type ReadSelector = {
  readonly selector: WebAnnotationSelector
  readonly quads: ReadonlyArray<Rdf.Quad>
}

type ReadAttribution = {
  readonly generations: ReadonlyArray<ReadGeneration>
  readonly consumed: ReadonlyArray<Rdf.Quad>
}

type Build = (targets: HashSet.HashSet<OccurrenceId>) => OaAnnotation

type Candidate = {
  readonly subject: Rdf.Subject
  readonly content: AnnotationId
  readonly annotation: OaAnnotation
  readonly targets: ReadonlyArray<ReadTarget>
  readonly generations: ReadonlyArray<ReadGeneration>
  readonly consumed: ReadonlyArray<Rdf.Quad>
}

const emptyBody =
  (build: Build) =>
  (bodies: ReadonlyArray<Rdf.Quad>): O.Option<Build> =>
    A.isReadonlyArrayEmpty(bodies) ? O.some(build) : O.none()

const bodyReaders = (
  kinds: typeof OaKinds
): R.ReadonlyRecord<OaKindName, (bodies: ReadonlyArray<Rdf.Quad>) => O.Option<Build>> => ({
  Mention: (bodies) =>
    single(bodies).pipe(
      O.map((q) => q.object),
      O.filter(Rdf.NamedNode.is),
      O.map((body) => body.value),
      O.filter(TermIri.is),
      O.map(
        (klass): Build =>
          (targets) =>
            kinds.Mention.case.make({ targets, body: Mention.make({ class: klass }) })
      )
    ),
  Title: emptyBody((targets) => kinds.Title.case.make({ targets, body: Title.make({}) })),
  Paragraph: emptyBody((targets) => kinds.Paragraph.case.make({ targets, body: Paragraph.make({}) })),
  Sentence: emptyBody((targets) => kinds.Sentence.case.make({ targets, body: Sentence.make({}) })),
  Word: emptyBody((targets) => kinds.Word.case.make({ targets, body: Word.make({}) }))
})

const readSelectorIn =
  (index: Index) =>
  (link: Rdf.Quad): Result.Result<O.Option<ReadSelector>, OaAnnotationRejected> => {
    const subject = keyOf(link.object)
    const about = (predicate: Rdf.NamedNode) => statementsAbout(index, subject, predicate)
    const types = about(V.type)
    const positionTypes = A.filter(types, (q) => isNode(V.TextPositionSelector)(q.object))
    const quoteTypes = A.filter(types, (q) => isNode(V.TextQuoteSelector)(q.object))
    if (A.isReadonlyArrayNonEmpty(positionTypes) && A.isReadonlyArrayNonEmpty(quoteTypes)) {
      return Result.fail(refuseTarget())
    }
    if (A.isReadonlyArrayNonEmpty(positionTypes)) {
      const starts = about(V.start)
      const ends = about(V.end)
      return O.all([O.flatMap(single(starts), naturalOf), O.flatMap(single(ends), naturalOf)]).pipe(
        O.map(([start, end]) =>
          O.some<ReadSelector>({
            selector: WebAnnotationTextPositionSelector.make({ type: "TextPositionSelector", start, end }),
            quads: [link, ...positionTypes, ...starts, ...ends]
          })
        ),
        Result.fromOption(refuseTarget)
      )
    }
    if (A.isReadonlyArrayNonEmpty(quoteTypes)) {
      const exacts = about(V.exact)
      const prefixes = about(V.prefix)
      const suffixes = about(V.suffix)
      const literalOf = (
        quads: ReadonlyArray<Rdf.Quad>
      ): Result.Result<O.Option<string>, OaAnnotationRejected | void> =>
        Result.flatMap(atMostOne(quads), (only) =>
          O.match(only, {
            onNone: () => Result.succeedNone,
            onSome: (q) => literalValue(q).pipe(Result.fromOption(refuseTarget), Result.map(O.some))
          })
        )
      return Result.all({
        exact: single(exacts).pipe(O.flatMap(literalValue), O.filter(Str.isNonEmpty), Result.fromOption(refuseTarget)),
        prefix: literalOf(prefixes),
        suffix: literalOf(suffixes)
      }).pipe(
        Result.mapError(refuseTarget),
        Result.map(({ exact, prefix, suffix }) =>
          O.some<ReadSelector>({
            selector: WebAnnotationTextQuoteSelector.make({ type: "TextQuoteSelector", exact, prefix, suffix }),
            quads: [link, ...quoteTypes, ...exacts, ...prefixes, ...suffixes]
          })
        )
      )
    }
    return Result.succeedNone
  }

const pairKey = (pair: { readonly content: AnnotationId; readonly activity: ActivityId }): string =>
  `${pair.content} ${pair.activity}`

const timeKey = (at: O.Option<DateTime.Utc>): string =>
  O.match(at, { onNone: () => "none", onSome: (instant) => `${DateTime.toEpochMillis(instant)}` })

const generationKey = (generation: ReadGeneration): string => `${generation.activity} ${timeKey(generation.at)}`

const conflictingPairs = (candidates: ReadonlyArray<Candidate>): HashSet.HashSet<string> => {
  const pairs = A.flatMap(candidates, (candidate) =>
    A.map(
      candidate.generations,
      (generation) =>
        [pairKey({ content: candidate.content, activity: generation.activity }), timeKey(generation.at)] as const
    )
  )
  return HashSet.fromIterable(
    A.flatMap(R.toEntries(A.groupBy(pairs, ([pair]) => pair)), ([pair, group]) =>
      A.isReadonlyArrayNonEmpty(A.drop(A.dedupe(A.map(group, ([, time]) => time)), 1)) ? [pair] : []
    )
  )
}

type Profile = {
  readonly accepted: ReadonlyArray<Candidate>
  readonly rejected: ReadonlyArray<OaRejection>
  readonly retained: ReadonlyArray<Rdf.Quad>
}

type ProfileRequest = {
  readonly input: Rdf.Dataset
  readonly options: DecodeOptions
}

const reachedQuadsIn =
  (index: Index) =>
  (subject: Rdf.Term): ReadonlyArray<Rdf.Quad> => {
    const objects =
      (predicate: Rdf.NamedNode) =>
      (nodes: ReadonlyArray<string>): ReadonlyArray<string> =>
        A.flatMap(nodes, (from) => A.map(statementsAbout(index, from, predicate), (q) => keyOf(q.object)))
    const annotation = keyOf(subject)
    const targets = objects(V.hasTarget)([annotation])
    const runs = A.map(index.runsOf(annotation), (q) => keyOf(q.subject))
    return [
      ...A.flatMap([annotation, ...targets, ...objects(V.hasSelector)(targets), ...runs], (key) => index.about(key)),
      ...A.flatMap(objects(V.wasGeneratedBy)([annotation, ...runs]), (activity) =>
        A.filter(statementsAbout(index, activity, V.type), (q) => isNode(V.Activity)(q.object))
      )
    ]
  }

const readProfile = (kinds: typeof OaKinds) => {
  const readers = bodyReaders(kinds)
  const kindEntries = R.toEntries(kinds)
  const mintAnnotation = mintAnnotationId(kinds)
  return Effect.fnUntraced(function* (request: ProfileRequest): Effect.fn.Return<Profile, DecodeError, Digest.Digest> {
    const { input, options } = request
    const index = indexOf(input)
    const readSelector = readSelectorIn(index)
    const reachedQuads = reachedQuadsIn(index)
    const inputDigest = yield* canonicalDigest(input)
    const importActivity = yield* mintImportActivityId(inputDigest)
    const isSource = (object: Rdf.Term): boolean => Rdf.NamedNode.is(object) && object.value === options.source
    const wireSource = IRIReference.make(options.source)

    const readTarget = Effect.fnUntraced(function* (
      link: Rdf.Quad
    ): Effect.fn.Return<ReadTarget, OaAnnotationRejected | PreimageMintError, Digest.Digest> {
      const subject = keyOf(link.object)
      const sources = statementsAbout(index, subject, V.hasSource)
      if (A.isReadonlyArrayEmpty(sources)) {
        return yield* refuseTarget()
      }
      const resourceTypes = A.filter(statementsAbout(index, subject, V.type), (q) =>
        isNode(V.SpecificResource)(q.object)
      )
      const selectors = yield* Effect.fromResult(
        Result.all(A.map(statementsAbout(index, subject, V.hasSelector), (q) => readSelector(q)))
      )
      const profileSelectors = A.flatMap(selectors, (selector) => A.fromOption(selector))
      if (!A.isReadonlyArrayNonEmpty(profileSelectors)) {
        return yield* refuseTarget()
      }
      const anchor = yield* Effect.fromResult(
        webAnnotationTargetToTextAnchor(
          WebAnnotationTarget.make({ source: wireSource, selector: A.map(profileSelectors, (s) => s.selector) }),
          options.text.sourceText
        )
      ).pipe(Effect.mapError(refuseTarget))
      // An anchor the selectors gave over this text always verifies against it; one that does not is a defect.
      const verified = yield* verifyTextAnchorAgainstVerifiedSource(
        VerifyTextAnchorAgainstVerifiedSourceInput.make({ anchor, verifiedSource: options.text })
      ).pipe(Effect.catch(() => Effect.die(ReadAnchorUnverified.make({}))))
      const row = Anchored.make({ receipt: toTextAnchorVerificationReceipt(verified) })
      const id = yield* mintOccurrenceId(row)
      return {
        id,
        row,
        quads: [link, ...sources, ...resourceTypes, ...A.flatMap(profileSelectors, (s) => s.quads)]
      }
    })

    const readAttribution = Effect.fnUntraced(function* (
      key: string
    ): Effect.fn.Return<ReadAttribution, OaAnnotationRejected | PreimageMintError, Digest.Digest> {
      const own = statedTime(index.about(key))
      const runs = yield* Effect.forEach(
        index.runsOf(key),
        (link) => {
          const run = keyOf(link.subject)
          const time = statedTime(index.about(run))
          return Effect.map(readStatements({ index, subject: run, at: time.at }), (statements) => ({
            link,
            time,
            statements
          }))
        },
        { concurrency: 1 }
      )
      if (own.conflict || A.some(runs, (run) => run.time.conflict)) {
        return yield* reject("TimeConflict")
      }
      const ownStatements = yield* readStatements({ index, subject: key, at: own.at })
      const attributedRuns = A.filter(runs, (run) => A.isReadonlyArrayNonEmpty(run.statements))
      const stated = [...ownStatements, ...A.flatMap(attributedRuns, (run) => run.statements)]
      const unattributed = A.isReadonlyArrayEmpty(stated)
      const generations: ReadonlyArray<ReadGeneration> = unattributed
        ? [{ activity: importActivity, imported: O.none(), at: own.at }]
        : A.map(stated, (statement) => statement.generation)
      return {
        generations,
        consumed: [
          ...A.flatMap(stated, (statement) => statement.quads),
          ...A.flatMap(attributedRuns, (run) => [run.link, ...run.time.quads]),
          ...(A.isReadonlyArrayNonEmpty(ownStatements) || unattributed ? own.quads : [])
        ]
      }
    })

    const readAnnotation = Effect.fnUntraced(function* (
      subject: Rdf.Subject
    ): Effect.fn.Return<Candidate, OaAnnotationRejected | PreimageMintError, Digest.Digest> {
      const key = keyOf(subject)
      const about = (predicate: Rdf.NamedNode) => statementsAbout(index, key, predicate)
      const targetLinks = about(V.hasTarget)
      const sourceQuads = A.flatMap(targetLinks, (link) => statementsAbout(index, keyOf(link.object), V.hasSource))
      if (!A.every(sourceQuads, (q) => isSource(q.object))) {
        return yield* reject("OtherSource")
      }
      const typeQuads = about(V.type)
      const kind = single(A.filter(typeQuads, (q) => !isNode(V.Annotation)(q.object))).pipe(
        O.flatMap((q) => A.findFirst(kindEntries, ([, entry]) => isNode(node(entry.iri))(q.object)))
      )
      if (O.isNone(kind)) {
        return yield* reject("UnknownKind")
      }
      const [name] = kind.value
      const bodyQuads = about(V.hasBody)
      const build = readers[name](bodyQuads)
      if (O.isNone(build)) {
        return yield* reject("BodyRefused")
      }
      if (A.isReadonlyArrayEmpty(targetLinks)) {
        return yield* refuseTarget()
      }
      const targets = yield* Effect.forEach(targetLinks, (link) => readTarget(link), { concurrency: 1 })
      const attribution = yield* readAttribution(key)
      const annotation = build.value(HashSet.fromIterable(A.map(targets, (target) => target.id)))
      const content = yield* mintAnnotation(annotation)
      return {
        subject,
        content,
        annotation,
        targets,
        generations: attribution.generations,
        consumed: [...typeQuads, ...bodyQuads, ...A.flatMap(targets, (target) => target.quads), ...attribution.consumed]
      }
    })

    const read = yield* Effect.forEach(
      index.annotations,
      (subject) =>
        readAnnotation(subject).pipe(
          Effect.map((candidate): Result.Result<Candidate, OaRejection> => Result.succeed(candidate)),
          Effect.catchTag("OaAnnotationRejected", (rejected) =>
            Effect.succeed<Result.Result<Candidate, OaRejection>>(
              Result.fail(OaRejection.make({ subject, reason: rejected.reason }))
            )
          )
        ),
      { concurrency: 1 }
    )
    const candidates = A.getSuccesses(read)
    const conflicting = conflictingPairs(candidates)
    const isConflicting = (candidate: Candidate): boolean =>
      A.some(candidate.generations, (generation) =>
        HashSet.has(conflicting, pairKey({ content: candidate.content, activity: generation.activity }))
      )
    const rejected = A.sort(
      [
        ...A.getFailures(read),
        ...A.map(A.filter(candidates, isConflicting), (candidate) =>
          OaRejection.make({ subject: candidate.subject, reason: "TimeConflict" })
        )
      ],
      Order.mapInput(bySubjectKey, (rejection: OaRejection) => rejection.subject)
    )
    return {
      accepted: A.filter(candidates, (candidate) => !isConflicting(candidate)),
      rejected,
      retained: A.flatMap(rejected, (rejection) => reachedQuads(rejection.subject))
    }
  })
}

const readOaProfile = readProfile(OaKinds)

type OaDecoder = {
  /**
   * Data-last: read any dataset over one source IRI, its verified text and the import activity.
   */
  (options: DecodeOptions): (input: Rdf.Dataset) => Effect.Effect<OaImport, DecodeError, Digest.Digest>
  /**
   * Data-first: read one dataset over its source IRI, verified text and import activity.
   */
  (input: Rdf.Dataset, options: DecodeOptions): Effect.Effect<OaImport, DecodeError, Digest.Digest>
}

/**
 * Read third-party OA input over one source and verified text into an
 * {@link OaDocument}, its imported activities, the residual and the
 * rejections.
 *
 * **Details**
 *
 * Every `oa:Annotation` in the default graph is read: its kind from its one
 * other `rdf:type`, its body from `oa:hasBody`, its targets through the
 * position and quote selectors, each verified against `options.text`. Every
 * key is minted from content; no annotation, occurrence or run IRI is read
 * as an id. Each `prov:wasGeneratedBy`, `dcterms:creator` and
 * `as:generator` statement with an IRI object, on the annotation or on a run
 * that specializes it, gives one generation at its subject's stated time
 * (`prov:generatedAtTime`, else `dcterms:created`); an instance-form
 * activity IRI is the native id it prints, any other is an
 * {@link ImportedActivity}. An annotation with no statement gets one
 * generation of the import activity. The document is the merge of one
 * `assemble` per distinct (activity, time). The decoder it returns is dual:
 * data-first `(input, options)` or data-last `(options)(input)`.
 *
 * **Gotchas**
 *
 * What the document carries leaves the residual, except what a rejected
 * annotation reaches: the quads about it, its targets, their selectors and
 * the runs that specialize it, and the typing of each activity it or one of
 * its runs names. An accepted annotation that shares a target or an activity
 * carries some of those quads too; they stay in the residual.
 *
 * **Example** (Make the decoder of the OA kinds)
 *
 * ```ts
 * import { decodeOa } from "@beep/annotation/rdf/OaCodec"
 * import { OaKinds } from "@beep/annotation/Kinds"
 *
 * typeof decodeOa(OaKinds) // => "function"
 * ```
 *
 * @category converting
 */
export const decodeOa = (kinds: typeof OaKinds): OaDecoder => {
  const read = readProfile(kinds)
  const codec = makeDocumentCodec({ schema: OaDocument, kinds })
  return dual(
    2,
    Effect.fn("OaCodec.decode")(function* (
      input: Rdf.Dataset,
      options: DecodeOptions
    ): Effect.fn.Return<OaImport, DecodeError, Digest.Digest> {
      const { accepted, rejected, retained } = yield* read({ input, options })
      const consumed = HashSet.difference(
        HashSet.fromIterable(A.flatMap(accepted, (candidate) => A.map(candidate.consumed, Rdf.serializeQuad))),
        HashSet.fromIterable(A.map(retained, Rdf.serializeQuad))
      )
      const groups = A.groupBy(
        A.flatMap(accepted, (candidate) =>
          A.map(
            A.dedupeWith(candidate.generations, (l, r) => generationKey(l) === generationKey(r)),
            (generation) => ({ generation, candidate })
          )
        ),
        ({ generation }) => generationKey(generation)
      )
      // The parts were read and verified against this text, so a part that does not assemble is a defect.
      const parts = yield* Effect.forEach(
        R.values(groups),
        (members) =>
          codec
            .assemble({
              text: options.text.source,
              generation: A.headNonEmpty(members).generation,
              anchors: A.flatMap(members, ({ candidate }) => A.map(candidate.targets, (target) => target.row)),
              annotations: A.map(members, ({ candidate }) => candidate.annotation)
            })
            .pipe(Effect.catch(() => Effect.die(AcceptedPartRefused.make({})))),
        { concurrency: 1 }
      )
      const empty = OaDocument.make({
        text: options.text.source,
        anchors: HashMap.empty(),
        annotations: HashMap.empty(),
        attribution: HashMap.empty()
      })
      // Every part is over this capture and the shared rule rejected each conflicting time, so they merge.
      const document = yield* Effect.reduce(parts, constant(empty), (merged, part) =>
        Effect.fromResult(merge(merged, part))
      ).pipe(Effect.catch(() => Effect.die(AcceptedPartsDisagree.make({}))))
      return OaImport.make({
        document,
        importedActivities: HashMap.fromIterable(
          A.flatMap(accepted, (candidate) =>
            A.flatMap(candidate.generations, (generation) =>
              generation.imported.pipe(
                A.fromOption,
                A.map((imported) => [generation.activity, imported] as const)
              )
            )
          )
        ),
        residual: input.quads.pipe(
          A.filter((q) => !HashSet.has(consumed, Rdf.serializeQuad(q))),
          Rdf.makeDataset
        ),
        rejected
      })
    })
  )
}

const normalizedQuads = (written: {
  readonly kinds: typeof OaKinds
  readonly source: Rdf.NamedNode
  readonly sourceText: string
}) => {
  const annotationTypeQuads = annotationTypeQuadsFor(written.kinds)
  return Effect.fnUntraced(function* (
    candidate: Candidate
  ): Effect.fn.Return<ReadonlyArray<Rdf.Quad>, PreimageMintError, Digest.Digest> {
    const subject = instanceNode(candidate.content)
    const annotation = candidate.annotation
    const nifClass = A.fromOption(nifClassFor(annotation))
    const targetQuads = yield* Effect.forEach(
      candidate.targets,
      ({ id, row }) =>
        Effect.fromResult(convertPosition(Anchored.range(row), "UnicodeCodePoint", written.sourceText)).pipe(
          Effect.catch(() => Effect.die(CodePointsUnavailable.make({}))),
          Effect.map((points) => {
            const wire: WireTarget = {
              id,
              source: written.source,
              start: points.start,
              end: points.end,
              exact: Anchored.quote(row)
            }
            return [
              quad(subject, V.hasTarget, instanceNode(id)),
              ...targetSelectorQuads(wire),
              ...A.flatMap(nifClass, (klass) => nifQuads({ ...wire, nifClass: klass }))
            ]
          })
        ),
      { concurrency: 1 }
    )
    const generationQuads = yield* Effect.forEach(
      candidate.generations,
      (generation) =>
        Effect.map(mintRunEntityId(candidate.content, generation.activity), (run) =>
          runQuads({
            run: instanceNode(run),
            content: subject,
            at: generation.at,
            activity: generation.activity,
            imported: generation.imported
          })
        ),
      { concurrency: 1 }
    )
    return [...annotationTypeQuads({ subject, annotation }), ...A.flatten(targetQuads), ...A.flatten(generationQuads)]
  })
}

/**
 * The profile projection of third-party OA input in the encoder's form:
 * `encode(decode(s))` equals `normalize(s)` as quad sets.
 *
 * **Details**
 *
 * It projects the input to the profile over `options.source`, leaving out
 * what the shared rule rejects; renames every annotation to the instance IRI
 * of its re-minted id and every target and selector to its occurrence form;
 * completes both selectors and drops `oa:prefix` and `oa:suffix`; writes each
 * generation as the encoder's run entity, `dcterms:created` as its
 * `prov:generatedAtTime` and an unattributed annotation's as the import run;
 * and adds the NIF triples of `Sentence` and `Word`. It shares the reading
 * rule with {@link decodeOa} and builds no document.
 *
 * @category converting
 */
export const normalize: {
  /**
   * Data-last: project any input over one source IRI, its verified text and the import activity.
   *
   * **Example** (Project every input of one source in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import type { ImportActivity } from "@beep/annotation/rdf/OaCodec"
   * import { normalize } from "@beep/annotation/rdf/OaCodec"
   * import type { IRI } from "@beep/iri/Iri"
   * import type * as Rdf from "@beep/rdf/Rdf"
   * import type { VerifiedSourceText } from "@beep/text/VerifiedTextAnchor"
   *
   * const projectOver =
   *   (source: IRI, text: VerifiedSourceText, importActivity: ImportActivity) => (input: Rdf.Dataset) =>
   *     pipe(input, normalize({ source, text, importActivity }))
   *
   * typeof projectOver // => "function"
   * ```
   */
  (options: DecodeOptions): (input: Rdf.Dataset) => Effect.Effect<Rdf.Dataset, DecodeError, Digest.Digest>
  /**
   * Data-first: project one input over its source IRI, verified text and import activity.
   *
   * **Example** (Project one input)
   *
   * ```ts
   * import type { ImportActivity } from "@beep/annotation/rdf/OaCodec"
   * import { normalize } from "@beep/annotation/rdf/OaCodec"
   * import type { IRI } from "@beep/iri/Iri"
   * import type * as Rdf from "@beep/rdf/Rdf"
   * import type { VerifiedSourceText } from "@beep/text/VerifiedTextAnchor"
   *
   * const projectOne = (input: {
   *   readonly dataset: Rdf.Dataset
   *   readonly source: IRI
   *   readonly text: VerifiedSourceText
   *   readonly importActivity: ImportActivity
   * }) => normalize(input.dataset, input)
   *
   * typeof projectOne // => "function"
   * ```
   */
  (input: Rdf.Dataset, options: DecodeOptions): Effect.Effect<Rdf.Dataset, DecodeError, Digest.Digest>
} = dual(
  2,
  Effect.fnUntraced(function* (
    input: Rdf.Dataset,
    options: DecodeOptions
  ): Effect.fn.Return<Rdf.Dataset, DecodeError, Digest.Digest> {
    const { accepted } = yield* readOaProfile({ input, options })
    const quads = yield* Effect.forEach(
      accepted,
      normalizedQuads({ kinds: OaKinds, source: node(options.source), sourceText: options.text.sourceText }),
      { concurrency: 1 }
    )
    return Rdf.makeDataset(A.flatten(quads))
  })
)
