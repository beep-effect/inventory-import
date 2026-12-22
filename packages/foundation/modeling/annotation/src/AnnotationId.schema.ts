/**
 * Annotation and run-entity identity: the two content hashes of an annotation
 * document and the preimages they are minted from.
 *
 * **Details**
 *
 * An {@link AnnotationId} is minted under `annotation/v1` over the
 * annotation's target set, its kind IRI and its body encoded by the kind's
 * JSON codec. The target set encodes as its ascending member array, so the id
 * ignores target order and duplication. A {@link RunEntityId} is minted under
 * `generation/v1` over one (content, activity) pair: the run-specific entity
 * one activity generated, a `prov:specializationOf` the content.
 *
 * @packageDocumentation
 */

import * as HashSet from "effect/HashSet"
import * as S from "effect/Schema"

import { definePreimage } from "@beep/jsonc/Mint"
import { iri } from "@beep/rdf/Registry"
import { TermIri } from "@beep/rdf/Term"
import { CanonicalHashSet } from "@beep/schema/CanonicalHashSet"
import { ActivityId, ContentHash, DomainTag } from "@beep/schema/ContentHash"
import { OccurrenceId } from "@beep/text/Occurrence"

import { $I } from "./internal/identity.ts"

/**
 * Content hash of one annotation: its target set, kind IRI and encoded body.
 *
 * **Details**
 *
 * Two activities that read the same annotation content mint the same identifier.
 *
 * **Example** (Check an annotation id)
 *
 * ```ts
 * import { AnnotationId } from "@beep/annotation/AnnotationId"
 * import * as S from "effect/Schema"
 *
 * S.is(AnnotationId)("sha256:8a816f6d07f571cb31aba23d9650d0cb67c72ce6832c12b6c89f388b6fd9ddb9") // => true
 * S.is(AnnotationId)("8a816f6d") // => false
 * ```
 *
 * **Example** (Annotate an annotation id)
 *
 * ```ts
 * import { AnnotationId } from "@beep/annotation/AnnotationId"
 * import * as S from "effect/Schema"
 *
 * const id: AnnotationId = AnnotationId.make(
 *   "sha256:8a816f6d07f571cb31aba23d9650d0cb67c72ce6832c12b6c89f388b6fd9ddb9"
 * )
 * S.is(AnnotationId)(id) // => true
 * ```
 *
 * @see {@link AnnotationId.Encoded} for the digest string with its `sha256:` prefix
 * @category models
 */
export const AnnotationId = ContentHash.pipe(
  S.brand("AnnotationId"),
  $I.annotate("AnnotationId", {
    description: "Content hash of one annotation: its target set, kind IRI and encoded body."
  })
)

export type AnnotationId = typeof AnnotationId.Type

export declare namespace AnnotationId {
  /**
   * Serialized SHA-256 identifier. @category models
   *
   * @see {@link AnnotationId} for the schema that checks the digest string with its `sha256:` prefix
   */
  export type Encoded = `sha256:${string}`
}

/**
 * Content hash of one (annotation content, activity) pair: the generated run entity.
 *
 * **Details**
 *
 * The brand distinguishes a run-specific entity from its annotation content.
 *
 * **Example** (Check a run-entity id)
 *
 * ```ts
 * import { RunEntityId } from "@beep/annotation/AnnotationId"
 * import * as S from "effect/Schema"
 *
 * S.is(RunEntityId)("sha256:e1303854ed5d9fddcba55d0d0ae4e4dd5d9ca20c4e4738e0ba643f5696575acd") // => true
 * ```
 *
 * **Example** (Annotate a run-entity id)
 *
 * ```ts
 * import { RunEntityId } from "@beep/annotation/AnnotationId"
 * import * as S from "effect/Schema"
 *
 * const run: RunEntityId = RunEntityId.make(
 *   "sha256:e1303854ed5d9fddcba55d0d0ae4e4dd5d9ca20c4e4738e0ba643f5696575acd"
 * )
 * S.is(RunEntityId)(run) // => true
 * ```
 *
 * @see {@link RunEntityId.Encoded} for the digest string with its `sha256:` prefix
 * @see {@link AnnotationId} for the identifier for annotation content
 * @category models
 */
export const RunEntityId = ContentHash.pipe(
  S.brand("RunEntityId"),
  $I.annotate("RunEntityId", {
    description: "Content hash of one (annotation content, activity) pair: the generated run entity."
  })
)

export type RunEntityId = typeof RunEntityId.Type

export declare namespace RunEntityId {
  /**
   * Serialized SHA-256 identifier. @category models
   *
   * @see {@link RunEntityId} for the schema that checks the digest string with its `sha256:` prefix
   */
  export type Encoded = `sha256:${string}`
}

/**
 * The non-empty occurrence set an annotation targets, encoded ascending.
 *
 * **Details**
 *
 * Decoding takes an array in any order with repeats; encoding sorts and
 * deduplicates it, so the `annotation/v1` preimage sees one array per set.
 *
 * **Example** (Decode targets in any order)
 *
 * ```ts
 * import { AnnotationTargets } from "@beep/annotation/AnnotationId"
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 *
 * const b = "sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
 * const a = "sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
 * const targets = S.decodeResult(AnnotationTargets)([b, a, b])
 * targets.pipe(Result.flatMap(S.encodeResult(AnnotationTargets)), Result.getOrThrow) // => [a, b]
 * ```
 *
 * @see {@link AnnotationTargets.Encoded} for the list of occurrence identifiers
 * @category models
 */
export const AnnotationTargets = CanonicalHashSet(OccurrenceId)
  .check(
    S.makeFilter((targets: HashSet.HashSet<OccurrenceId>) => !HashSet.isEmpty(targets), {
      description: "A standoff annotation targets at least one occurrence."
    })
  )
  .pipe(
    $I.annotate("AnnotationTargets", {
      description: "The non-empty occurrence set an annotation targets, encoded ascending."
    })
  )

export type AnnotationTargets = typeof AnnotationTargets.Type

export declare namespace AnnotationTargets {
  /**
   * Occurrence identifiers in canonical order. @category models
   *
   * @see {@link AnnotationTargets} for the schema that checks the list of occurrence identifiers
   */
  export type Encoded = ReadonlyArray<OccurrenceId.Encoded>
}

/**
 * The `annotation/v1` preimage: the target set, the kind IRI and the body as
 * the kind's JSON codec encodes it, with its committed golden vector.
 *
 * **Details**
 *
 * One preimage serves every kind, because the kind IRI separates the body
 * schemas. The golden's target is the `occurrence/v1` golden of `@beep/text`,
 * so the vectors chain. `AnnotationPreimage.mintResult(digest)` is the
 * synchronous twin the property generators use.
 *
 * **Example** (Read the domain tag)
 *
 * ```ts
 * import { AnnotationPreimage } from "@beep/annotation/AnnotationId"
 *
 * AnnotationPreimage.domainTag // => "annotation/v1"
 * AnnotationPreimage.golden.preimage.length // => 3
 * ```
 *
 * @category models
 */
export const AnnotationPreimage = definePreimage({
  domainTag: DomainTag.make("annotation/v1"),
  schema: S.Tuple([AnnotationTargets, TermIri, S.Unknown]),
  golden: {
    preimage: [
      ["sha256:68270708e021dadff3752f9e0d36a435565fdb6015bf7c1cc16e4e9024c54a48"],
      iri("annotation:Mention"),
      { class: iri("office-action:distinction") }
    ],
    hash: ContentHash.make("sha256:8a816f6d07f571cb31aba23d9650d0cb67c72ce6832c12b6c89f388b6fd9ddb9")
  }
})

/**
 * The `generation/v1` preimage over one (annotation content, activity) pair,
 * with its committed golden vector.
 *
 * **Details**
 *
 * The golden pairs the `annotation/v1` golden with the `activity/v1` golden of
 * `@beep/jsonc`. `GenerationPreimage.mintResult(digest)` is the synchronous
 * twin the property generators use.
 *
 * **Example** (Read the domain tag)
 *
 * ```ts
 * import { GenerationPreimage } from "@beep/annotation/AnnotationId"
 *
 * GenerationPreimage.domainTag // => "generation/v1"
 * GenerationPreimage.golden.preimage.length // => 2
 * ```
 *
 * @category models
 */
export const GenerationPreimage = definePreimage({
  domainTag: DomainTag.make("generation/v1"),
  schema: S.Tuple([AnnotationId, ActivityId]),
  golden: {
    preimage: [
      "sha256:8a816f6d07f571cb31aba23d9650d0cb67c72ce6832c12b6c89f388b6fd9ddb9",
      "sha256:2a2b259a63e6402ee336c2e1d4f1023b98bee9880bfa586fface844bca277388"
    ],
    hash: ContentHash.make("sha256:e1303854ed5d9fddcba55d0d0ae4e4dd5d9ca20c4e4738e0ba643f5696575acd")
  }
})
