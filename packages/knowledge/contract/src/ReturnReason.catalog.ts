/**
 * Wording for each return reason in review and history.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"
import { modelEntry } from "@beep/locale/Entry"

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
  es: {
    EvidenceDoesNotSay: modelEntry({
      text: "La evidencia no lo indica",
      sourceHash: "e9877bc68eda5efe7f07083e6c796f18fc09af6875ae77963941fddc36f4f2b0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    WrongStep: modelEntry({
      text: "Paso incorrecto",
      sourceHash: "7f09005e1bec2cd885341e3f5a9b7b6012aa7d120b693426696397eb202221fb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    WrongStart: modelEntry({
      text: "Inicio incorrecto",
      sourceHash: "7d98b25befc9af115d401d0a2d390f9e67fdcfb7a0f5f030d3f5b7e2903148de",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    AlreadyPublished: modelEntry({
      text: "Ya publicada",
      sourceHash: "5df8fe6317fd157e6101d29bf3cb55bcd4a3dd5d15fdbac6e24581289c15af64",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-31",
      reviewed: false
    }),
    NotABlocker: modelEntry({
      text: "No es un bloqueo",
      sourceHash: "a3469b936303a81849836d417b0b21f5981202a678de7a6990f56f0fe405004b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    NeedsAnotherReason: modelEntry({
      text: "Necesita otro motivo",
      sourceHash: "0ddd617cc97142f72f46a8228e629e18d9e9e314d762d35e13b02373c51f95a6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof ReturnReason>

/**
 * Render a return reason in English.
 *
 * @category formatting
 */
export const englishReturnReason = English.words.say(returnReasonBook)
