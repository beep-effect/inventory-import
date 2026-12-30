/**
 * The personal preview recognizes only the seed's account and membership pairs. A recheck can name a
 * previously issued handle, never a user, organization or member ID to look up.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as Headers from "effect/http/Headers"
import type * as HttpBody from "effect/http/HttpBody"
import * as HttpIncomingMessage from "effect/http/HttpIncomingMessage"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import nacl from "tweetnacl"

import type { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { BetterAuthError } from "@beep/better-auth/BetterAuthError"

import { pageMemberHeader } from "@inventory/access-contract/Access.contract"
import { OfflineAnswer, OfflineClaim, OfflineRequest } from "@inventory/access-contract/Session/OfflineAccess.payload"
import type { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { CurrentActor } from "@inventory/kernel/Actor"
import { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { SeededAccount } from "../TestAccounts.config.ts"
import { AuthModels, findAuthRow } from "./authRead.ts"
import type { OfflineScope, SeededSession } from "./offlineScopes.ts"
import { isLive, offlineScopes } from "./offlineScopes.ts"
import { requestSession, webHeadersOf } from "./signedIn.ts"

interface ResolvedRequest extends SeededSession {
  readonly asked: OfflineRequest
  readonly target: OfflineScope
}

const denied = HttpServerResponse.empty({ status: 403 })
const unavailable = HttpServerResponse.empty({ status: 503 })
const utf8 = new TextEncoder()

/**
 * Bind the signing key to the local stage and origin so a replacement isolate honors the existing pin. A grant says
 * `feed` where this server also serves the inventory feed, and `sharing` where a draft prepared offline may be shared.
 *
 * @category constructors
 */
export const offlineHandler = Effect.fnUntraced(function* ({
  origin,
  feed,
  sharing
}: {
  readonly origin: string
  readonly feed: boolean
  readonly sharing: boolean
}): Effect.fn.Return<
  O.Option<(request: HttpServerRequest.HttpServerRequest) => Effect.Effect<HttpServerResponse.HttpServerResponse>>,
  never,
  BetterAuth | MemberDirectory
> {
  const known = yield* offlineScopes(origin)
  if (O.isNone(known)) return O.none()
  const { auth, seal, seededOf, scopesOf, memberNow } = known.value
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

  const resolveScope = Effect.fnUntraced(function* ({
    asked,
    seed,
    page
  }: {
    readonly asked: OfflineRequest
    readonly seed: SeededAccount
    readonly page: O.Option<string>
  }): Effect.fn.Return<O.Option<OfflineScope>> {
    const candidates = yield* scopesOf(seed)
    return A.findFirst(candidates, ({ key, scope, account }) =>
      OfflineRequest.guards.Prepare(asked)
        ? O.contains(page, key)
        : asked.scope === scope && asked.account === account && !O.exists(page, (named) => named !== key)
    )
  })

  // A missing row, a failed join or a different active organization cannot authorize erasure.
  const recheckMembership = Effect.fnUntraced(function* ({
    userId,
    target: { memberId, organizationId }
  }: {
    readonly userId: SeededAccount["userId"]
    readonly target: OfflineScope
  }): Effect.fn.Return<O.Option<boolean>, BetterAuthError | S.SchemaError> {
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
    if (O.isNone(removedAt)) return O.contains(owner, userId) ? O.some(false) : O.none()
    if (O.isSome(owner) || O.isNone(DateTime.make(removedAt.value))) return O.none()
    return O.some(true)
  })

  const parse = (request: HttpServerRequest.HttpServerRequest) =>
    accepts(request)
      ? HttpIncomingMessage.schemaBodyJson(OfflineRequest, { onExcessProperty: "error" })(request).pipe(Effect.option)
      : Effect.succeedNone

  const resolveRequest = Effect.fnUntraced(function* (
    request: HttpServerRequest.HttpServerRequest
  ): Effect.fn.Return<O.Option<ResolvedRequest>, BetterAuthError> {
    const input = yield* parse(request)
    if (O.isNone(input)) return O.none()
    const asked = input.value
    const current = yield* requestSession({ auth, headers: webHeadersOf(request.headers) })
    const identity = seededOf(current)
    if (O.isNone(identity)) return O.none()
    const { session, seed } = identity.value
    const target = yield* resolveScope({ asked, seed, page: Headers.get(request.headers, pageMemberHeader) })
    if (O.isNone(target)) return O.none()
    return O.some({ asked, session, seed, target: target.value })
  })

  const check = Effect.fnUntraced(function* (
    request: HttpServerRequest.HttpServerRequest
  ): Effect.fn.Return<
    HttpServerResponse.HttpServerResponse,
    S.SchemaError | HttpBody.HttpBodyError | BetterAuthError | StorageUnavailable
  > {
    const resolved = yield* resolveRequest(request)
    if (O.isNone(resolved)) return denied
    const { asked, session, seed, target } = resolved.value
    const { scope, key, account } = target
    const sessionEnds = session.value.expiresAt
    const checkedAt = yield* DateTime.now
    const live = yield* isLive(session.value)
    if (!live) return denied

    if (OfflineRequest.guards.Recheck(asked)) {
      const removed = yield* recheckMembership({ userId: seed.userId, target })
      if (O.isNone(removed)) return denied
      if (removed.value)
        return yield* answer(OfflineClaim.cases.Removed.make({ version: 1, origin, account, scope, checkedAt }))
    }
    const member = yield* memberNow(session)
    if (O.isNone(member)) return denied
    return yield* Effect.gen(function* () {
      const actor = yield* CurrentActor
      if (Member.key(actor) !== key || (OfflineRequest.guards.Prepare(asked) && actor.role === "viewer")) return denied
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
          sharing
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
