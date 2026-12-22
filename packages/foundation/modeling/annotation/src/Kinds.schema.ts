/**
 * The annotation kinds the knowledge stack declares, their registries and the
 * three documents over them.
 *
 * **Details**
 *
 * Extraction kinds (`Mention`, `Chunk`, `RelationCandidate`,
 * `CorefCandidate`) are what an extractor reads; they take no part in
 * containment. Structure kinds (`Section`, `Title`, `Figure`, `Paragraph`)
 * and segmentation kinds (`Sentence`, `Word`) carry a containment level: a
 * lower level contains a higher one. Every kind IRI is a registry term of the
 * `annotation` namespace. {@link ExtractionDocument} and {@link TextDocument}
 * are the caller-owned documents over the extraction kinds and over every
 * kind; {@link OaDocument} holds the five kinds the OA profile carries.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as S from "effect/Schema"

import { iri } from "@beep/rdf/Registry"
import { TermIri } from "@beep/rdf/Term"
import { CanonicalHashSet } from "@beep/schema/CanonicalHashSet"
import { WellFormedText } from "@beep/schema/WellFormedText"
import { absentAsNone } from "@beep/schema/Wire"
import type { Anchored, OccurrenceId } from "@beep/text/Occurrence"
import type { SourceTextIdentity } from "@beep/text/SourceTextIdentity"

import { makeAnnotationDocument } from "./AnnotationDocument.ts"
import type { AnnotationTargets } from "./AnnotationId.schema.ts"
import { AnnotationId } from "./AnnotationId.schema.ts"
import type { Generation } from "./Generation.ts"
import { defineKind } from "./Kind.ts"
import { $I } from "./internal/identity.ts"

const noReferences: (body: unknown) => ReadonlyArray<AnnotationId> = A.empty

/**
 * Body of a Mention annotation: a span read as an instance of a registry class.
 *
 * **Example** (Decode a mention body)
 *
 * ```ts
 * import { Mention } from "@beep/annotation/Kinds"
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 *
 * const claim = "https://beep-effect.com/ns/office-action/claim"
 * S.decodeResult(Mention)({ class: claim }).pipe(Result.getOrThrow).class // => "https://beep-effect.com/ns/office-action/claim"
 * ```
 *
 * @see {@link Mention.Encoded} for the `class` field
 * @category models
 */
export class Mention extends S.Opaque<Mention, { readonly brand: unique symbol }>()(
  S.Struct({ class: TermIri.annotateKey({ description: "The registry class the mention is read as." }) }).pipe(
    $I.annotate("Mention", {
      description: "Body of a Mention annotation: a span read as an instance of a registry class."
    })
  )
) {}

export declare namespace Mention {
  /**
   * Wire shape of a {@link Mention}.
   *
   * @see {@link Mention} for the schema that checks the `class` field
   * @category models
   */
  export interface Encoded {
    readonly class: TermIri.Encoded
  }
}

/**
 * Body of a Chunk annotation: one evidence unit of a chunking pass, ordered within the pass.
 *
 * **Example** (Make a chunk body)
 *
 * ```ts
 * import { Chunk } from "@beep/annotation/Kinds"
 *
 * Chunk.make({ ordinal: 2 }).ordinal // => 2
 * ```
 *
 * @see {@link Chunk.Encoded} for the `ordinal` field
 * @category models
 */
export class Chunk extends S.Opaque<Chunk, { readonly brand: unique symbol }>()(
  S.Struct({ ordinal: S.Natural.annotateKey({ description: "The position of the chunk in its pass." }) }).pipe(
    $I.annotate("Chunk", {
      description: "Body of a Chunk annotation: one evidence unit of a chunking pass, ordered within the pass."
    })
  )
) {}

export declare namespace Chunk {
  /**
   * Wire shape of a {@link Chunk}.
   *
   * @see {@link Chunk} for the schema that checks the `ordinal` field
   * @category models
   */
  export interface Encoded {
    readonly ordinal: number
  }
}

/**
 * Body of a RelationCandidate annotation: a relation an extractor read between two mentions, a candidate and never a
 * claim.
 *
 * **Example** (Read the predicate)
 *
 * ```ts
 * import { RelationCandidate } from "@beep/annotation/Kinds"
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 *
 * const mention = "sha256:8a816f6d07f571cb31aba23d9650d0cb67c72ce6832c12b6c89f388b6fd9ddb9"
 * const relation = S.decodeResult(RelationCandidate)({
 *   subject: mention,
 *   predicate: "https://beep-effect.com/ns/office-action/claim",
 *   object: mention,
 * }).pipe(Result.getOrThrow)
 * relation.predicate // => "https://beep-effect.com/ns/office-action/claim"
 * ```
 *
 * @see {@link RelationCandidate.Encoded} for fields such as `subject` and `predicate`
 * @see {@link Mention} for the annotations that serve as subject and object
 * @category models
 */
export class RelationCandidate extends S.Opaque<RelationCandidate, { readonly brand: unique symbol }>()(
  S.Struct({
    subject: AnnotationId.annotateKey({ description: "The Mention annotation in subject position." }),
    predicate: TermIri.annotateKey({ description: "The registry predicate the extractor read." }),
    object: AnnotationId.annotateKey({ description: "The Mention annotation in object position." })
  }).pipe(
    $I.annotate("RelationCandidate", {
      description:
        "Body of a RelationCandidate annotation: a relation an extractor read between two mentions, a candidate and never a claim."
    })
  )
) {}

export declare namespace RelationCandidate {
  /**
   * Wire shape of a {@link RelationCandidate}.
   *
   * @see {@link RelationCandidate} for the schema that checks fields such as `subject` and `predicate`
   * @category models
   */
  export interface Encoded {
    readonly subject: AnnotationId.Encoded
    readonly predicate: TermIri.Encoded
    readonly object: AnnotationId.Encoded
  }
}

const CorefMembers = CanonicalHashSet(AnnotationId)
  .check(
    S.makeFilter((members: HashSet.HashSet<AnnotationId>) => HashSet.size(members) >= 2, {
      description: "A coreference candidate has at least two members."
    })
  )
  .annotateKey({ description: "The Mention annotations proposed as coreferent, encoded ascending." })

/**
 * Body of a CorefCandidate annotation: a coreference cluster an extractor proposed over at least two mentions.
 *
 * **Example** (Refuse a one-member cluster)
 *
 * ```ts
 * import { CorefCandidate } from "@beep/annotation/Kinds"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 *
 * const one = "sha256:8a816f6d07f571cb31aba23d9650d0cb67c72ce6832c12b6c89f388b6fd9ddb9"
 * O.isNone(S.decodeOption(CorefCandidate)({ members: [one] })) // => true
 * ```
 *
 * @see {@link CorefCandidate.Encoded} for the `members` field
 * @category models
 */
export class CorefCandidate extends S.Opaque<CorefCandidate, { readonly brand: unique symbol }>()(
  S.Struct({ members: CorefMembers }).pipe(
    $I.annotate("CorefCandidate", {
      description:
        "Body of a CorefCandidate annotation: a coreference cluster an extractor proposed over at least two mentions."
    })
  )
) {}

export declare namespace CorefCandidate {
  /**
   * Wire shape of a {@link CorefCandidate}: the members ascending.
   *
   * @see {@link CorefCandidate} for the schema that checks the `members` field
   * @category models
   */
  export interface Encoded {
    readonly members: ReadonlyArray<AnnotationId.Encoded>
  }
}

/**
 * Body of a Section annotation: a section of document structure with its heading depth, 1 to 6.
 *
 * **Example** (Refuse a seventh depth)
 *
 * ```ts
 * import { Section } from "@beep/annotation/Kinds"
 * import * as S from "effect/Schema"
 *
 * S.is(Section)({ depth: 6 }) // => true
 * S.is(Section)({ depth: 7 }) // => false
 * ```
 *
 * @see {@link Section.Encoded} for the `depth` field
 * @category models
 */
export class Section extends S.Opaque<Section, { readonly brand: unique symbol }>()(
  S.Struct({
    depth: S.Int.check(S.isBetween({ minimum: 1, maximum: 6 })).annotateKey({ description: "The heading depth." })
  }).pipe(
    $I.annotate("Section", {
      description: "Body of a Section annotation: a section of document structure with its heading depth, 1 to 6."
    })
  )
) {}

export declare namespace Section {
  /**
   * Wire shape of a {@link Section}.
   *
   * @see {@link Section} for the schema that checks the `depth` field
   * @category models
   */
  export interface Encoded {
    readonly depth: number
  }
}

/**
 * Body of a Paragraph annotation.
 *
 * **Example** (Make a paragraph body)
 *
 * ```ts
 * import { Paragraph } from "@beep/annotation/Kinds"
 * import * as R from "effect/Record"
 *
 * R.size(Paragraph.make({})) // => 0
 * ```
 *
 * @see {@link Paragraph.Encoded} for the empty paragraph body
 * @category models
 */
export class Paragraph extends S.Opaque<Paragraph, { readonly brand: unique symbol }>()(
  S.Struct({}).pipe($I.annotate("Paragraph", { description: "Body of a Paragraph annotation." }))
) {}

export declare namespace Paragraph {
  /**
   * Wire shape of a {@link Paragraph}: an empty object.
   *
   * @see {@link Paragraph} for the schema that checks the empty paragraph body
   * @category models
   */
  export interface Encoded {}
}

/**
 * Body of a Title annotation.
 *
 * **Example** (Make a title body)
 *
 * ```ts
 * import { Title } from "@beep/annotation/Kinds"
 * import * as R from "effect/Record"
 *
 * R.size(Title.make({})) // => 0
 * ```
 *
 * @see {@link Title.Encoded} for the empty title body
 * @category models
 */
export class Title extends S.Opaque<Title, { readonly brand: unique symbol }>()(
  S.Struct({}).pipe($I.annotate("Title", { description: "Body of a Title annotation." }))
) {}

export declare namespace Title {
  /**
   * Wire shape of a {@link Title}: an empty object.
   *
   * @see {@link Title} for the schema that checks the empty title body
   * @category models
   */
  export interface Encoded {}
}

/**
 * Body of a Figure annotation, with its printed label when it has one.
 *
 * **Example** (Encode a figure without a label)
 *
 * ```ts
 * import { Figure } from "@beep/annotation/Kinds"
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 *
 * const encoded = S.encodeResult(Figure)(Figure.make({ label: O.none() })).pipe(Result.getOrThrow)
 * "label" in encoded // => false
 * ```
 *
 * @see {@link Figure.Encoded} for the `label` field
 * @category models
 */
export class Figure extends S.Opaque<Figure, { readonly brand: unique symbol }>()(
  S.Struct({
    label: absentAsNone(WellFormedText, { description: "The printed figure label." })
  }).pipe(
    $I.annotate("Figure", { description: "Body of a Figure annotation, with its printed label when it has one." })
  )
) {}

export declare namespace Figure {
  /**
   * Wire shape of a {@link Figure}: the label key is absent when the figure has none.
   *
   * @see {@link Figure} for the schema that checks the `label` field
   * @category models
   */
  export interface Encoded {
    readonly label?: string
  }
}

/**
 * Body of a Sentence annotation.
 *
 * **Example** (Make a sentence body)
 *
 * ```ts
 * import { Sentence } from "@beep/annotation/Kinds"
 * import * as R from "effect/Record"
 *
 * R.size(Sentence.make({})) // => 0
 * ```
 *
 * @see {@link Sentence.Encoded} for the empty sentence body
 * @category models
 */
export class Sentence extends S.Opaque<Sentence, { readonly brand: unique symbol }>()(
  S.Struct({}).pipe($I.annotate("Sentence", { description: "Body of a Sentence annotation." }))
) {}

export declare namespace Sentence {
  /**
   * Wire shape of a {@link Sentence}: an empty object.
   *
   * @see {@link Sentence} for the schema that checks the empty sentence body
   * @category models
   */
  export interface Encoded {}
}

/**
 * Body of a Word annotation.
 *
 * **Example** (Make a word body)
 *
 * ```ts
 * import { Word } from "@beep/annotation/Kinds"
 * import * as R from "effect/Record"
 *
 * R.size(Word.make({})) // => 0
 * ```
 *
 * @see {@link Word.Encoded} for the empty word body
 * @category models
 */
export class Word extends S.Opaque<Word, { readonly brand: unique symbol }>()(
  S.Struct({}).pipe($I.annotate("Word", { description: "Body of a Word annotation." }))
) {}

export declare namespace Word {
  /**
   * Wire shape of a {@link Word}: an empty object.
   *
   * @see {@link Word} for the schema that checks the empty word body
   * @category models
   */
  export interface Encoded {}
}

const MentionKind = defineKind({
  name: "Mention",
  iri: TermIri.make(iri("annotation:Mention")),
  body: Mention,
  references: [],
  referencedIds: noReferences
})

const TitleKind = defineKind({
  name: "Title",
  iri: TermIri.make(iri("annotation:Title")),
  body: Title,
  references: [],
  referencedIds: noReferences,
  level: 1
})

const ParagraphKind = defineKind({
  name: "Paragraph",
  iri: TermIri.make(iri("annotation:Paragraph")),
  body: Paragraph,
  references: [],
  referencedIds: noReferences,
  level: 1
})

const SentenceKind = defineKind({
  name: "Sentence",
  iri: TermIri.make(iri("annotation:Sentence")),
  body: Sentence,
  references: [],
  referencedIds: noReferences,
  level: 2
})

const WordKind = defineKind({
  name: "Word",
  iri: TermIri.make(iri("annotation:Word")),
  body: Word,
  references: [],
  referencedIds: noReferences,
  level: 3
})

/**
 * The extraction kinds: `Mention`, `Chunk`, `RelationCandidate` and
 * `CorefCandidate`. A relation references its two Mentions and a coreference
 * cluster its members.
 *
 * **Example** (Read the references of a relation)
 *
 * ```ts
 * import { ExtractionKinds } from "@beep/annotation/Kinds"
 *
 * ExtractionKinds.RelationCandidate.references // => ["Mention"]
 * ExtractionKinds.Mention.iri // => "https://beep-effect.com/ns/annotation/Mention"
 * ```
 *
 * @category constants
 */
export const ExtractionKinds = {
  Mention: MentionKind,
  Chunk: defineKind({
    name: "Chunk",
    iri: TermIri.make(iri("annotation:Chunk")),
    body: Chunk,
    references: [],
    referencedIds: noReferences
  }),
  RelationCandidate: defineKind({
    name: "RelationCandidate",
    iri: TermIri.make(iri("annotation:RelationCandidate")),
    body: RelationCandidate,
    references: ["Mention"],
    referencedIds: (body) => [body.subject, body.object]
  }),
  CorefCandidate: defineKind({
    name: "CorefCandidate",
    iri: TermIri.make(iri("annotation:CorefCandidate")),
    body: CorefCandidate,
    references: ["Mention"],
    referencedIds: (body) => body.members
  })
}

/**
 * The structure kinds (`Section` at level 0; `Title`, `Figure` and
 * `Paragraph` at level 1) and the segmentation kinds (`Sentence` at 2, `Word`
 * at 3). A lower level contains a higher one.
 *
 * **Example** (Read the structure levels)
 *
 * ```ts
 * import { StructureKinds } from "@beep/annotation/Kinds"
 * import * as O from "effect/Option"
 *
 * O.getOrThrow(StructureKinds.Section.level) // => 0
 * O.getOrThrow(StructureKinds.Word.level) // => 3
 * ```
 *
 * @category constants
 */
export const StructureKinds = {
  Section: defineKind({
    name: "Section",
    iri: TermIri.make(iri("annotation:Section")),
    body: Section,
    references: [],
    referencedIds: noReferences,
    level: 0
  }),
  Title: TitleKind,
  Figure: defineKind({
    name: "Figure",
    iri: TermIri.make(iri("annotation:Figure")),
    body: Figure,
    references: [],
    referencedIds: noReferences,
    level: 1
  }),
  Paragraph: ParagraphKind,
  Sentence: SentenceKind,
  Word: WordKind
}

/**
 * Every declared kind: the structure, segmentation and extraction kinds.
 *
 * **Example** (Count the document kinds)
 *
 * ```ts
 * import { DocumentKinds } from "@beep/annotation/Kinds"
 * import * as R from "effect/Record"
 *
 * R.size(DocumentKinds) // => 10
 * ```
 *
 * @category constants
 */
export const DocumentKinds = {
  Section: StructureKinds.Section,
  Title: StructureKinds.Title,
  Figure: StructureKinds.Figure,
  Paragraph: StructureKinds.Paragraph,
  Sentence: StructureKinds.Sentence,
  Word: StructureKinds.Word,
  Mention: ExtractionKinds.Mention,
  Chunk: ExtractionKinds.Chunk,
  RelationCandidate: ExtractionKinds.RelationCandidate,
  CorefCandidate: ExtractionKinds.CorefCandidate
}

/**
 * The five kinds the OA profile carries: `Mention`, `Title`, `Paragraph`,
 * `Sentence` and `Word`. None references another kind.
 *
 * **Example** (List the OA kinds)
 *
 * ```ts
 * import { OaKinds } from "@beep/annotation/Kinds"
 * import * as A from "effect/Array"
 * import * as R from "effect/Record"
 *
 * A.join(R.keys(OaKinds), ",") // => "Mention,Title,Paragraph,Sentence,Word"
 * ```
 *
 * @category constants
 */
export const OaKinds = {
  Mention: MentionKind,
  Title: TitleKind,
  Paragraph: ParagraphKind,
  Sentence: SentenceKind,
  Word: WordKind
}

type CaseEncoded<Tag extends string, Body> = {
  readonly _tag: Tag
  readonly targets: AnnotationTargets.Encoded
  readonly body: Body
}

type MentionCaseEncoded = CaseEncoded<"Mention", Mention.Encoded>
type TitleCaseEncoded = CaseEncoded<"Title", Title.Encoded>
type ParagraphCaseEncoded = CaseEncoded<"Paragraph", Paragraph.Encoded>
type SentenceCaseEncoded = CaseEncoded<"Sentence", Sentence.Encoded>
type WordCaseEncoded = CaseEncoded<"Word", Word.Encoded>
type ExtractionCaseEncoded =
  | MentionCaseEncoded
  | CaseEncoded<"Chunk", Chunk.Encoded>
  | CaseEncoded<"RelationCandidate", RelationCandidate.Encoded>
  | CaseEncoded<"CorefCandidate", CorefCandidate.Encoded>

type DocumentEncoded<Case> = {
  readonly text: SourceTextIdentity.Encoded
  readonly anchors: HashMap.HashMap<OccurrenceId.Encoded, Anchored.Encoded>
  readonly annotations: HashMap.HashMap<AnnotationId.Encoded, Case>
  readonly attribution: HashMap.HashMap<AnnotationId.Encoded, HashSet.HashSet<Generation.Encoded>>
}

const ExtractionDocumentParts = makeAnnotationDocument(ExtractionKinds)

/**
 * An annotation document over the extraction kinds, the one the langextract handoff emits.
 *
 * **Details**
 *
 * Every extraction kind is a document kind, so an extraction document widens
 * to a {@link TextDocument} by decoding its type side through it.
 *
 * **Example** (Count the annotations of a document)
 *
 * ```ts
 * import type { ExtractionDocument } from "@beep/annotation/Kinds"
 * import * as HashMap from "effect/HashMap"
 *
 * const count = (document: ExtractionDocument) => HashMap.size(document.annotations)
 * typeof count // => "function"
 * ```
 *
 * @see {@link ExtractionDocument.Encoded} for the document containing extraction annotations
 * @category models
 */
export class ExtractionDocument extends S.Opaque<ExtractionDocument, { readonly brand: unique symbol }>()(
  S.Struct(ExtractionDocumentParts.fields)
    .check(ExtractionDocumentParts.checks)
    .pipe(
      $I.annotate("ExtractionDocument", {
        description: "An annotation document over the extraction kinds, the one the langextract handoff emits."
      })
    )
) {}

export declare namespace ExtractionDocument {
  /**
   * The encoded side of an {@link ExtractionDocument}: its tables as Effect hash collections of encoded values.
   *
   * @see {@link ExtractionDocument} for the schema that checks the document containing extraction annotations
   * @category models
   */
  export interface Encoded extends DocumentEncoded<ExtractionCaseEncoded> {}
}

const TextDocumentParts = makeAnnotationDocument(DocumentKinds)

/**
 * An annotation document over every declared kind.
 *
 * **Example** (Read the capture of a document)
 *
 * ```ts
 * import type { TextDocument } from "@beep/annotation/Kinds"
 *
 * const capture = (document: TextDocument) => document.text.textDigest
 * typeof capture // => "function"
 * ```
 *
 * @see {@link TextDocument.Encoded} for the document and its supported text annotations
 * @category models
 */
export class TextDocument extends S.Opaque<TextDocument, { readonly brand: unique symbol }>()(
  S.Struct(TextDocumentParts.fields)
    .check(TextDocumentParts.checks)
    .pipe($I.annotate("TextDocument", { description: "An annotation document over every declared kind." }))
) {}

export declare namespace TextDocument {
  /**
   * The encoded side of a {@link TextDocument}: its tables as Effect hash collections of encoded values.
   *
   * @see {@link TextDocument} for the schema that checks the document and its supported text annotations
   * @category models
   */
  export interface Encoded extends DocumentEncoded<
    | ExtractionCaseEncoded
    | CaseEncoded<"Section", Section.Encoded>
    | TitleCaseEncoded
    | CaseEncoded<"Figure", Figure.Encoded>
    | ParagraphCaseEncoded
    | SentenceCaseEncoded
    | WordCaseEncoded
  > {}
}

const OaDocumentParts = makeAnnotationDocument(OaKinds)

/**
 * An annotation document over the five OA kinds, the one the OA encoder takes.
 *
 * **Example** (Count the anchors of a document)
 *
 * ```ts
 * import type { OaDocument } from "@beep/annotation/Kinds"
 * import * as HashMap from "effect/HashMap"
 *
 * const anchors = (document: OaDocument) => HashMap.size(document.anchors)
 * typeof anchors // => "function"
 * ```
 *
 * @see {@link OaDocument.Encoded} for the document containing mention, title, paragraph, sentence or word annotations
 * @category models
 */
export class OaDocument extends S.Opaque<OaDocument, { readonly brand: unique symbol }>()(
  S.Struct(OaDocumentParts.fields)
    .check(OaDocumentParts.checks)
    .pipe(
      $I.annotate("OaDocument", {
        description: "An annotation document over the five OA kinds, the one the OA encoder takes."
      })
    )
) {}

export declare namespace OaDocument {
  /**
   * The encoded side of an {@link OaDocument}: its tables as Effect hash collections of encoded values.
   *
   * @see {@link OaDocument} for the schema that checks the document containing mention, title, paragraph, sentence or word annotations
   * @category models
   */
  export interface Encoded extends DocumentEncoded<
    MentionCaseEncoded | TitleCaseEncoded | ParagraphCaseEncoded | SentenceCaseEncoded | WordCaseEncoded
  > {}
}
