/**
 * The operator account the access model attributes a founding to. The admin API takes it from `AdminSession`.
 * The private demo founding operation takes it from the verified claim's issuer. Member commands read the separate
 * member actor context, which carries the member's role and whether an operator is at the keyboard.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { UserId } from "@inventory/kernel/Ids"

import { $I } from "../internal/identity.ts"

/**
 * The operator a command only an operator may send acts as
 *
 * **Details**
 *
 * The model compares only the operator's {@link UserId}. It records no name or email.
 *
 * @see {@link Operator.Encoded} for the account identifier before decoding
 * @category models
 */
export class Operator extends S.Opaque<Operator, { readonly brand: unique symbol }>()(
  S.Struct({
    userId: UserId.pipe(S.annotateKey({ description: "The operator's own account" }))
  }).pipe($I.annotate("Operator", { description: "The operator a command only an operator may send acts as" }))
) {}
export declare namespace Operator {
  /**
   * The `Operator` shape as it is encoded.
   *
   * @see {@link Operator} for the schema that checks the operator behind a command
   * @category models
   */
  export interface Encoded {
    readonly userId: UserId.Encoded
  }
}

/**
 * The operator account responsible for a founding, supplied by the admin API or a verified demo claim.
 *
 * @see {@link Operator} for the identity supplied by the session
 * @category services
 */
export class CurrentOperator extends Domain.RequestContext<CurrentOperator>()(
  $I.requestContext("Actor", "CurrentOperator"),
  Operator
) {}
