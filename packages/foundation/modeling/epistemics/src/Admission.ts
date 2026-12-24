/**
 * Scoped admission arrows and the explicit trusted verification ports they read.
 *
 * **Details**
 *
 * Admission verifies a claim record, its actor, its trusted action binding, its native generation, any retraction it
 * clears, and every grounding receipt against current or selected-time text. Decoding grants no authority, and an
 * unavailable historical proof never establishes an admitted stance.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Digest from "effect/crypto/Digest"

import type { PreimageMintError } from "@beep/jsonc/Mint"
import { definePreimage } from "@beep/jsonc/Mint"
import { CanonicalHashSet } from "@beep/schema/CanonicalHashSet"
import { ActivityId, ContentHash, DomainTag } from "@beep/schema/ContentHash"
import { LiteralKit } from "@beep/schema/LiteralKit"
import type { Sha256PrefixedDigest } from "@beep/schema/Sha256"
import { Anchored, OccurrenceId, mintOccurrenceId } from "@beep/text/Occurrence"
import { SourceTextIdentity } from "@beep/text/SourceTextIdentity"
import { TextAnchorVerificationReceipt, VerifyTextAnchorInput, verifyTextAnchor } from "@beep/text/VerifiedTextAnchor"

import { ClaimId, Stance } from "./ClaimCore.schema.ts"
import { makeClaimArrows } from "./ClaimCore.ts"
import { ClaimLogEntry } from "./ClaimLog.schema.ts"
import { checkClaimLog, claimsAt, orphanedDerivations } from "./ClaimLog.ts"
import type { FieldSchema, SchemaIdentity } from "./Factory/FactoryModel.ts"
import { $I } from "./internal/identity.ts"

interface BindingView {
  readonly actor: string | number
  readonly action: string | number
  readonly revision: string | number
  readonly scope: string | number
}

interface TokenView extends BindingView {
  readonly issuedAt: DateTime.Utc
  readonly attestation: Sha256PrefixedDigest
}

interface AdmissionView extends BindingView {
  readonly claim: ClaimId
  readonly token: TokenView
  readonly grounding: A.NonEmptyReadonlyArray<TextAnchorVerificationReceipt>
  readonly at: DateTime.Utc
  readonly clearsRetraction: O.Option<ContentHash>
}

interface RetractionView {
  readonly claim: ClaimId
  readonly actor: string | number
  readonly reason: string
  readonly at: DateTime.Utc
}

interface StanceEventView {
  readonly claim: ClaimId
  readonly stance: Exclude<Stance, "Admitted">
  readonly at: DateTime.Utc
}

const BindingUnavailable = LiteralKit(["Missing", "Stale"]).pipe(
  $I.annotate("BindingUnavailable", {
    description: "Trusted action state is absent or no longer matches the exact revision."
  })
)

const TokenFailure = LiteralKit(["Binding", "Principal", "Future", "Unauthenticated"]).pipe(
  $I.annotate("TokenFailure", { description: "Sanitized token verification refusals." })
)

const BindingFailure = LiteralKit([
  "Missing",
  "Stale",
  "ClaimMismatch",
  "SetDigestMismatch",
  "ClearingMismatch",
  "MissingRetraction"
]).pipe($I.annotate("BindingFailure", { description: "Sanitized trusted claim-binding refusals." }))

/**
 * Only trusted immutable action state supplies this binding; a claimed digest alone grants nothing.
 *
 * **Details**
 *
 * A trusted action revision resolves exact claim membership, independently of caller metadata: one claim, a claim set
 * under its digest, or an unavailable binding with its reason.
 *
 * **Example** (Describing an absent trusted binding)
 *
 * ```ts
 * import { TrustedClaimBinding } from "@beep/epistemics/Admission"
 *
 * TrustedClaimBinding.cases.Unavailable.make({ reason: "Missing" })._tag // => "Unavailable"
 * ```
 *
 * @see {@link TrustedClaimBinding.Encoded} for the cases tagged `Claim` and `ClaimSet` among others
 * @category models
 */
export const TrustedClaimBinding = S.TaggedUnion({
  Claim: { claim: ClaimId, clearsRetraction: S.OptionFromOptionalKey(ContentHash) },
  ClaimSet: {
    digest: ContentHash,
    members: CanonicalHashSet(ClaimId),
    clearsRetraction: S.OptionFromOptionalKey(ContentHash)
  },
  Unavailable: { reason: BindingUnavailable }
}).pipe(
  $I.annotate("TrustedClaimBinding", {
    description: "Only trusted immutable action state supplies this binding; a claimed digest alone grants nothing."
  })
)

export type TrustedClaimBinding = typeof TrustedClaimBinding.Type

export declare namespace TrustedClaimBinding {
  /**
   * Encoded representation of {@link TrustedClaimBinding}.
   *
   * @see {@link TrustedClaimBinding} for the schema that checks the cases tagged `Claim` and `ClaimSet` among others
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "Claim"
        readonly claim: ClaimId.Encoded
        readonly clearsRetraction?: `sha256:${string}`
      }
    | {
        readonly _tag: "ClaimSet"
        readonly digest: `sha256:${string}`
        readonly members: ReadonlyArray<ClaimId.Encoded>
        readonly clearsRetraction?: `sha256:${string}`
      }
    | {
        readonly _tag: "Unavailable"
        readonly reason: "Missing" | "Stale"
      }
}

/**
 * Resolved canonical text or a sanitized expected refusal; unavailable history is explicitly unknown.
 *
 * **Details**
 *
 * The outcomes a source resolution may have under an already authorized scope.
 *
 * **Example** (Describing unavailable historical text)
 *
 * ```ts
 * import { SourceResolution } from "@beep/epistemics/Admission"
 *
 * SourceResolution.cases.Unavailable.make({})._tag // => "Unavailable"
 * ```
 *
 * @see {@link SourceResolution.Encoded} for the cases tagged `Resolved` and `Missing` among others
 * @category models
 */
export const SourceResolution = S.TaggedUnion({
  Resolved: { source: SourceTextIdentity, text: S.String },
  Missing: {},
  Stale: {},
  Ambiguous: {},
  Denied: {},
  Unavailable: {}
}).pipe(
  $I.annotate("SourceResolution", {
    description: "Resolved canonical text or a sanitized expected refusal; unavailable history is explicitly unknown."
  })
)

export type SourceResolution = typeof SourceResolution.Type

export declare namespace SourceResolution {
  /**
   * Encoded representation of {@link SourceResolution}.
   *
   * @see {@link SourceResolution} for the schema that checks the cases tagged `Resolved` and `Missing` among others
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "Resolved"
        readonly source: SourceTextIdentity.Encoded
        readonly text: string
      }
    | { readonly _tag: "Missing" }
    | { readonly _tag: "Stale" }
    | { readonly _tag: "Ambiguous" }
    | { readonly _tag: "Denied" }
    | { readonly _tag: "Unavailable" }
}

/**
 * Trusted native claim-generation facts; annotation generation times are not required.
 *
 * **Details**
 *
 * The native generating activity and its explicit end time.
 *
 * **Example** (Reading a generation's end)
 *
 * ```ts
 * import { GenerationFact } from "@beep/epistemics/Admission"
 * import { ActivityId } from "@beep/schema/ContentHash"
 * import * as DateTime from "effect/DateTime"
 * import * as Str from "effect/String"
 *
 * const fact = GenerationFact.make({
 *   activity: ActivityId.make(`sha256:${Str.repeat(64)("a")}`),
 *   at: DateTime.makeUnsafe(8)
 * })
 * DateTime.toEpochMillis(fact.at) // => 8
 * ```
 *
 * @see {@link GenerationFact.Encoded} for the `activity` and `at` fields
 * @category models
 */
export class GenerationFact extends S.Opaque<GenerationFact, { readonly brand: unique symbol }>()(
  S.Struct({
    activity: ActivityId.pipe(S.annotateKey({ description: "The native generating activity." })),
    at: S.DateTimeUtcFromMillis.pipe(S.annotateKey({ description: "When the generating activity ended." }))
  }).pipe(
    $I.annotate("GenerationFact", {
      description: "Trusted native claim-generation facts; annotation generation times are not required."
    })
  )
) {}

export declare namespace GenerationFact {
  /**
   * Encoded representation of {@link GenerationFact}.
   *
   * @see {@link GenerationFact} for the schema that checks the `activity` and `at` fields
   * @category models
   */
  export interface Encoded {
    readonly activity: `sha256:${string}`
    readonly at: number
  }
}

/**
 * A refusal creates no admission or record append and mutates no coordinate or signal.
 *
 * **Details**
 *
 * Expected admission refusals carry only identifiers, indexes and sanitized reasons.
 *
 * **Example** (Describing empty grounding)
 *
 * ```ts
 * import { AdmissionRefused } from "@beep/epistemics/Admission"
 * import { ClaimId } from "@beep/epistemics/ClaimCoreSchema"
 * import * as Str from "effect/String"
 *
 * const claim = ClaimId.make(`sha256:${Str.repeat(64)("a")}`)
 * AdmissionRefused.cases.EmptyGrounding.make({ claim })._tag // => "EmptyGrounding"
 * ```
 *
 * @see {@link AdmissionRefused.Encoded} for the cases tagged `EmptyGrounding` and `InvalidClaim` among others
 * @category models
 */
export const AdmissionRefused = S.TaggedUnion({
  EmptyGrounding: { claim: ClaimId },
  InvalidClaim: { claim: ClaimId },
  InvalidToken: { claim: ClaimId, reason: TokenFailure },
  InvalidBinding: { claim: ClaimId, reason: BindingFailure },
  DeniedScope: { claim: ClaimId },
  MissingGeneration: { claim: ClaimId },
  WrongClaimOccurrence: { claim: ClaimId, index: S.Natural, occurrence: OccurrenceId },
  GroundingInvalid: { claim: ClaimId, index: S.Natural },
  GroundingStale: { claim: ClaimId, index: S.Natural },
  GroundingMissing: { claim: ClaimId, index: S.Natural },
  GroundingAmbiguous: { claim: ClaimId, index: S.Natural },
  GroundingUnavailable: { claim: ClaimId, index: S.Natural }
}).pipe(
  $I.annotate("AdmissionRefused", {
    description: "A refusal creates no admission or record append and mutates no coordinate or signal."
  })
)

export type AdmissionRefused = typeof AdmissionRefused.Type

export declare namespace AdmissionRefused {
  /**
   * Encoded representation of {@link AdmissionRefused}.
   *
   * @see {@link AdmissionRefused} for the schema that checks the cases tagged `EmptyGrounding` and `InvalidClaim` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "EmptyGrounding"; readonly claim: ClaimId.Encoded }
    | { readonly _tag: "InvalidClaim"; readonly claim: ClaimId.Encoded }
    | {
        readonly _tag: "InvalidToken"
        readonly claim: ClaimId.Encoded
        readonly reason: "Binding" | "Principal" | "Future" | "Unauthenticated"
      }
    | {
        readonly _tag: "InvalidBinding"
        readonly claim: ClaimId.Encoded
        readonly reason:
          | "Missing"
          | "Stale"
          | "ClaimMismatch"
          | "SetDigestMismatch"
          | "ClearingMismatch"
          | "MissingRetraction"
      }
    | { readonly _tag: "DeniedScope"; readonly claim: ClaimId.Encoded }
    | { readonly _tag: "MissingGeneration"; readonly claim: ClaimId.Encoded }
    | {
        readonly _tag: "WrongClaimOccurrence"
        readonly claim: ClaimId.Encoded
        readonly index: number
        readonly occurrence: OccurrenceId.Encoded
      }
    | { readonly _tag: "GroundingInvalid"; readonly claim: ClaimId.Encoded; readonly index: number }
    | { readonly _tag: "GroundingStale"; readonly claim: ClaimId.Encoded; readonly index: number }
    | { readonly _tag: "GroundingMissing"; readonly claim: ClaimId.Encoded; readonly index: number }
    | { readonly _tag: "GroundingAmbiguous"; readonly claim: ClaimId.Encoded; readonly index: number }
    | { readonly _tag: "GroundingUnavailable"; readonly claim: ClaimId.Encoded; readonly index: number }
}

/**
 * Canonical immutable claim-set membership under a declared domain.
 *
 * **Details**
 *
 * A trusted claim-set binding names its members' digest; the arrows mint this preimage over the members and refuse a
 * binding whose digest differs.
 *
 * **Example** (Reading the membership version)
 *
 * ```ts
 * import { ClaimSetPreimage } from "@beep/epistemics/Admission"
 *
 * ClaimSetPreimage.domainTag // => "claim-set/v1"
 * ```
 *
 * @category models
 */
export const ClaimSetPreimage = definePreimage({
  domainTag: DomainTag.make("claim-set/v1"),
  schema: S.Tuple([CanonicalHashSet(ClaimId)]),
  golden: {
    preimage: [
      [
        "sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        "sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
      ]
    ],
    hash: ContentHash.make("sha256:b11588a0faf0111c170491cfebc99717f2508104c8b6b0358cb43b255f8ae40c")
  }
})

/**
 * The digest of the complete canonical encoded prior retraction, its actor, reason and time included.
 *
 * **Details**
 *
 * An admission that clears a retraction names this digest, so it clears exactly one prior retraction.
 *
 * **Example** (Reading the retraction version)
 *
 * ```ts
 * import { RetractionPreimage } from "@beep/epistemics/Admission"
 *
 * RetractionPreimage.domainTag // => "claim-retraction/v1"
 * ```
 *
 * @category models
 */
export const RetractionPreimage = definePreimage({
  domainTag: DomainTag.make("claim-retraction/v1"),
  schema: S.Tuple([S.Json]),
  golden: {
    preimage: [
      {
        claim: "sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        actor: "fixture",
        reason: "withdrawn",
        at: 2000
      }
    ],
    hash: ContentHash.make("sha256:7b0f5fe7853abd4054e2384e13ca5d34ef34a6163e9c8b15a557c826a01c2f99")
  }
})

/**
 * The explicit trusted authority and text ports an admission reads; infrastructure failures keep their typed error
 * channel.
 *
 * **Details**
 *
 * `authenticate` names the actor of a scope, `verifyToken` checks a token's attestation, `resolveBinding` reads the
 * trusted action state, `generation` reads a native generation, and `resolveCurrent` and `resolveAt` resolve a
 * grounding receipt's text now or at a selected time.
 *
 * @category models
 */
export interface AdmissionPorts<Admission extends AdmissionView = AdmissionView, E = never, R = never> {
  readonly authenticate: (scope: Admission["scope"]) => Effect.Effect<O.Option<Admission["actor"]>, E, R>
  readonly generation: (activity: ActivityId) => Effect.Effect<O.Option<GenerationFact>, E, R>
  readonly resolveAt: (request: {
    readonly scope: Admission["scope"]
    readonly receipt: TextAnchorVerificationReceipt
    readonly at: DateTime.Utc
  }) => Effect.Effect<SourceResolution, E, R>
  readonly resolveBinding: (request: {
    readonly actor: Admission["actor"]
    readonly action: Admission["action"]
    readonly revision: Admission["revision"]
    readonly scope: Admission["scope"]
  }) => Effect.Effect<TrustedClaimBinding, E, R>
  readonly resolveCurrent: (request: {
    readonly scope: Admission["scope"]
    readonly receipt: TextAnchorVerificationReceipt
  }) => Effect.Effect<SourceResolution, E, R>
  readonly verifyToken: (token: Admission["token"]) => Effect.Effect<boolean, E, R>
}

const IneligibleReason = LiteralKit([
  "NotSelected",
  "UnresolvedStance",
  "NotAdmitted",
  "UnverifiedAdmission",
  "DirectRetraction",
  "DerivedOrphan"
]).pipe(
  $I.annotate("IneligibleReason", {
    description: "Known reasons an immutable claim cannot qualify for outward use."
  })
)

type IneligibleReason = typeof IneligibleReason.Type

const UnknownReason = LiteralKit([
  "SnapshotUnavailable",
  "AmbiguousGrounding",
  "UncertainRetraction",
  "AuthorizationUnavailable"
]).pipe(
  $I.annotate("UnknownReason", {
    description: "Selected-time verification is incomplete and cannot grant eligibility."
  })
)

type UnknownReason = typeof UnknownReason.Type

/**
 * Descriptive eligibility after explicit verification, not an authenticated product capability.
 *
 * **Details**
 *
 * Eligibility is separate from stance and never stands in for a product capability.
 *
 * **Example** (Describing a claim that was not selected)
 *
 * ```ts
 * import { ClaimEligibility } from "@beep/epistemics/Admission"
 *
 * ClaimEligibility.cases.Ineligible.make({ reasons: ["NotSelected"] })._tag // => "Ineligible"
 * ```
 *
 * @see {@link ClaimEligibility.Encoded} for the cases tagged `Eligible` and `Ineligible` among others
 * @category models
 */
export const ClaimEligibility = S.TaggedUnion({
  Eligible: {},
  Ineligible: { reasons: S.NonEmptyArray(IneligibleReason) },
  Unknown: { reason: UnknownReason }
}).pipe(
  $I.annotate("ClaimEligibility", {
    description: "Descriptive eligibility after explicit verification, not an authenticated product capability."
  })
)

export type ClaimEligibility = typeof ClaimEligibility.Type

export declare namespace ClaimEligibility {
  /**
   * Encoded representation of {@link ClaimEligibility}.
   *
   * @see {@link ClaimEligibility} for the schema that checks the cases tagged `Eligible` and `Ineligible` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Eligible" }
    | {
        readonly _tag: "Ineligible"
        readonly reasons: readonly [IneligibleReason, ...ReadonlyArray<IneligibleReason>]
      }
    | {
        readonly _tag: "Unknown"
        readonly reason: UnknownReason
      }
}

/**
 * An explicit as-of projection; missing stance remains unresolved and unknown verification never passes.
 *
 * **Details**
 *
 * A selected-time stance and eligibility view, or an explicit refusal for an ambiguous stance or an invalid log.
 *
 * **Example** (Describing an invalid log)
 *
 * ```ts
 * import { ClaimViewResult } from "@beep/epistemics/Admission"
 * import { ClaimId } from "@beep/epistemics/ClaimCoreSchema"
 * import * as Str from "effect/String"
 *
 * const claim = ClaimId.make(`sha256:${Str.repeat(64)("a")}`)
 * ClaimViewResult.cases.InvalidLog.make({ claim })._tag // => "InvalidLog"
 * ```
 *
 * @see {@link ClaimViewResult.Encoded} for the cases tagged `Viewed` and `AmbiguousStance` among others
 * @category models
 */
export const ClaimViewResult = S.TaggedUnion({
  Viewed: {
    claim: ClaimId,
    asOf: S.DateTimeUtcFromMillis,
    stance: S.OptionFromOptionalKey(Stance),
    eligibility: ClaimEligibility,
    directRetraction: S.Boolean,
    orphan: S.Boolean
  },
  AmbiguousStance: { claim: ClaimId, at: S.DateTimeUtcFromMillis },
  InvalidLog: { claim: ClaimId }
}).pipe(
  $I.annotate("ClaimViewResult", {
    description:
      "An explicit as-of projection; missing stance remains unresolved and unknown verification never passes."
  })
)

export type ClaimViewResult = typeof ClaimViewResult.Type

export declare namespace ClaimViewResult {
  /**
   * Encoded representation of {@link ClaimViewResult}.
   *
   * @see {@link ClaimViewResult} for the schema that checks the cases tagged `Viewed` and `AmbiguousStance` among others
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "Viewed"
        readonly claim: ClaimId.Encoded
        readonly asOf: number
        readonly stance?: Stance.Encoded
        readonly eligibility: ClaimEligibility.Encoded
        readonly directRetraction: boolean
        readonly orphan: boolean
      }
    | { readonly _tag: "AmbiguousStance"; readonly claim: ClaimId.Encoded; readonly at: number }
    | { readonly _tag: "InvalidLog"; readonly claim: ClaimId.Encoded }
}

const CheckResult = S.TaggedUnion({
  Verified: { clearsRetraction: S.OptionFromOptionalKey(ContentHash) },
  Refused: { refusal: AdmissionRefused }
}).pipe(
  $I.annotate("CheckResult", {
    description: "Private verification output; no public decoder can supply it to an authority arrow."
  })
)

type CheckResult = typeof CheckResult.Type

class StanceSelection extends S.Opaque<StanceSelection, { readonly brand: unique symbol }>()(
  S.Struct({
    at: S.DateTimeUtcFromMillis.pipe(S.annotateKey({ description: "The latest observation time selected." })),
    stances: S.HashSet(Stance).pipe(S.annotateKey({ description: "The stances observed at that time." }))
  }).pipe(
    $I.annotate("StanceSelection", {
      description: "The latest compatible stance observations at an explicit selected time."
    })
  )
) {}

class StanceObservation extends S.Opaque<StanceObservation, { readonly brand: unique symbol }>()(
  S.Struct({
    at: S.DateTimeUtcFromMillis.pipe(S.annotateKey({ description: "When the stance was observed." })),
    stance: Stance.pipe(S.annotateKey({ description: "The observed stance." }))
  }).pipe(
    $I.annotate("StanceObservation", {
      description: "One authenticated admission stance or explicit non-authoritative stance event."
    })
  )
) {}

const sameProjection = S.toEquivalence(ClaimLogEntry)

const F = AdmissionRefused.cases

const isUnknown = (refusal: AdmissionRefused): boolean =>
  AdmissionRefused.guards.GroundingUnavailable(refusal) || AdmissionRefused.guards.GroundingAmbiguous(refusal)

const selectStance = (observations: ReadonlyArray<StanceObservation>): O.Option<StanceSelection> =>
  A.reduce(observations, O.none<StanceSelection>(), (state, observation) => {
    const reset = () =>
      O.some(StanceSelection.make({ at: observation.at, stances: HashSet.fromIterable<Stance>([observation.stance]) }))
    return O.match(state, {
      onNone: reset,
      onSome: (selected) =>
        Match.value(DateTime.Order(observation.at, selected.at)).pipe(
          Match.when(1, reset),
          Match.when(0, () =>
            O.some(
              StanceSelection.make({ at: selected.at, stances: HashSet.add(selected.stances, observation.stance) })
            )
          ),
          Match.orElse(() => state)
        )
    })
  })

const retractedClaims = (input: {
  readonly byDigest: HashMap.HashMap<ContentHash, { readonly claim: ClaimId }>
  readonly kept: (digest: ContentHash) => boolean
}): HashSet.HashSet<ClaimId> =>
  input.byDigest.pipe(
    HashMap.toEntries,
    A.filter(([digest]) => input.kept(digest)),
    A.map(([, record]) => record.claim),
    HashSet.fromIterable
  )

// A claim is viewed only when the caller's selection holds it and the log holds it at the view's instant.
const isSelectedAt = (view: {
  readonly claim: ClaimId
  readonly log: ReadonlyArray<ClaimLogEntry>
  readonly validSelection: HashSet.HashSet<ClaimId>
  readonly asOf: DateTime.Utc
}): boolean =>
  HashSet.has(view.validSelection, view.claim) &&
  A.some(claimsAt(view.log, view.asOf), (entry) => Eq.equals(entry.claim, view.claim))

// A claim is retracted, directly or through a derivation, when the retracted claims hold it or orphan it.
const isRetractedThrough = (lineage: {
  readonly claim: ClaimId
  readonly parents: HashMap.HashMap<ClaimId, HashSet.HashSet<ClaimId>>
  readonly retracted: HashSet.HashSet<ClaimId>
}): boolean =>
  HashSet.has(lineage.retracted, lineage.claim) ||
  lineage.parents.pipe(orphanedDerivations(lineage.retracted), HashSet.has(lineage.claim))

const stanceReasons = (facts: {
  readonly stance: O.Option<Stance>
  readonly unknown: O.Option<UnknownReason>
}): ReadonlyArray<IneligibleReason> =>
  O.match(facts.stance, {
    onNone: () => (O.isNone(facts.unknown) ? [IneligibleReason.Enum.UnresolvedStance] : []),
    onSome: (value) => (Stance.is.Admitted(value) ? [] : [IneligibleReason.Enum.NotAdmitted])
  })

const unresolvedEligibility = (facts: {
  readonly maybeDead: boolean
  readonly fresh: boolean
  readonly unknown: O.Option<UnknownReason>
}): ClaimEligibility => {
  if (facts.maybeDead) return ClaimEligibility.cases.Unknown.make({ reason: UnknownReason.Enum.UncertainRetraction })
  if (facts.fresh) return ClaimEligibility.cases.Eligible.make({})
  return O.match(facts.unknown, {
    onSome: (reason) => ClaimEligibility.cases.Unknown.make({ reason }),
    onNone: () => ClaimEligibility.cases.Ineligible.make({ reasons: [IneligibleReason.Enum.UnverifiedAdmission] })
  })
}

const eligibilityOf = (facts: {
  readonly stance: O.Option<Stance>
  readonly unknown: O.Option<UnknownReason>
  readonly directRetraction: boolean
  readonly orphan: boolean
  readonly maybeDead: boolean
  readonly fresh: boolean
}): ClaimEligibility =>
  A.match(
    A.appendAll(
      stanceReasons(facts),
      A.appendAll(
        facts.directRetraction ? [IneligibleReason.Enum.DirectRetraction] : [],
        facts.orphan ? [IneligibleReason.Enum.DerivedOrphan] : []
      )
    ),
    {
      onNonEmpty: (reasons) => ClaimEligibility.cases.Ineligible.make({ reasons }),
      onEmpty: () => unresolvedEligibility(facts)
    }
  )

const isAdmissionRefused = S.is(AdmissionRefused)

const refuse = (refusal: AdmissionRefused): Effect.Effect<never, AdmissionRefused> => Effect.fail(refusal)

const refuseUnless = (check: {
  readonly ok: boolean
  readonly refusal: () => AdmissionRefused
}): Effect.Effect<void, AdmissionRefused> => (check.ok ? Effect.void : Effect.fail(check.refusal()))

const tokenBound = (options: {
  readonly token: BindingView
  readonly actor: unknown
  readonly action: unknown
  readonly revision: unknown
  readonly scope: unknown
}): boolean =>
  Eq.equals(options.token.actor, options.actor) &&
  Eq.equals(options.token.action, options.action) &&
  Eq.equals(options.token.revision, options.revision) &&
  Eq.equals(options.token.scope, options.scope)

const groundingVerdict = (request: {
  readonly claim: ClaimId
  readonly receipt: TextAnchorVerificationReceipt
  readonly index: number
  readonly resolved: SourceResolution
}): Effect.Effect<void, AdmissionRefused, Digest.Digest> => {
  const { claim, index, receipt } = request
  return SourceResolution.match(request.resolved, {
    Resolved: (current) =>
      verifyTextAnchor(
        VerifyTextAnchorInput.make({
          expectedSource: receipt.source,
          source: current.source,
          sourceText: current.text,
          anchor: receipt.anchor
        })
      ).pipe(
        Effect.asVoid,
        Effect.mapError((): AdmissionRefused => F.GroundingStale.make({ claim, index }))
      ),
    Missing: () => refuse(F.GroundingMissing.make({ claim, index })),
    Stale: () => refuse(F.GroundingStale.make({ claim, index })),
    Ambiguous: () => refuse(F.GroundingAmbiguous.make({ claim, index })),
    Denied: () => refuse(F.DeniedScope.make({ claim })),
    Unavailable: () => refuse(F.GroundingUnavailable.make({ claim, index }))
  })
}

/**
 * Admission, revalidation and selected-time views bound to an owner's codecs and explicit ports.
 *
 * **Details**
 *
 * `identity` is the caller's composer, `ClaimCore` its core codec, and `Admission` and `Retraction` its record codecs.
 * The result holds `AdmissionResult` (an admission record or an expected refusal), `admit`, `revalidate`,
 * `revalidateAt` (a stored admission checked against the text at `snapshot`, or current text when it is none),
 * `retractionDigest` and `viewAt`.
 *
 * Selected views verify stored admissions at their admission time before observing stance. `viewAt` takes
 * `historicalPorts` for historical authority evidence; pass `ports` again when it does not differ from the selected
 * snapshot's. Decoding grants no authority, and unavailable historical proof cannot establish an admitted stance.
 * Selected-snapshot authorization and grounding govern eligibility independently.
 *
 * @category constructors
 */
export const makeAdmissionArrows = <
  CoreCodec extends Parameters<typeof makeClaimArrows>[0]["ClaimCore"],
  AdmissionCodec extends S.Top & {
    readonly Type: AdmissionView
    readonly DecodingServices: never
    readonly EncodingServices: never
  },
  RetractionCodec extends S.Top & {
    readonly Type: RetractionView
    readonly DecodingServices: never
    readonly EncodingServices: never
  }
>(binding: {
  readonly identity: SchemaIdentity
  readonly ClaimCore: CoreCodec
  readonly Admission: AdmissionCodec
  readonly Retraction: RetractionCodec
}) => {
  const core = makeClaimArrows({ identity: binding.identity, ClaimCore: binding.ClaimCore })
  type ClaimRecord = Parameters<typeof core.encodeClaimRecord>[0]
  type Admission = AdmissionCodec["Type"]
  type Retraction = RetractionCodec["Type"]
  // A declared schema keeps the decoded admission as its own make input, so the Admitted case is made from a decoded
  // admission. The result union is an in-memory data union, so its admission field is never encoded.
  const admission: FieldSchema<Admission, Admission, Admission> = S.declare<Admission>(
    binding.Admission.pipe(S.toType, S.is)
  )
  const AdmissionResult = S.TaggedUnion({ Admitted: { admission }, Refused: { refusal: AdmissionRefused } }).pipe(
    binding.identity.annotate("AdmissionResult", {
      description:
        "An admission record or expected refusal; neither schema decoding nor this data union constructs a product capability."
    })
  )
  type AdmissionResult = typeof AdmissionResult.Type
  const decodeAdmission = S.decodeUnknownEffect(S.toType(binding.Admission))
  const encodeRetraction = S.encodeEffect(S.toCodecJson(binding.Retraction))
  const retractionDigest = Effect.fn("ClaimAdmission.retractionDigest")(function* (
    record: Retraction
  ): Effect.fn.Return<ContentHash, PreimageMintError, Digest.Digest> {
    const encoded = yield* encodeRetraction(record)
    return yield* RetractionPreimage.mint([encoded])
  })
  interface Request<E, R> {
    readonly record: ClaimRecord
    readonly actor: Admission["actor"]
    readonly action: Admission["action"]
    readonly revision: Admission["revision"]
    readonly scope: Admission["scope"]
    readonly token: Admission["token"]
    readonly grounding: ReadonlyArray<TextAnchorVerificationReceipt>
    readonly at: DateTime.Utc
    readonly clears: O.Option<Retraction>
    readonly ports: AdmissionPorts<Admission, E, R>
  }
  type Resolve<E, R> = (receipt: TextAnchorVerificationReceipt) => Effect.Effect<SourceResolution, E, R>
  type Indexed = ReadonlyArray<readonly [TextAnchorVerificationReceipt, number]>
  interface Clearing {
    readonly clearsRetraction: O.Option<ContentHash>
  }
  const verifyRecord = Effect.fnUntraced(function* <E, R>(
    options: Request<E, R>
  ): Effect.fn.Return<void, AdmissionRefused, Digest.Digest> {
    const claim = options.record.claim
    yield* refuseUnless({
      ok: A.isReadonlyArrayNonEmpty(options.grounding),
      refusal: () => F.EmptyGrounding.make({ claim })
    })
    yield* core
      .encodeClaimRecord(options.record)
      .pipe(Effect.mapError((): AdmissionRefused => F.InvalidClaim.make({ claim })))
    yield* refuseUnless({
      ok: Eq.equals(options.record.core.scope, options.scope),
      refusal: () => F.DeniedScope.make({ claim })
    })
  })
  const verifyActor = Effect.fnUntraced(function* <E, R>(
    options: Request<E, R>
  ): Effect.fn.Return<void, E | AdmissionRefused, R> {
    const { token } = options
    const claim = options.record.claim
    const authenticated = yield* options.ports.authenticate(options.scope)
    if (O.isNone(authenticated)) return yield* refuse(F.DeniedScope.make({ claim }))
    yield* refuseUnless({
      ok: Eq.equals(authenticated.value, options.actor),
      refusal: () => F.InvalidToken.make({ claim, reason: TokenFailure.Enum.Principal })
    })
    yield* refuseUnless({
      ok: tokenBound(options),
      refusal: () => F.InvalidToken.make({ claim, reason: TokenFailure.Enum.Binding })
    })
    yield* refuseUnless({
      ok: !DateTime.isGreaterThan(token.issuedAt, options.at),
      refusal: () => F.InvalidToken.make({ claim, reason: TokenFailure.Enum.Future })
    })
    const authentic = yield* options.ports.verifyToken(token)
    yield* refuseUnless({
      ok: authentic,
      refusal: () => F.InvalidToken.make({ claim, reason: TokenFailure.Enum.Unauthenticated })
    })
  })
  const verifyClaimSet = Effect.fnUntraced(function* (check: {
    readonly claim: ClaimId
    readonly trusted: Extract<TrustedClaimBinding, { readonly _tag: "ClaimSet" }>
  }): Effect.fn.Return<void, AdmissionRefused, Digest.Digest> {
    const { claim, trusted } = check
    const digest = yield* ClaimSetPreimage.mint([trusted.members]).pipe(Effect.option)
    yield* refuseUnless({
      ok: O.contains(digest, trusted.digest),
      refusal: () => F.InvalidBinding.make({ claim, reason: BindingFailure.Enum.SetDigestMismatch })
    })
    yield* refuseUnless({
      ok: HashSet.has(trusted.members, claim),
      refusal: () => F.InvalidBinding.make({ claim, reason: BindingFailure.Enum.ClaimMismatch })
    })
  })
  const verifyBinding = Effect.fnUntraced(function* <E, R>(
    options: Request<E, R>
  ): Effect.fn.Return<Clearing, E | AdmissionRefused, R | Digest.Digest> {
    const claim = options.record.claim
    const trusted = yield* options.ports.resolveBinding({
      actor: options.actor,
      action: options.action,
      revision: options.revision,
      scope: options.scope
    })
    if (TrustedClaimBinding.guards.Unavailable(trusted))
      return yield* refuse(F.InvalidBinding.make({ claim, reason: trusted.reason }))
    yield* refuseUnless({
      ok: !TrustedClaimBinding.guards.Claim(trusted) || Eq.equals(trusted.claim, claim),
      refusal: () => F.InvalidBinding.make({ claim, reason: BindingFailure.Enum.ClaimMismatch })
    })
    if (TrustedClaimBinding.guards.ClaimSet(trusted)) yield* verifyClaimSet({ claim, trusted })
    return trusted
  })
  const verifyGeneration = Effect.fnUntraced(function* <E, R>(
    options: Request<E, R>
  ): Effect.fn.Return<void, E | AdmissionRefused, R> {
    const { generatedBy, knowledgeStart } = options.record.core
    const generation = yield* options.ports.generation(generatedBy)
    yield* refuseUnless({
      ok: O.exists(
        generation,
        (found) =>
          Eq.equals(found.activity, generatedBy) &&
          !DateTime.isGreaterThan(found.at, knowledgeStart) &&
          !DateTime.isGreaterThan(found.at, options.at)
      ),
      refusal: () => F.MissingGeneration.make({ claim: options.record.claim })
    })
  })
  const verifyClearing = Effect.fnUntraced(function* <E, R>(check: {
    readonly options: Request<E, R>
    readonly trusted: Clearing
  }): Effect.fn.Return<O.Option<ContentHash>, AdmissionRefused, Digest.Digest> {
    const { options, trusted } = check
    const claim = options.record.claim
    const mismatch = (): AdmissionRefused =>
      F.InvalidBinding.make({ claim, reason: BindingFailure.Enum.ClearingMismatch })
    if (O.isNone(options.clears)) return O.none<ContentHash>()
    const prior = options.clears.value
    yield* refuseUnless({
      ok: Eq.equals(prior.claim, claim) && DateTime.isLessThan(prior.at, options.at),
      refusal: mismatch
    })
    const digest = yield* retractionDigest(prior).pipe(Effect.mapError(mismatch))
    yield* refuseUnless({ ok: O.contains(trusted.clearsRetraction, digest), refusal: mismatch })
    return O.some(digest)
  })
  const verifyOccurrences = Effect.fnUntraced(function* <E, R>(check: {
    readonly options: Request<E, R>
    readonly indexed: Indexed
  }): Effect.fn.Return<void, AdmissionRefused, Digest.Digest> {
    const claim = check.options.record.claim
    for (const [receipt, index] of check.indexed) {
      const occurrence = yield* mintOccurrenceId(Anchored.make({ receipt })).pipe(
        Effect.mapError((): AdmissionRefused => F.GroundingInvalid.make({ claim, index }))
      )
      yield* refuseUnless({
        ok: HashSet.has(check.options.record.core.supportAtCreation, occurrence),
        refusal: () => F.WrongClaimOccurrence.make({ claim, index, occurrence })
      })
    }
  })
  const verifyGrounding = Effect.fnUntraced(function* <E, R>(check: {
    readonly claim: ClaimId
    readonly indexed: Indexed
    readonly resolve: Resolve<E, R>
  }): Effect.fn.Return<void, E | AdmissionRefused, R | Digest.Digest> {
    for (const [receipt, index] of check.indexed) {
      const resolved = yield* check.resolve(receipt)
      yield* groundingVerdict({ claim: check.claim, receipt, index, resolved })
    }
  })
  const verifyRequest = Effect.fnUntraced(function* <E, R>(check: {
    readonly options: Request<E, R>
    readonly resolve: Resolve<E, R>
  }): Effect.fn.Return<O.Option<ContentHash>, E | AdmissionRefused, R | Digest.Digest> {
    const { options, resolve } = check
    yield* verifyRecord(options)
    yield* verifyActor(options)
    const trusted = yield* verifyBinding(options)
    yield* verifyGeneration(options)
    const clearsRetraction = yield* verifyClearing({ options, trusted })
    const indexed = A.map(options.grounding, (receipt, index): readonly [TextAnchorVerificationReceipt, number] => [
      receipt,
      index
    ])
    yield* verifyOccurrences({ options, indexed })
    yield* verifyGrounding({ claim: options.record.claim, indexed, resolve })
    return clearsRetraction
  })
  const runCheck = Effect.fn("ClaimAdmission.check")(function* <E, R>(check: {
    readonly options: Request<E, R>
    readonly resolve: Resolve<E, R>
  }): Effect.fn.Return<CheckResult, E, R | Digest.Digest> {
    return yield* verifyRequest(check).pipe(
      Effect.map((clearsRetraction) => CheckResult.cases.Verified.make({ clearsRetraction })),
      Effect.catchIf(isAdmissionRefused, (refusal) => Effect.succeed(CheckResult.cases.Refused.make({ refusal })))
    )
  })
  const admitted = (value: Admission): AdmissionResult => AdmissionResult.cases.Admitted.make({ admission: value })
  const refused = (refusal: AdmissionRefused): AdmissionResult => AdmissionResult.cases.Refused.make({ refusal })
  const admit = Effect.fn("ClaimAdmission.admit")(function* <E, R>(
    options: Request<E, R>
  ): Effect.fn.Return<AdmissionResult, E, R | Digest.Digest> {
    const checked = yield* runCheck({
      options,
      resolve: (receipt) => options.ports.resolveCurrent({ scope: options.scope, receipt })
    })
    if (CheckResult.guards.Refused(checked)) return refused(checked.refusal)
    const candidate: unknown = {
      claim: options.record.claim,
      actor: options.actor,
      action: options.action,
      revision: options.revision,
      scope: options.scope,
      token: options.token,
      grounding: options.grounding,
      at: options.at,
      clearsRetraction: checked.clearsRetraction
    }
    const decoded = yield* decodeAdmission(candidate).pipe(Effect.result)
    return Result.match(decoded, {
      onFailure: () => refused(F.InvalidToken.make({ claim: options.record.claim, reason: TokenFailure.Enum.Binding })),
      onSuccess: admitted
    })
  })
  interface Revalidation<E, R> {
    readonly record: ClaimRecord
    readonly admission: Admission
    readonly clears: O.Option<Retraction>
    readonly ports: AdmissionPorts<Admission, E, R>
  }
  const revalidateAt = Effect.fn("ClaimAdmission.revalidate")(function* <E, R>(
    options: Revalidation<E, R> & { readonly snapshot: O.Option<DateTime.Utc> }
  ): Effect.fn.Return<AdmissionResult, E, R | Digest.Digest> {
    const stored = options.admission
    if (!Eq.equals(stored.claim, options.record.claim))
      return refused(F.InvalidClaim.make({ claim: options.record.claim }))
    const request: Request<E, R> = {
      record: options.record,
      clears: options.clears,
      ports: options.ports,
      actor: stored.actor,
      action: stored.action,
      revision: stored.revision,
      scope: stored.scope,
      token: stored.token,
      grounding: stored.grounding,
      at: stored.at
    }
    const checked = yield* runCheck({
      options: request,
      resolve: (receipt) =>
        O.match(options.snapshot, {
          onNone: () => options.ports.resolveCurrent({ scope: stored.scope, receipt }),
          onSome: (at) => options.ports.resolveAt({ scope: stored.scope, receipt, at })
        })
    })
    if (CheckResult.guards.Refused(checked)) return refused(checked.refusal)
    if (!Eq.equals(checked.clearsRetraction, stored.clearsRetraction))
      return refused(F.InvalidBinding.make({ claim: stored.claim, reason: BindingFailure.Enum.MissingRetraction }))
    return admitted(stored)
  })
  const revalidate = Effect.fn("ClaimAdmission.revalidateCurrent")(function* <E, R>(
    options: Revalidation<E, R>
  ): Effect.fn.Return<AdmissionResult, E, R | Digest.Digest> {
    return yield* revalidateAt({
      record: options.record,
      admission: options.admission,
      clears: options.clears,
      ports: options.ports,
      snapshot: O.none()
    })
  })
  const verifyLogRecords = Effect.fnUntraced(function* (check: {
    readonly log: ReadonlyArray<ClaimLogEntry>
    readonly records: HashMap.HashMap<ClaimId, ClaimRecord>
  }): Effect.fn.Return<boolean, never, Digest.Digest> {
    for (const entry of check.log) {
      const model = HashMap.get(check.records, entry.claim)
      if (O.isNone(model)) return false
      const identity = yield* core.encodeClaimRecord(model.value).pipe(Effect.result)
      const found = model.value.core
      const projected = ClaimLogEntry.make({
        claim: model.value.claim,
        scope: found.scope,
        logicalKey: found.logicalKey,
        supersedes: found.supersedes,
        derivedFrom: found.derivedFrom,
        knowledgeStart: found.knowledgeStart,
        generatedAt: entry.generatedAt,
        valid: found.valid
      })
      if (Result.isFailure(identity) || !sameProjection(projected, entry)) return false
    }
    return true
  })
  const isUnavailableBinding = (result: AdmissionResult): boolean =>
    AdmissionResult.guards.Refused(result) &&
    AdmissionRefused.guards.InvalidBinding(result.refusal) &&
    BindingUnavailable.is(result.refusal.reason)
  const verifiedUnknown = (verified: AdmissionResult): O.Option<UnknownReason> =>
    AdmissionResult.guards.Refused(verified) && isUnknown(verified.refusal)
      ? O.some(
          AdmissionRefused.guards.GroundingAmbiguous(verified.refusal)
            ? UnknownReason.Enum.AmbiguousGrounding
            : UnknownReason.Enum.SnapshotUnavailable
        )
      : O.none()
  interface OwnFacts {
    readonly observation: O.Option<StanceObservation>
    readonly fresh: boolean
    readonly unknown: O.Option<UnknownReason>
  }
  interface ClearingFacts {
    readonly cleared: O.Option<ContentHash>
    readonly maybeCleared: O.Option<ContentHash>
  }
  interface AdmissionFacts {
    readonly own: OwnFacts
    readonly clearing: ClearingFacts
  }
  const ownAdmissionFacts = (check: {
    readonly stored: Admission
    readonly original: AdmissionResult
    readonly verified: AdmissionResult
  }): OwnFacts => ({
    observation: AdmissionResult.guards.Admitted(check.original)
      ? StanceObservation.makeOption({ at: check.stored.at, stance: Stance.Enum.Admitted })
      : O.none<StanceObservation>(),
    fresh: AdmissionResult.guards.Admitted(check.original) && AdmissionResult.guards.Admitted(check.verified),
    unknown: verifiedUnknown(check.verified).pipe(
      O.orElse(() => verifiedUnknown(check.original)),
      O.orElse(() =>
        A.some([check.original, check.verified], isUnavailableBinding)
          ? O.some<UnknownReason>(UnknownReason.Enum.AuthorizationUnavailable)
          : O.none<UnknownReason>()
      )
    )
  })
  const noOwnFacts: OwnFacts = { observation: O.none(), fresh: false, unknown: O.none() }
  const noClearingFacts: ClearingFacts = { cleared: O.none(), maybeCleared: O.none() }
  const noFacts: AdmissionFacts = { own: noOwnFacts, clearing: noClearingFacts }
  const clearingFacts = (check: { readonly stored: Admission; readonly original: AdmissionResult }): ClearingFacts => {
    const { original, stored } = check
    return O.match(stored.clearsRetraction, {
      onNone: () => noClearingFacts,
      onSome: (digest) =>
        AdmissionResult.guards.Admitted(original)
          ? { cleared: O.some(digest), maybeCleared: O.none() }
          : {
              cleared: O.none(),
              maybeCleared: isUnknown(original.refusal) || isUnavailableBinding(original) ? O.some(digest) : O.none()
            }
    })
  }
  interface ObservationContext<E, R> {
    readonly claim: ClaimId
    readonly records: HashMap.HashMap<ClaimId, ClaimRecord>
    readonly byDigest: HashMap.HashMap<ContentHash, Retraction>
    readonly asOf: DateTime.Utc
    readonly ports: AdmissionPorts<Admission, E, R>
    readonly historicalPorts: AdmissionPorts<Admission, E, R>
  }
  const observeRecord = Effect.fnUntraced(function* <E, R>(check: {
    readonly stored: Admission
    readonly record: ClaimRecord
    readonly context: ObservationContext<E, R>
  }): Effect.fn.Return<AdmissionFacts, E, R | Digest.Digest> {
    const { context, record, stored } = check
    const clears = O.flatMap(stored.clearsRetraction, (digest) => HashMap.get(context.byDigest, digest))
    const requested = Eq.equals(stored.claim, context.claim)
    if (!requested && O.isNone(clears)) return noFacts
    const original = yield* revalidateAt({
      record,
      admission: stored,
      clears,
      ports: context.historicalPorts,
      snapshot: O.some(stored.at)
    })
    const own = requested
      ? yield* revalidateAt({
          record,
          admission: stored,
          clears,
          ports: context.ports,
          snapshot: O.some(context.asOf)
        }).pipe(Effect.map((verified) => ownAdmissionFacts({ stored, original, verified })))
      : noOwnFacts
    return { own, clearing: clearingFacts({ stored, original }) }
  })
  // hazard: every stored admission handed here belongs to a claim of the log, and every claim of the log has a
  // record, so the empty facts for a missing record are never reached; they stand in for it rather than a defect.
  const observeAdmission = <E, R>(check: {
    readonly stored: Admission
    readonly context: ObservationContext<E, R>
  }): Effect.Effect<AdmissionFacts, E, R | Digest.Digest> =>
    check.context.records.pipe(
      HashMap.get(check.stored.claim),
      O.match({
        onNone: () => Effect.succeed(noFacts),
        onSome: (record) => observeRecord({ stored: check.stored, record, context: check.context })
      })
    )
  const viewAt = Effect.fn("ClaimAdmission.viewAt")(function* <E, R>(options: {
    readonly claim: ClaimId
    readonly log: ReadonlyArray<ClaimLogEntry>
    readonly records: HashMap.HashMap<ClaimId, ClaimRecord>
    readonly stances: ReadonlyArray<StanceEventView>
    readonly admissions: ReadonlyArray<Admission>
    readonly retractions: ReadonlyArray<Retraction>
    readonly validSelection: HashSet.HashSet<ClaimId>
    readonly asOf: DateTime.Utc
    readonly historicalPorts: AdmissionPorts<Admission, E, R>
    readonly ports: AdmissionPorts<Admission, E, R>
  }): Effect.fn.Return<ClaimViewResult, E, R | Digest.Digest> {
    const { claim, log, asOf, ports } = options
    if (A.isReadonlyArrayNonEmpty(checkClaimLog(log))) return ClaimViewResult.cases.InvalidLog.make({ claim })
    if (!isSelectedAt(options))
      return ClaimViewResult.cases.Viewed.make({
        claim,
        asOf,
        stance: O.none(),
        eligibility: ClaimEligibility.cases.Ineligible.make({ reasons: [IneligibleReason.Enum.NotSelected] }),
        directRetraction: false,
        orphan: false
      })
    const consistent = yield* verifyLogRecords({ log, records: options.records })
    if (!consistent) return ClaimViewResult.cases.InvalidLog.make({ claim })
    const retractions = A.filter(options.retractions, (record) => !DateTime.isGreaterThan(record.at, asOf))
    const digests = yield* Effect.forEach(retractions, retractionDigest, { concurrency: 1 }).pipe(Effect.result)
    if (Result.isFailure(digests)) return ClaimViewResult.cases.InvalidLog.make({ claim })
    const byDigest = HashMap.fromIterable(A.zip(digests.success, retractions))
    const known = HashSet.fromIterable(A.map(log, (entry) => entry.claim))
    const context: ObservationContext<E, R> = {
      claim,
      records: options.records,
      byDigest,
      asOf,
      ports,
      historicalPorts: options.historicalPorts
    }
    const facts = yield* Effect.forEach(
      A.filter(
        options.admissions,
        (record) => HashSet.has(known, record.claim) && !DateTime.isGreaterThan(record.at, asOf)
      ),
      (stored) => observeAdmission({ stored, context }),
      { concurrency: 1 }
    )
    const stanceEvents = A.filter(
      options.stances,
      (event) => Eq.equals(event.claim, claim) && !DateTime.isGreaterThan(event.at, asOf)
    )
    const selection = selectStance(
      A.appendAll(
        A.map(stanceEvents, (event) => StanceObservation.make({ at: event.at, stance: event.stance })),
        A.getSomes(A.map(facts, (fact) => fact.own.observation))
      )
    )
    const ambiguous = O.filter(selection, (chosen) => HashSet.size(chosen.stances) > 1)
    if (O.isSome(ambiguous)) return ClaimViewResult.cases.AmbiguousStance.make({ claim, at: ambiguous.value.at })
    const stance = O.flatMap(selection, (chosen) => chosen.stances.pipe(A.fromIterable, A.head))
    const cleared = HashSet.fromIterable(A.getSomes(A.map(facts, (fact) => fact.clearing.cleared)))
    const maybeCleared = HashSet.fromIterable(A.getSomes(A.map(facts, (fact) => fact.clearing.maybeCleared)))
    const possiblyRetracted = retractedClaims({ byDigest, kept: (digest) => !HashSet.has(cleared, digest) })
    const definitelyRetracted = retractedClaims({
      byDigest,
      kept: (digest) => !HashSet.has(cleared, digest) && !HashSet.has(maybeCleared, digest)
    })
    const parents = HashMap.fromIterable(
      A.map(log, (entry): readonly [ClaimId, HashSet.HashSet<ClaimId>] => [entry.claim, entry.derivedFrom])
    )
    const directRetraction = HashSet.has(definitelyRetracted, claim)
    const orphan = parents.pipe(orphanedDerivations(definitelyRetracted), HashSet.has(claim))
    const eligibility = eligibilityOf({
      stance,
      unknown: A.reduce(facts, O.none<UnknownReason>(), (unknown, fact) => O.orElse(fact.own.unknown, () => unknown)),
      directRetraction,
      orphan,
      maybeDead: isRetractedThrough({ claim, parents, retracted: possiblyRetracted }),
      fresh: A.some(facts, (fact) => fact.own.fresh)
    })
    return ClaimViewResult.cases.Viewed.make({ claim, asOf, stance, eligibility, directRetraction, orphan })
  })
  return { AdmissionResult, admit, revalidate, revalidateAt, retractionDigest, viewAt }
}
