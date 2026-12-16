/**
 * Alignment defaults and defensive CPU-budget bounds.
 *
 * @packageDocumentation
 */

import { UnitInterval } from "@beep/schema/UnitInterval"

/**
 * Default similarity threshold applied when an alignment source resolves no
 * explicit fuzzy threshold.
 *
 * **Example** (Read the default threshold)
 *
 * ```ts
 * import { DEFAULT_FUZZY_THRESHOLD } from "@beep/langextract/Alignment/AlignmentConfig"
 *
 * DEFAULT_FUZZY_THRESHOLD // => 0.82
 * ```
 *
 * @category constants
 */
export const DEFAULT_FUZZY_THRESHOLD = UnitInterval.make(0.82)

/**
 * Maximum source-text length accepted by the fuzzy alignment path.
 *
 * **Details**
 *
 * Fuzzy matching slides a query-sized word window across the source and runs
 * an `O(n*m)` Levenshtein comparison per window, so even schema-bounded inputs
 * are kept within a predictable CPU budget. When the source exceeds this limit
 * the fuzzy fallback is skipped and the candidate fails closed to `Unaligned`
 * rather than blocking the runtime.
 *
 * **Example** (Read the fuzzy source bound)
 *
 * ```ts
 * import { MAX_FUZZY_SOURCE_LENGTH } from "@beep/langextract/Alignment/AlignmentConfig"
 *
 * MAX_FUZZY_SOURCE_LENGTH // => 100000
 * ```
 *
 * @category constants
 */
export const MAX_FUZZY_SOURCE_LENGTH = 100_000

/**
 * Maximum candidate-query length accepted by the fuzzy alignment path.
 *
 * **Details**
 *
 * Queries longer than this bound skip the fuzzy fallback and fail closed to
 * `Unaligned`, keeping the per-candidate Levenshtein cost predictable.
 *
 * **Example** (Read the fuzzy query bound)
 *
 * ```ts
 * import { MAX_FUZZY_QUERY_LENGTH } from "@beep/langextract/Alignment/AlignmentConfig"
 *
 * MAX_FUZZY_QUERY_LENGTH // => 4096
 * ```
 *
 * @category constants
 */
export const MAX_FUZZY_QUERY_LENGTH = 4_096

/**
 * Maximum minimal-fold NFA transitions shared by one alignment batch.
 *
 * **Details**
 *
 * Exhaustion fails minimal-fold alignment closed for the current batch and
 * suppresses fuzzy fallback, bounding synchronous matcher work.
 *
 * **Example** (Read the minimal-fold work ceiling)
 *
 * ```ts
 * import { MAX_MINIMAL_FOLD_TRANSITIONS } from "@beep/langextract/Alignment/AlignmentConfig"
 *
 * MAX_MINIMAL_FOLD_TRANSITIONS // => 1000000
 * ```
 *
 * @category constants
 */
export const MAX_MINIMAL_FOLD_TRANSITIONS = 1_000_000

/**
 * Default extraction cap applied when an alignment source resolves no explicit
 * `maxExtractions`.
 *
 * **Details**
 *
 * The cap prevents an unbounded candidate array from multiplying the
 * per-candidate alignment cost when the caller omits an explicit limit.
 *
 * **Example** (Read the default extraction cap)
 *
 * ```ts
 * import { DEFAULT_MAX_EXTRACTIONS } from "@beep/langextract/Alignment/AlignmentConfig"
 *
 * DEFAULT_MAX_EXTRACTIONS // => 256
 * ```
 *
 * @category constants
 */
export const DEFAULT_MAX_EXTRACTIONS = 256
