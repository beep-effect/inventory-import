/**
 * The site's sign-in, as a test of the model's Worker has it: the site's own construction of Better Auth
 * (`authOptions`, the one options module) on a store in memory, which the model's construction (`SignIn.layer.ts`) is given
 * too, as both Workers are given the one D1 database. A person signs up and in on the site's construction, and the
 * cookie they are handed is what the site's Worker forwards to the model's ("Forward the cookie", Benjamin,
 * 2026-11-26). Nothing here is the model's: what the model reads, it reads with its own construction.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { betterAuth } from "better-auth"
import type { MemoryDB } from "better-auth/adapters/memory"
import { memoryAdapter } from "better-auth/adapters/memory"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { authOptions } from "@inventory/access-host/AuthOptions"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

/** The site's signing secret in a test: what the stack hands both Workers. */
export const siteSecret = "a-test-secret-the-stack-hands-both-workers"

/** The settings the model's Worker reads its secret from, as its stack binds them: the secret, or none at all. */
const settingsOf = (secret: O.Option<string>) =>
  ConfigProvider.fromUnknown(
    O.match(secret, { onNone: () => ({}), onSome: (BETTER_AUTH_SECRET) => ({ BETTER_AUTH_SECRET }) })
  )

/** An effect run with the model Worker's settings holding `secret`, or no secret at all. */
export const withWorkerSettings = (secret: O.Option<string>) =>
  Effect.provideService(ConfigProvider.ConfigProvider, settingsOf(secret))

/** The one database, empty: Better Auth's tables, and the organisation plugin's two. */
export const authStore = (): MemoryDB => ({
  user: [],
  session: [],
  account: [],
  verification: [],
  member: [],
  organization: []
})

/** The site's construction on `store`, as the site's Worker makes it under `alchemy dev`: no Secure cookie. */
export const siteAuth = ({ store, secureCookies }: { readonly store: MemoryDB; readonly secureCookies: boolean }) =>
  betterAuth(
    authOptions({
      database: memoryAdapter(store),
      secret: Redacted.make(siteSecret),
      baseURL: secureCookies ? O.some("https://inventory.example.test") : O.none(),
      secureCookies,
      pwnedPasswordCheck: false,
      rateLimit: false,
      mayCreateAccount: O.none(),
      passwordToVerify: O.none(),
      backgroundTasks: O.none(),
      logContext: Context.empty()
    })
  )

/** The `cookie` header a browser sends back for the cookies a response set. */
const cookieOf = (headers: Headers): string =>
  A.join(
    A.map(headers.getSetCookie(), (cookie) => A.headNonEmpty(Str.split(cookie, ";"))),
    "; "
  )

/** A password long enough for the site's rule. */
const password = "a-password-long-enough"

const FixtureEmail = S.String.check(S.isMaxLength(254), S.isPattern(/^[a-z]+(?:\.[a-z]+)*@example\.test$/))

/** Who a test signs up on the site's construction: the email, the member's id, the organization and the role. */
export class SignUp extends S.Opaque<SignUp, { readonly brand: unique symbol }>()(
  S.Struct({
    email: FixtureEmail.pipe(S.annotateKey({ description: "The account's sign-in address" })),
    memberId: MemberId.pipe(S.annotateKey({ description: "The member to seed in the directory" })),
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization active at sign-in" })),
    role: Role.pipe(S.annotateKey({ description: "The member's role in that organization" }))
  }).annotate({ description: "An account to sign up on the site's test construction" })
) {
  static readonly decodeEffect = S.decodeEffect(SignUp)
}

/** The sign-up fields as they are supplied at the boundary. */
export declare namespace SignUp {
  export interface Encoded {
    readonly email: string
    readonly memberId: MemberId.Encoded
    readonly organizationId: OrganizationId.Encoded
    readonly role: Role.Encoded
  }
}

/** A person signed in on the site's construction. */
class SignedIn extends S.Opaque<SignedIn, { readonly brand: unique symbol }>()(
  S.Struct({
    userId: S.String.pipe(S.annotateKey({ description: "The account ID returned by Better Auth" })),
    cookie: S.String.pipe(S.annotateKey({ description: "The cookie header the browser sends back" })),
    sessionEnds: S.Option(S.DateTimeUtc).pipe(S.annotateKey({ description: "The end read on the site" }))
  }).annotate({ description: "The site's sign-in result for the model Worker tests" })
) {}

const SiteExpiry = S.OptionFromNullOr(S.Struct({ session: S.Struct({ expiresAt: S.DateTimeUtcFromDate }) })).pipe(
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
)

/** The site's own session expiry, decoded independently of the model adapter. */
export const siteExpiry = (answer: { readonly session: { readonly expiresAt: Date } } | null) =>
  SiteExpiry.decodeEffect(answer).pipe(Effect.map(O.map(({ session }) => session.expiresAt)), Effect.orDie)

/** A rejected SDK operation in the site's test construction. */
class SiteAuthError extends S.TaggedError<SiteAuthError, { readonly brand: unique symbol }>()(
  "SiteAuthError",
  { operation: S.String, cause: S.Defect({ includeStack: true }) },
  { description: "A rejected Better Auth fixture operation" }
) {}

export type { SiteAuthError }

/** Lift a site SDK call, keeping the operation and its original rejection. */
export const siteOperation =
  (operation: string) =>
  <A>(run: Parameters<typeof Effect.tryPromise<A, SiteAuthError>>[0]["try"]): Effect.Effect<A, SiteAuthError> =>
    Effect.tryPromise({ try: run, catch: (cause) => SiteAuthError.make({ operation, cause }) })

/**
 * `email` signed up on the site's construction, made a member of `organizationId` as `role` there, then signed in, so
 * the session opens in that organization: the id Better Auth gave the account, the cookie the browser holds, and the
 * session's end as the site's construction reads it.
 */
export const signedInMember = Effect.fnUntraced(function* ({
  store,
  member,
  secureCookies
}: {
  readonly store: MemoryDB
  readonly member: SignUp
  readonly secureCookies: boolean
}): Effect.fn.Return<SignedIn, SiteAuthError> {
  const auth = siteAuth({ store, secureCookies })
  const signedUp = yield* siteOperation("signUpEmail")(() =>
    auth.api.signUpEmail({ body: { name: `Member ${member.memberId}`, email: member.email, password } })
  )
  const at = DateTime.makeUnsafe(0).pipe(DateTime.toDateUtc)
  // The organisation and the membership as the site's own writes make them, through Better Auth's adapter.
  const { adapter } = yield* siteOperation("$context")(() => auth.$context)
  yield* siteOperation("create organization")(() =>
    adapter.create({
      model: "organization",
      data: { id: member.organizationId, name: member.organizationId, slug: member.organizationId, createdAt: at },
      forceAllowId: true
    })
  )
  yield* siteOperation("create member")(() =>
    adapter.create({
      model: "member",
      data: {
        id: member.memberId,
        organizationId: member.organizationId,
        userId: signedUp.user.id,
        role: member.role,
        createdAt: at
      },
      forceAllowId: true
    })
  )
  const signedIn = yield* siteOperation("signInEmail")(() =>
    auth.api.signInEmail({ body: { email: member.email, password }, returnHeaders: true })
  )
  const cookie = cookieOf(signedIn.headers)
  const onSite = yield* siteOperation("getSession")(() => auth.api.getSession({ headers: new Headers({ cookie }) }))
  return SignedIn.make({ userId: signedUp.user.id, cookie, sessionEnds: yield* siteExpiry(onSite) })
})
