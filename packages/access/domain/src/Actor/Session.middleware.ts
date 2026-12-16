/**
 * The middleware in front of every member command of the access model: it finds who is signed in and provides them
 * as {@link CurrentActor}, or refuses with the kernel's {@link NotSignedIn}. The one thing not to break: no member
 * command is taken without it, so a decide never runs for nobody.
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
 * Provides {@link CurrentActor} to member commands. The command cannot run if nobody is signed in
 * ({@link NotSignedIn}) or the session records cannot be reached ({@link StorageUnavailable}).
 *
 * @category services
 */
export class Session extends RpcMiddleware.Service<Session, { readonly provides: CurrentActor }>()($I.id("Session"), {
  error: S.Union([NotSignedIn, StorageUnavailable])
}) {}
