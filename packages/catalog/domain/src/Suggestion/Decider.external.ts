/**
 * The external system that scores one proposed fix for an import.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { AiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { SuggestionScore } from "@inventory/catalog-contract/Suggestion/values/SuggestionScore.value"
import { Field } from "@inventory/catalog-contract/values/Field.value"

import { $I } from "../internal/identity.ts"
import { ModelAvailability } from "../values/ModelAvailability.value.ts"

/**
 * The model asked for the probability that one proposed fix is right
 *
 * **Details**
 *
 * `status` reports whether the scorer can be asked before the pass takes a call. `score` asks about one
 * guarded fix. For a column match, `from` is empty because the column is unassigned, `to` is the catalog
 * field it would be assigned to, and `heading` identifies the source column. For a cell fix, `from` and
 * `to` are the original and proposed cell values.
 *
 * @see {@link SuggestionScore} for the range of the probability
 * @category models
 */
export class Decider extends Domain.ExternalSystem(
  "Decider",
  {
    status: {
      success: {
        availability: ModelAvailability.pipe(S.annotateKey({ description: "Whether the scorer can be asked now" }))
      }
    },
    score: {
      args: {
        field: Field.pipe(S.annotateKey({ description: "The catalog field the fix is for" })),
        from: S.String.annotateKey({ description: "The original cell value, or empty for an unassigned column" }),
        to: S.String.annotateKey({ description: "The proposed cell value or catalog field assignment" }),
        heading: S.OptionFromOptionalKey(
          S.String.annotateKey({ description: "The original heading when the fix assigns a column" })
        ),
        basis: ProposalEvidence.pipe(S.annotateKey({ description: "The file evidence the guard kept for this fix" }))
      },
      success: {
        probability: SuggestionScore.pipe(S.annotateKey({ description: "The probability the proposed fix is right" }))
      },
      error: AiUnavailable
    }
  },
  $I.named("Decider", {
    description: "The model asked for the probability that one proposed fix is right"
  })
) {}
