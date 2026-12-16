/**
 * Who sends a command only an operator may send, as the access model reads it: the operator's own account, signed in
 * under its own name on the stage's operator list. The middleware that provides it is `AdminSession`
 * (`AdminSession.middleware.ts`). The one thing not to break: it is not the member actor's `operator` mark, which says
 * an operator is acting as a member, so no member command ever reads this context and no operator command reads the
 * member's.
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
 * Only the operator's account id: the model compares it and never reads inside it, and no name or email is recorded.
 *
 * @see {@link Operator.Encoded} for the operator context supplied to a privileged decision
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
 * The operator asking, provided around every operator command by `AdminSession`, and in a story by `Story.provide`.
 *
 * @see {@link Operator} for the identity supplied by the session
 * @category services
 */
export class CurrentOperator extends Domain.RequestContext<CurrentOperator>()(
  $I.requestContext("Actor", "CurrentOperator"),
  Operator
) {}
