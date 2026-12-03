/**
 * What Review tells the person after asking for suggestions.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"

import { modelTroubles } from "../Answer/AiUnavailable.rejection.ts"
import { SuggestionAnswer, SuggestionFallback } from "./values/SuggestionAnswer.value.ts"
import { SuggestionLine } from "./values/SuggestionLine.value.ts"

/** The fallback cause, worded for the reader. */
export const suggestionFallback = {
  cases: SuggestionFallback,
  en: {
    NoQuestions: "Nothing was left to suggest, so no model was asked.",
    AllowanceUsed: "The day's AI calls are used, so the rules answered.",
    CountedAllowanceUsed:
      ".input {$count :integer useGrouping=never}\n{{The day's {$count} AI calls are used, so the rules answered.}}",
    AllowanceUnavailable:
      "The AI calls could not be counted just now, so the model was not asked. Try again in a moment.",
    ModelFailed: "{$kind} The rules answered instead."
  },
  es: {},
  "es-MX": {},
  parameters: { kind: ({ value, say }) => say(value, modelTroubles) }
} satisfies Book<typeof SuggestionFallback>

/** The attribution shown after a suggestion request. */
export const suggestionAnswer = {
  cases: SuggestionAnswer,
  en: {
    Model: "Answered by the model {$model}.",
    Rules: "Answered by the fixed rules, not a model: {$cause}"
  },
  es: {},
  "es-MX": {},
  parameters: { cause: ({ value, say }) => say(value, suggestionFallback) }
} satisfies Book<typeof SuggestionAnswer>

/** What was suggested, refused or left for the person. */
export const suggestionLine = {
  cases: SuggestionLine,
  en: {
    NoQuestions: "Suggested nothing: every row the rules cannot fix has a suggestion already, or has nothing to go on",
    NoSuggestions: "Suggested nothing: there was nothing left to suggest from",
    Names:
      ".input {$count :integer useGrouping=never}\n.match $count\none {{Suggested {$count} name}}\n* {{Suggested {$count} names}}",
    NamesFromDescription:
      ".input {$count :integer useGrouping=never}\n.match $count\none {{Suggested {$count} name from the description}}\n* {{Suggested {$count} names from the description}}",
    Categories:
      ".input {$count :integer useGrouping=never}\n.match $count\none {{Suggested {$count} category}}\n* {{Suggested {$count} categories}}",
    Columns:
      ".input {$count :integer useGrouping=never}\n.match $count\none {{Suggested {$count} column}}\n* {{Suggested {$count} columns}}",
    Refused:
      ".input {$count :integer useGrouping=never}\n.match $count\none {{Turned down {$count} suggestion that did not pass the checks}}\n* {{Turned down {$count} suggestions that did not pass the checks}}",
    CategoriesLeft:
      ".input {$count :integer useGrouping=never}\n.match $count\none {{Left {$count} category for you: a rule does not guess a category}}\n* {{Left {$count} categories for you: a rule does not guess a category}}"
  },
  es: {},
  "es-MX": {}
} satisfies Book<typeof SuggestionLine>

/** Today's English explanation of a suggestion request. */
export const englishSuggestionAnswer = English.words.say(suggestionAnswer)

/** Today's English result line of a suggestion request. */
export const englishSuggestionLine = English.words.say(suggestionLine)
