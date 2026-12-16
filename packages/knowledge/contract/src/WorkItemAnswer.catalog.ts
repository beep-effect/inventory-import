/**
 * Wording for each work item answer in review and history.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"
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
  es: {},
  "es-MX": {}
} satisfies Book<typeof WorkItemAnswerLabel>

/**
 * Render a work item answer in English.
 *
 * @category formatting
 */
export const englishWorkItemAnswer = English.words.say(workItemAnswerBook)
