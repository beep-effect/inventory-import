/**
 * Who a prepared browser's read acts for. A read carries no body and no `Origin`, so it is checked by what the browser
 * itself says of the request and by the membership's handle.
 *
 * @packageDocumentation
 */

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
import { isLive, offlineRights, offlineScopes } from "./internal/offlineScopes.ts"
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

const signInFirst = NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })

const memberOf = ({ origin, auth, handlesOf, memberNow }: OfflineScopes): OfflineMember =>
  Effect.fn("OfflineMember.of")(function* (
    request: HttpServerRequest.HttpServerRequest
  ): Effect.fn.Return<O.Option<Member>, NotSignedIn | StorageUnavailable> {
    if (!ownRead({ origin, request })) return O.none()
    // Never the session that was kept for this request: an answer may have waited while the person signed out.
    const session = yield* auth.session(webHeadersOf(request.headers)).pipe(sessionRefused)
    if (O.isNone(session)) return yield* signInFirst
    const live = yield* isLive(session.value)
    if (!live) return yield* signInFirst
    // A viewer reads too, and so does a browser that may take no new file.
    const member = yield* memberNow(session.value).pipe(
      Effect.map(O.filter((now) => offlineRights({ offered: true, session: session.value, member: now }).goOn))
    )
    if (O.isNone(member)) return O.none()
    // The handle holds the person and the membership, so another's handle never matches the one made here.
    const { scope } = yield* handlesOf({ userId: session.value.userId, key: Member.key(member.value) })
    return O.contains(Headers.get(request.headers, offlineScopeHeader), scope) ? member : O.none()
  })

/**
 * Who a prepared browser's read acts for, and the site's own address. None where no browser can be prepared at all.
 *
 * **Gotchas**
 *
 * The answer holds for the moment it was given. Ask again before sending an answer that waited.
 *
 * @category constructors
 */
export const offlineReaders: Effect.Effect<
  O.Option<{ readonly origin: string; readonly memberOf: OfflineMember }>,
  never,
  BetterAuth | MemberDirectory
> = Effect.map(
  offlineScopes,
  O.map((scopes) => ({ origin: scopes.origin, memberOf: memberOf(scopes) }))
)
