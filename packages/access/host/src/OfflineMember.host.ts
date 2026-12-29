/**
 * Who a prepared browser's read acts for. A read carries no body and no `Origin`, so it is checked by what the browser
 * itself says of the request and by the membership's handle.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Headers from "effect/http/Headers"
import * as HttpServerRequest from "effect/http/HttpServerRequest"

import type { BetterAuth } from "@beep/better-auth/BetterAuth"

import type { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { OfflineScopes } from "./internal/offlineScopes.ts"
import { isLive, offlineScopes } from "./internal/offlineScopes.ts"
import { webHeadersOf } from "./internal/signedIn.ts"
import { sessionRefused } from "./internal/storage.ts"

/**
 * Names the prepared membership on a read. It is the handle this server gave the browser with its grant.
 *
 * @category constants
 */
export const offlineScopeHeader = "x-offline-scope"

/**
 * The member a request acts for, read afresh on every call. None when the person may not read that membership's
 * organization, whatever the reason.
 *
 * @category models
 */
export type OfflineMember = (
  request: HttpServerRequest.HttpServerRequest
) => Effect.Effect<O.Option<Member>, NotSignedIn | StorageUnavailable>

const ownRead = ({
  origin,
  request
}: {
  readonly origin: string
  readonly request: HttpServerRequest.HttpServerRequest
}) =>
  O.exists(HttpServerRequest.toURL(request), (url) => url.origin === origin) &&
  O.contains(Headers.get(request.headers, "sec-fetch-site"), "same-origin") &&
  !Headers.has(request.headers, "authorization")

const memberOf = ({
  origin,
  scopes: { auth, seededOf, scopesOf, memberNow }
}: {
  readonly origin: string
  readonly scopes: OfflineScopes
}): OfflineMember =>
  Effect.fn("OfflineMember.of")(function* (
    request: HttpServerRequest.HttpServerRequest
  ): Effect.fn.Return<O.Option<Member>, NotSignedIn | StorageUnavailable> {
    if (!ownRead({ origin, request })) return O.none()
    // Never the session that was kept for this request: an answer may have waited while the person signed out.
    const session = yield* auth.session(webHeadersOf(request.headers)).pipe(sessionRefused)
    const live = yield* O.match(session, { onNone: () => Effect.succeed(false), onSome: isLive })
    if (!live) return yield* NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
    const identity = seededOf(session)
    if (O.isNone(identity)) return O.none()
    const known = yield* scopesOf(identity.value.seed)
    const named = Headers.get(request.headers, offlineScopeHeader)
    const target = A.findFirst(known, ({ scope }) => O.contains(named, scope))
    if (O.isNone(target)) return O.none()
    const member = yield* memberNow(identity.value.session)
    return O.filter(member, (current) => Member.key(current) === target.value.key)
  })

/**
 * Who a read of the site at `origin` acts for. None where the site prepares no browser for offline work.
 *
 * **Gotchas**
 *
 * The answer holds for the moment it was given. Ask again before sending an answer that waited.
 *
 * @category constructors
 */
export const offlineMember = (
  origin: string
): Effect.Effect<O.Option<OfflineMember>, never, BetterAuth | MemberDirectory> =>
  Effect.map(
    offlineScopes(origin),
    O.map((scopes) => memberOf({ origin, scopes }))
  )
