/**
 * Wording for each probe answer in review and history.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"
import { modelEntry } from "@beep/locale/Entry"

import { ProbeAnswer } from "./values/ProbeAnswer.value.ts"

/**
 * English text for the probe answer cases.
 *
 * @category constants
 */
export const probeAnswerBook = {
  cases: ProbeAnswer,
  en: { Holds: "Holds", Fails: "Fails", NotChecked: "Could not check" },
  es: {
    Holds: modelEntry({
      text: "Se cumple",
      sourceHash: "7f1d4110839d57e2af9270234aee4add089e3f73e65b9a01be79fde71af3bae2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    Fails: modelEntry({
      text: "Falla",
      sourceHash: "c5d507708563fdfb4e693545580e3e01173a5974e13b48febc3f9e3cae03ea48",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    NotChecked: modelEntry({
      text: "No se pudo comprobar",
      sourceHash: "9411f8b803826fd2a8d911e839118ef1a1da447bdff60940b5278d6aba67e1f9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof ProbeAnswer>

/**
 * Render a probe answer in English.
 *
 * @category formatting
 */
export const englishProbeAnswer = English.words.say(probeAnswerBook)
