/**
 * The region's status and tab words, in one place. A caller with the task's own words passes them as `words` on the
 * region; every tab, tag, count, sentence and downloaded file then says them. Nothing else in the region spells one.
 * The caller's words over these are `ReviewWords.make(given)`.
 *
 * @packageDocumentation
 */

import { ReviewWords } from "./values/ReviewWords.value.ts"

/**
 * The words when the caller gives none.
 *
 * @category constants
 */
export const defaultReviewWords: ReviewWords = ReviewWords.make({})
