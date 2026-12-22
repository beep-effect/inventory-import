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
import * as Redacted from "effect/Redacted"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Hex from "effect/encoding/Hex"
import * as Headers from "effect/http/Headers"
import type * as HttpBody from "effect/http/HttpBody"
import * as HttpIncomingMessage from "effect/http/HttpIncomingMessage"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { BetterAuthError } from "@beep/better-auth/BetterAuthError"
import type { AuthSession } from "@beep/better-auth/BetterAuthSession"

import { pageMemberHeader } from "@inventory/access-contract/Access.contract"
import { OfflineAnswer, OfflineClaim, OfflineRequest } from "@inventory/access-contract/Session/OfflineAccess.payload"
import { accessHandlers } from "@inventory/access-domain/Access.handlers"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { CurrentActor } from "@inventory/kernel/Actor"
import { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { authSettings } from "../Auth.config.ts"
import type { SeededAccount, SeededMembership } from "../TestAccounts.config.ts"
import { decodedSeededAccounts } from "../TestAccounts.config.ts"
import { AuthModels, findAuthRow } from "./authRead.ts"
import { requestSession, signedIn, webHeadersOf } from "./signedIn.ts"

interface OfflineScope extends Pick<SeededMembership, "memberId" | "organizationId"> {
  readonly key: string
  readonly scope: string
  readonly account: string
}

interface SeededSession {
  readonly session: O.Some<AuthSession>
  readonly seed: SeededAccount
}

interface ResolvedRequest extends SeededSession {
  readonly asked: OfflineRequest
  readonly target: OfflineScope
}

const local = (site: URL) =>
  ((site.protocol === "http:" || site.protocol === "https:") &&
    (site.hostname === "localhost" || site.hostname === "127.0.0.1" || site.hostname === "[::1]")) ||
  (site.protocol === "https:" && Str.endsWith(".localhost")(site.hostname))

const denied = HttpServerResponse.empty({ status: 403 })
const unavailable = HttpServerResponse.empty({ status: 503 })
const utf8 = new TextEncoder()

/**
 * Build one non-exportable signing key for this preview isolate. A new isolate requires a new pin.
 *
 * @category constructors
 */
export const offlineHandler = Effect.fnUntraced(function* (
  origin: string
): Effect.fn.Return<
  O.Option<(request: HttpServerRequest.HttpServerRequest) => Effect.Effect<HttpServerResponse.HttpServerResponse>>,
  never,
  BetterAuth | MemberDirectory
> {
  const settings = yield* authSettings({ production: true }).pipe(Effect.option)
  if (O.isNone(settings)) return O.none()
  const { testAccounts, publicUrl, secret } = settings.value
  if (!testAccounts || O.isNone(secret) || !O.exists(publicUrl, (url) => local(url) && url.origin === origin))
    return O.none()
  const auth = yield* BetterAuth
  const directory = yield* MemberDirectory
  const mac = yield* Effect.promise(() =>
    crypto.subtle.importKey(
      "raw",
      utf8.encode(Redacted.value(secret.value)),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    )
  )
  const pair = yield* Effect.promise(() => crypto.subtle.generateKey({ name: "Ed25519" }, false, ["sign", "verify"]))
  if (!("publicKey" in pair)) return O.none()
  const exported = yield* Effect.promise(() => crypto.subtle.exportKey("raw", pair.publicKey))
  if (!(exported instanceof ArrayBuffer)) return O.none()
  const publicKey = new Uint8Array(exported)
  const handle = (text: string) =>
    Effect.promise(() =>
      crypto.subtle.sign("HMAC", mac, utf8.encode("offline-import-v1\n" + origin + "\n" + text))
    ).pipe(Effect.map((bytes) => Hex.encode(new Uint8Array(bytes))))
  const answer = Effect.fnUntraced(function* (
    claim: OfflineClaim
  ): Effect.fn.Return<HttpServerResponse.HttpServerResponse, S.SchemaError | HttpBody.HttpBodyError> {
    const payload = yield* OfflineClaim.encodeJson(claim)
    const signed = yield* Effect.promise(() => crypto.subtle.sign("Ed25519", pair.privateKey, utf8.encode(payload)))
    const signature = new Uint8Array(signed)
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
    const { userId } = seed
    const account = yield* handle("account\n" + userId)
    if (OfflineRequest.guards.Recheck(asked) && asked.account !== account) return O.none()
    const candidates = yield* Effect.forEach(
      seed.memberships,
      ({ memberId, organizationId }) => {
        const key = Member.key({ id: memberId, organizationId })
        return handle("scope\n" + userId + "\n" + key).pipe(
          Effect.map((scope) => ({ key, memberId, organizationId, scope }))
        )
      },
      { concurrency: 1 }
    )
    const target = A.findFirst(candidates, ({ key, scope }) =>
      OfflineRequest.guards.Prepare(asked) ? O.contains(page, key) : asked.scope === scope
    )
    if (O.isNone(target) || O.exists(page, (key) => key !== target.value.key)) return O.none()
    return O.some({ ...target.value, account })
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

  const identify = Effect.fnUntraced(function* (
    headers: Headers.Headers
  ): Effect.fn.Return<O.Option<SeededSession>, BetterAuthError> {
    const session = yield* requestSession({ auth, headers: webHeadersOf(headers) })
    if (O.isNone(session) || O.isSome(session.value.impersonatorName)) return O.none()
    const { userId, email } = session.value
    const seed = A.findFirst(
      decodedSeededAccounts,
      (row) => Str.Equivalence(row.userId, userId) && Redacted.value(row.email) === Redacted.value(email)
    )
    return O.map(seed, (account) => ({ session, seed: account }))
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
    const identity = yield* identify(request.headers)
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
    if (!DateTime.isLessThan(checkedAt, sessionEnds)) return denied

    if (OfflineRequest.guards.Recheck(asked)) {
      const removed = yield* recheckMembership({ userId: seed.userId, target })
      if (O.isNone(removed)) return denied
      if (removed.value)
        return yield* answer(OfflineClaim.cases.Removed.make({ version: 1, origin, account, scope, checkedAt }))
    }
    const user = yield* signedIn(session)
    const member = yield* accessHandlers.actorOf(user).pipe(
      Effect.provideService(MemberDirectory, directory),
      Effect.asSome,
      Effect.catchTag("NotSignedIn", () => Effect.succeedNone)
    )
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
          role: actor.role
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
