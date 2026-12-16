/**
 * Wording for each reason in review and history.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"

import { Reason } from "./values/Reason.value.ts"

/**
 * English text for the reason cases.
 *
 * @category constants
 */
export const reasonBook = {
  cases: Reason,
  en: {
    WaitsOnPullRequest: "Waits on pull request {$number}",
    WaitsOnGoal: "Waits on goal {$goal}",
    WaitsOnStep: "Waits on step {$goal}#{$step}",
    WaitsOnDecision: "Waits on decision {$decision}",
    CheckFailing: "Check {$check} fails",
    WaitsOnBenjamin: "Waits on Benjamin"
  },
  es: {},
  "es-MX": {}
} satisfies Book<typeof Reason>

/**
 * Render a reason in English.
 *
 * @category formatting
 */
export const englishReason = English.words.say(reasonBook)
