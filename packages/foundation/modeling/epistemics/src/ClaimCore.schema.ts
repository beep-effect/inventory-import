/**
 * Immutable claim ingredients over the caller's own proposition and identifier schemas, and the claim id.
 *
 * **Details**
 *
 * A core holds creation facts only, and every field takes part in the claim's `claim/v1` content address. Stances,
 * challenges, retractions and admissions are separate events about a claim, never fields of its core.
 *
 * @packageDocumentation
 */

import * as Eq from "effect/Equal"
import * as S from "effect/Schema"

import { ActivityPin } from "@beep/jsonc/ActivityStart"
import { CanonicalHashSet } from "@beep/schema/CanonicalHashSet"
import { ActivityId, ContentHash } from "@beep/schema/ContentHash"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { Sha256PrefixedDigest } from "@beep/schema/Sha256"
import { OccurrenceId } from "@beep/text/Occurrence"
import { TextAnchorVerificationReceipt } from "@beep/text/VerifiedTextAnchor"

import { ValidTime } from "./Claim/ClaimModel.ts"
import type { FieldSchema, IdCodec, SchemaIdentity } from "./Factory/FactoryModel.ts"
import { $I } from "./internal/identity.ts"

/**
 * The claim/v1 content address of the whole canonical encoded core.
 *
 * **Example** (Checking a content address)
 *
 * ```ts
 * import { ClaimId } from "@beep/epistemics/ClaimCoreSchema"
 * import * as S from "effect/Schema"
 * import * as Str from "effect/String"
 *
 * S.is(ClaimId)(`sha256:${Str.repeat(64)("a")}`) // => true
 * ```
 *
 * @see {@link ClaimId.Encoded} for the digest string with its `sha256:` prefix
 * @category models
 */
export const ClaimId = ContentHash.pipe(
  S.brand("ClaimId"),
  $I.annotate("ClaimId", {
    description: "The claim/v1 content address of the whole canonical encoded core."
  })
)

export type ClaimId = typeof ClaimId.Type

export declare namespace ClaimId {
  /**
   * Encoded representation of {@link ClaimId}.
   *
   * @see {@link ClaimId} for the schema that checks the digest string with its `sha256:` prefix
   * @category models
   */
  export type Encoded = `sha256:${string}`
}

/**
 * Verbatim and proposed events, or admitted through verified admission.
 *
 * **Details**
 *
 * A stance is selected from separate events and is never stored in an immutable core.
 *
 * **Example** (Listing the stances)
 *
 * ```ts
 * import { Stance } from "@beep/epistemics/ClaimCoreSchema"
 *
 * Stance.literals // => ["Verbatim", "Proposed", "Admitted"]
 * ```
 *
 * @see {@link Stance.Encoded} for the input alternatives including `"Verbatim"` and `"Proposed"`
 * @category models
 */
export const Stance = LiteralKit(["Verbatim", "Proposed", "Admitted"]).pipe(
  $I.annotate("Stance", {
    description: "Verbatim and proposed events, or admitted through verified admission."
  })
)

export type Stance = typeof Stance.Type

export declare namespace Stance {
  /**
   * Encoded representation of {@link Stance}.
   *
   * @see {@link Stance} for the schema that distinguishes the cases including `"Verbatim"` and `"Proposed"`
   * @category models
   */
  export type Encoded = "Verbatim" | "Proposed" | "Admitted"
}

/**
 * Attack on a conclusion, inference or premise.
 *
 * **Details**
 *
 * The three argumentation attack kinds. Attacks between claims may form cycles.
 *
 * **Example** (Identifying a rebuttal)
 *
 * ```ts
 * import { ChallengeKind } from "@beep/epistemics/ClaimCoreSchema"
 *
 * ChallengeKind.is.Rebut("Rebut") // => true
 * ```
 *
 * @see {@link ChallengeKind.Encoded} for the input alternatives including `"Rebut"` and `"Undercut"`
 * @category models
 */
export const ChallengeKind = LiteralKit(["Rebut", "Undercut", "Undermine"]).pipe(
  $I.annotate("ChallengeKind", {
    description: "Attack on a conclusion, inference or premise."
  })
)

export type ChallengeKind = typeof ChallengeKind.Type

export declare namespace ChallengeKind {
  /**
   * Encoded representation of {@link ChallengeKind}.
   *
   * @see {@link ChallengeKind} for the schema that distinguishes the cases including `"Rebut"` and `"Undercut"`
   * @category models
   */
  export type Encoded = "Rebut" | "Undercut" | "Undermine"
}

/**
 * The claim record schemas shared by the claim vocabulary and the checked claim arrows.
 *
 * **Details**
 *
 * `ClaimRecord` is an immutable claim key and its core, and `ProposedClaimRecord` the same with the `Proposed` stance.
 * Decoding either grants no checked integrity: the checked arrows re-mint the key. Both classes are named under
 * this package's own identity, whichever `identity` the caller passes.
 *
 * **Example** (Inspecting the record fields)
 *
 * ```ts
 * import { makeClaimRecords } from "@beep/epistemics/ClaimCoreSchema"
 * import * as Identity from "@beep/identity/Identity"
 * import * as S from "effect/Schema"
 *
 * const records = makeClaimRecords({ identity: Identity.make("@beep/scratch"), core: S.NonEmptyString })
 * "core" in records.ClaimRecord.fields // => true
 * ```
 *
 * @category constructors
 */
export const makeClaimRecords = <
  Core extends S.Top & { readonly DecodingServices: never; readonly EncodingServices: never }
>(options: {
  readonly identity: SchemaIdentity
  readonly core: Core
}) => {
  const core: FieldSchema<Core["Type"], Core["Encoded"], Core["~type.make.in"]> = options.core
  class ClaimRecord extends S.Opaque<ClaimRecord, { readonly brand: unique symbol }>()(
    S.Struct({ claim: ClaimId, core }).pipe(
      $I.annotate("ClaimRecord", {
        description: "An immutable claim key and its core; decoding alone grants no checked integrity."
      })
    )
  ) {}
  class ProposedClaimRecord extends S.Opaque<ProposedClaimRecord, { readonly brand: unique symbol }>()(
    S.Struct({ claim: ClaimId, core, stance: S.tag("Proposed") }).pipe(
      $I.annotate("ProposedClaimRecord", {
        description: "A proposed claim, without admission authority."
      })
    )
  ) {}
  return { ClaimRecord, ProposedClaimRecord }
}

/**
 * An immutable claim core and its separate claim events, bound to the caller's own schemas.
 *
 * **Details**
 *
 * The returned structs are ingredients: a concrete binding wraps its data records in its own branded `S.Opaque`
 * classes. Identity and provenance have no defaults. `ids.logicalKey` derives the logical key from a proposition,
 * and a core whose key disagrees with it is refused. `ids.scope`, `ids.principal`, `ids.action` and `ids.revision`
 * are the caller's id schemas. The binding returns its `identity`, so the checked arrows name their schemas with it.
 *
 * **Example** (Binding a claim vocabulary)
 *
 * ```ts
 * import { makeClaimCore } from "@beep/epistemics/ClaimCoreSchema"
 * import * as Identity from "@beep/identity/Identity"
 * import * as S from "effect/Schema"
 *
 * const Claims = makeClaimCore({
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
 * Claims.logicalKey("subject") // => "subject"
 * ```
 *
 * @category constructors
 */
export const makeClaimCore = <
  P extends FieldSchema<unknown, unknown>,
  Scope extends IdCodec & FieldSchema<string | number, unknown>,
  Principal extends IdCodec & FieldSchema<string | number, unknown>,
  Action extends IdCodec & FieldSchema<string | number, unknown>,
  Revision extends IdCodec & FieldSchema<string | number, unknown>
>(options: {
  readonly identity: SchemaIdentity
  readonly proposition: P
  readonly ids: {
    readonly logicalKey: (proposition: P["Type"]) => string
    readonly scope: Scope
    readonly principal: Principal
    readonly action: Action
    readonly revision: Revision
  }
}) => {
  const { identity, ids } = options
  const proposition: FieldSchema<P["Type"], P["Encoded"]> = options.proposition
  const scope: FieldSchema<Scope["Type"], Scope["Encoded"]> = ids.scope
  const principal: FieldSchema<Principal["Type"], Principal["Encoded"]> = ids.principal
  const action: FieldSchema<Action["Type"], Action["Encoded"]> = ids.action
  const revision: FieldSchema<Revision["Type"], Revision["Encoded"]> = ids.revision
  const AgentRef = S.TaggedUnion({
    Person: { principal },
    Organization: { organization: principal },
    SoftwareAgent: { name: S.NonEmptyString, pin: ActivityPin }
  }).pipe(identity.annotate("AgentRef", { description: "The explicit asserting agent and its attribution." }))
  class ClaimCore extends S.Opaque<ClaimCore, { readonly brand: unique symbol }>()(
    S.Struct({
      proposition,
      logicalKey: S.NonEmptyString,
      supportAtCreation: CanonicalHashSet(OccurrenceId),
      derivedFrom: CanonicalHashSet(ClaimId),
      supersedes: S.OptionFromOptionalKey(ClaimId),
      generatedBy: ActivityId,
      assertedBy: AgentRef,
      valid: ValidTime,
      knowledgeStart: S.DateTimeUtcFromMillis,
      scope
    }).pipe($I.annotate("ClaimCore", { description: "Creation facts only; all fields participate in claim/v1." }))
  ) {}
  const CheckedClaimCore = ClaimCore.check(
    S.makeFilter((core: ClaimCore) => core.logicalKey === ids.logicalKey(core.proposition), {
      title: "Claim logical key",
      description: "The owner key function agrees with the proposition."
    })
  )
  const { ClaimRecord, ProposedClaimRecord } = makeClaimRecords({ identity, core: CheckedClaimCore })
  const Challenge = S.TaggedUnion({
    ByPerson: { from: ClaimId, to: ClaimId, kind: ChallengeKind, actor: principal, at: S.DateTimeUtcFromMillis },
    ByActivity: { from: ClaimId, to: ClaimId, kind: ChallengeKind, generatedBy: ActivityId }
  }).pipe(identity.annotate("Challenge", { description: "Separate claim attack events; cycles are permitted." }))
  class Retraction extends S.Opaque<Retraction, { readonly brand: unique symbol }>()(
    S.Struct({
      claim: ClaimId,
      actor: principal,
      reason: S.NonEmptyString,
      at: S.DateTimeUtcFromMillis
    }).pipe(
      $I.annotate("Retraction", {
        description: "An explicit direct retraction; the immutable claim remains unchanged."
      })
    )
  ) {}
  const BindingFields = { actor: principal, scope, action, revision }
  class HumanAdmissionToken extends S.Opaque<HumanAdmissionToken, { readonly brand: unique symbol }>()(
    S.Struct({
      ...BindingFields,
      issuedAt: S.DateTimeUtcFromMillis,
      attestation: Sha256PrefixedDigest
    }).pipe(
      $I.annotate("HumanAdmissionToken", {
        description:
          "Powerless serialized human attestation; trusted verification and exact claim binding are separate."
      })
    )
  ) {}
  class Admission extends S.Opaque<Admission, { readonly brand: unique symbol }>()(
    S.Struct({
      claim: ClaimId,
      ...BindingFields,
      grounding: S.NonEmptyArray(TextAnchorVerificationReceipt),
      token: HumanAdmissionToken,
      at: S.DateTimeUtcFromMillis,
      clearsRetraction: S.OptionFromOptionalKey(ContentHash)
    }).pipe(
      $I.annotate("Admission", {
        description: "A successful scoped admission record; decoding repeats no authority verification."
      })
    )
  ) {}
  const CheckedAdmission = Admission.check(
    S.makeFilter(
      (record: Admission) =>
        Eq.equals(record.actor, record.token.actor) &&
        Eq.equals(record.scope, record.token.scope) &&
        Eq.equals(record.action, record.token.action) &&
        Eq.equals(record.revision, record.token.revision),
      {
        title: "Admission token binding",
        description: "Actor, scope, action and exact revision agree with the token; this grants no authority."
      }
    )
  )
  const StanceRecord = S.TaggedUnion({
    Verbatim: { claim: ClaimId, stance: S.tag("Verbatim"), generatedBy: ActivityId, at: S.DateTimeUtcFromMillis },
    Proposed: { claim: ClaimId, stance: S.tag("Proposed"), generatedBy: ActivityId, at: S.DateTimeUtcFromMillis }
  }).pipe(
    identity.annotate("StanceRecord", {
      description: "Writable non-authoritative stance events; admitted is not an input case."
    })
  )
  return {
    identity,
    AgentRef,
    ClaimCore: CheckedClaimCore,
    ClaimRecord,
    ProposedClaimRecord,
    Challenge,
    Retraction,
    StanceRecord,
    HumanAdmissionToken,
    Admission: CheckedAdmission,
    logicalKey: ids.logicalKey
  }
}
