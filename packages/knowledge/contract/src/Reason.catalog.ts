/**
 * Wording for each reason in review and history.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"
import { modelEntry } from "@beep/locale/Entry"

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
  es: {
    WaitsOnPullRequest: modelEntry({
      text: "Espera a la pull request {$number}",
      sourceHash: "bae7100324d5776e78c66ab69650deb85481292c99da9f851c63e987f1755805",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    WaitsOnGoal: modelEntry({
      text: "Espera al objetivo {$goal}",
      sourceHash: "e53f63ca713b0eb248a5b89edc035af0f0f39d55a1feb6aaab19df026d6951fa",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    WaitsOnStep: modelEntry({
      text: "Espera al paso {$goal}#{$step}",
      sourceHash: "c8e6dfb5edbb8463fdcf9833e9ff8a508b65283ec7bfc5600c43dfdcbb6ce815",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    WaitsOnDecision: modelEntry({
      text: "Espera a la decisión {$decision}",
      sourceHash: "285bd134d1eba828c7ee611f9ad5b16d47704a2587af26dbdaddb4843e00a1d4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    CheckFailing: modelEntry({
      text: "La comprobación {$check} falla",
      sourceHash: "c5fda0aa37a786cd07e9988bf14c83d08f1ba257b89e727d93d6964e864ddd02",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    WaitsOnBenjamin: modelEntry({
      text: "Espera a Benjamin",
      sourceHash: "9b9191b99510d2eca6dcb4a987d4271993d3866ae3f3522ee8b0990dd2e4d597",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof Reason>

/**
 * Render a reason in English.
 *
 * @category formatting
 */
export const englishReason = English.words.say(reasonBook)
