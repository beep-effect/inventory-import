/**
 * The day's allowance of model calls, as the catalog's model takes from it: one declared operation, answered by the
 * usage model's `TakeCall`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { Role } from "@inventory/kernel/Role"

import { $I } from "../internal/identity.ts"
import { AllowanceAnswer } from "./values/AllowanceAnswer.value.ts"
import { CatalogModelPurpose } from "./values/CatalogModelPurpose.value.ts"

/**
 * The organization's daily allowance of model calls, taken from one call at a time
 *
 * **Details**
 *
 * `take` takes one call for the member the work runs for, with the role they had at their press. `key` names the
 * take: the adapter sends the usage model's `TakeCall` under it, so a step tried again takes no second call. A day
 * that is used up, and calls that could not be counted, are answers, not failures: the rules answer then.
 *
 * @category services
 */
export class CallAllowance extends Domain.ExternalSystem(
  "CallAllowance",
  {
    take: {
      args: {
        organizationId: S.String.annotateKey({ description: "The organization whose allowance is taken from" }),
        memberId: S.String.annotateKey({ description: "The member the call is made for" }),
        role: Role.pipe(S.annotateKey({ description: "The member's role at their press" })),
        purpose: CatalogModelPurpose.pipe(S.annotateKey({ description: "What the call is for" })),
        key: S.NonEmptyString.annotateKey({ description: "The id the take is sent under: a repeat takes nothing more" })
      },
      success: AllowanceAnswer
    }
  },
  $I.named("CallAllowance", {
    description: "The organization's daily allowance of model calls, taken from one call at a time"
  })
) {}
