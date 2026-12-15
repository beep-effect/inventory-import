/**
 * What the model is asked for an import's suggestions: the one question an adapter of `Suggester` sends.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"

import { ModelQuestion } from "../Answer/values/ModelQuestion.value.ts"
import { SuggestDigest } from "./Suggest.rules.ts"

/**
 * What the model is told about suggesting: it picks and names, and is never asked to count or to rate itself.
 *
 * @category constants
 */
export const suggestSystem = A.join(
  [
    "You help a person review a spreadsheet of inventory items. You only suggest: a person accepts or rejects every suggestion, and nothing you say is stored as an item.",
    "names: for each row in rowsWithoutName, a short name for the item taken from its description: the thing itself, in title case, without phrases like 'for general use'. Use only words the description has. Leave a row out when the description does not say what the item is.",
    "categories: for each row in rowsWithoutCategory, the one value from the categories list that fits the item's name and description. Copy it exactly as written. Leave a row out when none clearly fits.",
    "columns: for each field in fieldsWithoutColumn, the heading from unusedHeadings whose name and examples clearly hold that field. Copy the heading exactly. Leave a field out when no heading clearly fits: notes and comments are not a field.",
    "Answer only for the row numbers, fields and headings you are given."
  ],
  "\n"
)

/**
 * The question for one import: the file's name and what is open in it, with what the model is told about its job.
 *
 * **Example** (The question names the file)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { SuggestDigest } from "@inventory/catalog-domain/Suggestion/Suggest.rules"
 * import { suggestQuestion } from "@inventory/catalog-domain/Suggestion/SuggestQuestion.rules"
 *
 * const asked = SuggestDigest.make({
 *   rowsWithoutName: [],
 *   rowsWithoutCategory: [],
 *   categories: [],
 *   fieldsWithoutColumn: [],
 *   unusedHeadings: []
 * })
 * const question = Effect.runSync(suggestQuestion({ fileName: "items.csv", asked }))
 *
 * question.name // => "suggest"
 * ```
 *
 * @category constructors
 */
export const suggestQuestion = Effect.fn("Suggestions.question")(function* (input: {
  readonly fileName: string
  readonly asked: SuggestDigest
}): Effect.fn.Return<ModelQuestion, S.SchemaError> {
  const sent = yield* SuggestDigest.FromJson.encodeEffect(input.asked)
  return ModelQuestion.make({
    name: "suggest",
    prompt: `What is open in the file "${input.fileName}":\n${sent}`,
    system: O.some(suggestSystem),
    maxOutputTokens: O.some(2000)
  })
})
