/**
 * Non-secret scrub proof and retention contracts. Prompt admission grants no action or egress permission.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import * as Bank from "@beep/schema/CredentialPatternBank"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { PosInt } from "@beep/schema/PosInt"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { jsonCollection } from "@beep/schema/Wire"

import { $I } from "../internal/identity.ts"

/**
 * Whether this versioned plain-text grammar was fully applied to the supplied text.
 *
 * **Details**
 *
 * Coverage of the versioned plain-text bank, not universal credential or PII discovery.
 *
 * **Example** (Check known coverage)
 *
 * ```ts
 * import { SecretCoverage } from "@beep/file-processing/SecretScrub/SecretScrub"
 *
 * SecretCoverage.is.Known("Known") // => true
 * SecretCoverage.is.Known("Unknown") // => false
 * ```
 *
 * @see {@link SecretCoverage.Encoded} for the input alternatives `"Known"` and `"Unknown"`
 * @category models
 */
export const SecretCoverage = LiteralKit(["Known", "Unknown"]).pipe(
  $I.annotate("SecretCoverage", {
    description: "Whether this versioned plain-text grammar was fully applied to the supplied text."
  })
)

export type SecretCoverage = typeof SecretCoverage.Type

export declare namespace SecretCoverage {
  /**
   * Encoded representation of {@link SecretCoverage}.
   *
   * @see {@link SecretCoverage} for the schema that distinguishes the cases `"Known"` and `"Unknown"`
   * @category models
   */
  export type Encoded = "Known" | "Unknown"
}

/**
 * Supported-form residue or unresolved private-region extent, independent of coverage.
 *
 * **Details**
 *
 * Residue or an unresolved grammar extent blocks prompt admission even after masking.
 *
 * **Example** (Check a clear residue state)
 *
 * ```ts
 * import { SecretResidue } from "@beep/file-processing/SecretScrub/SecretScrub"
 *
 * SecretResidue.is.Clear("Clear") // => true
 * SecretResidue.is.Clear("Unresolved") // => false
 * ```
 *
 * @see {@link SecretResidue.Encoded} for the input alternatives including `"Clear"` and `"Present"`
 * @category models
 */
export const SecretResidue = LiteralKit(["Clear", "Present", "Unresolved"]).pipe(
  $I.annotate("SecretResidue", {
    description: "Supported-form residue or unresolved private-region extent, independent of coverage."
  })
)

export type SecretResidue = typeof SecretResidue.Type

export declare namespace SecretResidue {
  /**
   * Encoded representation of {@link SecretResidue}.
   *
   * @see {@link SecretResidue} for the schema that distinguishes the cases including `"Clear"` and `"Present"`
   * @category models
   */
  export type Encoded = "Clear" | "Present" | "Unresolved"
}

/**
 * Seven-day raw, thirty-day proof and twelve-calendar-month audit retention tiers.
 *
 * **Details**
 *
 * The ratified retention classes for raw purpose text, scrub proof and operational audit.
 *
 * **Example** (Read the proof class)
 *
 * ```ts
 * import { SecretRetentionClass } from "@beep/file-processing/SecretScrub/SecretScrub"
 *
 * SecretRetentionClass.Enum.ScrubProof // => "ScrubProof"
 * ```
 *
 * @see {@link SecretRetentionClass.Encoded} for the input alternatives including `"TransientRaw"` and `"ScrubProof"`
 * @category models
 */
export const SecretRetentionClass = LiteralKit(["TransientRaw", "ScrubProof", "Audit"]).pipe(
  $I.annotate("SecretRetentionClass", {
    description: "Seven-day raw, thirty-day proof and twelve-calendar-month audit retention tiers."
  })
)

export type SecretRetentionClass = typeof SecretRetentionClass.Type

export declare namespace SecretRetentionClass {
  /**
   * Encoded representation of {@link SecretRetentionClass}.
   *
   * @see {@link SecretRetentionClass} for the schema that distinguishes the cases including `"TransientRaw"` and `"ScrubProof"`
   * @category models
   */
  export type Encoded = "TransientRaw" | "ScrubProof" | "Audit"
}

/**
 * Detection state of one secret evidence extent: matched and masked, supported-form residue, or an unresolved
 * private-region extent.
 *
 * **Details**
 *
 * The words mirror the credential pattern bank's match state, which the evidence carries over unchanged.
 *
 * **Example** (Check an unresolved extent)
 *
 * ```ts
 * import { SecretEvidenceState } from "@beep/file-processing/SecretScrub/SecretScrub"
 *
 * SecretEvidenceState.is.unresolved("unresolved") // => true
 * SecretEvidenceState.is.residue("matched") // => false
 * ```
 *
 * @see {@link SecretEvidenceState.Encoded} for the input alternatives including `"matched"` and `"residue"`
 * @category models
 */
// literal-case: mirrors the credential pattern bank's match state words, carried into the evidence unchanged
export const SecretEvidenceState = LiteralKit(["matched", "residue", "unresolved"]).pipe(
  $I.annotate("SecretEvidenceState", {
    description:
      "Detection state of one secret evidence extent: matched and masked, supported-form residue, or an unresolved private-region extent."
  })
)

export type SecretEvidenceState = typeof SecretEvidenceState.Type

export declare namespace SecretEvidenceState {
  /**
   * Encoded representation of {@link SecretEvidenceState}.
   *
   * @see {@link SecretEvidenceState} for the schema that distinguishes the cases including `"matched"` and `"residue"`
   * @category models
   */
  export type Encoded = "matched" | "residue" | "unresolved"
}

const EpochMillis = S.Natural.check(S.isLessThanOrEqualTo(8_000_000_000_000_000))

/**
 * Non-secret clock and purpose/pin metadata for a pure purge decision; no stored content.
 *
 * **Details**
 *
 * Pure retention eligibility metadata; this slice creates no raw storage or deletion adapter.
 *
 * **Example** (Construct a retention record)
 *
 * ```ts
 * import { SecretRetentionRecord } from "@beep/file-processing/SecretScrub/SecretScrub"
 *
 * const record = SecretRetentionRecord.make({
 *   retentionClass: "Audit",
 *   createdAtEpochMillis: 0,
 *   purposeResolved: false,
 *   pinned: false
 * })
 * record.retentionClass // => "Audit"
 * SecretRetentionRecord.is(record) // => true
 * ```
 *
 * @see {@link SecretRetentionRecord.Encoded} for fields such as `retentionClass` and `createdAtEpochMillis`
 * @category models
 */
export class SecretRetentionRecord extends S.Opaque<SecretRetentionRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    retentionClass: SecretRetentionClass,
    createdAtEpochMillis: EpochMillis,
    purposeResolved: S.Boolean,
    pinned: S.Boolean
  }).pipe(
    $I.annotate("SecretRetentionRecord", {
      description: "Non-secret clock and purpose/pin metadata for a pure purge decision; no stored content."
    })
  )
) {
  /**
   * Check whether a value is a retention record.
   *
   * **Example** (Refuse a bare object)
   *
   * ```ts
   * import { SecretRetentionRecord } from "@beep/file-processing/SecretScrub/SecretScrub"
   *
   * SecretRetentionRecord.is({}) // => false
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(SecretRetentionRecord)
}

export declare namespace SecretRetentionRecord {
  /**
   * Encoded representation of {@link SecretRetentionRecord}.
   *
   * @see {@link SecretRetentionRecord} for the schema that checks fields such as `retentionClass` and `createdAtEpochMillis`
   * @category models
   */
  export interface Encoded {
    readonly retentionClass: SecretRetentionClass.Encoded
    readonly createdAtEpochMillis: number
    readonly purposeResolved: boolean
    readonly pinned: boolean
  }
}

/**
 * Independent positive count of supported original-input matches in one category.
 *
 * **Details**
 *
 * Counts read the original input; overlapping matches are counted independently by category.
 *
 * **Example** (Construct a category count)
 *
 * ```ts
 * import { SecretCategoryCount } from "@beep/file-processing/SecretScrub/SecretScrub"
 *
 * SecretCategoryCount.make({ category: "jwt", count: 1 }).count // => 1
 * ```
 *
 * @see {@link SecretCategoryCount.Encoded} for the `category` and `count` fields
 * @category models
 */
export class SecretCategoryCount extends S.Opaque<SecretCategoryCount, { readonly brand: unique symbol }>()(
  S.Struct({
    category: Bank.CredentialCategory,
    count: PosInt
  }).pipe(
    $I.annotate("SecretCategoryCount", {
      description: "Independent positive count of supported original-input matches in one category."
    })
  )
) {
  /**
   * A list of category counts, with the list's JSON text as `FromJson`.
   *
   * **Example** (Encode counts as JSON text)
   *
   * ```ts
   * import { SecretCategoryCount } from "@beep/file-processing/SecretScrub/SecretScrub"
   * import * as Effect from "effect/Effect"
   *
   * const text = Effect.runSync(
   *   SecretCategoryCount.Collection.FromJson.encodeEffect([SecretCategoryCount.make({ category: "jwt", count: 2 })])
   * )
   * text // => "[{\"category\":\"jwt\",\"count\":2}]"
   * ```
   *
   * @category converting
   */
  static readonly Collection = jsonCollection(SecretCategoryCount)
}

export declare namespace SecretCategoryCount {
  /**
   * Encoded representation of {@link SecretCategoryCount}.
   *
   * @see {@link SecretCategoryCount} for the schema that checks the `category` and `count` fields
   * @category models
   */
  export interface Encoded {
    readonly category: Bank.CredentialCategory
    readonly count: number
  }
}

/**
 * Mask, versions, counts and half-open UTF-16 original offsets; no raw match, quote or digest input.
 *
 * **Details**
 *
 * A mask-only finding with non-secret original offsets and rule and bank versions. No text-anchor quote is emitted.
 *
 * **Example** (Encode evidence as JSON text)
 *
 * ```ts
 * import { SecretEvidence } from "@beep/file-processing/SecretScrub/SecretScrub"
 * import * as Effect from "effect/Effect"
 *
 * Effect.runSync(SecretEvidence.Collection.FromJson.encodeEffect([])) // => "[]"
 * ```
 *
 * @see {@link SecretEvidence.Encoded} for fields such as `category` and `count`
 * @category models
 */
export class SecretEvidence extends S.Opaque<SecretEvidence, { readonly brand: unique symbol }>()(
  S.Struct({
    category: Bank.CredentialCategory,
    count: S.tag(1),
    bankVersion: S.tag(Bank.credentialPatternBankVersion),
    // literal-case: the credential pattern bank's rule version, written as the bank writes it
    ruleVersion: S.tag("v1"),
    start: S.Natural,
    end: S.Natural,
    // literal-case: the credential pattern bank's mask, the exact text written into sanitized output
    mask: S.tag("[REDACTED]"),
    state: SecretEvidenceState,
    retention: SecretRetentionRecord
  }).pipe(
    $I.annotate("SecretEvidence", {
      description: "Mask, versions, counts and half-open UTF-16 original offsets; no raw match, quote or digest input."
    })
  )
) {
  /**
   * A list of evidence, with the list's JSON text as `FromJson`.
   *
   * **Example** (Encode an empty evidence list)
   *
   * ```ts
   * import { SecretEvidence } from "@beep/file-processing/SecretScrub/SecretScrub"
   * import * as Effect from "effect/Effect"
   *
   * Effect.runSync(SecretEvidence.Collection.FromJson.encodeEffect([])) // => "[]"
   * ```
   *
   * @category converting
   */
  static readonly Collection = jsonCollection(SecretEvidence)
}

export declare namespace SecretEvidence {
  /**
   * Encoded representation of {@link SecretEvidence}.
   *
   * @see {@link SecretEvidence} for the schema that checks fields such as `category` and `count`
   * @category models
   */
  export interface Encoded {
    readonly category: Bank.CredentialCategory
    readonly count: 1
    readonly bankVersion: typeof Bank.credentialPatternBankVersion
    readonly ruleVersion: "v1"
    readonly start: number
    readonly end: number
    readonly mask: "[REDACTED]"
    readonly state: SecretEvidenceState.Encoded
    readonly retention: SecretRetentionRecord.Encoded
  }
}

/**
 * Non-secret category/evidence proof with raw-purpose and audit retention metadata; no action or egress verdict.
 *
 * **Details**
 *
 * A retention-bounded non-secret evidence envelope, independent of action authorization.
 *
 * **Example** (Build an empty proof)
 *
 * ```ts
 * import { SecretRetentionRecord, SecretScrubProof } from "@beep/file-processing/SecretScrub/SecretScrub"
 *
 * const record = (retentionClass: "TransientRaw" | "Audit") =>
 *   SecretRetentionRecord.make({ retentionClass, createdAtEpochMillis: 0, purposeResolved: false, pinned: false })
 * const proof = SecretScrubProof.make({
 *   counts: [],
 *   evidence: [],
 *   transientRaw: record("TransientRaw"),
 *   audit: record("Audit")
 * })
 * proof.bankVersion // => "credential-pattern-bank/v1"
 * ```
 *
 * @see {@link SecretScrubProof.Encoded} for fields such as `bankVersion` and `counts`
 * @category models
 */
export class SecretScrubProof extends S.Opaque<SecretScrubProof, { readonly brand: unique symbol }>()(
  S.Struct({
    bankVersion: S.tag(Bank.credentialPatternBankVersion),
    counts: S.Array(SecretCategoryCount),
    evidence: S.Array(SecretEvidence),
    transientRaw: SecretRetentionRecord,
    audit: SecretRetentionRecord
  }).pipe(
    $I.annotate("SecretScrubProof", {
      description:
        "Non-secret category/evidence proof with raw-purpose and audit retention metadata; no action or egress verdict."
    })
  )
) {}

export declare namespace SecretScrubProof {
  /**
   * Encoded representation of {@link SecretScrubProof}.
   *
   * @see {@link SecretScrubProof} for the schema that checks fields such as `bankVersion` and `counts`
   * @category models
   */
  export interface Encoded {
    readonly bankVersion: typeof Bank.credentialPatternBankVersion
    readonly counts: ReadonlyArray<SecretCategoryCount.Encoded>
    readonly evidence: ReadonlyArray<SecretEvidence.Encoded>
    readonly transientRaw: SecretRetentionRecord.Encoded
    readonly audit: SecretRetentionRecord.Encoded
  }
}

/**
 * Transient authorized plain text; known coverage means this versioned bank, never exhaustive secret/PII coverage.
 *
 * **Details**
 *
 * Authorized extracted text input with an explicit coverage assertion for this bank only. Coverage defaults to
 * `Known` when the constructor is not given one.
 *
 * **Example** (Construct a public input)
 *
 * ```ts
 * import { SecretScrubInput } from "@beep/file-processing/SecretScrub/SecretScrub"
 *
 * SecretScrubInput.make({ text: "public text" }).coverage // => "Known"
 * ```
 *
 * @see {@link SecretScrubInput.Encoded} for the `text` and `coverage` fields
 * @category models
 */
export class SecretScrubInput extends S.Opaque<SecretScrubInput, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String,
    coverage: SecretCoverage.pipe(S.withConstructorDefault(Effect.succeed("Known")))
  }).pipe(
    $I.annotate("SecretScrubInput", {
      description:
        "Transient authorized plain text; known coverage means this versioned bank, never exhaustive secret/PII coverage."
    })
  )
) {}

export declare namespace SecretScrubInput {
  /**
   * Encoded representation of {@link SecretScrubInput}.
   *
   * @see {@link SecretScrubInput} for the schema that checks the `text` and `coverage` fields
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly coverage: SecretCoverage.Encoded
  }
}

/**
 * Sanitized text plus bounded non-secret proof; false, unknown coverage, unresolved extent or residue blocks prompt
 * admission.
 *
 * **Details**
 *
 * `safeForPrompt` admits only one prompt leg and grants no action or egress permission.
 *
 * **Example** (Scrub public text)
 *
 * ```ts
 * import { SecretScrubInput, SecretScrubResult } from "@beep/file-processing/SecretScrub/SecretScrub"
 * import { scrubSecretText } from "@beep/file-processing/SecretScrub/SecretScrubService"
 * import * as Effect from "effect/Effect"
 *
 * const result = Effect.runSync(scrubSecretText(SecretScrubInput.make({ text: "public text" })))
 * result.safeForPrompt // => true
 * SecretScrubResult.is(result) // => true
 * ```
 *
 * @see {@link SecretScrubResult.Encoded} for fields such as `sanitizedText` and `coverage`
 * @category models
 */
export class SecretScrubResult extends S.Opaque<SecretScrubResult, { readonly brand: unique symbol }>()(
  S.Struct({
    sanitizedText: S.String,
    coverage: SecretCoverage,
    residue: SecretResidue,
    safeForPrompt: S.Boolean,
    proof: SecretScrubProof
  }).pipe(
    $I.annotate("SecretScrubResult", {
      description:
        "Sanitized text plus bounded non-secret proof; false, unknown coverage, unresolved extent or residue blocks prompt admission."
    })
  )
) {
  /**
   * Check whether a value is a scrub result.
   *
   * **Example** (Refuse a bare object)
   *
   * ```ts
   * import { SecretScrubResult } from "@beep/file-processing/SecretScrub/SecretScrub"
   *
   * SecretScrubResult.is({}) // => false
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(SecretScrubResult)

  /**
   * The scrub result as JSON text.
   *
   * **Example** (Encode a result as JSON text)
   *
   * ```ts
   * import { SecretScrubInput, SecretScrubResult } from "@beep/file-processing/SecretScrub/SecretScrub"
   * import { scrubSecretText } from "@beep/file-processing/SecretScrub/SecretScrubService"
   * import * as Effect from "effect/Effect"
   * import * as Str from "effect/String"
   *
   * const text = scrubSecretText(SecretScrubInput.make({ text: "public text" })).pipe(
   *   Effect.flatMap(SecretScrubResult.FromJson.encodeEffect),
   *   Effect.runSync
   * )
   * Str.includes("\"sanitizedText\":\"public text\"")(text) // => true
   * ```
   *
   * @category converting
   */
  static readonly FromJson = S.fromJsonString(SecretScrubResult).pipe(
    withStatics((schema) => ({
      encodeEffect: S.encodeEffect(schema)
    }))
  )
}

export declare namespace SecretScrubResult {
  /**
   * Encoded representation of {@link SecretScrubResult}.
   *
   * @see {@link SecretScrubResult} for the schema that checks fields such as `sanitizedText` and `coverage`
   * @category models
   */
  export interface Encoded {
    readonly sanitizedText: string
    readonly coverage: SecretCoverage.Encoded
    readonly residue: SecretResidue.Encoded
    readonly safeForPrompt: boolean
    readonly proof: SecretScrubProof.Encoded
  }
}
