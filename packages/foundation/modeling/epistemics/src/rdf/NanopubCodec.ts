/**
 * The nanopublication adapter of `@beep/epistemics`: one checked claim record and its explicit publication metadata
 * written as a four-graph nanopublication, and a declared profile of such datasets read back.
 *
 * **Details**
 *
 * The profile is restricted, not a reader of arbitrary third-party RDF. A head graph links one assertion,
 * provenance and publication-info graph through the `np:` terms. The assertion carries the canonical encoded core
 * as one `epistemic:coreJson` literal typed `rdf:JSON`; the provenance graph names the generating activity and the
 * asserting agent with the assertion graph as subject; publication info names the publisher, the publication time
 * and an optional source digest with the publication as subject.
 *
 * - {@link mintNanopubId} hashes the claim id and the canonical publication metadata under `nanopub/v1`;
 *   {@link nanopubIris} derives the publication and its four graph names from that id.
 * - `decode` rechecks the core, re-mints the claim id, recomputes the publication id and compares all five names
 *   byte for byte. A publication under foreign names that passes every profile check not tied to native names is
 *   rejected import metadata, and failed integrity is a refusal, both with the original input. Quads outside the
 *   profile stay residual.
 * - `normalize` runs only after the same checks and sorts and deduplicates the accepted profile quads, so
 *   `encode(decode(s).accepted)` and `normalize(s)` are one quad set.
 *
 * No hash of RDF is computed, and admission or token data never enter the profile.This module is the only one of
 * the package that reaches `@beep/rdf`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Equivalence from "effect/Equivalence"
import { dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import type * as Digest from "effect/crypto/Digest"

import { IRI } from "@beep/iri/Iri"
import { JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"
import type { PreimageMintError } from "@beep/jsonc/Mint"
import { definePreimage } from "@beep/jsonc/Mint"
import { instanceHash, instanceIri } from "@beep/rdf/InstanceIri"
import * as Rdf from "@beep/rdf/Rdf"
import { iri, mint } from "@beep/rdf/Registry"
import type { ActivityId } from "@beep/schema/ContentHash"
import { ContentHash, DomainTag } from "@beep/schema/ContentHash"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { Sha256PrefixedDigest } from "@beep/schema/Sha256"

import { ClaimId, makeClaimRecords } from "../ClaimCore.schema.ts"
import type { makeClaimArrows } from "../ClaimCore.ts"
import { ClaimCoreInvalid, ClaimPreimage } from "../ClaimCore.ts"
import type { SchemaIdentity } from "../Factory/FactoryModel.ts"
import { $I } from "../internal/identity.ts"

/**
 * The nanopub/v1 content address of a claim id and its canonical publication metadata.
 *
 * **Example** (Checking a publication digest)
 *
 * ```ts
 * import { NanopubId } from "@beep/epistemics/rdf/NanopubCodec"
 * import * as S from "effect/Schema"
 * import * as Str from "effect/String"
 *
 * S.is(NanopubId)(`sha256:${Str.repeat(64)("a")}`) // => true
 * ```
 *
 * @see {@link NanopubId.Encoded} for the digest string with its `sha256:` prefix
 * @category models
 */
export const NanopubId = ContentHash.pipe(
  S.brand("NanopubId"),
  $I.annotate("NanopubId", {
    description: "The nanopub/v1 content address of a claim id and its canonical publication metadata."
  })
)

export type NanopubId = typeof NanopubId.Type

export declare namespace NanopubId {
  /**
   * Encoded representation of {@link NanopubId}.
   *
   * @see {@link NanopubId} for the schema that checks the digest string with its `sha256:` prefix
   * @category models
   */
  export type Encoded = `sha256:${string}`
}

/**
 * Publisher, publication time and optional source digest of one nanopublication.
 *
 * **Details**
 *
 * No field has a default: who published, when, and the digest of the source the publication was made from are all
 * stated by the caller.
 *
 * **Example** (Making publication metadata)
 *
 * ```ts
 * import { PublicationMetadata } from "@beep/epistemics/rdf/NanopubCodec"
 * import { IRI } from "@beep/iri/Iri"
 * import * as DateTime from "effect/DateTime"
 * import * as O from "effect/Option"
 *
 * const metadata = PublicationMetadata.make({
 *   publisher: IRI.make("https://example.org/publisher"),
 *   publishedAt: DateTime.makeUnsafe(1000),
 *   sourceDigest: O.none()
 * })
 * metadata.publisher // => "https://example.org/publisher"
 * ```
 *
 * @see {@link PublicationMetadata.Encoded} for fields such as `publisher` and `publishedAt`
 * @category models
 */
export class PublicationMetadata extends S.Opaque<PublicationMetadata, { readonly brand: unique symbol }>()(
  S.Struct({
    publisher: IRI.pipe(S.annotateKey({ description: "The IRI of the publishing agent." })),
    publishedAt: S.DateTimeUtcFromMillis.pipe(S.annotateKey({ description: "When the publication was made." })),
    sourceDigest: Sha256PrefixedDigest.pipe(
      S.annotateKey({
        description: "The SHA-256 of the source the publication was made from; omitted when there is none."
      }),
      S.OptionFromOptionalKey
    )
  }).pipe(
    $I.annotate("PublicationMetadata", {
      description: "Publisher, publication time and optional source digest of one nanopublication."
    })
  )
) {}

export declare namespace PublicationMetadata {
  /**
   * Encoded representation of {@link PublicationMetadata}.
   *
   * @see {@link PublicationMetadata} for the schema that checks fields such as `publisher` and `publishedAt`
   * @category models
   */
  export interface Encoded {
    readonly publisher: IRI.Encoded
    readonly publishedAt: number
    readonly sourceDigest?: `sha256:${string}`
  }
}

/**
 * The `nanopub/v1` preimage over a claim id and its encoded publication metadata, with its committed golden vector.
 *
 * **Example** (Reading the domain tag)
 *
 * ```ts
 * import { NanopubPreimage } from "@beep/epistemics/rdf/NanopubCodec"
 *
 * NanopubPreimage.domainTag // => "nanopub/v1"
 * ```
 *
 * @category constants
 */
export const NanopubPreimage = definePreimage({
  domainTag: DomainTag.make("nanopub/v1"),
  schema: S.Tuple([ClaimId, PublicationMetadata]),
  golden: {
    preimage: [
      "sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      { publisher: "https://example.org/publisher", publishedAt: 1000 }
    ],
    hash: ContentHash.make("sha256:9dc83c31afa5a7ea916e6b251bab9295a8b0ee6ad02b2c46a2ec59343595d8a5")
  }
})

/**
 * The `nanopub-agent/v1` preimage over one encoded asserting agent: the provenance graph names the agent by the
 * instance IRI of this hash.
 *
 * **Example** (Reading the domain tag)
 *
 * ```ts
 * import { NanopubAgentPreimage } from "@beep/epistemics/rdf/NanopubCodec"
 *
 * NanopubAgentPreimage.domainTag // => "nanopub-agent/v1"
 * ```
 *
 * @category constants
 */
export const NanopubAgentPreimage = definePreimage({
  domainTag: DomainTag.make("nanopub-agent/v1"),
  schema: S.Tuple([S.Json]),
  golden: {
    preimage: [S.TaggedStruct("Person", { principal: S.String }).make({ principal: "fixture" })],
    hash: ContentHash.make("sha256:1b83e19ee6c45de593bd100226e92600e4b95eb14e1d652d36df79758ae81afe")
  }
})

const mintNanopubIdOf = Effect.fn("NanopubCodec.mintNanopubId")(function* (input: {
  readonly claim: ClaimId
  readonly metadata: PublicationMetadata
}): Effect.fn.Return<NanopubId, PreimageMintError, Digest.Digest> {
  const hash = yield* NanopubPreimage.mint([input.claim, input.metadata])
  return NanopubId.make(hash)
})

/**
 * Mint the publication id of a claim and its metadata under `nanopub/v1`.
 *
 * **Details**
 *
 * The claim is a checked claim id, and the metadata is the explicit publication metadata. The id needs a
 * `Digest` service.
 *
 * @category constructors
 */
export const mintNanopubId: {
  /**
   * Data-last: the metadata first, giving a function over the claim id.
   *
   * **Example** (Minting a publication id in a pipe)
   *
   * ```ts
   * import { ClaimId } from "@beep/epistemics/ClaimCoreSchema"
   * import { PublicationMetadata, mintNanopubId } from "@beep/epistemics/rdf/NanopubCodec"
   * import { IRI } from "@beep/iri/Iri"
   * import * as DateTime from "effect/DateTime"
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Digest from "effect/crypto/Digest"
   * import * as Str from "effect/String"
   *
   * const metadata = PublicationMetadata.make({
   *   publisher: IRI.make("https://example.org/publisher"),
   *   publishedAt: DateTime.makeUnsafe(1000),
   *   sourceDigest: O.none()
   * })
   * const id = await Effect.runPromise(
   *   pipe(ClaimId.make(`sha256:${Str.repeat(64)("a")}`), mintNanopubId(metadata), Effect.provide(Digest.layerWebCrypto))
   * )
   * id // => "sha256:9dc83c31afa5a7ea916e6b251bab9295a8b0ee6ad02b2c46a2ec59343595d8a5"
   * ```
   */
  (metadata: PublicationMetadata): (claim: ClaimId) => Effect.Effect<NanopubId, PreimageMintError, Digest.Digest>
  /**
   * Data-first: the claim id and its metadata.
   *
   * **Example** (Minting a publication id)
   *
   * ```ts
   * import { ClaimId } from "@beep/epistemics/ClaimCoreSchema"
   * import { PublicationMetadata, mintNanopubId } from "@beep/epistemics/rdf/NanopubCodec"
   * import { IRI } from "@beep/iri/Iri"
   * import * as DateTime from "effect/DateTime"
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as Digest from "effect/crypto/Digest"
   * import * as Str from "effect/String"
   *
   * const metadata = PublicationMetadata.make({
   *   publisher: IRI.make("https://example.org/publisher"),
   *   publishedAt: DateTime.makeUnsafe(1000),
   *   sourceDigest: O.none()
   * })
   * const id = await Effect.runPromise(
   *   mintNanopubId(ClaimId.make(`sha256:${Str.repeat(64)("a")}`), metadata).pipe(Effect.provide(Digest.layerWebCrypto))
   * )
   * id // => "sha256:9dc83c31afa5a7ea916e6b251bab9295a8b0ee6ad02b2c46a2ec59343595d8a5"
   * ```
   */
  (claim: ClaimId, metadata: PublicationMetadata): Effect.Effect<NanopubId, PreimageMintError, Digest.Digest>
} = dual(
  2,
  (claim: ClaimId, metadata: PublicationMetadata): Effect.Effect<NanopubId, PreimageMintError, Digest.Digest> =>
    mintNanopubIdOf({ claim, metadata })
)

/**
 * The publication and four graph names derived from one publication id.
 *
 * **Details**
 *
 * The five names are pairwise distinct: the publication, typed `np:Nanopublication` in the head, and its head,
 * assertion, provenance and publication-info graphs.
 *
 * **Example** (Comparing two derivations)
 *
 * ```ts
 * import { NanopubId, NanopubIris, nanopubIris } from "@beep/epistemics/rdf/NanopubCodec"
 * import * as Str from "effect/String"
 *
 * const id = NanopubId.make(`sha256:${Str.repeat(64)("a")}`)
 * NanopubIris.equivalence(nanopubIris(id), nanopubIris(id)) // => true
 * ```
 *
 * @see {@link NanopubIris.Encoded} for fields such as `publication` and `head`
 * @see {@link NanopubId} for the identifier used to derive the IRIs
 * @see {@link nanopubIris} for how to derive the IRIs from a publication identifier
 * @category models
 */
export class NanopubIris extends S.Opaque<NanopubIris, { readonly brand: unique symbol }>()(
  S.Struct({
    publication: IRI.pipe(S.annotateKey({ description: "The publication, typed np:Nanopublication in the head." })),
    head: IRI.pipe(S.annotateKey({ description: "The head graph." })),
    assertion: IRI.pipe(S.annotateKey({ description: "The assertion graph." })),
    provenance: IRI.pipe(S.annotateKey({ description: "The provenance graph." })),
    pubinfo: IRI.pipe(S.annotateKey({ description: "The publication-info graph." }))
  }).pipe(
    $I.annotate("NanopubIris", {
      description: "The publication and four graph names derived from one publication id."
    })
  )
) {
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace NanopubIris {
  /**
   * Encoded representation of {@link NanopubIris}.
   *
   * @see {@link NanopubIris} for the schema that checks fields such as `publication` and `head`
   * @category models
   */
  export interface Encoded {
    readonly publication: IRI.Encoded
    readonly head: IRI.Encoded
    readonly assertion: IRI.Encoded
    readonly provenance: IRI.Encoded
    readonly pubinfo: IRI.Encoded
  }
}

const instanceSegment = Str.replace("sha256:", "sha256-")

/**
 * Derive the publication IRI and its four graph names from a publication id.
 *
 * **Details**
 *
 * The publication is the id's instance IRI, and each graph is a segment under it.
 *
 * **Example** (Deriving the assertion graph)
 *
 * ```ts
 * import { NanopubId, nanopubIris } from "@beep/epistemics/rdf/NanopubCodec"
 * import * as Str from "effect/String"
 *
 * Str.endsWith("/assertion")(nanopubIris(NanopubId.make(`sha256:${Str.repeat(64)("a")}`)).assertion) // => true
 * ```
 *
 * @category constructors
 */
export const nanopubIris = (id: NanopubId): NanopubIris => {
  const graph = (name: string) => IRI.make(mint("instance", [instanceSegment(id), name]))
  return NanopubIris.make({
    publication: instanceIri(id),
    head: graph("head"),
    assertion: graph("assertion"),
    provenance: graph("provenance"),
    pubinfo: graph("pubinfo")
  })
}

/**
 * The registry terms of the nanopublication profile.
 *
 * **Example** (Checking a profile term)
 *
 * ```ts
 * import { NanopubProfileTerm } from "@beep/epistemics/rdf/NanopubCodec"
 *
 * NanopubProfileTerm.is("np:hasAssertion") // => true
 * ```
 *
 * @see {@link NanopubProfileTerm.Encoded} for the RDF and nanopublication terms used by the profile
 * @category models
 */
// literal-case: RDF vocabulary CURIEs (rdf, np, prov, dcterms, xsd) and this registry's epistemic terms, as published
export const NanopubProfileTerm = LiteralKit([
  "rdf:type",
  "rdf:JSON",
  "np:Nanopublication",
  "np:hasAssertion",
  "np:hasProvenance",
  "np:hasPublicationInfo",
  "epistemic:coreJson",
  "epistemic:sourceDigest",
  "prov:wasGeneratedBy",
  "prov:wasAttributedTo",
  "dcterms:publisher",
  "dcterms:created",
  "xsd:dateTime",
  "xsd:string"
]).pipe($I.annotate("NanopubProfileTerm", { description: "The registry terms of the nanopublication profile." }))

export type NanopubProfileTerm = typeof NanopubProfileTerm.Type

export declare namespace NanopubProfileTerm {
  /**
   * Encoded representation of {@link NanopubProfileTerm}.
   *
   * @see {@link NanopubProfileTerm} for the schema that checks the RDF and nanopublication terms used by the profile
   * @category models
   */
  export type Encoded =
    | "rdf:type"
    | "rdf:JSON"
    | "np:Nanopublication"
    | "np:hasAssertion"
    | "np:hasProvenance"
    | "np:hasPublicationInfo"
    | "epistemic:coreJson"
    | "epistemic:sourceDigest"
    | "prov:wasGeneratedBy"
    | "prov:wasAttributedTo"
    | "dcterms:publisher"
    | "dcterms:created"
    | "xsd:dateTime"
    | "xsd:string"
}

/**
 * Why a dataset is refused as a publication of the declared nanopublication profile.
 *
 * **Example** (Checking a refusal reason)
 *
 * ```ts
 * import { NanopubRefusal } from "@beep/epistemics/rdf/NanopubCodec"
 *
 * NanopubRefusal.is("StalePublicationId") // => true
 * ```
 *
 * @see {@link NanopubRefusal.Encoded} for the input alternatives including `"BlankGraphName"` and `"PublicationCount"`
 * @category models
 */
export const NanopubRefusal = LiteralKit([
  "BlankGraphName",
  "PublicationCount",
  "BlankPublication",
  "DefaultGraph",
  "MissingHeadEdge",
  "HeadCardinality",
  "GraphCollision",
  "GraphMixing",
  "WrongDerivedIri",
  "InvalidCore",
  "CoreHashMismatch",
  "ProvenanceMismatch",
  "InvalidPublicationMetadata",
  "StalePublicationId"
]).pipe(
  $I.annotate("NanopubRefusal", {
    description: "Why a dataset is refused as a publication of the declared nanopublication profile."
  })
)

export type NanopubRefusal = typeof NanopubRefusal.Type

export declare namespace NanopubRefusal {
  /**
   * Encoded representation of {@link NanopubRefusal}.
   *
   * @see {@link NanopubRefusal} for the schema that distinguishes the cases including `"BlankGraphName"` and `"PublicationCount"`
   * @category models
   */
  export type Encoded =
    | "BlankGraphName"
    | "PublicationCount"
    | "BlankPublication"
    | "DefaultGraph"
    | "MissingHeadEdge"
    | "HeadCardinality"
    | "GraphCollision"
    | "GraphMixing"
    | "WrongDerivedIri"
    | "InvalidCore"
    | "CoreHashMismatch"
    | "ProvenanceMismatch"
    | "InvalidPublicationMetadata"
    | "StalePublicationId"
}

/**
 * A dataset outside the profile or failing integrity, kept as the input gave it.
 *
 * **Example** (Refusing an empty dataset)
 *
 * ```ts
 * import { NanopubRefused } from "@beep/epistemics/rdf/NanopubCodec"
 * import * as Rdf from "@beep/rdf/Rdf"
 *
 * NanopubRefused.make({ reason: "PublicationCount", input: Rdf.makeDataset([]) })._tag // => "Refused"
 * ```
 *
 * @see {@link NanopubRefused.Encoded} for fields such as `_tag` and `reason`
 * @category models
 */
export class NanopubRefused extends S.Opaque<NanopubRefused, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Refused", {
    reason: NanopubRefusal.pipe(S.annotateKey({ description: "Why the dataset was refused." })),
    input: Rdf.Dataset.pipe(S.annotateKey({ description: "The dataset as the input gave it." }))
  }).pipe(
    $I.annotate("NanopubRefused", {
      description: "A dataset outside the profile or failing integrity, kept as the input gave it."
    })
  )
) {
  static readonly is = S.is(this)
}

export declare namespace NanopubRefused {
  /**
   * Encoded representation of {@link NanopubRefused}.
   *
   * @see {@link NanopubRefused} for the schema that checks fields such as `_tag` and `reason`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Refused"
    readonly reason: NanopubRefusal.Encoded
    readonly input: Rdf.Dataset.Encoded
  }
}

/**
 * A publication under a foreign name, rejected as import metadata with its original input.
 *
 * **Details**
 *
 * A well-formed publication whose name is not a native instance IRI is never an accepted native-profile
 * publication.
 *
 * **Example** (Rejecting a foreign publication)
 *
 * ```ts
 * import { NanopubForeign } from "@beep/epistemics/rdf/NanopubCodec"
 * import { IRI } from "@beep/iri/Iri"
 * import * as Rdf from "@beep/rdf/Rdf"
 *
 * const foreign = NanopubForeign.make({
 *   publication: IRI.make("https://example.org/np/1"),
 *   input: Rdf.makeDataset([])
 * })
 * foreign._tag // => "Foreign"
 * ```
 *
 * @see {@link NanopubForeign.Encoded} for fields such as `_tag` and `publication`
 * @category models
 */
export class NanopubForeign extends S.Opaque<NanopubForeign, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Foreign", {
    publication: IRI.pipe(S.annotateKey({ description: "The foreign publication name as the input wrote it." })),
    input: Rdf.Dataset.pipe(S.annotateKey({ description: "The dataset as the input gave it." }))
  }).pipe(
    $I.annotate("NanopubForeign", {
      description: "A publication under a foreign name, rejected as import metadata with its original input."
    })
  )
) {
  static readonly is = S.is(this)
}

export declare namespace NanopubForeign {
  /**
   * Encoded representation of {@link NanopubForeign}.
   *
   * @see {@link NanopubForeign} for the schema that checks fields such as `_tag` and `publication`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Foreign"
    readonly publication: IRI.Encoded
    readonly input: Rdf.Dataset.Encoded
  }
}

/**
 * The sorted, deduplicated profile quads of an accepted publication and its residual.
 *
 * **Example** (Making an empty normal form)
 *
 * ```ts
 * import { NanopubNormalized } from "@beep/epistemics/rdf/NanopubCodec"
 * import * as Rdf from "@beep/rdf/Rdf"
 *
 * NanopubNormalized.make({ dataset: Rdf.makeDataset([]), residual: Rdf.makeDataset([]) })._tag // => "Normalized"
 * ```
 *
 * @see {@link NanopubNormalized.Encoded} for fields such as `_tag` and `dataset`
 * @category models
 */
export class NanopubNormalized extends S.Opaque<NanopubNormalized, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Normalized", {
    dataset: Rdf.Dataset.pipe(S.annotateKey({ description: "The accepted profile quads." })),
    residual: Rdf.Dataset.pipe(S.annotateKey({ description: "The quads outside the profile." }))
  }).pipe(
    $I.annotate("NanopubNormalized", {
      description: "The sorted, deduplicated profile quads of an accepted publication and its residual."
    })
  )
) {}

export declare namespace NanopubNormalized {
  /**
   * Encoded representation of {@link NanopubNormalized}.
   *
   * @see {@link NanopubNormalized} for the schema that checks fields such as `_tag` and `dataset`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Normalized"
    readonly dataset: Rdf.Dataset.Encoded
    readonly residual: Rdf.Dataset.Encoded
  }
}

/**
 * The normal form of an accepted publication, a foreign publication or a refusal.
 *
 * **Example** (Telling a refusal apart)
 *
 * ```ts
 * import { NanopubNormalizeResult, NanopubRefused } from "@beep/epistemics/rdf/NanopubCodec"
 * import * as Rdf from "@beep/rdf/Rdf"
 *
 * const result: NanopubNormalizeResult = NanopubRefused.make({
 *   reason: "PublicationCount",
 *   input: Rdf.makeDataset([])
 * })
 * NanopubNormalizeResult.guards.Refused(result) // => true
 * ```
 *
 * @see {@link NanopubNormalizeResult.Encoded} for the input alternatives including `NanopubNormalized.Encoded` and `NanopubForeign.Encoded`
 * @category models
 */
export const NanopubNormalizeResult = S.Union([NanopubNormalized, NanopubForeign, NanopubRefused]).pipe(
  $I.annotate("NanopubNormalizeResult", {
    description: "The normal form of an accepted publication, a foreign publication or a refusal."
  }),
  S.toTaggedUnion("_tag")
)

export type NanopubNormalizeResult = typeof NanopubNormalizeResult.Type

export declare namespace NanopubNormalizeResult {
  /**
   * Encoded representation of {@link NanopubNormalizeResult}.
   *
   * @see {@link NanopubNormalizeResult} for the schema that distinguishes the cases including `NanopubNormalized.Encoded` and `NanopubForeign.Encoded`
   * @category models
   */
  export type Encoded = NanopubNormalized.Encoded | NanopubForeign.Encoded | NanopubRefused.Encoded
}

const node = (value: string): Rdf.NamedNode => Rdf.makeNamedNode(value)

const term = (curie: NanopubProfileTerm): Rdf.NamedNode => node(iri(curie))

const V = {
  type: term("rdf:type"),
  Nanopublication: term("np:Nanopublication"),
  hasAssertion: term("np:hasAssertion"),
  hasProvenance: term("np:hasProvenance"),
  hasPublicationInfo: term("np:hasPublicationInfo"),
  coreJson: term("epistemic:coreJson"),
  sourceDigest: term("epistemic:sourceDigest"),
  wasGeneratedBy: term("prov:wasGeneratedBy"),
  wasAttributedTo: term("prov:wasAttributedTo"),
  publisher: term("dcterms:publisher"),
  created: term("dcterms:created")
}

const json = iri("rdf:JSON")
const xsdDateTime = iri("xsd:dateTime")
const xsdString = iri("xsd:string")

// literal-case: the four graph names of the nanopublication model
const GraphRole = LiteralKit(["head", "assertion", "provenance", "pubinfo"]).pipe(
  $I.annotate("GraphRole", { description: "The four named graphs of one nanopublication." })
)

type GraphRole = typeof GraphRole.Type

const homeOf = HashMap.make(
  [V.hasAssertion.value, GraphRole.Enum.head],
  [V.hasProvenance.value, GraphRole.Enum.head],
  [V.hasPublicationInfo.value, GraphRole.Enum.head],
  [V.coreJson.value, GraphRole.Enum.assertion],
  [V.wasGeneratedBy.value, GraphRole.Enum.provenance],
  [V.wasAttributedTo.value, GraphRole.Enum.provenance],
  [V.publisher.value, GraphRole.Enum.pubinfo],
  [V.created.value, GraphRole.Enum.pubinfo],
  [V.sourceDigest.value, GraphRole.Enum.pubinfo]
)

const isPublicationType = (quad: Rdf.Quad): boolean =>
  quad.predicate.value === V.type.value &&
  Rdf.NamedNode.is(quad.object) &&
  quad.object.value === V.Nanopublication.value

const profileHome = (quad: Rdf.Quad): O.Option<GraphRole> =>
  isPublicationType(quad) ? O.some(GraphRole.Enum.head) : HashMap.get(homeOf, quad.predicate.value)

const quadIn = (parts: {
  readonly subject: Rdf.Subject
  readonly predicate: Rdf.NamedNode
  readonly object: Rdf.ObjectTerm
  readonly graph: IRI
}): Rdf.Quad =>
  Rdf.Quad.make({ subject: parts.subject, predicate: parts.predicate, object: parts.object, graph: node(parts.graph) })

const keyOf = (quads: ReadonlyArray<Rdf.Quad>): HashSet.HashSet<string> =>
  HashSet.fromIterable(A.map(quads, Rdf.serializeQuad))

const dedupeQuads = (quads: ReadonlyArray<Rdf.Quad>): ReadonlyArray<Rdf.Quad> => {
  const seen = MutableHashSet.empty<string>()
  return A.filter(quads, (q) => {
    const key = Rdf.serializeQuad(q)
    const fresh = !MutableHashSet.has(seen, key)
    MutableHashSet.add(seen, key)
    return fresh
  })
}

const decodeTime = S.decodeUnknownOption(S.DateTimeUtcFromString)
const decodeDigest = S.decodeUnknownOption(Sha256PrefixedDigest)

const headQuads = (iris: NanopubIris): ReadonlyArray<Rdf.Quad> => {
  const publication = node(iris.publication)
  return [
    quadIn({ subject: publication, predicate: V.type, object: V.Nanopublication, graph: iris.head }),
    quadIn({ subject: publication, predicate: V.hasAssertion, object: node(iris.assertion), graph: iris.head }),
    quadIn({ subject: publication, predicate: V.hasProvenance, object: node(iris.provenance), graph: iris.head }),
    quadIn({ subject: publication, predicate: V.hasPublicationInfo, object: node(iris.pubinfo), graph: iris.head })
  ]
}

const assertionQuad = (parts: {
  readonly iris: NanopubIris
  readonly claim: Rdf.NamedNode
  readonly coreText: string
}): Rdf.Quad =>
  quadIn({
    subject: parts.claim,
    predicate: V.coreJson,
    object: Rdf.Literal.typed(parts.coreText, json),
    graph: parts.iris.assertion
  })

const provenanceQuads = (parts: {
  readonly iris: NanopubIris
  readonly generatedBy: ActivityId
  readonly agent: IRI
}): ReadonlyArray<Rdf.Quad> => [
  quadIn({
    subject: node(parts.iris.assertion),
    predicate: V.wasGeneratedBy,
    object: node(instanceIri(parts.generatedBy)),
    graph: parts.iris.provenance
  }),
  quadIn({
    subject: node(parts.iris.assertion),
    predicate: V.wasAttributedTo,
    object: node(parts.agent),
    graph: parts.iris.provenance
  })
]

const pubinfoQuads = (parts: {
  readonly iris: NanopubIris
  readonly metadata: PublicationMetadata
}): ReadonlyArray<Rdf.Quad> => {
  const publication = node(parts.iris.publication)
  const graph = parts.iris.pubinfo
  return A.appendAll(
    [
      quadIn({ subject: publication, predicate: V.publisher, object: node(parts.metadata.publisher), graph }),
      quadIn({
        subject: publication,
        predicate: V.created,
        object: Rdf.Literal.typed(DateTime.formatIso(parts.metadata.publishedAt), xsdDateTime),
        graph
      })
    ],
    parts.metadata.sourceDigest.pipe(
      A.fromOption,
      A.map((digest) =>
        quadIn({ subject: publication, predicate: V.sourceDigest, object: Rdf.Literal.typed(digest, xsdString), graph })
      )
    )
  )
}

const single = <A>(values: ReadonlyArray<A>): O.Option<A> => (A.length(values) === 1 ? A.head(values) : O.none())

const objectsOf = (read: {
  readonly quads: ReadonlyArray<Rdf.Quad>
  readonly predicate: Rdf.NamedNode
}): ReadonlyArray<Rdf.ObjectTerm> =>
  A.map(
    A.filter(read.quads, (q) => q.predicate.value === read.predicate.value),
    (q) => q.object
  )

const literalValue = (value: Rdf.ObjectTerm): O.Option<string> =>
  Rdf.Literal.is(value) ? O.some(value.value) : O.none()

const readSourceDigest = (digests: ReadonlyArray<Rdf.ObjectTerm>): O.Option<O.Option<Sha256PrefixedDigest>> =>
  A.isReadonlyArrayEmpty(digests)
    ? O.some(O.none())
    : pipe(single(digests), O.flatMap(literalValue), O.flatMap(decodeDigest), O.map(O.some))

const readMetadata = (quads: ReadonlyArray<Rdf.Quad>): O.Option<PublicationMetadata> =>
  O.map(
    O.all({
      publisher: pipe(
        single(objectsOf({ quads, predicate: V.publisher })),
        O.filter(Rdf.NamedNode.is),
        O.map((publisher) => IRI.make(publisher.value))
      ),
      publishedAt: pipe(
        single(objectsOf({ quads, predicate: V.created })),
        O.flatMap(literalValue),
        O.flatMap(decodeTime)
      ),
      sourceDigest: readSourceDigest(objectsOf({ quads, predicate: V.sourceDigest }))
    }),
    PublicationMetadata.make
  )

const sameTerm: Equivalence.Equivalence<Rdf.Term> = Equivalence.mapInput(Equivalence.String, Rdf.serializeTerm)

const refusal = <A = never>(reason: NanopubRefusal): Result.Result<A, NanopubRefusal> => Result.fail(reason)

const refuseUnless = (check: {
  readonly ok: boolean
  readonly reason: NanopubRefusal
}): Result.Result<void, NanopubRefusal> => (check.ok ? Result.void : refusal(check.reason))

const namedOr = (check: {
  readonly term: Rdf.Term
  readonly reason: NanopubRefusal
}): Result.Result<Rdf.NamedNode, NanopubRefusal> =>
  Rdf.NamedNode.is(check.term) ? Result.succeed(check.term) : refusal(check.reason)

const singleOr = <A>(check: {
  readonly values: ReadonlyArray<A>
  readonly reason: NanopubRefusal
}): Result.Result<A, NanopubRefusal> => Result.fromOption(single(check.values), () => check.reason)

const headEdge = (read: {
  readonly headEdges: ReadonlyArray<Rdf.Quad>
  readonly predicate: Rdf.NamedNode
}): Result.Result<IRI, NanopubRefusal> => {
  const targets = A.dedupeWith(objectsOf({ quads: read.headEdges, predicate: read.predicate }), sameTerm)
  return O.match(single(targets), {
    onNone: () =>
      refusal(
        A.isReadonlyArrayEmpty(targets) ? NanopubRefusal.Enum.MissingHeadEdge : NanopubRefusal.Enum.HeadCardinality
      ),
    onSome: (target) =>
      Rdf.NamedNode.is(target)
        ? Result.succeed(IRI.make(target.value))
        : refusal(Rdf.BlankNode.is(target) ? NanopubRefusal.Enum.BlankGraphName : NanopubRefusal.Enum.MissingHeadEdge)
  })
}

const distinctTerms = (terms: ReadonlyArray<Rdf.Term>): ReadonlyArray<Rdf.Term> => A.dedupeWith(terms, sameTerm)

const locateIris = (quads: ReadonlyArray<Rdf.Quad>): Result.Result<NanopubIris, NanopubRefusal> =>
  Result.gen(function* () {
    yield* refuseUnless({
      ok: !A.some(quads, (q) => Rdf.BlankNode.is(q.graph)),
      reason: NanopubRefusal.Enum.BlankGraphName
    })
    const typed = A.filter(quads, isPublicationType)
    const subject = yield* singleOr({
      values: distinctTerms(A.map(typed, (q) => q.subject)),
      reason: NanopubRefusal.Enum.PublicationCount
    })
    const publication = yield* namedOr({ term: subject, reason: NanopubRefusal.Enum.BlankPublication })
    const headGraph = yield* singleOr({
      values: distinctTerms(A.map(typed, (q) => q.graph)),
      reason: NanopubRefusal.Enum.GraphMixing
    })
    const head = (yield* namedOr({ term: headGraph, reason: NanopubRefusal.Enum.DefaultGraph })).value
    const headEdges = A.filter(quads, (q) => q.graph.value === head && q.subject.value === publication.value)
    const edges = yield* Result.all({
      assertion: headEdge({ headEdges, predicate: V.hasAssertion }),
      provenance: headEdge({ headEdges, predicate: V.hasProvenance }),
      pubinfo: headEdge({ headEdges, predicate: V.hasPublicationInfo })
    })
    const iris = NanopubIris.make({
      publication: IRI.make(publication.value),
      head: IRI.make(head),
      assertion: edges.assertion,
      provenance: edges.provenance,
      pubinfo: edges.pubinfo
    })
    const names = [iris.publication, iris.head, iris.assertion, iris.provenance, iris.pubinfo]
    yield* refuseUnless({
      ok: HashSet.size(HashSet.fromIterable(names)) === A.length(names),
      reason: NanopubRefusal.Enum.GraphCollision
    })
    return iris
  })

const graphRoles = (iris: NanopubIris): HashMap.HashMap<string, GraphRole> =>
  HashMap.make(
    [iris.head, GraphRole.Enum.head],
    [iris.assertion, GraphRole.Enum.assertion],
    [iris.provenance, GraphRole.Enum.provenance],
    [iris.pubinfo, GraphRole.Enum.pubinfo]
  )

interface Placed {
  readonly profile: ReadonlyArray<Rdf.Quad>
  readonly inRole: (role: GraphRole) => ReadonlyArray<Rdf.Quad>
}

const placeProfile = (read: {
  readonly quads: ReadonlyArray<Rdf.Quad>
  readonly iris: NanopubIris
}): Result.Result<Placed, NanopubRefusal> =>
  Result.gen(function* () {
    const roles = graphRoles(read.iris)
    const placed = A.getSomes(
      A.map(read.quads, (q) =>
        O.map(O.all([HashMap.get(roles, q.graph.value), profileHome(q)]), ([role, home]) => ({ quad: q, role, home }))
      )
    )
    yield* refuseUnless({
      ok: !A.some(placed, ({ role, home }) => role !== home),
      reason: NanopubRefusal.Enum.GraphMixing
    })
    const profile = dedupeQuads(A.map(placed, ({ quad }) => quad))
    const inRole = (role: GraphRole): ReadonlyArray<Rdf.Quad> =>
      A.filter(profile, (q) => roles.pipe(HashMap.get(q.graph.value), O.contains(role)))
    yield* refuseUnless({
      ok: Eq.equals(keyOf(inRole(GraphRole.Enum.head)), keyOf(headQuads(read.iris))),
      reason: NanopubRefusal.Enum.HeadCardinality
    })
    return { profile, inRole }
  })

interface ClaimAssertion {
  readonly quad: Rdf.Quad
  readonly node: Rdf.NamedNode
  readonly text: string
}

const claimAssertion = (assertions: ReadonlyArray<Rdf.Quad>): Result.Result<ClaimAssertion, NanopubRefusal> =>
  Result.gen(function* () {
    const claimQuad = yield* singleOr({ values: assertions, reason: NanopubRefusal.Enum.InvalidCore })
    const claimNode = yield* namedOr({ term: claimQuad.subject, reason: NanopubRefusal.Enum.InvalidCore })
    const text = yield* Result.fromOption(literalValue(claimQuad.object), () => NanopubRefusal.Enum.InvalidCore)
    return { quad: claimQuad, node: claimNode, text }
  })

const publicationMetadata = (read: {
  readonly iris: NanopubIris
  readonly pubinfo: ReadonlyArray<Rdf.Quad>
}): Result.Result<PublicationMetadata, NanopubRefusal> =>
  readMetadata(read.pubinfo).pipe(
    Result.fromOption(() => NanopubRefusal.Enum.InvalidPublicationMetadata),
    Result.flatMap((metadata) =>
      Eq.equals(keyOf(read.pubinfo), keyOf(pubinfoQuads({ iris: read.iris, metadata })))
        ? Result.succeed(metadata)
        : refusal(NanopubRefusal.Enum.InvalidPublicationMetadata)
    )
  )

class AssertedByJson extends S.Opaque<AssertedByJson, { readonly brand: unique symbol }>()(
  S.Struct({
    assertedBy: S.Json.pipe(S.annotateKey({ description: "The encoded asserting agent." }))
  }).pipe($I.annotate("AssertedByJson", { description: "The asserting agent read from an encoded claim core." }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

/**
 * Bind the nanopublication profile to an owner's claim core.
 *
 * **Details**
 *
 * The binding is the owner's claim vocabulary: its `identity` and its `ClaimCore`. `encode` takes a checked claim
 * record and explicit publication metadata and refuses a record whose key does not re-mint from its core. The
 * owner core must encode to an object with an `assertedBy` field, the asserting agent the provenance graph names.
 * `decode` returns an accepted publication with its residual, a well-formed publication under foreign names, or a
 * refusal, each with the original input where it is not accepted. `normalize` returns the accepted profile quads
 * sorted and deduplicated, or the same foreign or refused value.
 *
 * **Example** (Binding the codec to an owner core)
 *
 * ```ts
 * import { makeClaimCore } from "@beep/epistemics/ClaimCoreSchema"
 * import { makeNanopubCodec } from "@beep/epistemics/rdf/NanopubCodec"
 * import * as Identity from "@beep/identity/Identity"
 * import * as S from "effect/Schema"
 *
 * const binding = makeClaimCore({
 *   identity: Identity.make("@beep/scratch"),
 *   proposition: S.NonEmptyString,
 *   ids: {
 *     logicalKey: (text: string) => text,
 *     scope: S.NonEmptyString,
 *     principal: S.NonEmptyString,
 *     action: S.NonEmptyString,
 *     revision: S.NonEmptyString
 *   }
 * })
 * typeof makeNanopubCodec({ binding }).decode // => "function"
 * ```
 *
 * @category constructors
 */
export const makeNanopubCodec = <
  CoreCodec extends Parameters<typeof makeClaimArrows>[0]["ClaimCore"] & {
    readonly Encoded: { readonly assertedBy: unknown }
  }
>(options: {
  readonly binding: { readonly identity: SchemaIdentity; readonly ClaimCore: CoreCodec }
}) => {
  const { identity, ClaimCore } = options.binding
  const { ClaimRecord } = makeClaimRecords({ identity, core: ClaimCore })
  type Core = CoreCodec["Type"]
  class NanopubPublication extends S.Opaque<NanopubPublication, { readonly brand: unique symbol }>()(
    S.Struct({
      record: ClaimRecord.pipe(S.annotateKey({ description: "The checked claim record." })),
      metadata: PublicationMetadata
    }).pipe(
      $I.annotate("NanopubPublication", {
        description: "A checked claim record and the explicit metadata of its publication."
      })
    )
  ) {}
  class NanopubAccepted extends S.Opaque<NanopubAccepted, { readonly brand: unique symbol }>()(
    S.TaggedStruct("Accepted", {
      accepted: NanopubPublication.pipe(S.annotateKey({ description: "The accepted publication." })),
      publication: NanopubId.pipe(S.annotateKey({ description: "The recomputed publication id." })),
      residual: Rdf.Dataset.pipe(S.annotateKey({ description: "The quads outside the profile." }))
    }).pipe(
      $I.annotate("NanopubAccepted", {
        description: "An accepted profile publication, its recomputed id and the quads outside the profile."
      })
    )
  ) {}
  const NanopubDecodeResult = S.Union([NanopubAccepted, NanopubForeign, NanopubRefused]).pipe(
    identity.annotate("NanopubDecodeResult", {
      description: "An accepted publication, a foreign publication or a refusal."
    }),
    S.toTaggedUnion("_tag")
  )
  interface ProfileRead {
    readonly accepted: NanopubPublication
    readonly publication: NanopubId
    readonly profile: ReadonlyArray<Rdf.Quad>
    readonly residual: Rdf.Dataset
  }
  interface Canonical {
    readonly text: string
    readonly claim: ClaimId
    readonly agent: IRI
  }
  const CoreJson = S.toCodecJson(ClaimCore).pipe(
    withStatics((schema) => ({
      encodeEffect: S.encodeEffect(schema),
      FromJson: S.fromJsonString(schema).pipe(
        withStatics((json) => ({ decodeUnknownEffect: S.decodeUnknownEffect(json) }))
      )
    }))
  )
  const canonical = Effect.fnUntraced(function* (
    core: Core
  ): Effect.fn.Return<Canonical, PreimageMintError, Digest.Digest> {
    const encoded = yield* CoreJson.encodeEffect(core)
    const text = yield* JsoncFingerprint.canonicalize(encoded)
    const claimHash = yield* ClaimPreimage.mint([encoded])
    const { assertedBy } = yield* AssertedByJson.decodeUnknownEffect(encoded)
    const agentHash = yield* NanopubAgentPreimage.mint([assertedBy])
    return { text, claim: ClaimId.make(claimHash), agent: instanceIri(agentHash) }
  })

  const encode = Effect.fn("NanopubCodec.encode")(function* (
    publication: NanopubPublication
  ): Effect.fn.Return<Rdf.Dataset, PreimageMintError | ClaimCoreInvalid, Digest.Digest> {
    const { record, metadata } = publication
    const { text, claim, agent } = yield* canonical(record.core)
    if (!Eq.equals(claim, record.claim)) return yield* ClaimCoreInvalid.make({ reason: "KeyMismatch" })
    const id = yield* mintNanopubId(claim, metadata)
    const iris = nanopubIris(id)
    return Rdf.makeDataset(
      A.flatten([
        headQuads(iris),
        [assertionQuad({ iris, claim: node(instanceIri(claim)), coreText: text })],
        provenanceQuads({ iris, generatedBy: record.core.generatedBy, agent }),
        pubinfoQuads({ iris, metadata })
      ])
    )
  })

  const readNative = Effect.fnUntraced(function* (read: {
    readonly input: Rdf.Dataset
    readonly quads: ReadonlyArray<Rdf.Quad>
    readonly iris: NanopubIris
    readonly native: NanopubId
  }): Effect.fn.Return<ProfileRead, NanopubRefusal | PreimageMintError, Digest.Digest> {
    const { iris, native, quads } = read
    yield* Effect.fromResult(
      refuseUnless({
        ok: NanopubIris.equivalence(iris, nanopubIris(native)),
        reason: NanopubRefusal.Enum.WrongDerivedIri
      })
    )
    const { profile, inRole } = yield* Effect.fromResult(placeProfile({ quads, iris }))
    const assertion = yield* Effect.fromResult(claimAssertion(inRole(GraphRole.Enum.assertion)))
    const { core, checked } = yield* checkedCore({ iris, assertion })
    yield* Effect.fromResult(
      refuseUnless({
        ok: O.contains(instanceHash(IRI.make(assertion.node.value)), checked.claim),
        reason: NanopubRefusal.Enum.CoreHashMismatch
      })
    )
    yield* Effect.fromResult(checkProvenance({ iris, core, checked, provenance: inRole(GraphRole.Enum.provenance) }))
    const metadata = yield* Effect.fromResult(publicationMetadata({ iris, pubinfo: inRole(GraphRole.Enum.pubinfo) }))
    const recomputed = yield* mintNanopubId(checked.claim, metadata)
    yield* Effect.fromResult(
      refuseUnless({ ok: Eq.equals(recomputed, native), reason: NanopubRefusal.Enum.StalePublicationId })
    )
    const consumed = keyOf(profile)
    return {
      accepted: NanopubPublication.make({ record: ClaimRecord.make({ claim: checked.claim, core }), metadata }),
      publication: native,
      profile,
      residual: Rdf.makeDataset(A.filter(quads, (q) => !HashSet.has(consumed, Rdf.serializeQuad(q))))
    }
  })

  const checkedCore = Effect.fnUntraced(function* (read: {
    readonly iris: NanopubIris
    readonly assertion: ClaimAssertion
  }): Effect.fn.Return<
    { readonly core: Core; readonly checked: Canonical },
    NanopubRefusal | PreimageMintError,
    Digest.Digest
  > {
    const core = yield* CoreJson.FromJson.decodeUnknownEffect(read.assertion.text).pipe(
      Effect.mapError(() => NanopubRefusal.Enum.InvalidCore)
    )
    const checked = yield* canonical(core)
    const expected = assertionQuad({ iris: read.iris, claim: read.assertion.node, coreText: checked.text })
    yield* Effect.fromResult(
      refuseUnless({
        ok: Rdf.serializeQuad(expected) === Rdf.serializeQuad(read.assertion.quad),
        reason: NanopubRefusal.Enum.InvalidCore
      })
    )
    return { core, checked }
  })

  const checkProvenance = (read: {
    readonly iris: NanopubIris
    readonly core: Core
    readonly checked: Canonical
    readonly provenance: ReadonlyArray<Rdf.Quad>
  }): Result.Result<void, NanopubRefusal> =>
    refuseUnless({
      ok: Eq.equals(
        keyOf(read.provenance),
        keyOf(provenanceQuads({ iris: read.iris, generatedBy: read.core.generatedBy, agent: read.checked.agent }))
      ),
      reason: NanopubRefusal.Enum.ProvenanceMismatch
    })

  const readForeign = Effect.fnUntraced(function* (read: {
    readonly input: Rdf.Dataset
    readonly quads: ReadonlyArray<Rdf.Quad>
    readonly iris: NanopubIris
  }): Effect.fn.Return<NanopubForeign, NanopubRefusal | PreimageMintError, Digest.Digest> {
    const { iris, quads } = read
    const { inRole } = yield* Effect.fromResult(placeProfile({ quads, iris }))
    const assertion = yield* Effect.fromResult(claimAssertion(inRole(GraphRole.Enum.assertion)))
    const { core, checked } = yield* checkedCore({ iris, assertion })
    yield* Effect.fromResult(checkProvenance({ iris, core, checked, provenance: inRole(GraphRole.Enum.provenance) }))
    yield* Effect.fromResult(publicationMetadata({ iris, pubinfo: inRole(GraphRole.Enum.pubinfo) }))
    return NanopubForeign.make({ publication: iris.publication, input: read.input })
  })

  const readProfile = Effect.fnUntraced(function* (
    input: Rdf.Dataset
  ): Effect.fn.Return<ProfileRead | NanopubForeign, NanopubRefusal | PreimageMintError, Digest.Digest> {
    const quads = A.fromIterable(input.quads)
    const iris = yield* Effect.fromResult(locateIris(quads))
    return yield* instanceHash(iris.publication).pipe(
      O.map(NanopubId.make),
      O.match({
        onNone: () => readForeign({ input, quads, iris }),
        onSome: (
          native
        ): Effect.Effect<ProfileRead | NanopubForeign, NanopubRefusal | PreimageMintError, Digest.Digest> =>
          readNative({ input, quads, iris, native })
      })
    )
  })

  const read = (
    input: Rdf.Dataset
  ): Effect.Effect<ProfileRead | NanopubForeign | NanopubRefused, PreimageMintError, Digest.Digest> =>
    readProfile(input).pipe(
      Effect.catchIf(NanopubRefusal.is, (reason) => Effect.succeed(NanopubRefused.make({ reason, input })))
    )

  const isRead = (reading: ProfileRead | NanopubForeign | NanopubRefused): reading is ProfileRead =>
    "profile" in reading

  const decode = Effect.fn("NanopubCodec.decode")(function* (
    input: Rdf.Dataset
  ): Effect.fn.Return<NanopubAccepted | NanopubForeign | NanopubRefused, PreimageMintError, Digest.Digest> {
    const reading = yield* read(input)
    return isRead(reading)
      ? NanopubAccepted.make({
          accepted: reading.accepted,
          publication: reading.publication,
          residual: reading.residual
        })
      : reading
  })

  const normalize = Effect.fn("NanopubCodec.normalize")(function* (
    input: Rdf.Dataset
  ): Effect.fn.Return<NanopubNormalizeResult, PreimageMintError, Digest.Digest> {
    const reading = yield* read(input)
    return isRead(reading)
      ? NanopubNormalized.make({ dataset: Rdf.makeDataset(reading.profile), residual: reading.residual })
      : reading
  })

  return { NanopubPublication, NanopubAccepted, NanopubDecodeResult, encode, decode, normalize }
}
