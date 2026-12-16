/**
 * Wording for each return reason in review and history.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"

import { ReturnReason } from "./values/ReturnReason.value.ts"

/**
 * English text for the return reason cases.
 *
 * @category constants
 */
export const returnReasonBook = {
  cases: ReturnReason,
  en: {
    EvidenceDoesNotSay: "The evidence does not say so",
    WrongStep: "Wrong step",
    WrongStart: "Wrong start",
    AlreadyPublished: "Already published",
    NotABlocker: "Not a blocker",
    NeedsAnotherReason: "Needs another reason"
  },
  es: {},
  "es-MX": {}
} satisfies Book<typeof ReturnReason>

/**
 * Render a return reason in English.
 *
 * @category formatting
 */
export const englishReturnReason = English.words.say(returnReasonBook)
