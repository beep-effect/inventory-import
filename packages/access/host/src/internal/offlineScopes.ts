/**
 * The handles an offline browser knows a membership by, and what that membership may do now. The browser only ever sends
 * back a handle that this server made, never a user, organization or member ID to look up.
 *
 * @packageDocumentation
 */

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
import { DemoGrant } from "@inventory/access-domain/Session/values/DemoGrant.value"
import type { Member, MemberKey } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { AuthSettings } from "../Auth.config.ts"
import { authSettings } from "../Auth.config.ts"
import { signedIn } from "./signedIn.ts"

/**
 * The two handles a browser knows one membership by.
 *
 * @category models
 */
export interface OfflineHandles {
  readonly scope: string
  readonly account: string
}

/**
 * What one site's server knows of its offline browsers.
 *
 * @category models
 */
export interface OfflineScopes {
  /** The site's own address, the only one a prepared browser may ask from. */
  readonly origin: string
  readonly auth: BetterAuthShape
  /** The server's secret applied to a text, for one purpose at a time: each caller starts its text with its own name. */
  readonly seal: (text: string) => Effect.Effect<Uint8Array>
  /** The handles of one person's membership, whether it still stands or not. */
  readonly handlesOf: (input: {
    readonly userId: AuthSession["userId"]
    readonly key: MemberKey
  }) => Effect.Effect<OfflineHandles>
  /** Who the session acts as now, in the organization it has open. None once that membership ended. */
  readonly memberNow: (session: AuthSession) => Effect.Effect<O.Option<Member>, StorageUnavailable>
}

/**
 * What a session and its member may do without a connection.
 *
 * **Details**
 *
 * An operator who acts as the person and a member of a demo workspace may do nothing. With the offer switched off, a
 * browser prepared earlier goes on with the file it holds and takes no other.
 *
 * @category constructors
 */
export const offlineRights = ({
  offered,
  session,
  member
}: {
  readonly offered: boolean
  readonly session: Pick<AuthSession, "impersonatorName">
  readonly member: Pick<Member, "organizationId" | "role">
}): {
  /** A browser may be prepared for this membership. */
  readonly prepare: boolean
  /** A browser prepared for it earlier may go on. */
  readonly goOn: boolean
  readonly noNewFiles: boolean
} => {
  const goOn = O.isNone(session.impersonatorName) && !DemoGrant.isWorkspace(member.organizationId)
  return { prepare: goOn && offered && member.role !== "viewer", goOn, noNewFiles: !offered }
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
 * The address a prepared browser belongs to. None unless the site has a sign-in secret and people reach it over HTTPS or
 * on their own computer: a browser stores the page's files at no other address.
 *
 * @category getters
 */
export const offlineOrigin = ({
  publicUrl,
  secret
}: Pick<AuthSettings, "publicUrl" | "secret">): O.Option<{
  readonly origin: string
  readonly secret: O.Option.Value<AuthSettings["secret"]>
}> =>
  O.all({ url: O.filter(publicUrl, (url) => url.protocol === "https:" || local(url)), secret }).pipe(
    O.map(({ url, secret }) => ({ origin: url.origin, secret }))
  )

/**
 * The scopes of this site. None where {@link offlineOrigin} finds no address for them.
 *
 * @category constructors
 */
export const offlineScopes: Effect.Effect<O.Option<OfflineScopes>, never, BetterAuth | MemberDirectory> = Effect.gen(
  function* () {
    const site = yield* authSettings({ production: true }).pipe(Effect.option, Effect.map(O.flatMap(offlineOrigin)))
    if (O.isNone(site)) return O.none()
    const { origin, secret } = site.value
    const auth = yield* BetterAuth
    const directory = yield* MemberDirectory
    const mac = yield* Effect.promise(() =>
      crypto.subtle.importKey("raw", utf8.encode(Redacted.value(secret)), { name: "HMAC", hash: "SHA-256" }, false, [
        "sign"
      ])
    )
    const seal: OfflineScopes["seal"] = (text) =>
      Effect.promise(() => crypto.subtle.sign("HMAC", mac, utf8.encode(text))).pipe(
        Effect.map((bytes) => new Uint8Array(bytes))
      )
    const handle = (text: string) =>
      seal("offline-import-v1\n" + origin + "\n" + text).pipe(Effect.map((bytes) => Hex.encode(bytes)))
    const handlesOf: OfflineScopes["handlesOf"] = ({ userId, key }) =>
      Effect.all(
        { account: handle("account\n" + userId), scope: handle("scope\n" + userId + "\n" + key) },
        { concurrency: 2 }
      )
    const memberNow: OfflineScopes["memberNow"] = Effect.fnUntraced(function* (
      session: AuthSession
    ): Effect.fn.Return<O.Option<Member>, StorageUnavailable> {
      const user = yield* signedIn(O.some(session))
      return yield* SessionHandlers.actorOf(user).pipe(
        Effect.provideService(MemberDirectory, directory),
        Effect.asSome,
        Effect.catchTag("NotSignedIn", () => Effect.succeedNone)
      )
    })
    return O.some({ origin, auth, seal, handlesOf, memberNow })
  }
)
