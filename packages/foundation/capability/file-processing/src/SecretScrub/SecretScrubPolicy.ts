/**
 * Pure retention decisions and private-constructor prompt capability.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Brand from "effect/Brand"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Bank from "@beep/schema/CredentialPatternBank"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../internal/identity.ts"
import type { SecretRetentionRecord, SecretScrubResult } from "./SecretScrub.schema.ts"
import { SecretCoverage, SecretResidue, SecretRetentionClass } from "./SecretScrub.schema.ts"

const PromptAdmissibleText = S.String.pipe(
  S.brand("FileProcessingPromptAdmissibleText"),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  })),
  $I.annotate("PromptAdmissibleText", { description: "Private-constructor prompt admission capability." })
)

/**
 * Branded prompt text minted only by `promptTextFromScrub`; it is not an authorization verdict.
 *
 * **Details**
 *
 * The schema constructor is private to preserve the mint boundary.
 *
 * **Example** (Accept only minted prompt text)
 *
 * ```ts
 * import type { PromptAdmissibleText } from "@beep/file-processing/SecretScrub/SecretScrubPolicy"
 * import * as Str from "effect/String"
 *
 * const excerptLength = (text: PromptAdmissibleText): number => Str.length(text)
 * excerptLength.length // => 1
 * ```
 *
 * @category models
 */
export type PromptAdmissibleText = Brand.Branded<string, "FileProcessingPromptAdmissibleText">

/**
 * Mint prompt text only from a true result with known/clear status and independently rechecked sanitized bytes.
 *
 * **Example** (Mint from a scrub result)
 *
 * ```ts
 * import { SecretScrubInput } from "@beep/file-processing/SecretScrub/SecretScrub"
 * import { promptTextFromScrub } from "@beep/file-processing/SecretScrub/SecretScrubPolicy"
 * import { scrubSecretText } from "@beep/file-processing/SecretScrub/SecretScrubService"
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 *
 * const result = Effect.runSync(scrubSecretText(SecretScrubInput.make({ text: "public text" })))
 * O.isSome(promptTextFromScrub(result)) // => true
 * ```
 *
 * @category converting
 */
export const promptTextFromScrub = (result: SecretScrubResult): O.Option<PromptAdmissibleText> =>
  result.safeForPrompt &&
  SecretCoverage.is.Known(result.coverage) &&
  SecretResidue.is.Clear(result.residue) &&
  A.isReadonlyArrayEmpty(Bank.detectCredentials(result.sanitizedText))
    ? PromptAdmissibleText.decodeOption(result.sanitizedText)
    : O.none()

/**
 * Compute the ratified deadline; audit uses twelve calendar months rather than a fixed day approximation.
 *
 * **Example** (Compute a raw deadline)
 *
 * ```ts
 * import { SecretRetentionRecord } from "@beep/file-processing/SecretScrub/SecretScrub"
 * import { secretRetentionDeadline } from "@beep/file-processing/SecretScrub/SecretScrubPolicy"
 *
 * const record = SecretRetentionRecord.make({
 *   retentionClass: "TransientRaw",
 *   createdAtEpochMillis: 0,
 *   purposeResolved: false,
 *   pinned: false
 * })
 * secretRetentionDeadline(record) // => 604800000
 * ```
 *
 * @category getters
 */
export const secretRetentionDeadline = (record: SecretRetentionRecord): number =>
  SecretRetentionClass.match(record.retentionClass, {
    TransientRaw: () => record.createdAtEpochMillis + Duration.toMillis(Duration.days(7)),
    ScrubProof: () => record.createdAtEpochMillis + Duration.toMillis(Duration.days(30)),
    Audit: () =>
      DateTime.makeUnsafe(record.createdAtEpochMillis).pipe(DateTime.add({ months: 12 }), DateTime.toEpochMillis)
  })

/**
 * Decide purge eligibility without I/O: raw resolves immediately; only unresolved-review proof may be pinned.
 *
 * **Example** (Purge resolved raw metadata)
 *
 * ```ts
 * import { SecretRetentionRecord } from "@beep/file-processing/SecretScrub/SecretScrub"
 * import { isSecretPurgeEligible } from "@beep/file-processing/SecretScrub/SecretScrubPolicy"
 *
 * const record = SecretRetentionRecord.make({
 *   retentionClass: "TransientRaw",
 *   createdAtEpochMillis: 0,
 *   purposeResolved: true,
 *   pinned: false
 * })
 * isSecretPurgeEligible(record, 0) // => true
 * ```
 *
 * @category predicates
 */
export const isSecretPurgeEligible: {
  /**
   * Data-first: decide for one record at a clock reading.
   *
   * **Example** (Data-first purge decision)
   *
   * ```ts
   * import { SecretRetentionRecord } from "@beep/file-processing/SecretScrub/SecretScrub"
   * import { isSecretPurgeEligible } from "@beep/file-processing/SecretScrub/SecretScrubPolicy"
   *
   * const record = SecretRetentionRecord.make({
   *   retentionClass: "ScrubProof",
   *   createdAtEpochMillis: 0,
   *   purposeResolved: false,
   *   pinned: true
   * })
   * isSecretPurgeEligible(record, Number.MAX_SAFE_INTEGER) // => false
   * ```
   *
   * @category predicates
   */
  (record: SecretRetentionRecord, nowEpochMillis: number): boolean
  /**
   * Data-last: a predicate over records for one clock reading.
   *
   * **Example** (Data-last purge decision)
   *
   * ```ts
   * import { SecretRetentionRecord } from "@beep/file-processing/SecretScrub/SecretScrub"
   * import { isSecretPurgeEligible } from "@beep/file-processing/SecretScrub/SecretScrubPolicy"
   *
   * const record = SecretRetentionRecord.make({
   *   retentionClass: "Audit",
   *   createdAtEpochMillis: 0,
   *   purposeResolved: false,
   *   pinned: false
   * })
   * isSecretPurgeEligible(0)(record) // => false
   * ```
   *
   * @category predicates
   */
  (nowEpochMillis: number): (record: SecretRetentionRecord) => boolean
} = dual(
  2,
  (record: SecretRetentionRecord, nowEpochMillis: number): boolean =>
    (SecretRetentionClass.is.TransientRaw(record.retentionClass) && record.purposeResolved) ||
    (!(SecretRetentionClass.is.ScrubProof(record.retentionClass) && record.pinned) &&
      nowEpochMillis >= secretRetentionDeadline(record))
)
