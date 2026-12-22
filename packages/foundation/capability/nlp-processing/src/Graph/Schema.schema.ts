/**
 * Graph node and edge schemas for the NLP text graph.
 *
 * **Details**
 *
 * Schema-first domain types for the text-graph IR: structural nodes ({@link TextNode}, {@link TextEdge}), the
 * {@link NLPAnalysis} summary, and the linguistic-annotation node classes ({@link POSNode}, {@link EntityNode},
 * {@link LemmaNode}, {@link DependencyNode}, {@link RelationNode}). They carry backend output.
 *
 * `timestamp` is a plain field supplied by the graph producer, which reads `Clock`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { Position } from "@beep/text/OffsetUnit"

import { $I } from "../internal/identity.ts"

/**
 * Structural text-graph node kind (document, paragraph, sentence or token)
 *
 * **Example** (Check a sentence node kind)
 *
 * ```ts
 * import { TextNodeType } from "@beep/nlp-processing/Graph/Schema"
 *
 * TextNodeType.is.Sentence("Sentence")
 * // => true
 * ```
 *
 * @see {@link TextNodeType.Encoded} for the input alternatives including `"Sentence"` and `"Token"`
 * @category models
 */
export const TextNodeType = LiteralKit(["Sentence", "Token", "Paragraph", "Document"]).pipe(
  $I.annotate("TextNodeType", {
    description: "Structural text-graph node kind (document, paragraph, sentence or token)"
  })
)

export type TextNodeType = typeof TextNodeType.Type

export declare namespace TextNodeType {
  /**
   * Encoded representation of {@link TextNodeType}.
   *
   * @see {@link TextNodeType} for the schema that distinguishes the cases including `"Sentence"` and `"Token"`
   * @category models
   */
  export type Encoded = "Sentence" | "Token" | "Paragraph" | "Document"
}

/**
 * Text-graph edge relation (structural lineage and linguistic-annotation links)
 *
 * **Example** (Check a containment relation)
 *
 * ```ts
 * import { TextEdgeRelation } from "@beep/nlp-processing/Graph/Schema"
 *
 * TextEdgeRelation.is.Contains("Contains")
 * // => true
 * ```
 *
 * @see {@link TextEdgeRelation.Encoded} for the input alternatives including `"Contains"` and `"Follows"`
 * @category models
 */
export const TextEdgeRelation = LiteralKit([
  "Contains",
  "Follows",
  "DerivedFrom",
  "ParentOf",
  "TaggedAs",
  "LemmaOf",
  "HeadOf",
  "DependentOf",
  "EntityMention",
  "RelatesTo"
]).pipe(
  $I.annotate("TextEdgeRelation", {
    description: "Text-graph edge relation (structural lineage and linguistic-annotation links)"
  })
)

export type TextEdgeRelation = typeof TextEdgeRelation.Type

export declare namespace TextEdgeRelation {
  /**
   * Encoded representation of {@link TextEdgeRelation}.
   *
   * @see {@link TextEdgeRelation} for the schema that distinguishes the cases including `"Contains"` and `"Follows"`
   * @category models
   */
  export type Encoded =
    | "Contains"
    | "Follows"
    | "DerivedFrom"
    | "ParentOf"
    | "TaggedAs"
    | "LemmaOf"
    | "HeadOf"
    | "DependentOf"
    | "EntityMention"
    | "RelatesTo"
}

const textNodeFields = {
  text: S.String.annotateKey({ description: "The text the node holds." }),
  operation: S.optionalKey(S.String).annotateKey({ description: "The operation that produced the node." }),
  timestamp: S.Finite.annotateKey({ description: "When the node was created, in epoch milliseconds." }),
  metadata: S.optionalKey(S.Record(S.String, S.Unknown)).annotateKey({ description: "Free-form processing metadata." })
}

/**
 * Type-discriminated text-graph node with processing metadata and a creation timestamp
 *
 * **Example** (Decode a sentence node)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { TextNode } from "@beep/nlp-processing/Graph/Schema"
 *
 * const node = Effect.runSync(S.decodeEffect(TextNode)({ text: "Hello world.", type: "Sentence", timestamp: 0 }))
 * node.type
 * // => "Sentence"
 * ```
 *
 * @see {@link TextNode.Encoded} for the input alternatives including `Sentence.Encoded` and `Token.Encoded`
 * @see {@link TextNodeType} for the kinds of node in a text graph
 * @category models
 */
export const TextNode = TextNodeType.toTaggedUnion("type")({
  Sentence: textNodeFields,
  Token: textNodeFields,
  Paragraph: textNodeFields,
  Document: textNodeFields
}).pipe(
  $I.annotate("TextNode", {
    description: "Type-discriminated text-graph node with processing metadata and a creation timestamp"
  })
)

export type TextNode = typeof TextNode.Type

export declare namespace TextNode {
  /**
   * A sentence node.
   *
   * @category models
   */
  export type Sentence = Extract<TextNode, { readonly type: "Sentence" }>
  /**
   * The wire representation of the `Sentence` case of `TextNode` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Sentence {
    /**
     * Encoded representation of {@link TextNode.Sentence}.
     *
     * @category models
     */
    export interface Encoded {
      readonly type: "Sentence"
      readonly text: string
      readonly operation?: string
      readonly timestamp: number
      readonly metadata?: { readonly [x: string]: unknown }
    }
  }
  /**
   * A token node.
   *
   * @category models
   */
  export type Token = Extract<TextNode, { readonly type: "Token" }>
  /**
   * The wire representation of the `Token` case of `TextNode` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Token {
    /**
     * Encoded representation of {@link TextNode.Token}.
     *
     * @category models
     */
    export interface Encoded {
      readonly type: "Token"
      readonly text: string
      readonly operation?: string
      readonly timestamp: number
      readonly metadata?: { readonly [x: string]: unknown }
    }
  }
  /**
   * A paragraph node.
   *
   * @category models
   */
  export type Paragraph = Extract<TextNode, { readonly type: "Paragraph" }>
  /**
   * The wire representation of the `Paragraph` case of `TextNode` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Paragraph {
    /**
     * Encoded representation of {@link TextNode.Paragraph}.
     *
     * @category models
     */
    export interface Encoded {
      readonly type: "Paragraph"
      readonly text: string
      readonly operation?: string
      readonly timestamp: number
      readonly metadata?: { readonly [x: string]: unknown }
    }
  }
  /**
   * A document node.
   *
   * @category models
   */
  export type Document = Extract<TextNode, { readonly type: "Document" }>
  /**
   * The wire representation of the `Document` case of `TextNode` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Document {
    /**
     * Encoded representation of {@link TextNode.Document}.
     *
     * @category models
     */
    export interface Encoded {
      readonly type: "Document"
      readonly text: string
      readonly operation?: string
      readonly timestamp: number
      readonly metadata?: { readonly [x: string]: unknown }
    }
  }
  /**
   * Encoded representation of {@link TextNode}.
   *
   * @see {@link TextNode} for the schema that distinguishes the cases including `Sentence.Encoded` and `Token.Encoded`
   * @category models
   */
  export type Encoded = Sentence.Encoded | Token.Encoded | Paragraph.Encoded | Document.Encoded
}

const textEdgeFields = {
  label: S.optionalKey(S.String).annotateKey({ description: "A label for the edge." }),
  weight: S.optionalKey(S.Finite).annotateKey({ description: "The edge's weight." })
}

/**
 * Text-graph edge labeled with a structural or linguistic-annotation relation
 *
 * **Example** (Decode a containment edge)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { TextEdge } from "@beep/nlp-processing/Graph/Schema"
 *
 * const edge = Effect.runSync(S.decodeEffect(TextEdge)({ relation: "Contains", weight: 1 }))
 * edge.relation
 * // => "Contains"
 * ```
 *
 * @see {@link TextEdge.Encoded} for the input alternatives including `Contains.Encoded` and `Follows.Encoded`
 * @see {@link TextEdgeRelation} for the relations that can connect two nodes
 * @category models
 */
export const TextEdge = TextEdgeRelation.toTaggedUnion("relation")({
  Contains: textEdgeFields,
  Follows: textEdgeFields,
  DerivedFrom: textEdgeFields,
  ParentOf: textEdgeFields,
  TaggedAs: textEdgeFields,
  LemmaOf: textEdgeFields,
  HeadOf: textEdgeFields,
  DependentOf: textEdgeFields,
  EntityMention: textEdgeFields,
  RelatesTo: textEdgeFields
}).pipe(
  $I.annotate("TextEdge", {
    description: "Text-graph edge labeled with a structural or linguistic-annotation relation"
  })
)

export type TextEdge = typeof TextEdge.Type

export declare namespace TextEdge {
  /**
   * Structural containment.
   *
   * @category models
   */
  export type Contains = Extract<TextEdge, { readonly relation: "Contains" }>
  /**
   * The wire representation of the `Contains` case of `TextEdge` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Contains {
    /**
     * Encoded representation of {@link TextEdge.Contains}.
     *
     * @category models
     */
    export interface Encoded {
      readonly relation: "Contains"
      readonly label?: string
      readonly weight?: number
    }
  }
  /**
   * Sequence order.
   *
   * @category models
   */
  export type Follows = Extract<TextEdge, { readonly relation: "Follows" }>
  /**
   * The wire representation of the `Follows` case of `TextEdge` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Follows {
    /**
     * Encoded representation of {@link TextEdge.Follows}.
     *
     * @category models
     */
    export interface Encoded {
      readonly relation: "Follows"
      readonly label?: string
      readonly weight?: number
    }
  }
  /**
   * Derivation lineage.
   *
   * @category models
   */
  export type DerivedFrom = Extract<TextEdge, { readonly relation: "DerivedFrom" }>
  /**
   * The wire representation of the `DerivedFrom` case of `TextEdge` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DerivedFrom {
    /**
     * Encoded representation of {@link TextEdge.DerivedFrom}.
     *
     * @category models
     */
    export interface Encoded {
      readonly relation: "DerivedFrom"
      readonly label?: string
      readonly weight?: number
    }
  }
  /**
   * Parentage.
   *
   * @category models
   */
  export type ParentOf = Extract<TextEdge, { readonly relation: "ParentOf" }>
  /**
   * The wire representation of the `ParentOf` case of `TextEdge` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ParentOf {
    /**
     * Encoded representation of {@link TextEdge.ParentOf}.
     *
     * @category models
     */
    export interface Encoded {
      readonly relation: "ParentOf"
      readonly label?: string
      readonly weight?: number
    }
  }
  /**
   * A token linked to its part-of-speech tag.
   *
   * @category models
   */
  export type TaggedAs = Extract<TextEdge, { readonly relation: "TaggedAs" }>
  /**
   * The wire representation of the `TaggedAs` case of `TextEdge` is available as `Encoded`.
   *
   * @category models
   */
  export namespace TaggedAs {
    /**
     * Encoded representation of {@link TextEdge.TaggedAs}.
     *
     * @category models
     */
    export interface Encoded {
      readonly relation: "TaggedAs"
      readonly label?: string
      readonly weight?: number
    }
  }
  /**
   * A lemma linked to its token.
   *
   * @category models
   */
  export type LemmaOf = Extract<TextEdge, { readonly relation: "LemmaOf" }>
  /**
   * The wire representation of the `LemmaOf` case of `TextEdge` is available as `Encoded`.
   *
   * @category models
   */
  export namespace LemmaOf {
    /**
     * Encoded representation of {@link TextEdge.LemmaOf}.
     *
     * @category models
     */
    export interface Encoded {
      readonly relation: "LemmaOf"
      readonly label?: string
      readonly weight?: number
    }
  }
  /**
   * A dependency head.
   *
   * @category models
   */
  export type HeadOf = Extract<TextEdge, { readonly relation: "HeadOf" }>
  /**
   * The wire representation of the `HeadOf` case of `TextEdge` is available as `Encoded`.
   *
   * @category models
   */
  export namespace HeadOf {
    /**
     * Encoded representation of {@link TextEdge.HeadOf}.
     *
     * @category models
     */
    export interface Encoded {
      readonly relation: "HeadOf"
      readonly label?: string
      readonly weight?: number
    }
  }
  /**
   * A dependency dependent.
   *
   * @category models
   */
  export type DependentOf = Extract<TextEdge, { readonly relation: "DependentOf" }>
  /**
   * The wire representation of the `DependentOf` case of `TextEdge` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DependentOf {
    /**
     * Encoded representation of {@link TextEdge.DependentOf}.
     *
     * @category models
     */
    export interface Encoded {
      readonly relation: "DependentOf"
      readonly label?: string
      readonly weight?: number
    }
  }
  /**
   * An entity mention linked to its source text.
   *
   * @category models
   */
  export type EntityMention = Extract<TextEdge, { readonly relation: "EntityMention" }>
  /**
   * The wire representation of the `EntityMention` case of `TextEdge` is available as `Encoded`.
   *
   * @category models
   */
  export namespace EntityMention {
    /**
     * Encoded representation of {@link TextEdge.EntityMention}.
     *
     * @category models
     */
    export interface Encoded {
      readonly relation: "EntityMention"
      readonly label?: string
      readonly weight?: number
    }
  }
  /**
   * Two related extracted entities.
   *
   * @category models
   */
  export type RelatesTo = Extract<TextEdge, { readonly relation: "RelatesTo" }>
  /**
   * The wire representation of the `RelatesTo` case of `TextEdge` is available as `Encoded`.
   *
   * @category models
   */
  export namespace RelatesTo {
    /**
     * Encoded representation of {@link TextEdge.RelatesTo}.
     *
     * @category models
     */
    export interface Encoded {
      readonly relation: "RelatesTo"
      readonly label?: string
      readonly weight?: number
    }
  }
  /**
   * Encoded representation of {@link TextEdge}.
   *
   * @see {@link TextEdge} for the schema that distinguishes the cases including `Contains.Encoded` and `Follows.Encoded`
   * @category models
   */
  export type Encoded =
    | Contains.Encoded
    | Follows.Encoded
    | DerivedFrom.Encoded
    | ParentOf.Encoded
    | TaggedAs.Encoded
    | LemmaOf.Encoded
    | HeadOf.Encoded
    | DependentOf.Encoded
    | EntityMention.Encoded
    | RelatesTo.Encoded
}

/**
 * Summary analysis of a text: detected sentences, tokens, word count, and optional stats
 *
 * **Example** (Build an analysis summary)
 *
 * ```ts
 * import { NLPAnalysis } from "@beep/nlp-processing/Graph/Schema"
 *
 * const analysis = NLPAnalysis.make({
 *   sentences: ["Hello world."],
 *   text: "Hello world.",
 *   tokens: ["Hello", "world"],
 *   wordCount: 2
 * })
 * analysis.wordCount
 * // => 2
 * ```
 *
 * @see {@link NLPAnalysis.Encoded} for fields such as `text` and `sentences`
 * @category models
 */
export class NLPAnalysis extends S.Opaque<NLPAnalysis, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.annotateKey({ description: "The analyzed text." }),
    sentences: S.Array(S.String).annotateKey({ description: "The detected sentences." }),
    tokens: S.Array(S.String).annotateKey({ description: "The detected tokens." }),
    wordCount: S.Finite.annotateKey({ description: "How many words the text holds." }),
    stats: S.optionalKey(S.Record(S.String, S.Finite)).annotateKey({ description: "Named numeric statistics." })
  }).pipe(
    $I.annotate("NLPAnalysis", {
      description: "Summary analysis of a text: detected sentences, tokens, word count, and optional stats"
    })
  )
) {}

export declare namespace NLPAnalysis {
  /**
   * Encoded representation of {@link NLPAnalysis}.
   *
   * @see {@link NLPAnalysis} for the schema that checks fields such as `text` and `sentences`
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly sentences: ReadonlyArray<string>
    readonly tokens: ReadonlyArray<string>
    readonly wordCount: number
    readonly stats?: { readonly [x: string]: number }
  }
}

const annotationNodeFields = {
  timestamp: S.Finite.annotateKey({ description: "When the node was created, in epoch milliseconds." }),
  metadata: S.optionalKey(S.Record(S.String, S.Unknown)).annotateKey({ description: "Free-form metadata." })
}

/**
 * Part-of-speech annotation node (Penn Treebank tag) for a token at a sentence position
 *
 * **Example** (Build a part-of-speech node)
 *
 * ```ts
 * import { POSNode } from "@beep/nlp-processing/Graph/Schema"
 *
 * const node = POSNode.make({ position: 1, tag: "NOUN", text: "brief", timestamp: 0 })
 * node.tag
 * // => "NOUN"
 * ```
 *
 * @see {@link POSNode.Encoded} for fields such as `text` and `tag`
 * @category models
 */
export class POSNode extends S.Opaque<POSNode, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.annotateKey({ description: "The token's text." }),
    tag: S.String.annotateKey({ description: "The part-of-speech tag." }),
    description: S.optionalKey(S.String).annotateKey({ description: "What the tag means." }),
    position: S.Finite.annotateKey({ description: "The token's position in its sentence." }),
    ...annotationNodeFields
  }).pipe(
    $I.annotate("POSNode", {
      description: "Part-of-speech annotation node (Penn Treebank tag) for a token at a sentence position"
    })
  )
) {}

export declare namespace POSNode {
  /**
   * Encoded representation of {@link POSNode}.
   *
   * @see {@link POSNode} for the schema that checks fields such as `text` and `tag`
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly tag: string
    readonly description?: string
    readonly position: number
    readonly timestamp: number
    readonly metadata?: { readonly [x: string]: unknown }
  }
}

/**
 * Named-entity node with type label, character span, optional confidence, and normalized form
 *
 * **Example** (Build a named-entity node)
 *
 * ```ts
 * import { EntityNode } from "@beep/nlp-processing/Graph/Schema"
 * import { Position } from "@beep/text/OffsetUnit"
 *
 * const node = EntityNode.make({
 *   entityType: "ORG",
 *   span: Position.makeOption({ unit: "Utf16CodeUnit", end: 9, start: 0 }),
 *   text: "Acme Inc.",
 *   timestamp: 0
 * })
 * node.entityType
 * // => "ORG"
 * ```
 *
 * @see {@link EntityNode.Encoded} for fields such as `text` and `entityType`
 * @category models
 */
export class EntityNode extends S.Opaque<EntityNode, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.annotateKey({ description: "The entity's text." }),
    entityType: S.String.annotateKey({ description: "The entity's type label." }),
    confidence: S.optionalKey(S.Finite).annotateKey({ description: "How confident the extractor was." }),
    span: Position.pipe(S.annotateKey({ description: "Where the entity sits in its text." }), S.OptionFromOptionalKey),
    normalizedForm: S.optionalKey(S.String).annotateKey({ description: "The entity's normalized form." }),
    ...annotationNodeFields
  }).pipe(
    $I.annotate("EntityNode", {
      description: "Named-entity node with type label, character span, optional confidence, and normalized form"
    })
  )
) {}

export declare namespace EntityNode {
  /**
   * Encoded representation of {@link EntityNode}.
   *
   * @see {@link EntityNode} for the schema that checks fields such as `text` and `entityType`
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly entityType: string
    readonly confidence?: number
    readonly span?: Position.Encoded
    readonly normalizedForm?: string
    readonly timestamp: number
    readonly metadata?: { readonly [x: string]: unknown }
  }
}

/**
 * Lemma node: the dictionary form of a token, unchanged by lemmatizing it again
 *
 * **Gotchas**
 *
 * The token as written is `tokenText`, so the field is not read as a credential.
 *
 * **Example** (Build a lemma node)
 *
 * ```ts
 * import { LemmaNode } from "@beep/nlp-processing/Graph/Schema"
 *
 * const node = LemmaNode.make({ lemma: "run", position: 3, timestamp: 0, tokenText: "running" })
 * node.lemma
 * // => "run"
 * ```
 *
 * @see {@link LemmaNode.Encoded} for fields such as `tokenText` and `lemma`
 * @category models
 */
export class LemmaNode extends S.Opaque<LemmaNode, { readonly brand: unique symbol }>()(
  S.Struct({
    tokenText: S.String.annotateKey({ description: "The token as written." }),
    lemma: S.String.annotateKey({ description: "The token's dictionary form." }),
    pos: S.optionalKey(S.String).annotateKey({ description: "The token's part-of-speech tag." }),
    position: S.Finite.annotateKey({ description: "The token's position in its sentence." }),
    ...annotationNodeFields
  }).pipe(
    $I.annotate("LemmaNode", {
      description: "Lemma node: the dictionary form of a token, unchanged by lemmatizing it again"
    })
  )
) {}

export declare namespace LemmaNode {
  /**
   * Encoded representation of {@link LemmaNode}.
   *
   * @see {@link LemmaNode} for the schema that checks fields such as `tokenText` and `lemma`
   * @category models
   */
  export interface Encoded {
    readonly tokenText: string
    readonly lemma: string
    readonly pos?: string
    readonly position: number
    readonly timestamp: number
    readonly metadata?: { readonly [x: string]: unknown }
  }
}

/**
 * Token reference (text and sentence position) used by dependency-arc endpoints
 *
 * **Example** (Build a dependency token reference)
 *
 * ```ts
 * import { DependencyToken } from "@beep/nlp-processing/Graph/Schema"
 *
 * const token = DependencyToken.make({ text: "arrived", position: 2 })
 * token.position
 * // => 2
 * ```
 *
 * @see {@link DependencyToken.Encoded} for the `text` and `position` fields
 * @see {@link DependencyNode} for how a dependency refers to this token
 * @category models
 */
export class DependencyToken extends S.Opaque<DependencyToken, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.annotateKey({ description: "The token's text." }),
    position: S.Finite.annotateKey({ description: "The token's position in its sentence." })
  }).pipe(
    $I.annotate("DependencyToken", {
      description: "Token reference (text and sentence position) used by dependency-arc endpoints"
    })
  )
) {}

export declare namespace DependencyToken {
  /**
   * Encoded representation of {@link DependencyToken}.
   *
   * @see {@link DependencyToken} for the schema that checks the `text` and `position` fields
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly position: number
  }
}

/**
 * Syntactic dependency arc (Universal Dependencies relation) between a head and dependent token
 *
 * **Example** (Build a dependency arc)
 *
 * ```ts
 * import { DependencyNode, DependencyToken } from "@beep/nlp-processing/Graph/Schema"
 *
 * const node = DependencyNode.make({
 *   dependent: DependencyToken.make({ position: 1, text: "brief" }),
 *   distance: 1,
 *   head: DependencyToken.make({ position: 2, text: "arrived" }),
 *   relation: "nsubj",
 *   timestamp: 0
 * })
 * node.relation
 * // => "nsubj"
 * ```
 *
 * @see {@link DependencyNode.Encoded} for fields such as `relation` and `head`
 * @see {@link DependencyToken} for the text and position of a token
 * @category models
 */
export class DependencyNode extends S.Opaque<DependencyNode, { readonly brand: unique symbol }>()(
  S.Struct({
    relation: S.String.annotateKey({ description: "The Universal Dependencies relation." }),
    head: DependencyToken.annotateKey({ description: "The head token." }),
    dependent: DependencyToken.annotateKey({ description: "The dependent token." }),
    distance: S.Finite.annotateKey({ description: "How many positions apart the two tokens are." }),
    ...annotationNodeFields
  }).pipe(
    $I.annotate("DependencyNode", {
      description: "Syntactic dependency arc (Universal Dependencies relation) between a head and dependent token"
    })
  )
) {}

export declare namespace DependencyNode {
  /**
   * Encoded representation of {@link DependencyNode}.
   *
   * @see {@link DependencyNode} for the schema that checks fields such as `relation` and `head`
   * @category models
   */
  export interface Encoded {
    readonly relation: string
    readonly head: DependencyToken.Encoded
    readonly dependent: DependencyToken.Encoded
    readonly distance: number
    readonly timestamp: number
    readonly metadata?: { readonly [x: string]: unknown }
  }
}

/**
 * Entity participant (text, type, and character span) referenced by a semantic relation
 *
 * **Example** (Build a relation participant)
 *
 * ```ts
 * import { RelationParticipant } from "@beep/nlp-processing/Graph/Schema"
 * import { Position } from "@beep/text/OffsetUnit"
 *
 * const participant = RelationParticipant.make({
 *   text: "Acme",
 *   entityType: "ORG",
 *   span: Position.makeOption({ unit: "Utf16CodeUnit", start: 0, end: 4 })
 * })
 * participant.entityType
 * // => "ORG"
 * ```
 *
 * @see {@link RelationParticipant.Encoded} for fields such as `text` and `entityType`
 * @see {@link RelationNode} for how a participant fits into a relation
 * @category models
 */
export class RelationParticipant extends S.Opaque<RelationParticipant, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.annotateKey({ description: "The participant's text." }),
    entityType: S.String.annotateKey({ description: "The participant's entity type." }),
    span: Position.pipe(
      S.annotateKey({ description: "Where the participant sits in its text." }),
      S.OptionFromOptionalKey
    )
  }).pipe(
    $I.annotate("RelationParticipant", {
      description: "Entity participant (text, type, and character span) referenced by a semantic relation"
    })
  )
) {}

export declare namespace RelationParticipant {
  /**
   * Encoded representation of {@link RelationParticipant}.
   *
   * @see {@link RelationParticipant} for the schema that checks fields such as `text` and `entityType`
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly entityType: string
    readonly span?: Position.Encoded
  }
}

/**
 * Semantic relation node connecting a subject entity to an object entity via a typed predicate
 *
 * **Example** (Build a semantic relation)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { RelationNode, RelationParticipant } from "@beep/nlp-processing/Graph/Schema"
 *
 * const node = RelationNode.make({
 *   object: RelationParticipant.make({ entityType: "ORG", span: O.none(), text: "Globex" }),
 *   relationType: "acquired",
 *   subject: RelationParticipant.make({ entityType: "ORG", span: O.none(), text: "Acme" }),
 *   timestamp: 0
 * })
 * node.relationType
 * // => "acquired"
 * ```
 *
 * @see {@link RelationNode.Encoded} for fields such as `relationType` and `subject`
 * @see {@link RelationParticipant} for the subject and object of the relation
 * @category models
 */
export class RelationNode extends S.Opaque<RelationNode, { readonly brand: unique symbol }>()(
  S.Struct({
    relationType: S.String.annotateKey({ description: "The relation's predicate." }),
    subject: RelationParticipant.annotateKey({ description: "The subject entity." }),
    object: RelationParticipant.annotateKey({ description: "The object entity." }),
    trigger: S.optionalKey(S.String).annotateKey({ description: "The words that signal the relation." }),
    confidence: S.optionalKey(S.Finite).annotateKey({ description: "How confident the extractor was." }),
    ...annotationNodeFields
  }).pipe(
    $I.annotate("RelationNode", {
      description: "Semantic relation node connecting a subject entity to an object entity via a typed predicate"
    })
  )
) {}

export declare namespace RelationNode {
  /**
   * Encoded representation of {@link RelationNode}.
   *
   * @see {@link RelationNode} for the schema that checks fields such as `relationType` and `subject`
   * @category models
   */
  export interface Encoded {
    readonly relationType: string
    readonly subject: RelationParticipant.Encoded
    readonly object: RelationParticipant.Encoded
    readonly trigger?: string
    readonly confidence?: number
    readonly timestamp: number
    readonly metadata?: { readonly [x: string]: unknown }
  }
}
