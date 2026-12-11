/**
 * Annotation kinds: the registry a caller-owned document is closed over.
 *
 * **Details**
 *
 * A kind names its registry term, its body schema, the kinds its body may
 * reference, the annotation ids a body references and, for structure and
 * segmentation kinds, a containment level. Its content case is the tagged
 * struct `{ _tag: name, targets, body }`. {@link mintAnnotationId} hashes an
 * annotation under `annotation/v1` with its kind's IRI and its body encoded by
 * the kind's JSON codec.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as HashSet from "effect/HashSet"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Digest from "effect/crypto/Digest"

import type { PreimageMintError } from "@beep/jsonc/Mint"
import type { TermIri } from "@beep/rdf/Term"
import type { OccurrenceId } from "@beep/text/Occurrence"

import { AnnotationId, AnnotationPreimage, AnnotationTargets } from "./AnnotationId.schema.ts"
import { $I } from "./internal/identity.ts"

class MissingAnnotationKind extends S.TaggedError<MissingAnnotationKind, { readonly brand: unique symbol }>(
  $I.id("MissingAnnotationKind")
)("MissingAnnotationKind", {}, { description: "The annotation kind is missing from the document registry." }) {}

/**
 * A body schema: service-free, so its JSON encoding is a pure function of the
 * value.
 *
 * **Example** (Accept a struct body)
 *
 * ```ts
 * import type { KindBody } from "@beep/annotation/Kind"
 * import * as S from "effect/Schema"
 *
 * const body: KindBody = S.Struct({ ordinal: S.Natural })
 * S.isSchema(body) // => true
 * ```
 *
 * @category models
 */
export type KindBody = S.Top & { readonly DecodingServices: never; readonly EncodingServices: never }

/**
 * One annotation kind as {@link defineKind} declares it.
 *
 * **Details**
 *
 * `references` names the kinds a body may point at and `referencedIds` reads
 * the annotation ids a body points at; the document checks that each id is an
 * annotation of a referenced kind. `level` is `Some` only for structure and
 * segmentation kinds, the ones that take part in containment.
 *
 * @category models
 */
export interface AnnotationKind<Name extends string, Body extends KindBody, Refs extends string> {
  /** The body schema. */
  readonly body: Body
  /** The content case: `{ _tag: name, targets, body }`. */
  readonly case: S.TaggedStruct<Name, { readonly targets: typeof AnnotationTargets; readonly body: Body }>
  /** The registry term of the kind, hashed into every annotation id of the kind. */
  readonly iri: TermIri
  /** The containment level, for structure and segmentation kinds only. */
  readonly level: O.Option<number>
  /** The kind name, the case's `_tag`. */
  readonly name: Name
  /** The annotation ids a body references. */
  readonly referencedIds: (body: Body["Type"]) => Iterable<AnnotationId>
  /** The kinds a body may reference. */
  readonly references: ReadonlyArray<Refs>
}

/**
 * Any annotation kind: the element type of a {@link KindRegistry}.
 *
 * @category models
 */
export interface AnyAnnotationKind {
  /** The body schema. */
  readonly body: KindBody
  /** The content case. */
  readonly case: S.Top
  /** The registry term of the kind. */
  readonly iri: TermIri
  /** The containment level, for structure and segmentation kinds only. */
  readonly level: O.Option<number>
  /** The kind name. */
  readonly name: string
  /** The annotation ids a body references. */
  referencedIds(body: unknown): Iterable<AnnotationId>
  /** The kinds a body may reference. */
  readonly references: ReadonlyArray<string>
}

/**
 * A caller-supplied kind registry keyed by kind name.
 *
 * @category models
 */
export type KindRegistry = { readonly [name: string]: AnyAnnotationKind }

/**
 * Registry well-formedness: each entry's name is its key, and every reference
 * names a registered kind.
 *
 * @category models
 */
export type ClosedKindRegistry<Kinds extends KindRegistry> = {
  readonly [K in keyof Kinds]: { readonly name: K; readonly references: ReadonlyArray<keyof Kinds> }
}

/**
 * The kind names of a registry.
 *
 * @category models
 */
export type KindName<Kinds extends KindRegistry> = keyof Kinds & string

/**
 * The content of an annotation of kind `K` of a registry, every kind by
 * default.
 *
 * @category models
 */
export type Annotation<
  Kinds extends KindRegistry,
  K extends KindName<Kinds> = KindName<Kinds>
> = Kinds[K]["case"]["Type"]

/**
 * Declare one annotation kind. The content case's `_tag` is the kind name, and
 * the annotation id hashes the kind IRI.
 *
 * **Example** (Declare a chunk kind)
 *
 * ```ts
 * import { defineKind } from "@beep/annotation/Kind"
 * import { TermIri } from "@beep/rdf/Term"
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 *
 * const Chunk = defineKind({
 *   name: "Chunk",
 *   iri: TermIri.make("https://example.org/kinds/Chunk"),
 *   body: S.Struct({ ordinal: S.Natural }),
 *   references: [],
 *   referencedIds: () => A.empty(),
 * })
 * Chunk.name // => "Chunk"
 * O.isNone(Chunk.level) // => true
 * ```
 *
 * @category constructors
 */
export const defineKind = <const Name extends string, Body extends KindBody, const Refs extends string = never>(spec: {
  readonly name: Name
  readonly iri: TermIri
  readonly body: Body
  readonly references: ReadonlyArray<Refs>
  readonly referencedIds: (body: Body["Type"]) => Iterable<AnnotationId>
  readonly level?: number
}): AnnotationKind<Name, Body, Refs> => ({
  name: spec.name,
  iri: spec.iri,
  body: spec.body,
  references: spec.references,
  referencedIds: spec.referencedIds,
  level: O.fromUndefinedOr(spec.level),
  case: S.TaggedStruct(spec.name, { targets: AnnotationTargets, body: spec.body })
})

type AnnotationShape = {
  readonly _tag: string
  readonly targets: HashSet.HashSet<OccurrenceId>
  readonly body: unknown
}

/**
 * Mint the content id of an annotation of a registry: its body through its
 * kind's JSON codec, then the `annotation/v1` preimage of its target set, its
 * kind IRI and that body.
 *
 * **Details**
 *
 * Requires core's `Digest.Digest` service. A body that its kind cannot encode
 * fails with the preimage's schema error.
 *
 * **Gotchas**
 *
 * A tag outside the registry dies: a document's annotation union is closed
 * over its registry, so such an annotation is a construction defect, not an
 * input to refuse.
 *
 * @category constructors
 */
export const mintAnnotationId = (kinds: KindRegistry) => {
  const handlers = R.map(kinds, (kind) => {
    const encoder = { iri: kind.iri, encode: S.encodeUnknownEffect(S.toCodecJson(kind.body)) }
    return () => encoder
  })
  const findEncoder = Match.type<AnnotationShape>().pipe(Match.tags(handlers), Match.option)
  return Effect.fn("Annotation.mint")(function* (
    annotation: AnnotationShape
  ): Effect.fn.Return<AnnotationId, PreimageMintError, Digest.Digest> {
    const entry = findEncoder(annotation)
    if (O.isNone(entry)) return yield* Effect.die(MissingAnnotationKind.make({}))
    const kind = entry.value
    const body = yield* kind.encode(annotation.body)
    const hash = yield* AnnotationPreimage.mint([annotation.targets, kind.iri, body])
    return AnnotationId.make(hash)
  })
}
