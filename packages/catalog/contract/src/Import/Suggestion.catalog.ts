/**
 * What Review tells the person after asking for suggestions.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"
import { modelEntry } from "@beep/locale/Entry"

import { modelTroubles } from "../Answer/AiUnavailable.rejection.ts"
import { SuggestionAnswer, SuggestionFallback } from "./values/SuggestionAnswer.value.ts"
import { SuggestionLine } from "./values/SuggestionLine.value.ts"

/**
 * The fallback cause, worded for the reader.
 *
 * @category constants
 */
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
  es: {
    NoQuestions: modelEntry({
      text: "No quedaba nada que sugerir, así que no se consultó a ningún modelo.",
      sourceHash: "b548228d714e21d49a6deaada87e4d2f3fdec15f5aa93d88d57f8bb31b45db06",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    AllowanceUsed: modelEntry({
      text: "Se han agotado las llamadas de IA del día, así que respondieron las reglas.",
      sourceHash: "b96c68ee12e0b496bde72c26658b7e7c439cc3512234de1417d700fcd6664a5a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    CountedAllowanceUsed: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n{{Se han agotado las {$count} llamadas de IA del día, así que respondieron las reglas.}}",
      sourceHash: "a82a3402776d51c60b27dd963dbb75d440ffc35bed51b84d9a5e9a8626addb47",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    AllowanceUnavailable: modelEntry({
      text: "No se pudieron contar las llamadas de IA en este momento, así que no se consultó al modelo. Inténtalo de nuevo en unos instantes.",
      sourceHash: "ab72890efdcff30efac4af34c5c0195096d7dbe393db11c0fd99e2b5ab27f76a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ModelFailed: modelEntry({
      text: "{$kind} En su lugar, respondieron las reglas.",
      sourceHash: "0f7d182151a59ab6f54f125ad78f515be758529fdeb5d18a203d9fef527d9d31",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    })
  },
  "es-MX": {},
  parameters: { kind: ({ value, say }) => say(value, modelTroubles) }
} satisfies Book<typeof SuggestionFallback>

/**
 * The attribution shown after a suggestion request.
 *
 * @category constants
 */
export const suggestionAnswer = {
  cases: SuggestionAnswer,
  en: {
    Model: "Answered by the model {$model}.",
    Rules: "Answered by the fixed rules, not a model: {$cause}"
  },
  es: {
    Model: modelEntry({
      text: "Respondió el modelo {$model}.",
      sourceHash: "47f222fbeda92eac9951bd0a6bce03ad52b8b904f82cc31a06f57ef245183c99",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Rules: modelEntry({
      text: "Respondieron las reglas fijas, no un modelo: {$cause}",
      sourceHash: "13e1d4871a70e59d4b9f517aa634b64789498b379538706c1738316448744a0f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    })
  },
  "es-MX": {},
  parameters: { cause: ({ value, say }) => say(value, suggestionFallback) }
} satisfies Book<typeof SuggestionAnswer>

/**
 * What was suggested, refused or left for the person.
 *
 * @category constants
 */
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
  es: {
    NoQuestions: modelEntry({
      text: "No se sugirió nada: cada fila que las reglas no pueden corregir ya tiene una sugerencia o no hay nada en que basarse",
      sourceHash: "434319e024c4ef51587e94398727e2a6301a915f28b815f1033b3265fad613c3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NoSuggestions: modelEntry({
      text: "No se sugirió nada: no quedaba nada a partir de lo que sugerir",
      sourceHash: "13fc1d0626ed96b86d0f9829d19bba59f970a82af6c27b01ce38c92b20127120",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Names: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\none {{Se sugirió {$count} nombre}}\n* {{Se sugirieron {$count} nombres}}",
      sourceHash: "1ea5d768781229a883d09ff24e7c2506c25ada504bb7489cfa015c3b459cd211",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NamesFromDescription: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\none {{Se sugirió {$count} nombre a partir de la descripción}}\n* {{Se sugirieron {$count} nombres a partir de la descripción}}",
      sourceHash: "bbc4afd8a2196d7ef18fa83144f936cce81d5eb9ed9adbe8e52c152cb99369d1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Categories: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\none {{Se sugirió {$count} categoría}}\n* {{Se sugirieron {$count} categorías}}",
      sourceHash: "af7976b5896f0dd4490d2a0fcc89799b7aaa06dca94f0808375f9c05a5c4cd77",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Columns: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\none {{Se sugirió {$count} columna}}\n* {{Se sugirieron {$count} columnas}}",
      sourceHash: "125d6ea719f5da367e02678e491a630dbe045e109af81e4218b1dad271d100fe",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Refused: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\none {{Se descartó {$count} sugerencia que no superó las comprobaciones}}\n* {{Se descartaron {$count} sugerencias que no superaron las comprobaciones}}",
      sourceHash: "b53c6f5fb3b2a654db0dbbb8cb17275029a74b62ccebf76e7d7313ab73e79b44",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    CategoriesLeft: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\none {{Quedan {$count} categoría para ti: una regla no adivina una categoría}}\n* {{Quedan {$count} categorías para ti: una regla no adivina una categoría}}",
      sourceHash: "75c763251fa9f263c889480d55e3fb626f60b87be5adc6feb571f4daa3f9ce1e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof SuggestionLine>

/**
 * Today's English explanation of a suggestion request.
 *
 * @category formatting
 */
export const englishSuggestionAnswer = English.words.say(suggestionAnswer)

/**
 * Today's English result line of a suggestion request.
 *
 * @category formatting
 */
export const englishSuggestionLine = English.words.say(suggestionLine)
