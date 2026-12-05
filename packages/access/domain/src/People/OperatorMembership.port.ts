/**
 * The signed-in account is on the stage's named operator list. The host provides it only then. People writes refuse
 * while it is present.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"

import { $I } from "../internal/identity.ts"

/**
 * The operator account making this request.
 *
 * @category services
 */
export class OperatorMembership extends Context.Service<OperatorMembership, { readonly held: true }>()(
  $I.id("OperatorMembership")
) {}
