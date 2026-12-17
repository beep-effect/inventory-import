/**
 * Whether the model that scores fixes can be asked now, as the catalog's model calls it: one declared operation.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import { ModelAvailability } from "../values/ModelAvailability.value.ts"
import type { Decider } from "./Decider.external.ts"

/**
 * Whether the model asked to score fixes can be asked now
 *
 * **Details**
 *
 * `status` says whether the scorer can be asked now, so a pass takes a scoring call from the day's allowance only
 * when one will be made. It is declared apart from `Decider`, the scorer's answer, and every adapter of the one gives
 * the other.
 *
 * @see {@link Decider} for the score it guards
 * @category models
 */
export class DeciderStatus extends Domain.ExternalSystem(
  "DeciderStatus",
  {
    status: {
      success: {
        availability: ModelAvailability.pipe(S.annotateKey({ description: "Whether the scorer can be asked now" }))
      }
    }
  },
  $I.named("DeciderStatus", {
    description: "Whether the model asked to score fixes can be asked now"
  })
) {}
