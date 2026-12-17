/**
 * Session boundary for knowledge commands.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as RpcMiddleware from "effect/rpc/RpcMiddleware"

import { NotSignedIn } from "@inventory/kernel/AccessError"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import { CurrentActor } from "./Actor.context.ts"

/**
 * Provide the authenticated knowledge actor or refuse an anonymous command.
 *
 * @category services
 */
export class Session extends RpcMiddleware.Service<Session, { readonly provides: CurrentActor }>()($I.id("Session"), {
  error: S.Union([NotSignedIn, StorageUnavailable])
}) {}
