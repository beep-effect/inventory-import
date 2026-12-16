/**
 * Shared operator refusal for People and Groups write handlers: an account on the operator list or an impersonating
 * operator cannot change memberships, teams or defined roles.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { AccessReason, Forbidden } from "@inventory/kernel/AccessError"
import { ActingOperator, CurrentActor } from "@inventory/kernel/Actor"

import { OperatorMembership } from "../People/OperatorMembership.port.ts"

/**
 * Fail with {@link Forbidden} when {@link OperatorMembership} or {@link ActingOperator} is present.
 *
 * @category programs
 */
export const refuseOperator = Effect.fn("People.operator")(function* (): Effect.fn.Return<
  void,
  Forbidden,
  CurrentActor
> {
  const operator = yield* Effect.serviceOption(OperatorMembership)
  const acting = yield* Effect.serviceOption(ActingOperator)
  if (O.isNone(operator) && O.isNone(acting)) return
  const actor = yield* CurrentActor
  return yield* Forbidden.make({
    detail: AccessReason.cases.OperatorMembership.make({ organization: actor.organizationName }),
    required: "admin"
  })
})
