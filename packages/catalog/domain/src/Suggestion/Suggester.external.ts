/**
 * The model that suggests what the rules cannot, as the catalog's model calls it: one structured answer for what is
 * open in an import.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { AiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"

import { $I } from "../internal/identity.ts"
import { SuggestDigest } from "./Suggest.rules.ts"
import { SuggestAnswer } from "./values/SuggestAnswer.value.ts"

/**
 * The model asked for suggestions on an import: it proposes and never writes
 *
 * **Details**
 *
 * `suggest` asks once for what is open in a file and answers a `SuggestAnswer` with the model that gave it. A model
 * that cannot answer, or whose answer does not fit, fails `AiUnavailable`: the adapter says so itself, because an
 * answer the declared schema rejects would otherwise be a defect. Every answer still passes the guard of
 * `Suggest.rules.ts` before anything is stored. Whether a model can be asked at all is `SuggesterStatus`'s.
 *
 * @category models
 */
export class Suggester extends Domain.ExternalSystem(
  "Suggester",
  {
    suggest: {
      args: {
        fileName: S.String.annotateKey({ description: "The file's name, as the person chose it" }),
        asked: SuggestDigest.pipe(
          S.annotateKey({ description: "What is open in the file: the questions for the model" })
        )
      },
      success: {
        value: SuggestAnswer.pipe(S.annotateKey({ description: "The model's names, categories and columns" })),
        answeredBy: AnsweredBy.cases.Model.pipe(S.annotateKey({ description: "The model that answered" }))
      },
      error: AiUnavailable
    }
  },
  $I.named("Suggester", {
    description: "The model asked for suggestions on an import: it proposes and never writes"
  })
) {}
