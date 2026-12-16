/**
 * The host provides {@link OperatorMembership} only when the signed-in account is on the stage's named operator
 * list. People writes refuse while it is present.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"

import { $I } from "../internal/identity.ts"

/**
 * What the operator service holds: only that the signed-in account is a named operator.
 *
 * @see {@link OperatorMembership} for the service that supplies these reads
 * @category services
 */
export interface OperatorMembershipShape {
  /** Always true: the service is provided only for a named operator. */
  readonly held: true
}

/**
 * The operator account making this request.
 *
 * @see {@link OperatorMembershipShape} for the flag that identifies a named operator
 * @category services
 */
export class OperatorMembership extends Context.Service<OperatorMembership, OperatorMembershipShape>()(
  $I.id("OperatorMembership")
) {}
