/**
 * Pins of the external namespaces the identity registry declares: where each
 * vocabulary artifact was acquired, at which revision, under which license,
 * and the digests that prove the bytes and the curated term list.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import type * as Result from "effect/Result"
import * as S from "effect/Schema"

import { IRI } from "@beep/iri/Iri"
import { SpecificationRevision } from "@beep/schema/Conformance"
import { Sha256PrefixedDigest } from "@beep/schema/Sha256"
import { SpdxExpression } from "@beep/spdx/SpdxExpression"

import { SafePnPrefix } from "./PnLocal.ts"
import { NamespaceIri } from "./Term.ts"
import { NamespacePinRows } from "./Vocab/generated/NamespacePins.data.ts"
import { $I } from "./internal/identity.ts"

const $Pin = $I.create("NamespacePin")

/**
 * Retrieval location and upstream revision of a pinned vocabulary artifact.
 *
 * **Details**
 *
 * `revision` reuses the typed revision kinds of `@beep/schema/Conformance`: a
 * git commit, a release, a dated snapshot, a registry version, a retrieved
 * snapshot or a package revision.
 *
 * **Example** (Decode a pinned source)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { PinnedSource } from "@beep/rdf/NamespacePin"
 *
 * const source = S.decodeUnknownSync(PinnedSource)({
 *   location: "https://www.w3.org/ns/oa.ttl",
 *   revision: { kind: "retrievedSnapshot", retrievedOn: "2026-11-19" }
 * })
 * source.revision.kind // => "retrievedSnapshot"
 * ```
 *
 * @category models
 */
export class PinnedSource extends S.Opaque<PinnedSource, { readonly brand: unique symbol }>()(
  S.Struct({
    location: IRI.annotateKey({ description: "Retrieval IRI of the vocabulary artifact." }),
    revision: SpecificationRevision.annotateKey({ description: "Upstream revision the pin names." })
  }).pipe(
    $Pin.annotate("PinnedSource", {
      description: "Retrieval location and upstream revision of a pinned vocabulary artifact."
    })
  )
) {}

export declare namespace PinnedSource {
  /**
   * Wire shape of a {@link PinnedSource}.
   *
   * @category models
   */
  export interface Encoded {
    readonly location: IRI.Encoded
    readonly revision:
      | { readonly kind: "gitCommit"; readonly repository: string; readonly commit: string }
      | { readonly kind: "release"; readonly version: string }
      | { readonly kind: "datedSnapshot"; readonly date: string }
      | { readonly kind: "registryVersion"; readonly registry: string; readonly version: string }
      | { readonly kind: "retrievedSnapshot"; readonly retrievedOn: string }
      | { readonly kind: "packageRevision"; readonly packageName: string; readonly version: string }
  }
}

/**
 * Source, license, version and digests of one external registry namespace.
 *
 * **Details**
 *
 * `digest` is the SHA-256 of the artifact bytes. `termsDigest` is the SHA-256
 * of the namespace's curated term locals, sorted and joined by a line feed;
 * it equals the digest of the registry shard's `terms` for the same prefix.
 * Neither digest is computed here: the `pinned-vocabularies` acquisition
 * target records them, and the committed pin rows carry them.
 *
 * **Example** (Read a committed pin)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 * import { namespacePins } from "@beep/rdf/NamespacePin"
 *
 * const pins = Result.getOrThrow(namespacePins())
 * const prov = O.getOrThrow(A.findFirst(pins, (pin) => pin.prefix === "prov"))
 * prov.namespace // => "http://www.w3.org/ns/prov#"
 * ```
 *
 * @category models
 */
export class NamespacePin extends S.Opaque<NamespacePin, { readonly brand: unique symbol }>()(
  S.Struct({
    prefix: SafePnPrefix.annotateKey({ description: "Registry prefix of the pinned namespace." }),
    namespace: NamespaceIri.annotateKey({ description: "Registry namespace IRI the curated terms are minted under." }),
    source: PinnedSource.annotateKey({ description: "Where and at which revision the artifact was acquired." }),
    license: SpdxExpression.FromString.annotateKey({ description: "SPDX license expression of the artifact." }),
    attribution: S.NonEmptyString.annotateKey({ description: "Attribution notice carried with the projection." }),
    version: S.NonEmptyString.annotateKey({ description: "Vocabulary version as published upstream." }),
    digest: Sha256PrefixedDigest.annotateKey({ description: "SHA-256 of the pinned artifact bytes." }),
    termsDigest: Sha256PrefixedDigest.annotateKey({
      description: "SHA-256 of the sorted curated term locals, joined by a line feed."
    })
  }).pipe(
    $Pin.annotate("NamespacePin", {
      description: "Source, license, version and digests of one external registry namespace."
    })
  )
) {}

export declare namespace NamespacePin {
  /**
   * Wire shape of a {@link NamespacePin}.
   *
   * @category models
   */
  export interface Encoded {
    readonly prefix: SafePnPrefix.Encoded
    readonly namespace: NamespaceIri.Encoded
    readonly source: PinnedSource.Encoded
    readonly license: string
    readonly attribution: string
    readonly version: string
    readonly digest: `sha256:${string}`
    readonly termsDigest: `sha256:${string}`
  }
}

const isStrictlyAscendingByPrefix = (pins: ReadonlyArray<NamespacePin>): boolean =>
  A.every(pins, (pin, index) =>
    O.match(A.get(pins, index - 1), {
      onNone: () => true,
      onSome: (previous) => previous.prefix < pin.prefix
    })
  )

/**
 * The external namespace pins, strictly ascending by registry prefix.
 *
 * **Example** (Refuse a duplicate prefix)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { NamespacePins } from "@beep/rdf/NamespacePin"
 * import { NamespacePinRows } from "@beep/rdf/Vocab/generated/NamespacePins.data"
 *
 * const [first] = NamespacePinRows
 * Result.isFailure(S.decodeUnknownResult(NamespacePins)([first, first])) // => true
 * ```
 *
 * @category models
 */
export const NamespacePins = S.Array(NamespacePin)
  .check(
    S.makeFilter(
      isStrictlyAscendingByPrefix,
      $Pin.annotate("NamespacePinsStrictlyAscending", {
        title: "Namespace Pins Strictly Ascending",
        description: "Pins are strictly ascending by prefix, so they are sorted and each prefix is pinned once.",
        message: "Expected namespace pins strictly ascending by prefix, with no duplicate prefix."
      })
    )
  )
  .pipe(
    $Pin.annotate("NamespacePins", {
      description: "The external namespace pins, strictly ascending by registry prefix."
    })
  )

export type NamespacePins = typeof NamespacePins.Type

export declare namespace NamespacePins {
  /**
   * Wire shape of {@link NamespacePins}.
   *
   * @category models
   */
  export type Encoded = ReadonlyArray<NamespacePin.Encoded>
}

const decodeNamespacePins = S.decodeUnknownResult(NamespacePins)

/**
 * Decode the committed namespace pins written by the `pinned-vocabularies` target.
 *
 * **When to use**
 *
 * Use when a caller needs the license, source or digests of a pinned external
 * namespace, such as a generator writing an attribution header.
 *
 * **Example** (List the pinned prefixes)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as Result from "effect/Result"
 * import { namespacePins } from "@beep/rdf/NamespacePin"
 *
 * const prefixes = A.map(Result.getOrThrow(namespacePins()), (pin) => pin.prefix)
 * A.contains(prefixes, "oa") // => true
 * ```
 *
 * @category constructors
 */
export const namespacePins = (): Result.Result<NamespacePins, S.SchemaError> => decodeNamespacePins(NamespacePinRows)
