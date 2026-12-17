/**
 * The middleware in front of every operator command of the access model: it finds the operator signed in under
 * their own name and provides them as {@link CurrentOperator}, or refuses. The one thing not to break: its server
 * half returns {@link NotAnOperator} when an operator acts as a member or has an unverified email address.
 * These checks match the operator list's rules so a member's session can never send an operator command.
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
 * Provides {@link CurrentOperator} to operator commands. A missing session yields {@link NotSignedIn}, an account
 * outside the stage's operator list yields {@link NotAnOperator}, and a failed lookup yields {@link StorageUnavailable}.
 *
 * @category services
 */
export class AdminSession extends RpcMiddleware.Service<AdminSession, { readonly provides: CurrentOperator }>()(
  $I.id("AdminSession"),
  {
    error: S.Union([NotSignedIn, NotAnOperator, StorageUnavailable])
  }
) {}
