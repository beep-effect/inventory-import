/**
 * Wording for each authorship in review and history.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"
import { modelEntry } from "@beep/locale/Entry"

import { Authorship } from "./values/Authorship.value.ts"

/**
 * English text for the authorship cases.
 *
 * @category constants
 */
export const authorshipBook = {
  cases: Authorship,
  en: { Independent: "Independent", SelfSourced: "Self-sourced", AuthorUnknown: "Author unknown" },
  es: {
    Independent: modelEntry({
      text: "Independiente",
      sourceHash: "6cbf0605ed3d9f53d3f06ccfc0bd398ebb83446cff46d4333da36e79921740e8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    SelfSourced: modelEntry({
      text: "De origen propio",
      sourceHash: "318583c6e070562ea2bb413dae3c5774c5270575827fb6bd6a2c5d54f20d0b82",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    AuthorUnknown: modelEntry({
      text: "Autor desconocido",
      sourceHash: "c16c7aa60b9b87b95450ec7aa170c8a0d5fc923800924da8c74267533203b44d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof Authorship>

/**
 * Render a authorship in English.
 *
 * @category formatting
 */
export const englishAuthorship = English.words.say(authorshipBook)
