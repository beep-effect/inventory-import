/**
 * Extraction target and few-shot example schemas.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { TermIri } from "@beep/rdf/Term"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../internal/identity.ts"

/**
 * Provider-neutral target kinds accepted by LangExtract prompts.
 *
 * **Example** (Check entity kind)
 *
 * ```ts
 * import { ExtractionTargetKind } from "@beep/langextract/Target/TargetModel"
 *
 * ExtractionTargetKind.is.Entity("Entity") // => true
 * ```
 *
 * @see {@link ExtractionTargetKind.Encoded} for the input alternatives including `"Entity"` and `"Relation"`
 * @category models
 */
export const ExtractionTargetKind = LiteralKit(["Entity", "Relation", "Attribute", "Event", "Custom"]).pipe(
  $I.annotate("ExtractionTargetKind", {
    description: "Provider-neutral target kinds accepted by LangExtract prompts."
  })
)

export type ExtractionTargetKind = typeof ExtractionTargetKind.Type

export declare namespace ExtractionTargetKind {
  /**
   * Encoded representation of {@link ExtractionTargetKind}.
   *
   * @see {@link ExtractionTargetKind} for the schema that distinguishes the cases including `"Entity"` and `"Relation"`
   * @category models
   */
  export type Encoded = "Entity" | "Relation" | "Attribute" | "Event" | "Custom"
}

/**
 * What an extraction target's label annotates: a Mention class or a typed relation.
 *
 * **Details**
 *
 * - `Mention` reads the label as a registry class. Its `coreference` names the
 *   attribute whose shared value clusters Mentions of that class.
 * - `Relation` reads the label as a relation. `subject`, `predicate` and
 *   `object` name the attributes that carry the two endpoint surfaces and the
 *   predicate surface; `predicates` maps a predicate surface to its registry
 *   term; `endpoint` is the class of the endpoint Mentions.
 *
 * The prompt does not render it, so prompts and provider-cache keys do not
 * depend on it.
 *
 * **Example** (Read a label as a class)
 *
 * ```ts
 * import { TargetAnnotation } from "@beep/langextract/Target/TargetModel"
 * import { TermIri } from "@beep/rdf/Term"
 *
 * const annotates = TargetAnnotation.cases.Mention.make({
 *   class: TermIri.make("https://beep-effect.com/ns/office-action/claim")
 * })
 * TargetAnnotation.guards.Mention(annotates) // => true
 * ```
 *
 * @see {@link TargetAnnotation.Encoded} for the cases tagged `Mention` and `Relation`
 * @category models
 */
export const TargetAnnotation = S.TaggedUnion({
  Mention: {
    class: TermIri.annotateKey({ description: "The registry class the target's label is read as." }),
    coreference: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The attribute whose shared value clusters Mentions of the class." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  },
  Relation: {
    subject: S.NonEmptyString.annotateKey({ description: "The attribute carrying the subject surface." }),
    predicate: S.NonEmptyString.annotateKey({ description: "The attribute carrying the predicate surface." }),
    object: S.NonEmptyString.annotateKey({ description: "The attribute carrying the object surface." }),
    predicates: S.Record(S.NonEmptyString, TermIri).annotateKey({
      description: "The registry predicate each accepted predicate surface reads as."
    }),
    endpoint: TermIri.annotateKey({ description: "The registry class of the endpoint Mentions." })
  }
}).pipe(
  $I.annotate("TargetAnnotation", {
    description: "What an extraction target's label annotates: a Mention class or a typed relation."
  }),
  withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
)

export type TargetAnnotation = typeof TargetAnnotation.Type

export declare namespace TargetAnnotation {
  /**
   * Encoded representation of {@link TargetAnnotation}.
   *
   * @see {@link TargetAnnotation} for the schema that checks the cases tagged `Mention` and `Relation`
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "Mention"
        readonly class: TermIri.Encoded
        readonly coreference?: string
      }
    | {
        readonly _tag: "Relation"
        readonly subject: string
        readonly predicate: string
        readonly object: string
        readonly predicates: { readonly [surface: string]: TermIri.Encoded }
        readonly endpoint: TermIri.Encoded
      }
}

/**
 * Provider-neutral extraction target used to construct a LangExtract prompt.
 *
 * **Details**
 *
 * `attributes` starts empty and decodes as empty when the input leaves it out.
 *
 * **Example** (Make entity extraction target)
 *
 * ```ts
 * import { ExtractionTarget, TargetAnnotation } from "@beep/langextract/Target/TargetModel"
 * import { TermIri } from "@beep/rdf/Term"
 *
 * const target = ExtractionTarget.make({
 *   annotates: TargetAnnotation.cases.Mention.make({
 *     class: TermIri.make("https://beep-effect.com/ns/semantica/person")
 *   }),
 *   kind: "Entity",
 *   name: "person"
 * })
 * target.attributes // => []
 * ```
 *
 * @see {@link ExtractionTarget.Encoded} for fields such as `annotates` and `attributes`
 * @category models
 */
export class ExtractionTarget extends S.Opaque<ExtractionTarget, { readonly brand: unique symbol }>()(
  S.Struct({
    annotates: TargetAnnotation,
    attributes: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The attribute names the prompt asks the model to fill." }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    description: S.String.pipe(
      S.annotateKey({ description: "What the target means, rendered in the prompt when present." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    kind: ExtractionTargetKind,
    name: S.NonEmptyString
  }).pipe(
    $I.annotate("ExtractionTarget", {
      description: "Provider-neutral extraction target used to construct a LangExtract prompt."
    })
  )
) {}

export declare namespace ExtractionTarget {
  /**
   * Encoded representation of {@link ExtractionTarget}.
   *
   * @see {@link ExtractionTarget} for the schema that checks fields such as `annotates` and `attributes`
   * @category models
   */
  export interface Encoded {
    readonly annotates: TargetAnnotation.Encoded
    readonly attributes?: ReadonlyArray<string>
    readonly description?: string
    readonly kind: ExtractionTargetKind.Encoded
    readonly name: string
  }
}

/**
 * Expected extraction item in a LangExtract prompt example.
 *
 * **Example** (Make labeled extraction item)
 *
 * ```ts
 * import { ExtractionExampleItem } from "@beep/langextract/Target/TargetModel"
 *
 * const item = ExtractionExampleItem.make({ label: "person", text: "Ada Lovelace" })
 * item.label // => "person"
 * ```
 *
 * @see {@link ExtractionExampleItem.Encoded} for fields such as `attributes` and `label`
 * @category models
 */
export class ExtractionExampleItem extends S.Opaque<ExtractionExampleItem, { readonly brand: unique symbol }>()(
  S.Struct({
    attributes: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "The attribute values the example expects, when it names any." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    label: S.NonEmptyString,
    text: S.NonEmptyString
  }).pipe(
    $I.annotate("ExtractionExampleItem", {
      description: "Expected extraction item in a LangExtract prompt example."
    })
  )
) {}

export declare namespace ExtractionExampleItem {
  /**
   * Encoded representation of {@link ExtractionExampleItem}.
   *
   * @see {@link ExtractionExampleItem} for the schema that checks fields such as `attributes` and `label`
   * @category models
   */
  export interface Encoded {
    readonly attributes?: { readonly [name: string]: string }
    readonly label: string
    readonly text: string
  }
}

/**
 * Few-shot extraction example used by the provider-neutral prompt builder.
 *
 * **Example** (Make few-shot example)
 *
 * ```ts
 * import { ExtractionExample, ExtractionExampleItem } from "@beep/langextract/Target/TargetModel"
 *
 * const example = ExtractionExample.make({
 *   extractions: [ExtractionExampleItem.make({ label: "person", text: "Ada Lovelace" })],
 *   text: "Ada Lovelace wrote notes."
 * })
 * example.extractions.length // => 1
 * ```
 *
 * @see {@link ExtractionExample.Encoded} for the `extractions` and `text` fields
 * @category models
 */
export class ExtractionExample extends S.Opaque<ExtractionExample, { readonly brand: unique symbol }>()(
  S.Struct({
    extractions: S.Array(ExtractionExampleItem),
    text: S.String
  }).pipe(
    $I.annotate("ExtractionExample", {
      description: "Few-shot extraction example used by the provider-neutral prompt builder."
    })
  )
) {}

export declare namespace ExtractionExample {
  /**
   * Encoded representation of {@link ExtractionExample}.
   *
   * @see {@link ExtractionExample} for the schema that checks the `extractions` and `text` fields
   * @category models
   */
  export interface Encoded {
    readonly extractions: ReadonlyArray<ExtractionExampleItem.Encoded>
    readonly text: string
  }
}
