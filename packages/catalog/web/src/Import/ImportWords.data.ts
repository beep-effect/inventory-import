/**
 * The import's status words, set once, and the ones the review step takes from them. Keep the outcome words shared
 * between review and result.
 *
 * @packageDocumentation
 */

import type { ReviewWords } from "@inventory/review/Region/values/ReviewWords.value"

/**
 * Every status word of the import, set once: the result's pills and tabs and the review's tabs and tags read them from
 * here. The outcomes before the confirm (Ready, Needs a decision, Cannot import) are the review's own words.
 *
 * @category constants
 */
export const importWords = {
  Created: "Imported",
  Updated: "Updated",
  Already: "Already there",
  NotImported: "Not imported",
  TakenBack: "Taken back",
  all: "All",
  // Who decided, where no name is recorded for the decision. Never the person who confirmed.
  notRecorded: "Not recorded"
} as const

/**
 * The review's words for this import (`words` on the region): the ones it shares with the result come from
 * `importWords`; the rest keep the region's own defaults.
 *
 * @category constants
 */
export const reviewStepWords: Partial<ReviewWords> = { stored: importWords.Already, all: importWords.all }
