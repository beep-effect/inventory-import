/**
 * An administrator closed the history of a step.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { $I } from "../../internal/identity.ts"
import { Withdrawal } from "../values/Withdrawal.value.ts"

/**
 * An administrator closed the history of a step.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "PublicationWithdrawn",
  { withdrawal: Withdrawal.annotateKey({ description: "Final signed ruling." }) },
  $I.named("PublicationWithdrawn", { description: "An administrator closed the history of a step." })
) {}
