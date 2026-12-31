/**
 * Wording for each correction in review and history.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"
import { modelEntry } from "@beep/locale/Entry"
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
  es: {
    Changed: modelEntry({
      text: "Cambió",
      sourceHash: "0f0400923446ca459bc885792d26adcb28502da879352ed035de8e89aa443400",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    Refuted: modelEntry({
      text: "Era incorrecto",
      sourceHash: "4335b1ed50718280ba87e64aa4b72b283b03cfd25b145cee722205c7f16be39e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof CorrectionLabel>

/**
 * Render a correction in English.
 *
 * @category formatting
 */
export const englishCorrection = English.words.say(correctionBook)
