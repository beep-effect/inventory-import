/**
 * Historical claim imports that retain their old namespace without inventing core provenance.
 *
 * **Details**
 *
 * An imported row keeps its original ledger and identifier. It names the creation facts it cannot prove, and it has
 * no claim id: a materialization link maps it to a native claim explicitly.
 *
 * @packageDocumentation
 */

import * as HashSet from "effect/HashSet"
import * as S from "effect/Schema"

import { CanonicalHashSet } from "@beep/schema/CanonicalHashSet"
import { ContentHash } from "@beep/schema/ContentHash"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { ValidTime } from "./Claim/ClaimModel.ts"
import { ClaimId } from "./ClaimCore.schema.ts"
import type { FieldSchema, SchemaIdentity } from "./Factory/FactoryModel.ts"
import { KnowledgeInterval } from "./KnowledgeInterval/KnowledgeIntervalModel.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * The original identifier namespace of an imported row.
 *
 * **Details**
 *
 * The members are the namespace names the historical ledgers stored, so they keep their stored spelling.
 *
 * **Example** (Identifying a knowledge-ledger import)
 *
 * ```ts
 * import { ClaimImportLedger } from "@beep/epistemics/ClaimImport"
 *
 * ClaimImportLedger.is.kb("kb") // => true
 * ```
 *
 * @see {@link ClaimImportLedger.Encoded} for the input alternatives `"kb"` and `"holds"`
 * @category models
 */
// literal-case: the namespace names historical ledgers stored
export const ClaimImportLedger = LiteralKit(["kb", "holds"]).pipe(
  $I.annotate("ClaimImportLedger", { description: "The original identifier namespace of an imported row." })
)

export type ClaimImportLedger = typeof ClaimImportLedger.Type

export declare namespace ClaimImportLedger {
  /**
   * Encoded representation of {@link ClaimImportLedger}.
   *
   * @see {@link ClaimImportLedger} for the schema that distinguishes the cases `"kb"` and `"holds"`
   * @category models
   */
  export type Encoded = "kb" | "holds"
}

/**
 * Unproved core provenance in a historical import.
 *
 * **Details**
 *
 * Each member names a field of a native claim core that an old envelope cannot establish merely by decoding.
 *
 * **Example** (Recognizing missing native generation)
 *
 * ```ts
 * import { MissingClaimCreationFact } from "@beep/epistemics/ClaimImport"
 *
 * MissingClaimCreationFact.is.generatedBy("generatedBy") // => true
 * ```
 *
 * @see {@link MissingClaimCreationFact.Encoded} for the input alternatives including `"scope"` and `"generatedBy"`
 * @category models
 */
// literal-case: each member mirrors a claim core property name
export const MissingClaimCreationFact = LiteralKit(["scope", "generatedBy", "assertedBy", "supportAtCreation"]).pipe(
  $I.annotate("MissingClaimCreationFact", { description: "Unproved core provenance in a historical import." })
)

export type MissingClaimCreationFact = typeof MissingClaimCreationFact.Type

export declare namespace MissingClaimCreationFact {
  /**
   * Encoded representation of {@link MissingClaimCreationFact}.
   *
   * @see {@link MissingClaimCreationFact} for the schema that distinguishes the cases including `"scope"` and `"generatedBy"`
   * @category models
   */
  export type Encoded = "scope" | "generatedBy" | "assertedBy" | "supportAtCreation"
}

/**
 * An explicit historical or native claim namespace.
 *
 * **Details**
 *
 * References distinguish historical namespaces even when an old identifier resembles a hash.
 *
 * **Example** (Retaining a historical hold reference)
 *
 * ```ts
 * import { ClaimReference } from "@beep/epistemics/ClaimImport"
 *
 * ClaimReference.cases.Imported.make({ ledger: "holds", oldId: "synthetic@1" }).ledger // => "holds"
 * ```
 *
 * @see {@link ClaimReference.Encoded} for the input alternatives `Imported.Encoded` and `Native.Encoded`
 * @see {@link ClaimImportLedger} for the possible sources of an imported claim
 * @category models
 */
export const ClaimReference = S.TaggedUnion({
  Imported: { ledger: ClaimImportLedger, oldId: S.NonEmptyString },
  Native: { claim: ClaimId }
}).pipe($I.annotate("ClaimReference", { description: "An explicit historical or native claim namespace." }))

export type ClaimReference = typeof ClaimReference.Type

export declare namespace ClaimReference {
  /**
   * A reference into a historical ledger.
   *
   * @category models
   */
  export type Imported = Extract<ClaimReference, { readonly _tag: "Imported" }>
  /**
   * The wire representation of the `Imported` case of `ClaimReference` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Imported {
    /**
     * Encoded representation of {@link ClaimReference.Imported}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Imported"
      readonly ledger: ClaimImportLedger.Encoded
      readonly oldId: string
    }
  }
  /**
   * A reference to a native content-addressed claim.
   *
   * @category models
   */
  export type Native = Extract<ClaimReference, { readonly _tag: "Native" }>
  /**
   * The wire representation of the `Native` case of `ClaimReference` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Native {
    /**
     * Encoded representation of {@link ClaimReference.Native}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Native"
      readonly claim: `sha256:${string}`
    }
  }
  /**
   * Encoded representation of {@link ClaimReference}.
   *
   * @see {@link ClaimReference} for the schema that distinguishes the cases `Imported.Encoded` and `Native.Encoded`
   * @category models
   */
  export type Encoded = Imported.Encoded | Native.Encoded
}

/**
 * The key that frames a reference's namespace before indexing or comparing ledger links.
 *
 * **Details**
 *
 * An imported reference keys as `imported:<ledger>:<old id>` and a native one as `native:<claim>`, so a historical
 * identifier is never relabeled as a native claim.
 *
 * **Example** (Indexing a historical claim without relabeling it)
 *
 * ```ts
 * import { ClaimReference, claimReferenceKey } from "@beep/epistemics/ClaimImport"
 *
 * claimReferenceKey(ClaimReference.cases.Imported.make({ ledger: "kb", oldId: "claim-1" }))
 * // => "imported:kb:claim-1"
 * ```
 *
 * @category formatting
 */
export const claimReferenceKey = ClaimReference.match({
  Imported: ({ ledger, oldId }) => `imported:${ledger}:${oldId}`,
  Native: ({ claim }) => `native:${claim}`
})

/**
 * An explicit import-to-core mapping, never an id cast.
 *
 * **Details**
 *
 * A checked materialization link preserves both the historical and the content-addressed identity.
 *
 * **Example** (Inspecting the mapping's namespaces)
 *
 * ```ts
 * import { ClaimImportLink } from "@beep/epistemics/ClaimImport"
 *
 * "ledger" in ClaimImportLink.fields // => true
 * ```
 *
 * @see {@link ClaimImportLink.Encoded} for fields such as `ledger` and `oldId`
 * @category models
 */
export class ClaimImportLink extends S.Opaque<ClaimImportLink, { readonly brand: unique symbol }>()(
  S.Struct({
    ledger: ClaimImportLedger.pipe(S.annotateKey({ description: "The ledger the historical identifier belongs to." })),
    oldId: S.NonEmptyString.pipe(S.annotateKey({ description: "The identifier in its historical ledger." })),
    payloadDigest: ContentHash.pipe(S.annotateKey({ description: "The digest of the retained historical line." })),
    claim: ClaimId.pipe(S.annotateKey({ description: "The native claim the row materializes as." }))
  }).pipe($I.annotate("ClaimImportLink", { description: "An explicit import-to-core mapping, never an id cast." }))
) {}

export declare namespace ClaimImportLink {
  /**
   * Encoded representation of {@link ClaimImportLink}.
   *
   * @see {@link ClaimImportLink} for the schema that checks fields such as `ledger` and `oldId`
   * @category models
   */
  export interface Encoded {
    readonly ledger: ClaimImportLedger.Encoded
    readonly oldId: string
    readonly payloadDigest: `sha256:${string}`
    readonly claim: `sha256:${string}`
  }
}

const atLeastOneFact = (facts: HashSet.HashSet<MissingClaimCreationFact>): string | undefined =>
  HashSet.size(facts) > 0 ? undefined : "Expected at least one missing claim creation fact."

/**
 * Bind retained historical facts to an owner's proposition, review and observation codecs.
 *
 * **Details**
 *
 * The original line remains in its append-only store, and its digest identifies those bytes. The projection has no
 * claim id and cannot satisfy a native core or admission decoder. `identity` names the projection. Its `version` is
 * the stored line format's stamp and keeps its stored spelling.
 *
 * **Example** (Binding a historical read projection)
 *
 * ```ts
 * import { makeClaimImport } from "@beep/epistemics/ClaimImport"
 * import * as Identity from "@beep/identity/Identity"
 * import * as S from "effect/Schema"
 *
 * const imported = makeClaimImport({
 *   identity: Identity.make("@beep/scratch"),
 *   ledger: "kb",
 *   proposition: S.NonEmptyString,
 *   review: S.NonEmptyString,
 *   signals: S.NonEmptyString
 * })
 * "oldId" in imported.fields // => true
 * ```
 *
 * @category constructors
 */
export const makeClaimImport = <
  const Ledger extends ClaimImportLedger,
  P extends FieldSchema<unknown, unknown>,
  R extends FieldSchema<unknown, unknown>,
  Signals extends FieldSchema<unknown, unknown>
>(options: {
  readonly identity: SchemaIdentity
  readonly ledger: Ledger
  readonly proposition: P
  readonly review: R
  readonly signals: Signals
}) => {
  const proposition: FieldSchema<P["Type"], P["Encoded"]> = options.proposition
  const review: FieldSchema<R["Type"], R["Encoded"]> = options.review
  const signals: FieldSchema<Signals["Type"], Signals["Encoded"]> = options.signals
  return S.Struct({
    // literal-case: the stored line format's version stamp
    version: S.tag("legacy-claim-import/v1"),
    ledger: S.tag(options.ledger),
    oldId: S.NonEmptyString,
    payloadDigest: ContentHash,
    proposition,
    logicalKey: S.NonEmptyString,
    originalKnowledge: KnowledgeInterval,
    validTime: ValidTime,
    supportRefs: S.Array(S.NonEmptyString),
    challengeRefs: S.Array(S.NonEmptyString),
    predecessor: S.OptionFromOptionalKey(S.NonEmptyString),
    review,
    signals,
    missingFacts: CanonicalHashSet(MissingClaimCreationFact).check(
      S.makeFilter(atLeastOneFact, {
        title: "NonEmptyMissingClaimCreationFacts",
        description: "A historical import names at least one creation fact it cannot prove."
      })
    )
  }).pipe(
    options.identity.annotate("LegacyClaimImported", {
      description: "Historical facts and explicit missing provenance; no native core is manufactured."
    })
  )
}
