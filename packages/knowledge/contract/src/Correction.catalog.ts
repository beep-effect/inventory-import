/**
 * Wording for each correction in review and history.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

const CorrectionLabel = LiteralKit(["Changed", "Refuted"]).pipe(
  $I.annotate("CorrectionLabel", { description: "Labels for each correction." })
)

/**
 * English text for the correction cases.
 *
 * @category constants
 */
export const correctionBook = {
  cases: CorrectionLabel,
  en: { Changed: "It changed", Refuted: "It was wrong" },
  es: {},
  "es-MX": {}
} satisfies Book<typeof CorrectionLabel>

/**
 * Render a correction in English.
 *
 * @category formatting
 */
export const englishCorrection = English.words.say(correctionBook)
