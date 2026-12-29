/**
 * The accounts and memberships an offline browser may name, and who holds one of them now. The browser only ever sends
 * back a handle that this server made, never a user, organization or member ID to look up.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"
import * as Hex from "effect/encoding/Hex"

import type { BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { AuthSession } from "@beep/better-auth/BetterAuthSession"

import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import * as SessionHandlers from "@inventory/access-domain/Session/Session.handler"
import { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { authSettings } from "../Auth.config.ts"
import type { SeededAccount, SeededMembership } from "../TestAccounts.config.ts"
import { decodedSeededAccounts } from "../TestAccounts.config.ts"
import { signedIn } from "./signedIn.ts"

/**
 * One membership of an account, with the two handles the browser knows it by.
 *
 * @category models
 */
export interface OfflineScope extends Pick<SeededMembership, "memberId" | "organizationId"> {
  readonly key: string
  readonly scope: string
  readonly account: string
}

/**
 * A session and the seeded account it belongs to.
 *
 * @category models
 */
export interface SeededSession {
  readonly session: O.Some<AuthSession>
  readonly seed: SeededAccount
}

/**
 * What one origin's server knows of its offline browsers.
 *
 * @category models
 */
export interface OfflineScopes {
  readonly auth: BetterAuthShape
  /** The server's secret applied to a text, for one purpose at a time: each caller starts its text with its own name. */
  readonly seal: (text: string) => Effect.Effect<Uint8Array>
  /** The seeded account of a session. None for anyone else and while an operator acts as the person. */
  readonly seededOf: (session: O.Option<AuthSession>) => O.Option<SeededSession>
  /** Every membership the account was seeded with, whether it still stands or not. */
  readonly scopesOf: (seed: SeededAccount) => Effect.Effect<ReadonlyArray<OfflineScope>>
  /** Who the session acts as now, in the organization it has open. None once that membership ended. */
  readonly memberNow: (session: O.Some<AuthSession>) => Effect.Effect<O.Option<Member>, StorageUnavailable>
}

const local = (site: URL) =>
  ((site.protocol === "http:" || site.protocol === "https:") &&
    (site.hostname === "localhost" || site.hostname === "127.0.0.1" || site.hostname === "[::1]")) ||
  (site.protocol === "https:" && Str.endsWith(".localhost")(site.hostname))

const utf8 = new TextEncoder()

/**
 * The session's own end. Better Auth's answer is not relied on for it.
 *
 * @category predicates
 */
export const isLive = Effect.fnUntraced(function* (session: AuthSession): Effect.fn.Return<boolean> {
  const now = yield* DateTime.now
  return DateTime.isLessThan(now, session.expiresAt)
})

/**
 * The scopes of the site at `origin`. None unless that is this server's own local address and its accounts are the
 * seeded ones.
 *
 * @category constructors
 */
export const offlineScopes = Effect.fnUntraced(function* (
  origin: string
): Effect.fn.Return<O.Option<OfflineScopes>, never, BetterAuth | MemberDirectory> {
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
  const seal: OfflineScopes["seal"] = (text) =>
    Effect.promise(() => crypto.subtle.sign("HMAC", mac, utf8.encode(text))).pipe(
      Effect.map((bytes) => new Uint8Array(bytes))
    )
  const handle = (text: string) =>
    seal("offline-import-v1\n" + origin + "\n" + text).pipe(Effect.map((bytes) => Hex.encode(bytes)))

  const seededOf: OfflineScopes["seededOf"] = (session) => {
    if (O.isNone(session) || O.isSome(session.value.impersonatorName)) return O.none()
    const { userId, email } = session.value
    const seed = A.findFirst(
      decodedSeededAccounts,
      (row) => Str.Equivalence(row.userId, userId) && Redacted.value(row.email) === Redacted.value(email)
    )
    return O.map(seed, (account) => ({ session, seed: account }))
  }

  const scopesOf: OfflineScopes["scopesOf"] = Effect.fnUntraced(function* ({
    userId,
    memberships
  }: SeededAccount): Effect.fn.Return<ReadonlyArray<OfflineScope>> {
    const account = yield* handle("account\n" + userId)
    return yield* Effect.forEach(
      memberships,
      ({ memberId, organizationId }) => {
        const key = Member.key({ id: memberId, organizationId })
        return handle("scope\n" + userId + "\n" + key).pipe(
          Effect.map((scope) => ({ key, memberId, organizationId, scope, account }))
        )
      },
      { concurrency: 1 }
    )
  })

  const memberNow: OfflineScopes["memberNow"] = Effect.fnUntraced(function* (
    session: O.Some<AuthSession>
  ): Effect.fn.Return<O.Option<Member>, StorageUnavailable> {
    const user = yield* signedIn(session)
    return yield* SessionHandlers.actorOf(user).pipe(
      Effect.provideService(MemberDirectory, directory),
      Effect.asSome,
      Effect.catchTag("NotSignedIn", () => Effect.succeedNone)
    )
  })

  return O.some({ auth, seal, seededOf, scopesOf, memberNow })
})
