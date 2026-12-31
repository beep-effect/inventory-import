/**
 * The signed check of one membership. Both requests name the page's member and neither is believed: the handles are made
 * again from the session's own user and that name, and compared, before any record is read.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Headers from "effect/http/Headers"
import type * as HttpBody from "effect/http/HttpBody"
import * as HttpIncomingMessage from "effect/http/HttpIncomingMessage"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import nacl from "tweetnacl"

import type { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { BetterAuthError } from "@beep/better-auth/BetterAuthError"
import type { AuthSession } from "@beep/better-auth/BetterAuthSession"

import { pageMemberHeader } from "@inventory/access-contract/Access.contract"
import { OfflineAnswer, OfflineClaim, OfflineRequest } from "@inventory/access-contract/Session/OfflineAccess.payload"
import type { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { CurrentActor } from "@inventory/kernel/Actor"
import { UserId } from "@inventory/kernel/Ids"
import { Member, MemberKey } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { AuthModels, findAuthRow } from "./authRead.ts"
import type { OfflineHandles } from "./offlineScopes.ts"
import { isLive, offlineRights, offlineScopes } from "./offlineScopes.ts"
import { requestSession, webHeadersOf } from "./signedIn.ts"

/**
 * What the site offers a browser: whether it may be prepared, and whether this server also serves the inventory feed.
 *
 * @category models
 */
export interface OfflineOffer {
  readonly offered: boolean
  readonly feed: boolean
}

/** A request whose handles are this session's own for the membership it names. */
interface OwnRequest extends OfflineHandles {
  readonly asked: OfflineRequest
  readonly session: AuthSession
  readonly key: MemberKey
}

const denied = HttpServerResponse.empty({ status: 403 })
const unavailable = HttpServerResponse.empty({ status: 503 })
const utf8 = new TextEncoder()

/**
 * Answers the signed check. The signing key is made from the site's secret and address, so a replaced isolate honors the
 * key a browser pinned.
 *
 * @category constructors
 */
export const offlineHandler = Effect.fnUntraced(function* ({
  offered,
  feed
}: OfflineOffer): Effect.fn.Return<
  O.Option<(request: HttpServerRequest.HttpServerRequest) => Effect.Effect<HttpServerResponse.HttpServerResponse>>,
  never,
  BetterAuth | MemberDirectory
> {
  const known = yield* offlineScopes
  if (O.isNone(known)) return O.none()
  const { origin, auth, seal, handlesOf, memberNow } = known.value
  // Separate the Ed25519 seed from both public handle domains. Only the public key leaves the issuer.
  const seedBytes = yield* seal("offline-import-signing-v1\n" + origin)
  const pair = nacl.sign.keyPair.fromSeed(seedBytes)
  const { publicKey } = pair
  const answer = Effect.fnUntraced(function* (
    claim: OfflineClaim
  ): Effect.fn.Return<HttpServerResponse.HttpServerResponse, S.SchemaError | HttpBody.HttpBodyError> {
    const payload = yield* OfflineClaim.encodeJson(claim)
    const signature = nacl.sign.detached(utf8.encode(payload), pair.secretKey)
    return yield* HttpServerResponse.schemaJson(OfflineAnswer)(OfflineAnswer.make({ payload, signature, publicKey }))
  })
  const accepts = (request: HttpServerRequest.HttpServerRequest) => {
    const { headers } = request
    return (
      O.exists(HttpServerRequest.toURL(request), (url) => url.origin === origin) &&
      headers.origin === origin &&
      !Headers.has(headers, "authorization") &&
      !O.exists(Headers.get(headers, "sec-fetch-site"), (site) => site !== "same-origin") &&
      headers["content-type"] === "application/json"
    )
  }

  // A missing row, a failed join or a different active organization cannot authorize erasure.
  const recheckMembership = Effect.fnUntraced(function* ({
    session: { userId },
    key
  }: OwnRequest): Effect.fn.Return<O.Option<boolean>, BetterAuthError | S.SchemaError> {
    const [memberId] = Str.split("/")(key)
    const organizationId = Str.slice(memberId.length + 1)(key)
    const stored = yield* findAuthRow({
      adapter: auth.adapter,
      spec: AuthModels.member,
      where: [
        { field: "id", value: memberId },
        { field: "organizationId", value: organizationId }
      ]
    }).pipe(Effect.map(O.filter((row) => row.id === memberId && row.organizationId === organizationId)))
    if (O.isNone(stored)) return O.none()
    const { removedAt, userId: owner } = stored.value
    if (O.isNone(removedAt)) return O.contains(owner, UserId.make(userId)) ? O.some(false) : O.none()
    if (O.isSome(owner) || O.isNone(DateTime.make(removedAt.value))) return O.none()
    return O.some(true)
  })

  const parse = (request: HttpServerRequest.HttpServerRequest) =>
    accepts(request)
      ? HttpIncomingMessage.schemaBodyJson(OfflineRequest, { onExcessProperty: "error" })(request).pipe(Effect.option)
      : Effect.succeedNone

  // An operator acting as the person learns nothing here, not even that a membership ended.
  const ownSession = Effect.fnUntraced(function* (
    request: HttpServerRequest.HttpServerRequest
  ): Effect.fn.Return<O.Option<OwnRequest["session"]>, BetterAuthError> {
    const current = yield* requestSession({ auth, headers: webHeadersOf(request.headers) })
    if (O.isNone(current) || O.isSome(current.value.impersonatorName)) return O.none()
    const live = yield* isLive(current.value)
    return live ? current : O.none()
  })

  const resolveRequest = Effect.fnUntraced(function* (
    request: HttpServerRequest.HttpServerRequest
  ): Effect.fn.Return<O.Option<OwnRequest>, BetterAuthError> {
    const input = yield* parse(request)
    const page = Headers.get(request.headers, pageMemberHeader).pipe(O.flatMap(MemberKey.decodeOption))
    if (O.isNone(input) || O.isNone(page)) return O.none()
    const asked = input.value
    const current = yield* ownSession(request)
    if (O.isNone(current)) return O.none()
    const session = current.value
    const handles = yield* handlesOf({ userId: session.userId, key: page.value })
    const own =
      OfflineRequest.guards.Prepare(asked) || (asked.scope === handles.scope && asked.account === handles.account)
    return own ? O.some({ asked, session, key: page.value, ...handles }) : O.none()
  })

  const check = Effect.fnUntraced(function* (
    request: HttpServerRequest.HttpServerRequest
  ): Effect.fn.Return<
    HttpServerResponse.HttpServerResponse,
    S.SchemaError | HttpBody.HttpBodyError | BetterAuthError | StorageUnavailable
  > {
    const resolved = yield* resolveRequest(request)
    if (O.isNone(resolved)) return denied
    const { asked, session, key, scope, account } = resolved.value
    const sessionEnds = session.expiresAt
    const checkedAt = yield* DateTime.now

    if (OfflineRequest.guards.Recheck(asked)) {
      const removed = yield* recheckMembership(resolved.value)
      if (O.isNone(removed)) return denied
      if (removed.value)
        return yield* answer(OfflineClaim.cases.Removed.make({ version: 1, origin, account, scope, checkedAt }))
    }
    const member = yield* memberNow(session)
    if (O.isNone(member)) return denied
    return yield* Effect.gen(function* () {
      const actor = yield* CurrentActor
      const { prepare, goOn, noNewFiles } = offlineRights({ offered, session, member: actor })
      const allowed = OfflineRequest.guards.Prepare(asked) ? prepare : goOn
      if (Member.key(actor) !== key || !allowed) return denied
      return yield* answer(
        OfflineClaim.cases.Granted.make({
          version: 1,
          origin,
          account,
          scope,
          checkedAt,
          sessionEnds,
          deadline: DateTime.min(sessionEnds, DateTime.addDuration(checkedAt, "24 hours")),
          role: actor.role,
          feed,
          noNewFiles
        })
      )
    }).pipe(Effect.provideService(CurrentActor, member.value))
  })
  return O.some((request: HttpServerRequest.HttpServerRequest) =>
    check(request).pipe(
      Effect.catchCause(() => Effect.succeed(unavailable)),
      Effect.map(HttpServerResponse.setHeader("cache-control", "private, no-store"))
    )
  )
})
