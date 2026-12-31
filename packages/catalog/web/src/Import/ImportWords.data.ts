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
  notRecorded: "Not recorded",
  // The parts of Not imported that the review's own words (Needs a decision, Cannot import, Left out) do not name.
  changedAtWrite: "Changed after Confirm",
  unsplit: "Not settled",
  unsplitNote:
    "Not settled: this import was confirmed before the app kept which of these rows needed a decision and which could not be imported, so they are counted together."
} as const

/**
 * The review's words for this import (`words` on the region): the ones it shares with the result come from
 * `importWords`; the rest keep the region's own defaults.
 *
 * @category constants
 */
export const reviewStepWords: Partial<ReviewWords> = { stored: importWords.Already, all: importWords.all }

/**
 * The most columns that are not imported a step names in its own line. Past it the line gives their number, and a press
 * lists them.
 *
 * @category constants
 */
export const maxNamedColumns = 3
