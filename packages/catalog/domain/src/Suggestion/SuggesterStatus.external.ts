/**
 * Whether the model that suggests can be asked now, as the catalog's model calls it: one declared operation.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import { ModelAvailability } from "../values/ModelAvailability.value.ts"

/**
 * Whether the model asked for suggestions can be asked now
 *
 * **Details**
 *
 * `status` says whether a model can be asked now, so a pass takes a call from the day's allowance only when one will
 * be made. It is declared apart from `Suggester`, the model's answer, and every adapter of the one gives the other.
 *
 * @category models
 */
export class SuggesterStatus extends Domain.ExternalSystem(
  "SuggesterStatus",
  {
    status: {
      success: {
        availability: ModelAvailability.pipe(S.annotateKey({ description: "Whether a model can be asked now" }))
      }
    }
  },
  $I.named("SuggesterStatus", {
    description: "Whether the model asked for suggestions can be asked now"
  })
) {}
