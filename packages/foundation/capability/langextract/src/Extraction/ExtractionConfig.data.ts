/**
 * Defensive extraction bounds that fail closed at decode time.
 *
 * @packageDocumentation
 */

/**
 * Maximum source-text length accepted by a LangExtract request.
 *
 * **Details**
 *
 * Fuzzy alignment is `O(sourceWords * candidateChars * candidateCount)`, so
 * each axis is bounded before any untrusted document or model output reaches
 * parsing or the synchronous alignment path.
 *
 * **Example** (Read the request text bound)
 *
 * ```ts
 * import { MAX_REQUEST_TEXT_LENGTH } from "@beep/langextract/Extraction/ExtractionConfig"
 *
 * MAX_REQUEST_TEXT_LENGTH // => 1000000
 * ```
 *
 * @category constants
 */
export const MAX_REQUEST_TEXT_LENGTH = 1_000_000

/**
 * Maximum label and text length accepted on one extraction candidate.
 *
 * **Example** (Read the candidate text bound)
 *
 * ```ts
 * import { MAX_CANDIDATE_TEXT_LENGTH } from "@beep/langextract/Extraction/ExtractionConfig"
 *
 * MAX_CANDIDATE_TEXT_LENGTH // => 4096
 * ```
 *
 * @category constants
 */
export const MAX_CANDIDATE_TEXT_LENGTH = 4_096

/**
 * Maximum attribute entries accepted on one extraction candidate.
 *
 * **Example** (Read the candidate attribute bound)
 *
 * ```ts
 * import { MAX_CANDIDATE_ATTRIBUTES } from "@beep/langextract/Extraction/ExtractionConfig"
 *
 * MAX_CANDIDATE_ATTRIBUTES // => 64
 * ```
 *
 * @category constants
 */
export const MAX_CANDIDATE_ATTRIBUTES = 64

/**
 * Maximum few-shot examples accepted on one LangExtract request.
 *
 * **Example** (Read the request example bound)
 *
 * ```ts
 * import { MAX_REQUEST_EXAMPLES } from "@beep/langextract/Extraction/ExtractionConfig"
 *
 * MAX_REQUEST_EXAMPLES // => 64
 * ```
 *
 * @category constants
 */
export const MAX_REQUEST_EXAMPLES = 64

/**
 * Maximum extraction candidates accepted at any LangExtract boundary.
 *
 * **Example** (Read the candidate limit)
 *
 * ```ts
 * import { MAX_EXTRACTION_CANDIDATES } from "@beep/langextract/Extraction/ExtractionConfig"
 *
 * MAX_EXTRACTION_CANDIDATES // => 1024
 * ```
 *
 * @category constants
 */
export const MAX_EXTRACTION_CANDIDATES = 1_024
