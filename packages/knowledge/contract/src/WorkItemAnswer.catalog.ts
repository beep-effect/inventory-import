/**
 * Wording for each work item answer in review and history.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"
import { modelEntry } from "@beep/locale/Entry"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

const WorkItemAnswerLabel = LiteralKit(["Blocked", "Cleared", "NotKnown", "Withdrawn"]).pipe(
  $I.annotate("WorkItemAnswerLabel", { description: "Labels for each work item answer." })
)

/**
 * English text for the work item answer cases.
 *
 * @category constants
 */
export const workItemAnswerBook = {
  cases: WorkItemAnswerLabel,
  en: { Blocked: "Blocked", Cleared: "Not blocked", NotKnown: "Not known", Withdrawn: "Withdrawn" },
  es: {
    Blocked: modelEntry({
      text: "Bloqueado",
      sourceHash: "18f2a0947f9d6523991b29b450307f22773f57d65f7efb98d48a167df04d6b1d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    Cleared: modelEntry({
      text: "No bloqueado",
      sourceHash: "8625218ce52a445d1ff37a254106dbfd55da02cb8b814a3f801fac24a08c4524",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    NotKnown: modelEntry({
      text: "Desconocido",
      sourceHash: "117adf013b8521b57cc432f1d680aa8ca8ffe7ac83edfa7e0a5867794a6429cc",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    Withdrawn: modelEntry({
      text: "Retirado",
      sourceHash: "00c0b03fcfa2ac02fc0be8f640ccb282dc899197395335c38f2051f36f25d98b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof WorkItemAnswerLabel>

/**
 * Render a work item answer in English.
 *
 * @category formatting
 */
export const englishWorkItemAnswer = English.words.say(workItemAnswerBook)
