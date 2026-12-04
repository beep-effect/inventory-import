/**
 * Share Better Auth's settings between the Worker, the auth schema command and tests so the configuration and
 * database agree on the tables.
 *
 * **Details**
 *
 * The one thing not to break: the organisation plugin shares the app's `organization` and `member` tables, and
 * its roles are exactly the app's three. `member.role` has a CHECK constraint, so a fourth role is refused by the
 * database before any handler sees it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import type { BetterAuthOptions } from "better-auth"
import { verifyPassword } from "better-auth/crypto"
import { haveIBeenPwned } from "better-auth/plugins/haveibeenpwned"
import { organization } from "better-auth/plugins/organization"
import { memberAc, ownerAc } from "better-auth/plugins/organization/access"

import type { AuthBackgroundTasks } from "@beep/better-auth/Hooks"
import { HookRefused, hook } from "@beep/better-auth/Hooks"
import { Shipped } from "@beep/locale/LocaleTag"

import { ZoneName } from "@inventory/access-contract/Session/values/ReaderSettings.value"
import { signUpClosedMessage } from "@inventory/access-domain/Session/SignUp.rules"
import { SignUpEmail } from "@inventory/access-domain/Session/values/SignUpEmail.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { Role } from "@inventory/kernel/Role"

import { $I } from "./internal/identity.ts"

/**
 * The configured sign-in address is invalid
 *
 * @category errors
 */
export class InvalidAuthBaseUrl extends S.TaggedError<InvalidAuthBaseUrl, { readonly brand: unique symbol }>(
  $I.id("InvalidAuthBaseUrl")
)(
  "InvalidAuthBaseUrl",
  { message: S.String.pipe(S.annotateKey({ description: "Why the sign-in address was refused" })) },
  { description: "The configured sign-in address is invalid" }
) {}

export declare namespace InvalidAuthBaseUrl {
  /**
   * The failure describing an invalid sign-in base address.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidAuthBaseUrl"
    readonly message: string
  }
}

/** A person's earliest membership, as Better Auth's adapter reads it for a new session: only its organization. */
class EarliestMembership extends S.Opaque<EarliestMembership, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the membership is in" }))
  }).pipe($I.annotate("EarliestMembership", { description: "A person's earliest membership, its organization" }))
) {}

/** A member row as Better Auth's adapter hands it over. */
declare namespace EarliestMembership {
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
  }
}

/** The id of a stored member row, read only to name the row in the log; any text. */
class StoredRowId extends S.Opaque<StoredRowId, { readonly brand: unique symbol }>()(
  S.Struct({ id: S.String.pipe(S.annotateKey({ description: "The member row's id as stored" })) }).pipe(
    $I.annotate("StoredRowId", { description: "The id of a stored member row" })
  )
) {}

/** A stored row's id at the schema boundary. */
declare namespace StoredRowId {
  export interface Encoded {
    readonly id: string
  }
}

/**
 * A stored membership's organization did not decode; the session opens in no organization
 *
 * **Details**
 *
 * A person's earliest membership did not decode, so their new session opens in no organization (the picker, or the
 * screen for someone in none) instead of failing sign-in: one bad stored row never locks a person out. Names the row
 * and column while omitting the person and the stored value.
 * decision: 2026-12-01-a-malformed-earliest-membership-signs-in-with-no-organization
 *
 * @category errors
 */
export class StoredMembershipUnreadable extends S.TaggedError<
  StoredMembershipUnreadable,
  { readonly brand: unique symbol }
>($I.id("StoredMembershipUnreadable"))(
  "StoredMembershipUnreadable",
  {
    member: S.Option(S.String).pipe(S.annotateKey({ description: "The member row's id, when it is text" })),
    // literal-case: Better Auth organization field name.
    column: S.Literal("organizationId").pipe(S.annotateKey({ description: "The column that did not decode" }))
  },
  {
    description: "A stored membership's organization did not decode; the session opens in no organization"
  }
) {}

export declare namespace StoredMembershipUnreadable {
  /**
   * The diagnostic identifying the stored membership row and field that failed to decode.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "StoredMembershipUnreadable"
    readonly member: O.Option<string>
    readonly column: "organizationId"
  }
}

/**
 * A Better Auth call made by a sign-in hook rejected
 *
 * **Details**
 *
 * A call a sign-in hook makes to Better Auth rejected. Names the call, and carries neither the rejection nor what was
 * sent, which can hold a password or a person's id; the hook turns it into a defect.
 *
 * @category errors
 */
export class AuthCallRejected extends S.TaggedError<AuthCallRejected, { readonly brand: unique symbol }>(
  $I.id("AuthCallRejected")
)(
  "AuthCallRejected",
  {
    call: S.String.pipe(
      S.annotateKey({ description: "The call that rejected, by its span name (`BetterAuth.verifyPassword`)" })
    )
  },
  {
    description: "A Better Auth call made by a sign-in hook rejected"
  }
) {}

export declare namespace AuthCallRejected {
  /**
   * The tagged failure used when a Better Auth operation is refused.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "AuthCallRejected"
    readonly call: string
  }
}

/** Runs one of Better Auth's calls as `call`; a rejection is a defect that names it. */
const authCall = <A>({
  call,
  run
}: {
  readonly call: string
  readonly run: Parameters<typeof Effect.promise<A>>[0]
}): Effect.Effect<A> =>
  Effect.tryPromise({ try: run, catch: () => AuthCallRejected.make({ call }) }).pipe(
    Effect.catchTag("AuthCallRejected", (rejected) => Effect.die(rejected))
  )

/** The earliest membership's organization, or none when its row does not decode (logged, naming row and column). */
const earliestOrganization = Effect.fnUntraced(function* (
  rows: ReadonlyArray<unknown>
): Effect.fn.Return<O.Option<OrganizationId>> {
  const first = A.head(rows)
  if (O.isNone(first)) return O.none()
  const decoded = S.decodeUnknownOption(EarliestMembership)(first.value)
  if (O.isSome(decoded)) return O.some(decoded.value.organizationId)
  const member = O.map(S.decodeUnknownOption(StoredRowId)(first.value), ({ id }) => id)
  yield* Effect.logError(
    "A stored membership's organization did not decode; the session opens in no organization",
    StoredMembershipUnreadable.make({ member, column: "organizationId" })
  )
  return O.none()
})

/**
 * The app's roles as organisation-plugin roles. An admin holds every plugin permission (the plugin's owner), so
 * the person who creates an organisation can manage it; editor and viewer hold none, so membership changes need an
 * admin. What an editor may do that a viewer may not is decided by `requireRole` in the handlers, not here.
 *
 * @category constants
 */
export const organizationRoles = { admin: ownerAc, editor: memberAc, viewer: memberAc } satisfies Record<
  Role,
  typeof ownerAc | typeof memberAc
>

/** Seven days, then sign in again; the expiry moves forward once a day while the person keeps using the app. */
const sessionExpiry = Duration.days(7)
const sessionRenewalAge = Duration.days(1)
const rateLimitWindow = Duration.minutes(1)

/**
 * What a password found in known breaches is told, in the app's own words.
 *
 * @category constants
 */
export const pwnedPasswordMessage =
  "This password appears in known data breaches, so it is easy to guess. Choose a different one."

/**
 * The full Better Auth configuration for this app. `database` is the Drizzle adapter in the Worker and an in-memory
 * SQLite database in the schema script and the fast tests. The rest comes from the settings (`authSettings` in
 * Settings.config.ts) through `signIn` (SignIn.layer.ts).
 */
type AuthOptionsInput = {
  readonly database: NonNullable<BetterAuthOptions["database"]>
  readonly secret: Redacted.Redacted<string>
  /** The address people open the app at (BETTER_AUTH_URL). Unset: each request's own origin. */
  readonly baseURL: O.Option<string>
  /** Secure, `__Secure-` prefixed cookies: a production build, or an `https:` BETTER_AUTH_URL. */
  readonly secureCookies: boolean
  /** Refuse a new password found in known breaches (PWNED_PASSWORD_CHECK). */
  readonly pwnedPasswordCheck: boolean
  /** Who may make an account (SIGN_UP): asked of each new account's email. None: anyone, as the schema script needs. */
  readonly mayCreateAccount: O.Option<(email: SignUpEmail) => boolean>
  /**
   * What to hold against a stored hash for a typed password, or none to refuse it (TEST_ACCOUNT_PASSWORD: a
   * deployed stage's own password for its test accounts). None: the typed password, as Better Auth does.
   */
  readonly passwordToVerify: O.Option<(typed: string) => O.Option<string>>
  /** Runs work Better Auth does after answering (rate-limit updates, cleanup). The Worker passes `waitUntil`. */
  readonly backgroundTasks: O.Option<AuthBackgroundTasks>
  /** Off only in tests that sign in many times from one address. On in `bun run dev` and in production. */
  readonly rateLimit: boolean
  /** The host runtime for the SDK’s bounded diagnostics. */
  readonly logContext: Context.Context<never>
}

/**
 * The choices both constructions of Better Auth are made from, with no database and no secret: the site's
 * (`authOptions`) and the model Worker's, which is given its
 * database by a layer and the site's secret in its own field. One module, so both read the same tables, sign and read
 * the same cookie, and keep the same sessions.
 *
 * @category models
 */
export type AuthRulesInput = Omit<AuthOptionsInput, "database" | "secret">

/**
 * Builds Better Auth from explicit security choices, omitting absent third-party options.
 *
 * @category constructors
 */
export const authOptions = (input: AuthOptionsInput) =>
  ({ ...authRules(input), database: input.database, secret: Redacted.value(input.secret) }) satisfies BetterAuthOptions

const authLevels = { debug: "Debug", info: "Info", warn: "Warn", error: "Error" } as const

/**
 * Everything of Better Auth's configuration but its database and its secret, from explicit security choices, omitting
 * absent third-party options.
 *
 * @category constructors
 */
export const authRules = (input: AuthRulesInput) => {
  const settings = input
  const address = settings.baseURL
  const addressOptions: Pick<BetterAuthOptions, "baseURL"> = R.getSomes({ baseURL: address })
  const passwordOptions: Pick<NonNullable<BetterAuthOptions["emailAndPassword"]>, "password"> = R.getSomes({
    password: O.map(settings.passwordToVerify, (select) => ({
      verify: ({ hash, password }: { readonly hash: string; readonly password: string }) =>
        hook(
          O.match(select(password), {
            onNone: () => Effect.succeed(false),
            onSome: (held) =>
              authCall({ call: "BetterAuth.verifyPassword", run: () => verifyPassword({ hash, password: held }) })
          })
        )
    }))
  })
  const backgroundOptions: Pick<NonNullable<BetterAuthOptions["advanced"]>, "backgroundTasks"> = R.getSomes({
    backgroundTasks: O.map(settings.backgroundTasks, (handler) => ({ handler }))
  })
  const window = Duration.toSeconds(rateLimitWindow)
  return {
    appName: "Inventory",
    // SDK messages can embed an email, and their arguments can hold raw driver errors.
    logger: {
      level: "warn",
      log: (level) =>
        Effect.runSyncWith(settings.logContext)(
          Effect.logWithLevel(authLevels[level])("Better Auth reported a diagnostic")
        )
    },
    // Let our driver handle unexpected failures. Better Call otherwise prints the entire error.
    onAPIError: { throw: true },
    user: {
      additionalFields: {
        language: {
          type: [...Shipped.literals],
          returned: false,
          required: false,
          validator: { input: S.toStandardSchemaV1(Shipped) }
        },
        timeZone: {
          type: "string",
          required: false,
          returned: false,
          validator: {
            input: S.toStandardSchemaV1(
              ZoneName.pipe(
                S.decodeTo(S.String, {
                  decode: SchemaGetter.transform((zone) => zone.id),
                  encode: SchemaGetter.forbiddenEncoding
                })
              )
            )
          }
        }
      }
    },
    // Unset locally: Better Auth then takes the origin of each request, so any dev or preview port works.
    ...addressOptions,
    basePath: "/api/auth",
    // The configured address is the one trusted origin (the request's own when none is set). A sign-in, a callback or
    // a redirect from or to anywhere else is refused (INVALID_ORIGIN, INVALID_CALLBACK_URL).
    trustedOrigins: A.map(
      O.toArray(address),
      (url) =>
        S.decodeResult(S.URLFromString)(url).pipe(
          Result.getOrThrowWith(() => InvalidAuthBaseUrl.make({ message: "BETTER_AUTH_URL is not a valid URL." }))
        ).origin
    ),
    // A person cannot rename themselves (or change their picture) through Better Auth's `update-user`: it answers 404.
    // The app never compares names for permissions (identity is the id), and a name that changes under a decision
    // would still mislead whoever reads the activity list. Removing a member, leaving and deleting an organization
    // are off too: activity rows name their member through a foreign key, so the database would refuse the delete
    // once a member has done anything. A real People screen marks a member removed instead.
    disabledPaths: ["/update-user", "/organization/remove-member", "/organization/leave", "/organization/delete"],
    // Better Auth's usage telemetry reports to Better Auth's own servers: off, nothing about this app leaves it. Its
    // OpenTelemetry instrumentation does nothing inside a Worker (the `workerd` build of @better-auth/core has no
    // tracer), so the spans the telemetry sees around sign-in are the app's own (`BetterAuth.handle`, `BetterAuth.session`).
    telemetry: { enabled: false },
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      // The app sends no email, so there is no verification or reset link to click.
      requireEmailVerification: false,
      revokeSessionsOnPasswordReset: true,
      ...passwordOptions
    },
    session: {
      expiresIn: Duration.toSeconds(sessionExpiry),
      updateAge: Duration.toSeconds(sessionRenewalAge),
      // Off: every request reads the session row, so signing out or a revoked session ends at once, in every tab. A
      // cookie cache saves that one D1 read per request and in exchange keeps a revoked session working until the
      // cache expires: `{ enabled: true, maxAge: 60 }` accepts up to a minute of it. That is a production choice to
      // make with the traffic in view. Membership is read from D1 on every request anyway (SessionIdentity.ts), so a
      // member removed from an organization would lose access there at once even with the cache on.
      cookieCache: { enabled: false }
    },
    rateLimit: {
      enabled: settings.rateLimit,
      // Workers keep no memory between isolates, so counters live in D1 (the `rateLimit` table).
      storage: "database",
      window,
      max: 100,
      // Paths are relative to basePath: "/sign-in/email", not "/api/auth/sign-in/email".
      customRules: {
        "/sign-in/email": { window, max: 10 },
        "/sign-up/email": { window, max: 5 }
      }
    },
    advanced: {
      database: { joins: true },
      useSecureCookies: settings.secureCookies,
      cookiePrefix: "inventory",
      defaultCookieAttributes: { sameSite: "lax", httpOnly: true },
      // Cloudflare sets this header to the visitor's address; rate limits are counted per address.
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
      // Never skipped, not even under test, where Better Auth would skip it by default: the tests then prove it.
      disableOriginCheck: false,
      // Rate-limit updates and cleanup run after the answer is sent, kept alive by the Worker's `waitUntil`.
      ...backgroundOptions
    },
    databaseHooks: {
      user: {
        create: {
          // Sign-up is closed to everyone the owner has not named (decision "infra I8"). Refused here, where every
          // way of making an account passes, so no route can make one the setting does not allow.
          before: (user) => {
            const email: unknown = user.email
            // No rule: anyone, as the schema script needs. An email that is no text is refused.
            const allowed = O.match(settings.mayCreateAccount, {
              onNone: () => true,
              onSome: (mayCreate) => O.exists(S.decodeUnknownOption(SignUpEmail)(email), mayCreate)
            })
            return hook(allowed ? Effect.void : Effect.fail(HookRefused.make({ message: signUpClosedMessage })))
          }
        }
      },
      session: {
        create: {
          // A new session opens in the person's earliest organisation, so the app has a tenant from the first
          // request. They switch with the plugin's `set-active`, which checks membership on the server.
          before: (session, context) =>
            hook(
              O.match(O.fromNullOr(context), {
                // No request behind it (Better Auth's own bookkeeping): the session is left as it is.
                onNone: () => Effect.undefined,
                onSome: ({ context: { adapter } }) =>
                  authCall({
                    call: "BetterAuth.earliestMembership",
                    run: () =>
                      adapter.findMany<unknown>({
                        model: "member",
                        where: [{ field: "userId", value: session.userId }],
                        sortBy: { field: "createdAt", direction: "asc" },
                        limit: 1
                      })
                  }).pipe(
                    Effect.flatMap(earliestOrganization),
                    // Nobody's member yet, or their earliest membership did not decode: Better Auth wants undefined
                    // back when there is nothing to change, and the session opens in no organization.
                    Effect.flatMap(
                      O.match({
                        onNone: () => Effect.undefined,
                        onSome: (organizationId) =>
                          Effect.succeed({ data: { ...session, activeOrganizationId: organizationId } })
                      })
                    )
                  )
              })
            )
        }
      }
    },
    plugins: [
      // Have I Been Pwned: only the first five characters of the password's SHA-1 hash leave the Worker. It fails
      // closed: when the service cannot be reached, sign-up and a password change are refused (README, "Signing in").
      haveIBeenPwned({
        enabled: settings.pwnedPasswordCheck,
        customPasswordCompromisedMessage: pwnedPasswordMessage
      }),
      organization({
        // No `ac`: it is read only for dynamic (database-stored) roles, which this app does not use.
        roles: organizationRoles,
        creatorRole: "admin",
        allowUserToCreateOrganization: true,
        organizationLimit: 5,
        schema: {
          organization: {
            additionalFields: {
              defaultLanguage: {
                type: [...Shipped.literals],
                required: false,
                validator: { input: S.toStandardSchemaV1(Shipped) }
              }
            }
          },
          // The app's `member.name` is NOT NULL; the hook below fills it. Reads prefer the user's current name.
          member: { additionalFields: { name: { type: "string", required: false, input: false } } }
        },
        organizationHooks: {
          beforeAddMember: ({ member, user }) => hook(Effect.succeed({ data: { ...member, name: user.name } }))
        }
      })
    ]
  } satisfies Omit<BetterAuthOptions, "database" | "secret">
}
