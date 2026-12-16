/**
 * The signed-in account is on the stage's named operator list. The host provides it only then. People writes refuse
 * while it is present.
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
 * @category services
 */
export class OperatorMembership extends Context.Service<OperatorMembership, OperatorMembershipShape>()(
  $I.id("OperatorMembership")
) {}
