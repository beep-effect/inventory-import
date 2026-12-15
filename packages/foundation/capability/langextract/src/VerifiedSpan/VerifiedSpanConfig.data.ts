/**
 * The verified-span normalization contract version and its defensive bounds.
 *
 * @packageDocumentation
 */

/**
 * Version of the locator-only normalization contract implemented here.
 *
 * **Example** (Read the normalization version)
 *
 * ```ts
 * import { VERIFIED_SPAN_NORMALIZATION_VERSION } from "@beep/langextract/VerifiedSpan/VerifiedSpanConfig"
 *
 * VERIFIED_SPAN_NORMALIZATION_VERSION // => "1"
 * ```
 *
 * @category constants
 */
export const VERIFIED_SPAN_NORMALIZATION_VERSION = "1"

/**
 * Maximum source-text length accepted by strict locator mapping.
 *
 * **Details**
 *
 * Longer sources fail closed as `LimitExceeded` before normalization runs, so an unbounded document never occupies
 * the per-code-unit offset maps.
 *
 * **Example** (Read the source text bound)
 *
 * ```ts
 * import { MAX_SOURCE_TEXT_LENGTH } from "@beep/langextract/VerifiedSpan/VerifiedSpanConfig"
 *
 * MAX_SOURCE_TEXT_LENGTH // => 1000000
 * ```
 *
 * @category constants
 */
export const MAX_SOURCE_TEXT_LENGTH = 1_000_000

/**
 * Maximum locator length accepted by strict locator mapping.
 *
 * **Details**
 *
 * Longer locators fail closed as `LimitExceeded` before any raw or normalized search runs.
 *
 * **Example** (Read the locator bound)
 *
 * ```ts
 * import { MAX_LOCATOR_LENGTH } from "@beep/langextract/VerifiedSpan/VerifiedSpanConfig"
 *
 * MAX_LOCATOR_LENGTH // => 4096
 * ```
 *
 * @category constants
 */
export const MAX_LOCATOR_LENGTH = 4_096
