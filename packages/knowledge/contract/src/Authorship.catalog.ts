/**
 * Wording for each authorship in review and history.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"

import { Authorship } from "./values/Authorship.value.ts"

/**
 * English text for the authorship cases.
 *
 * @category constants
 */
export const authorshipBook = {
  cases: Authorship,
  en: { Independent: "Independent", SelfSourced: "Self-sourced", AuthorUnknown: "Author unknown" },
  es: {},
  "es-MX": {}
} satisfies Book<typeof Authorship>

/**
 * Render a authorship in English.
 *
 * @category formatting
 */
export const englishAuthorship = English.words.say(authorshipBook)
