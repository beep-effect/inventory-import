/**
 * The middleware in front of every operator command of the access model: it finds the operator signed in under
 * their own name and provides them as {@link CurrentOperator}, or refuses. The one thing not to break: its server
 * half refuses a session marked as an operator acting as a member and an operator whose email is not verified, as
 * the operator list's own checks do today, so an operator command is never sent from a member's session.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as RpcMiddleware from "effect/rpc/RpcMiddleware"

import { NotSignedIn } from "@inventory/kernel/AccessError"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import { CurrentOperator } from "./Operator.context.ts"
import { NotAnOperator } from "./Operator.rejection.ts"

/**
 * The middleware every operator command of the access model names: it provides {@link CurrentOperator}, or fails
 * with {@link NotSignedIn} when nobody is signed in and {@link NotAnOperator} when the account is not one of the
 * stage's operators.
 *
 * @category services
 */
export class AdminSession extends RpcMiddleware.Service<AdminSession, { readonly provides: CurrentOperator }>()(
  $I.id("AdminSession"),
  {
    error: S.Union([NotSignedIn, NotAnOperator, StorageUnavailable])
  }
) {}
