/**
 * Wording for each probe answer in review and history.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"

import { ProbeAnswer } from "./values/ProbeAnswer.value.ts"

/**
 * English text for the probe answer cases.
 *
 * @category constants
 */
export const probeAnswerBook = {
  cases: ProbeAnswer,
  en: { Holds: "Holds", Fails: "Fails", NotChecked: "Could not check" },
  es: {},
  "es-MX": {}
} satisfies Book<typeof ProbeAnswer>

/**
 * Render a probe answer in English.
 *
 * @category formatting
 */
export const englishProbeAnswer = English.words.say(probeAnswerBook)
