/**
 * The middleware in front of every command and read of the usage model: it finds who is signed in and provides them
 * as `CurrentActor` (`Actor.context.ts`), or refuses with the kernel's `NotSignedIn`. Its server half is the host's
 * (the one session lookup of the kernel's port, at the hosted half of move 2); a test gives its own. The one thing not
 * to break: no command and no read of the model is served without it, so a decide or a `validate` never runs for
 * nobody.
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
 * The middleware every command and guarded read of the model names: it provides `CurrentActor`, or fails with the
 * kernel's `NotSignedIn` when nobody is signed in, so nothing is taken or read. A client needs its half too
 * (`requiredForClient`; Benjamin, 2026-11-28, "Yes, required"): one built without saying who calls does not type-check,
 * where before it was built and every call of it refused.
 *
 * @category services
 */
export class Session extends RpcMiddleware.Service<Session, { readonly provides: CurrentActor }>()($I.id("Session"), {
  error: S.Union([NotSignedIn, StorageUnavailable]),
  requiredForClient: true
}) {}

/**
 * The client half for a client whose every call says who acts in its own headers: the site's gateway, which hands on
 * the member's cookie with each `TakeCall`, and a test, which names its person per call. It adds nothing to a call.
 * The page's half is its own (`UsageSessionClient` in the app), since the page's member goes on every call there.
 */
export const SessionSaidPerCall = RpcMiddleware.layerClient(Session, ({ next, request }) => next(request))
