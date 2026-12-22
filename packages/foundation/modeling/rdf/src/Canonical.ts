/**
 * RDFC-1.0 canonical forms of RDF datasets, the dataset digest and dataset
 * isomorphism.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as S from "effect/Schema"
import * as Digest from "effect/crypto/Digest"

import { ContentHash } from "@beep/schema/ContentHash"

import type { Quad } from "./Rdf.ts"
import { BlankNode, Dataset, makeDataset, serializeQuad } from "./Rdf.ts"
import { $I } from "./internal/identity.ts"
import { issueCanonicalLabels, relabelQuad, sortByCodePoint } from "./internal/rdfc10/rdfc10.ts"

/**
 * The most Hash N-Degree Quads calls one canonicalization may make.
 *
 * **Details**
 *
 * The count is deterministic, so an input passes or fails the bound the same
 * way on every machine and under every blank-node labelling. The densest
 * four-label dataset, K4 with all twelve directed edges, needs 76 calls.
 *
 * **Example** (Read the bound)
 *
 * ```ts
 * import { CanonicalWorkBound } from "@beep/rdf/Canonical"
 *
 * CanonicalWorkBound // => 1024
 * ```
 *
 * @category constants
 */
export const CanonicalWorkBound = 1024

/**
 * RDFC-1.0 canonicalization would make more Hash N-Degree Quads calls than the work bound allows.
 *
 * **Example** (Describe a refused canonicalization)
 *
 * ```ts
 * import { CanonicalizationLimitExceeded } from "@beep/rdf/Canonical"
 *
 * const refusal = CanonicalizationLimitExceeded.make({ limit: 1024, reached: 1025 })
 * refusal.reached // => 1025
 * ```
 *
 * @see {@link CanonicalizationLimitExceeded.Encoded} for fields such as `_tag` and `limit`
 * @category errors
 */
export class CanonicalizationLimitExceeded extends S.TaggedError<
  CanonicalizationLimitExceeded,
  { readonly brand: unique symbol }
>($I.id("CanonicalizationLimitExceeded"))(
  "CanonicalizationLimitExceeded",
  {
    limit: S.Int.annotateKey({
      description: "The Hash N-Degree Quads call bound the run was held to."
    }),
    reached: S.Int.annotateKey({
      description: "The call count at which the run was refused, one past the bound."
    })
  },
  {
    description: "RDFC-1.0 canonicalization would make more Hash N-Degree Quads calls than the work bound allows."
  }
) {}

export declare namespace CanonicalizationLimitExceeded {
  /**
   * Wire shape of a {@link CanonicalizationLimitExceeded}.
   *
   * @see {@link CanonicalizationLimitExceeded} for the schema that checks fields such as `_tag` and `limit`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CanonicalizationLimitExceeded"
    readonly limit: number
    readonly reached: number
  }
}

/**
 * RDFC-1.0 canonical N-Quads text, newline-terminated lines in code point order.
 *
 * **Details**
 *
 * One newline-terminated line per quad, sorted in Unicode code point order,
 * with blank nodes labelled `c14n0`, `c14n1` and so on.
 *
 * **Example** (Brand canonical text)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import { CanonicalNQuads } from "@beep/rdf/Canonical"
 *
 * const text = CanonicalNQuads.make('<https://example.test/s> <https://example.test/p> "v" .\n')
 * Str.endsWith("\n")(text) // => true
 * ```
 *
 * @see {@link CanonicalNQuads.Encoded} for the canonical nquads supplied as a string
 * @category models
 */
export const CanonicalNQuads = S.String.pipe(
  S.brand("CanonicalNQuads"),
  $I.annotate("CanonicalNQuads", {
    description: "RDFC-1.0 canonical N-Quads text, newline-terminated lines in code point order."
  })
)

export type CanonicalNQuads = typeof CanonicalNQuads.Type

export declare namespace CanonicalNQuads {
  /**
   * Wire shape of {@link CanonicalNQuads}.
   *
   * @see {@link CanonicalNQuads} for the schema that checks the canonical nquads supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * SHA-256 content hash of a dataset's RDFC-1.0 canonical N-Quads.
 *
 * **Details**
 *
 * The digest is `sha256:` followed by the hex SHA-256 of the canonical
 * N-Quads' UTF-8 bytes.
 *
 * **Example** (Brand a dataset digest)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import { DatasetDigest } from "@beep/rdf/Canonical"
 * import { ContentHash } from "@beep/schema/ContentHash"
 *
 * const hash = ContentHash.make("sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855")
 * Str.startsWith("sha256:")(DatasetDigest.make(hash)) // => true
 * ```
 *
 * @see {@link DatasetDigest.Encoded} for the digest string with its `sha256:` prefix
 * @see {@link CanonicalNQuads} for the canonical text used to compute the digest
 * @category models
 */
export const DatasetDigest = ContentHash.pipe(
  S.brand("DatasetDigest"),
  $I.annotate("DatasetDigest", {
    description: "SHA-256 content hash of a dataset's RDFC-1.0 canonical N-Quads."
  })
)

export type DatasetDigest = typeof DatasetDigest.Type

export declare namespace DatasetDigest {
  /**
   * Wire shape of a {@link DatasetDigest}.
   *
   * @see {@link DatasetDigest} for the schema that checks the digest string with its `sha256:` prefix
   * @category models
   */
  export type Encoded = `sha256:${string}`
}

/**
 * RDFC-1.0 canonical N-Quads and the dataset relabelled with canonical blank-node labels.
 *
 * **Example** (Build a canonical form)
 *
 * ```ts
 * import { CanonicalForm, CanonicalNQuads } from "@beep/rdf/Canonical"
 * import { makeDataset } from "@beep/rdf/Rdf"
 *
 * const form = CanonicalForm.make({ nquads: CanonicalNQuads.make(""), dataset: makeDataset([]) })
 * form.nquads.length // => 0
 * ```
 *
 * @see {@link CanonicalForm.Encoded} for the `nquads` and `dataset` fields
 * @category models
 */
export class CanonicalForm extends S.Opaque<CanonicalForm, { readonly brand: unique symbol }>()(
  S.Struct({
    nquads: CanonicalNQuads,
    dataset: Dataset
  }).pipe(
    $I.annotate("CanonicalForm", {
      description: "RDFC-1.0 canonical N-Quads and the dataset relabelled with canonical blank-node labels."
    })
  )
) {}

export declare namespace CanonicalForm {
  /**
   * Wire shape of a {@link CanonicalForm}.
   *
   * @see {@link CanonicalForm} for the schema that checks the `nquads` and `dataset` fields
   * @category models
   */
  export interface Encoded {
    readonly nquads: CanonicalNQuads.Encoded
    readonly dataset: Dataset.Encoded
  }
}

const isGround = (dataset: Dataset): boolean =>
  HashSet.every(
    dataset.quads,
    (quad) => !BlankNode.is(quad.subject) && !BlankNode.is(quad.object) && !BlankNode.is(quad.graph)
  )

const encoder = new TextEncoder()

/**
 * Canonicalize a dataset with RDFC-1.0 over SHA-256.
 *
 * **Example** (Canonicalize one blank-node statement)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { canonicalize } from "@beep/rdf/Canonical"
 * import { makeBlankNode, makeDataset, makeLiteral, makeNamedNode, makeQuad } from "@beep/rdf/Rdf"
 *
 * const dataset = makeDataset([
 *   makeQuad(makeBlankNode("x"), makeNamedNode("https://example.test/p"), makeLiteral("v"))
 * ])
 *
 * const program = canonicalize(dataset).pipe(Effect.flatMap((form) => Effect.log(form.nquads)))
 * void program
 * ```
 *
 * @category programs
 */
export const canonicalize = Effect.fn("Canonical.canonicalize")(function* (
  dataset: Dataset
): Effect.fn.Return<CanonicalForm, CanonicalizationLimitExceeded, Digest.Digest> {
  const quads: ReadonlyArray<Quad> = A.fromIterable(dataset.quads)
  const labels = yield* issueCanonicalLabels({
    quads,
    bound: CanonicalWorkBound,
    refuse: (reached) => CanonicalizationLimitExceeded.make({ limit: CanonicalWorkBound, reached })
  })
  const relabelled = A.map(
    quads,
    relabelQuad((label) => HashMap.getUnsafe(labels, label))
  )
  const lines = sortByCodePoint(A.map(relabelled, (quad) => `${serializeQuad(quad)}\n`))
  return CanonicalForm.make({ nquads: CanonicalNQuads.make(A.join(lines, "")), dataset: makeDataset(relabelled) })
})

/**
 * Compute the dataset digest: SHA-256 of the canonical N-Quads' UTF-8 bytes.
 *
 * **Example** (Digest two labellings of one dataset)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { canonicalDigest } from "@beep/rdf/Canonical"
 * import { makeBlankNode, makeDataset, makeLiteral, makeNamedNode, makeQuad } from "@beep/rdf/Rdf"
 *
 * const labelled = (label: string) =>
 *   makeDataset([makeQuad(makeBlankNode(label), makeNamedNode("https://example.test/p"), makeLiteral("v"))])
 *
 * const program = Effect.all([canonicalDigest(labelled("a")), canonicalDigest(labelled("b"))], { concurrency: 1 }).pipe(
 *   Effect.flatMap(([a, b]) => Effect.log(a === b))
 * )
 * void program
 * ```
 *
 * @category programs
 */
export const canonicalDigest = Effect.fn("Canonical.canonicalDigest")(function* (
  dataset: Dataset
): Effect.fn.Return<DatasetDigest, CanonicalizationLimitExceeded, Digest.Digest> {
  const form = yield* canonicalize(dataset)
  const digest = yield* Digest.Digest
  const hex = yield* digest.digestHex(Digest.sha256, encoder.encode(form.nquads))
  return DatasetDigest.make(ContentHash.make(`sha256:${hex}`))
})

/**
 * Determine whether two datasets are equal up to a renaming of blank nodes.
 *
 * **Details**
 *
 * Two ground datasets are compared with `Eq.equals`; otherwise the canonical
 * N-Quads are compared.
 *
 * @category programs
 */
export const isIsomorphic: {
  /**
   * Data-last: right dataset first, returning an isomorphism check over a left dataset.
   *
   * **Example** (Compare two labellings in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import { isIsomorphic } from "@beep/rdf/Canonical"
   * import { makeBlankNode, makeDataset, makeLiteral, makeNamedNode, makeQuad } from "@beep/rdf/Rdf"
   *
   * const labelled = (label: string) =>
   *   makeDataset([makeQuad(makeBlankNode(label), makeNamedNode("https://example.test/p"), makeLiteral("v"))])
   *
   * const program = pipe(labelled("a"), isIsomorphic(labelled("b")), Effect.flatMap(Effect.log))
   * void program
   * ```
   */
  (right: Dataset): (left: Dataset) => Effect.Effect<boolean, CanonicalizationLimitExceeded, Digest.Digest>
  /**
   * Data-first: compare two datasets directly.
   *
   * **Example** (Compare two labellings)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { isIsomorphic } from "@beep/rdf/Canonical"
   * import { makeBlankNode, makeDataset, makeLiteral, makeNamedNode, makeQuad } from "@beep/rdf/Rdf"
   *
   * const labelled = (label: string) =>
   *   makeDataset([makeQuad(makeBlankNode(label), makeNamedNode("https://example.test/p"), makeLiteral("v"))])
   *
   * const program = isIsomorphic(labelled("a"), labelled("b")).pipe(Effect.flatMap(Effect.log))
   * void program
   * ```
   */
  (left: Dataset, right: Dataset): Effect.Effect<boolean, CanonicalizationLimitExceeded, Digest.Digest>
} = dual(
  2,
  Effect.fn("Canonical.isIsomorphic")(function* (
    left: Dataset,
    right: Dataset
  ): Effect.fn.Return<boolean, CanonicalizationLimitExceeded, Digest.Digest> {
    if (isGround(left) && isGround(right)) {
      return Eq.equals(left, right)
    }
    const [a, b] = yield* Effect.all([canonicalize(left), canonicalize(right)], { concurrency: 1 })
    return a.nquads === b.nquads
  })
)
