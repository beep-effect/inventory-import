/**
 * Share Better Auth's settings between the Worker, the auth schema command and tests so the configuration and
 * database agree on the tables.
 *
 * **Details**
 *
 * The one thing not to break: the organisation plugin shares the app's `organization` and `member` tables, and
 * {@link organizationRoles} defines permissions for the three values of {@link Role}.
 * `member.role` has a CHECK constraint, so a fourth role is refused by the
 * database before any handler sees it. An admin-defined role is a separate row: it names one of the three as its
 * base and can only take the plugin's permissions away from that base. `member.definedRole` points at it.
 * `member.role` stays admin, editor or viewer, so the existing rules and audit lines keep reading those three.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual, flow, memoize } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import type { GenericEndpointContext } from "@better-auth/core"
import { i18n } from "@better-auth/i18n"
import type { BetterAuthOptions, BetterAuthPlugin } from "better-auth"
import { APIError, createAuthMiddleware, getOAuthState } from "better-auth/api"
import { verifyPassword } from "better-auth/crypto"
import { lastLoginMethod } from "better-auth/plugins"
import type { Statements } from "better-auth/plugins/access"
import { createAccessControl } from "better-auth/plugins/access"
import { emailOTP } from "better-auth/plugins/email-otp"
import { haveIBeenPwned } from "better-auth/plugins/haveibeenpwned"
import type { OrganizationOptions } from "better-auth/plugins/organization"
import { organization } from "better-auth/plugins/organization"
import { defaultStatements, memberAc, ownerAc } from "better-auth/plugins/organization/access"

import { LoginMethod, lastLoginMethodCookie } from "@beep/better-auth/ClientSchema"
import type { AuthBackgroundTasks } from "@beep/better-auth/Hooks"
import { HookRefused, hook, hookBackgroundTask, hookSync } from "@beep/better-auth/Hooks"
import type { Translation } from "@beep/locale/Catalog"
import * as Formatters from "@beep/locale/Formatters"
import type { Translated } from "@beep/locale/LocaleTag"
import { Shipped, readerTags } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"
import { wordsFor } from "@beep/locale/Words"

import { authRefusalBook } from "@inventory/access-contract/Session/AuthRefusal.catalog"
import { AuthRefusalCode } from "@inventory/access-contract/Session/values/AuthRefusalCode.value"
import { demoPaths } from "@inventory/access-contract/Session/values/DemoTicket.value"
import { ReaderSettings, ZoneName } from "@inventory/access-contract/Session/values/ReaderSettings.value"
import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import type { SignInCodeDeliveryShape } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { SignInCodeUndelivered } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { signUpClosedMessage } from "@inventory/access-domain/Session/SignUp.rules"
import { InvitationMessage } from "@inventory/access-domain/Session/values/InvitationMessage.value"
import { CodeKind, SignInCodeMessage } from "@inventory/access-domain/Session/values/SignInCode.value"
import { SignUpEmail } from "@inventory/access-domain/Session/values/SignUpEmail.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores, withDeclared } from "./AuthComposition.config.ts"
import { definedRoleLimits } from "./DefinedRole.config.ts"
import type { SocialProviders } from "./SocialSignIn.config.ts"
import { socialAuthOptions } from "./SocialSignIn.config.ts"
import { ssoSession } from "./SsoSession.config.ts"
import { admittedSessionGuard } from "./internal/admittedSession.ts"
import { boundSessionCreation, freshAccountGuard } from "./internal/freshAccount.ts"
import { isHandoffSession } from "./internal/handoffSession.ts"
import { $I } from "./internal/identity.ts"
import { OrganizationAuditHooks, TeamAuditHooks } from "./internal/organizationHooks.ts"
import { supportLinkRefusal } from "./internal/supportSession.ts"

/**
 * The website supplies one pending {@link AccountEmail}, the site origin and the verification sender
 * from {@link SignInCodeDeliveryShape}.
 *
 * @category models
 */
export interface ProfileVerification {
  readonly recipient: AccountEmail
  readonly origin: string
  readonly deliver: SignInCodeDeliveryShape["deliver"]
}

/**
 * The configured sign-in address is invalid
 *
 * @see {@link InvalidAuthBaseUrl.Encoded} for the error tag and the reason the address was refused
 * @category errors
 */
export class InvalidAuthBaseUrl extends S.TaggedError<InvalidAuthBaseUrl, { readonly brand: unique symbol }>(
  $I.id("InvalidAuthBaseUrl")
)(
  "InvalidAuthBaseUrl",
  { message: S.String.pipe(S.annotateKey({ description: "Why the sign-in address was refused" })) },
  { description: "The configured sign-in address is invalid" }
) {
  static readonly is = S.is(this)
}

export declare namespace InvalidAuthBaseUrl {
  /**
   * The failure describing an invalid sign-in base address.
   *
   * @see {@link InvalidAuthBaseUrl} for the schema that reads the rejected address diagnostic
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
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

/** A member row as Better Auth's adapter hands it over. */
declare namespace EarliestMembership {
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
  }
}

/** Any text can identify the stored member row in the {@link StoredMembershipUnreadable} log entry. */
class StoredRowId extends S.Opaque<StoredRowId, { readonly brand: unique symbol }>()(
  S.Struct({ id: S.String.pipe(S.annotateKey({ description: "The member row's id as stored" })) }).pipe(
    $I.annotate("StoredRowId", { description: "The id of a stored member row" })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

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
 * @see {@link StoredMembershipUnreadable.Encoded} for the tag, optional row ID and unreadable column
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
   * @see {@link StoredMembershipUnreadable} for the schema that identifies the unreadable membership field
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
 * @see {@link AuthCallRejected.Encoded} for the error tag and name of the rejected call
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
   * @see {@link AuthCallRejected} for the schema that identifies the failed Better Auth call
   * @category models
   */
  export interface Encoded {
    readonly _tag: "AuthCallRejected"
    readonly call: string
  }
}

/** Runs a Better Auth call and turns a rejection into an {@link AuthCallRejected} defect naming the call. */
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

/** Returns no organization and logs {@link StoredMembershipUnreadable} if the earliest membership cannot be decoded. */
const earliestOrganization = Effect.fnUntraced(function* (
  rows: ReadonlyArray<unknown>
): Effect.fn.Return<O.Option<OrganizationId>> {
  const first = A.head(rows)
  if (O.isNone(first)) return O.none()
  const decoded = EarliestMembership.decodeUnknownOption(first.value)
  if (O.isSome(decoded)) return O.some(decoded.value.organizationId)
  const member = O.map(StoredRowId.decodeUnknownOption(first.value), ({ id }) => id)
  yield* Effect.logError(
    "A stored membership's organization did not decode; the session opens in no organization",
    StoredMembershipUnreadable.make({ member, column: "organizationId" })
  )
  return O.none()
})

const organizationStatements: Statements = defaultStatements
const organizationAc = createAccessControl(organizationStatements)

const runAuditHook = <Id, Hooks>(options: {
  readonly tag: Context.Service<Id, Hooks>
  readonly run: (hooks: Hooks) => Effect.Effect<void, HookRefused>
}): Effect.Effect<void, HookRefused> =>
  options.tag.pipe(Effect.serviceOption, Effect.flatMap(O.match({ onNone: () => Effect.void, onSome: options.run })))

/**
 * Maps each {@link Role} to its organization plugin permissions. An admin holds every plugin permission (the plugin's owner), so
 * the person who creates an organisation can manage it; editor and viewer hold none, so membership changes need an
 * admin. What an editor may do that a viewer may not is decided by `requireRole` in the handlers, not here.
 *
 * @category constants
 */
export const organizationRoles = { admin: ownerAc, editor: memberAc, viewer: memberAc } satisfies Record<
  Role,
  typeof ownerAc | typeof memberAc
>

/** A stored organization's default language, as Better Auth's adapter reads the row. */
class OrganizationLanguage extends S.Opaque<OrganizationLanguage, { readonly brand: unique symbol }>()(
  S.Struct({
    defaultLanguage: Shipped.pipe(S.annotateKey({ description: "The organization's default language" }))
  }).pipe($I.annotate("OrganizationLanguage", { description: "A stored organization's default language" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

/** An organization row at the schema boundary. */
declare namespace OrganizationLanguage {
  export interface Encoded {
    readonly defaultLanguage: Shipped.Encoded
  }
}

/** The organization a request's session works in, when it names one. */
const activeOrganization = (session: R.ReadonlyRecord<string, unknown>): O.Option<string> =>
  S.decodeUnknownOption(S.String)(session["activeOrganizationId"])

/**
 * Builds {@link ReaderSettings} from the person's language and their active organization's default.
 * None without a session (a sign-in, a sign-up), so the browser's languages decide.
 */
const storedLanguages = Effect.fnUntraced(function* (
  context: GenericEndpointContext
): Effect.fn.Return<O.Option<ReaderSettings>> {
  const signedIn = O.fromNullishOr(context.context.session)
  if (O.isNone(signedIn)) return O.none()
  const { session, user } = signedIn.value
  const organization = yield* O.match(activeOrganization(session), {
    onNone: () => Effect.succeed(O.none<OrganizationLanguage>()),
    onSome: (organizationId) =>
      authCall({
        call: "BetterAuth.organizationLanguage",
        run: () =>
          context.context.adapter.findOne<unknown>({
            model: "organization",
            where: [{ field: "id", value: organizationId }]
          })
      }).pipe(Effect.map((row) => O.flatMap(O.fromNullishOr(row), OrganizationLanguage.decodeUnknownOption)))
  })
  return O.some(
    ReaderSettings.make({
      language: Shipped.decodeUnknownOption(user["language"]),
      defaultLanguage: O.map(organization, ({ defaultLanguage }) => defaultLanguage),
      timeZone: O.none()
    })
  )
})

/**
 * {@link ReaderSettings.preferences} selects the refusal language from the person's setting, their organization's
 * default, the browser's `Accept-Language` and finally English, in that order.
 */
const refusalLanguage = (context: GenericEndpointContext): Effect.Effect<Shipped> =>
  Effect.map(
    storedLanguages(context),
    (stored) =>
      ReaderSettings.preferences({
        stored,
        acceptLanguage: context.headers?.get("accept-language"),
        browserZone: undefined
      }).tag
  )

/** Translations from {@link authRefusalBook}, indexed by language and refusal code. */
const refusalEntries: R.ReadonlyRecord<Translated, Translation<typeof AuthRefusalCode>> = authRefusalBook

/**
 * Each {@link AuthRefusalCode} translated by {@link authRefusalBook} for `tag` (in Mexican Spanish,
 * its own or the Spanish). A code it lacks is left out, so its message stays the English Better Auth wrote.
 */
const formatRefusals = memoize(({ tag }: { readonly tag: Translated }): Record<string, string> => {
  const words = wordsFor(Formatters.make(Reader.make({ tag, zone: DateTime.zoneMakeNamedUnsafe("UTC") })))
  const translated = (code: AuthRefusalCode) =>
    R.has<string, unknown>(refusalEntries[tag], code) || R.has<string, unknown>(refusalEntries.es, code)
  return R.fromIterableWith(A.filter(AuthRefusalCode.literals, translated), (code) => [
    code,
    words.say(code, authRefusalBook)
  ])
})

// Each getter uses the same key so its formatted catalog is built only on the first refusal.
const spanish = { tag: readerTags.spanish } as const
const mexicanSpanish = { tag: readerTags.mexicanSpanish } as const

/**
 * Translations from {@link authRefusalBook} for each {@link Shipped} language.
 * English, the default, holds none: an English
 * caller reads the message Better Auth wrote, with any detail it gave, and a code another language lacks falls back
 * to it.
 *
 * @category constants
 */
export const refusalTranslations = {
  en: {},
  get es() {
    return formatRefusals(spanish)
  },
  get [readerTags.mexicanSpanish]() {
    return formatRefusals(mexicanSpanish)
  }
} satisfies Record<Shipped, Record<string, string>>

/**
 * A password or provider session opens in the person's earliest organisation. For SSO callbacks,
 * {@link ssoSession} selects the provider's organization or refuses the request.
 */
const earliestOrganizationSession = <Session extends { readonly token: string; readonly userId: string }>(input: {
  readonly session: Session
  readonly adapter: GenericEndpointContext["context"]["adapter"]
}): Effect.Effect<{ readonly data: Session & { readonly activeOrganizationId: string } } | undefined> =>
  isHandoffSession(input.session.token)
    ? Effect.undefined
    : authCall({
        call: "BetterAuth.earliestMembership",
        run: () =>
          input.adapter.findMany<unknown>({
            model: "member",
            where: [{ field: "userId", value: input.session.userId }],
            sortBy: { field: "createdAt", direction: "asc" },
            limit: 1
          })
      }).pipe(
        Effect.flatMap(earliestOrganization),
        // Nobody's member yet, or their earliest membership did not decode: Better Auth wants undefined back when
        // there is nothing to change, and the session opens in no organization.
        Effect.flatMap(
          O.match({
            onNone: () => Effect.undefined,
            onSome: (organizationId) =>
              Effect.succeed({ data: { ...input.session, activeOrganizationId: organizationId } })
          })
        )
      )

/**
 * {@link ssoSession} selects the provider's organization for SSO callbacks. Other sign-ins use the earliest
 * membership. A rejected database call raises an {@link AuthCallRejected} defect naming the call.
 */
const openingSession = <Session extends { readonly token: string; readonly userId: string }>(input: {
  readonly session: Session
  readonly context: GenericEndpointContext | null
}): Effect.Effect<{ readonly data: Session & { readonly activeOrganizationId: string } } | undefined, HookRefused> =>
  input.context?.path === demoPaths.redeem
    ? Effect.undefined
    : O.match(O.fromNullishOr(input.context), {
        // No request behind it (Better Auth's own bookkeeping): the session is left as it is.
        onNone: () => Effect.undefined,
        onSome: (endpoint) =>
          ssoSession({
            session: input.session,
            context: endpoint,
            findOne: (query) =>
              authCall({
                call: "BetterAuth.ssoSessionRow",
                run: () => endpoint.context.adapter.findOne<unknown>({ model: query.model, where: [...query.where] })
              })
          }).pipe(
            Effect.flatMap(
              O.match({
                onNone: () =>
                  earliestOrganizationSession({ session: input.session, adapter: endpoint.context.adapter }),
                onSome: Effect.succeed
              })
            )
          )
      })

/** Seven days, then sign in again; the expiry moves forward once a day while the person keeps using the app. */
const sessionExpiry = Duration.days(7)
const sessionRenewalAge = Duration.days(1)

/**
 * The window and maximum every authentication route shares, including use of an organization API key.
 * {@link authRules} sets lower limits for sign-in, sign-up, username claims and demo requests and redemptions.
 *
 * @category constants
 */
export const sharedRateLimit = { window: Duration.minutes(1), maximum: 100 }

/**
 * The breach warning configured by {@link authRules}. {@link authRefusalBook} translates `PASSWORD_COMPROMISED`.
 *
 * @category constants
 */
export const pwnedPasswordMessage =
  "This password appears in known data breaches, so it is easy to guess. Choose a different one."

/**
 * The inputs {@link authOptions} turns into the full Better Auth configuration. {@link AuthRulesInput}
 * omits the database and secret. The schema tools supply a SQLite database or a PostgreSQL pool,
 * while the fast tests use Better Auth's memory adapter. The site's `signIn` in SignIn.route.ts gets
 * its settings from `authSettings` in Auth.config.ts through `authStartup` and supplies the Drizzle
 * adapter separately from the rules.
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
  readonly canCreateOrganization?: boolean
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
  /** Where email codes and organization invitations go. None sends neither. */
  readonly outbound?: O.Option<SignInCodeDeliveryShape> | undefined
  /**
   * Google and Microsoft, each only when its client id and secret are both set. Absent: neither provider is
   * registered, which is how staging and tests run.
   */
  readonly providers?: SocialProviders
}

/**
 * The choices {@link authRules} shares between the site's {@link authOptions} and the model Worker.
 * The model Worker receives its database through a layer and the site's secret in a separate field.
 * Both use the same tables, cookie and sessions.
 *
 * @category models
 */
export type AuthRulesInput = Omit<AuthOptionsInput, "database" | "secret">

/**
 * The organization plugin's routes that write a member or an invitation, each answering 404 on every stage.
 *
 * **Details**
 *
 * {@link authRules} puts these routes in `disabledPaths`. The app's People handler writes memberships through
 * Better Auth's server calls
 * (`api.addMember`, `api.updateMemberRole`) or the model once the organization is founded. Better Auth checks
 * `disabledPaths` in its router only, so those server calls still run. Teams, roles, grants and the organization's
 * own update stay open.
 *
 * decision: 2026-12-16-an-organizations-people-writes-move-to-the-model-at-its-founding
 *
 * @category constants
 */
export const closedMemberPaths = [
  "/organization/invite-member",
  "/organization/accept-invitation",
  "/organization/reject-invitation",
  "/organization/cancel-invitation",
  "/organization/update-member-role",
  "/organization/remove-member",
  "/organization/leave"
] as const

/**
 * Adds the database and secret to {@link authRules}, omitting absent third-party options.
 *
 * @category constructors
 */
export const authOptions = (input: AuthOptionsInput) =>
  ({ ...authRules(input), database: input.database, secret: Redacted.value(input.secret) }) satisfies BetterAuthOptions

const authLevels = { debug: "Debug", info: "Info", warn: "Warn", error: "Error" } as const

type ProviderUserInfo = Parameters<NonNullable<NonNullable<BetterAuthOptions["user"]>["validateUserInfo"]>>[0]

type Admission = (email: unknown) => boolean
type ProviderRefusal = { readonly error: string }
type LinkTarget = O.Option<{ readonly userId: string }>

// Check the profile before looking up the browser session. Check the link target only
// after support has been ruled out, so an operator always receives the support refusal.
const discordProfileRefusal: {
  (admits: Admission): (info: ProviderUserInfo) => O.Option<ProviderRefusal>
  (info: ProviderUserInfo, admits: Admission): O.Option<ProviderRefusal>
} = dual(2, (info: ProviderUserInfo, admits: Admission): O.Option<ProviderRefusal> => {
  const { user, source } = info
  if (source.oauth?.providerId !== "discord") return O.none()
  if (user.emailVerified !== true) return O.some({ error: "discord_email_unverified" })
  if (source.action === "create-user" && !admits(user.email)) return O.some({ error: "signup_disabled" })
  return O.none()
})

const discordLinkRefusal: {
  (link: LinkTarget): (info: ProviderUserInfo) => void | ProviderRefusal
  (info: ProviderUserInfo, link: LinkTarget): void | ProviderRefusal
} = dual(2, (info: ProviderUserInfo, link: LinkTarget): void | ProviderRefusal => {
  const { user, source } = info
  if (source.oauth?.providerId !== "discord") return
  if (!O.exists(link, (target) => target.userId === user.id)) return { error: "discord_link_required" }
  return
})

/**
 * Builds the shared settings from {@link AuthRulesInput}, omitting absent third-party options.
 * {@link authOptions} supplies the database and secret. {@link withSignInCodes} enables emailed codes.
 *
 * @category constructors
 */
export const authRules = (input: AuthRulesInput) => {
  const settings = input
  const admits = (email: unknown) =>
    O.match(settings.mayCreateAccount, {
      onNone: () => true,
      onSome: (mayCreate) => O.exists(SignUpEmail.decodeUnknownOption(email), mayCreate)
    })
  const canCreateOrganization = settings.canCreateOrganization !== false
  const closedCreationPaths = canCreateOrganization ? [] : ["/organization/create"]
  const address = settings.baseURL
  const addressOptions: Pick<BetterAuthOptions, "baseURL"> = R.getSomes({ baseURL: address })
  const passwordOptions: Pick<NonNullable<BetterAuthOptions["emailAndPassword"]>, "password"> = R.getSomes({
    password: O.map(settings.passwordToVerify, (select) => ({
      verify: ({ hash, password }: { readonly hash: string; readonly password: string }) =>
        select(password).pipe(
          O.match({
            onNone: () => Effect.succeed(false),
            onSome: (held) =>
              authCall({ call: "BetterAuth.verifyPassword", run: () => verifyPassword({ hash, password: held }) })
          }),
          hook
        )
    }))
  })
  const backgroundOptions: Pick<NonNullable<BetterAuthOptions["advanced"]>, "backgroundTasks"> = R.getSomes({
    backgroundTasks: O.map(settings.backgroundTasks, (defer) => ({ handler: hookBackgroundTask(defer) }))
  })
  const window = Duration.toSeconds(sharedRateLimit.window)
  return {
    appName: "Inventory",
    // SDK messages can embed an email, and their arguments can hold raw driver errors.
    logger: {
      level: "warn",
      log: (level) => hookSync(Effect.logWithLevel(authLevels[level])("Better Auth reported a diagnostic"))
    },
    // Let our driver handle unexpected failures. Better Call otherwise prints the entire error.
    // OAuth state may already be gone, along with its per-attempt error URL.
    onAPIError: { throw: true, errorURL: "/sign-in" },
    user: {
      // Better Auth's disableImplicitLinking affects every provider. Google and Microsoft keep
      // their verified-address rule. Only a signed-in link flow can add Discord to an existing user.
      ...(O.isSome(O.fromUndefinedOr(settings.providers))
        ? {
            validateUserInfo: Effect.fn("Auth.validateUserInfo")(function* (
              info: ProviderUserInfo,
              ctx: GenericEndpointContext
            ): Effect.fn.Return<void | { readonly error: string }, APIError> {
              const profile = discordProfileRefusal(info, admits)
              if (O.isSome(profile)) return profile.value
              if (info.source.action !== "link-account" || info.source.method !== "oauth") return
              const state = yield* Effect.promise(() => getOAuthState())
              const link = O.fromNullishOr(state?.link)
              const support = yield* supportLinkRefusal(ctx, link)
              if (O.isSome(support)) return support.value
              return discordLinkRefusal(info, link)
            }, hook)
          }
        : {}),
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
    trustedOrigins: address.pipe(
      O.toArray,
      A.map(
        (url) =>
          S.decodeResult(S.URLFromString)(url).pipe(
            Result.getOrThrowWith(() => InvalidAuthBaseUrl.make({ message: "BETTER_AUTH_URL is not a valid URL." }))
          ).origin
      )
    ),
    // A person cannot rename themselves (or change their picture) through Better Auth's `update-user`: it answers 404.
    // The app never compares names for permissions (identity is the id), and a name that changes under a decision
    // would still mislead whoever reads the activity list. Deleting an organization is off too: activity rows name
    // their member through a foreign key, so the database would refuse the delete once a member has done anything.
    // Every route that writes a member or an invitation answers 404 as well (`closedMemberPaths`).
    disabledPaths: ["/update-user", ...closedMemberPaths, "/organization/delete", ...closedCreationPaths],
    // Better Auth's usage telemetry reports to Better Auth's own servers: off, nothing about this app leaves it. Its
    // OpenTelemetry instrumentation does nothing inside a Worker (the `workerd` build of @better-auth/core has no
    // tracer), so the spans the telemetry sees around sign-in are the app's own (`BetterAuth.handle`, `BetterAuth.session`).
    telemetry: { enabled: false },
    ...socialAuthOptions(O.fromUndefinedOr(settings.providers)),
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      // Address verification, a password reset and an address change go by code, not by a link.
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
      cookieCache: { enabled: false },
      // Declared on the base rules so both the site Worker and the model Worker's `ModelSignIn` read the operator name
      // on a marked session without mounting the Admin plugin's routes on the model Worker.
      additionalFields: {
        impersonatorName: { type: "string", required: false, input: false }
      }
    },
    rateLimit: {
      enabled: settings.rateLimit,
      // Workers keep no memory between isolates, so counters live in D1 (the `rateLimit` table).
      storage: "database",
      window,
      max: sharedRateLimit.maximum,
      // Paths are relative to basePath: "/sign-in/email", not "/api/auth/sign-in/email".
      customRules: {
        "/sign-in/email": { window, max: 10 },
        [demoPaths.request]: { window, max: 5 },
        [demoPaths.redeem]: { window, max: 10 },
        "/sign-in/username": { window, max: 10 },
        "/username/claim": { window, max: 10 },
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
          before: (user) =>
            hook(admits(user.email) ? Effect.void : Effect.fail(HookRefused.make({ message: signUpClosedMessage })))
        }
      },
      session: {
        create: {
          // An SSO callback opens the provider's organization. Every other new session opens in the earliest
          // organisation. They switch with the plugin's `set-active`, which checks membership on the server.
          before: (session, context) =>
            hook(
              boundSessionCreation({ context, userId: session.userId }).pipe(
                Effect.andThen(() => openingSession({ session, context }))
              )
            )
        }
      }
    },
    plugins: [
      admittedSessionGuard,
      freshAccountGuard,
      // Have I Been Pwned: only the first five characters of the password's SHA-1 hash leave the Worker. It fails
      // closed: when the service cannot be reached, sign-up and a password change are refused (README, "Signing in").
      haveIBeenPwned({
        enabled: settings.pwnedPasswordCheck,
        customPasswordCompromisedMessage: pwnedPasswordMessage
      }),
      organization({
        ac: organizationAc,
        roles: organizationRoles,
        creatorRole: "admin",
        allowUserToCreateOrganization: canCreateOrganization,
        organizationLimit: 5,
        teams: { enabled: true, allowRemovingAllTeams: true },
        dynamicAccessControl: { enabled: true },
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
          // `definedRole` names an organizationRole row. The stored role stays one of the three. `removedAt` marks a
          // retained member whose account was unlinked when removed.
          member: {
            additionalFields: {
              name: { type: "string", required: false, input: false },
              definedRole: { type: "string", required: false, input: false },
              removedAt: { type: "string", required: false, input: false }
            }
          },
          organizationRole: {
            additionalFields: {
              base: {
                type: "string",
                required: true,
                validator: { input: S.toStandardSchemaV1(Role) }
              }
            }
          }
        },
        organizationHooks: {
          // Better Auth's sessionless server call with a userId bypasses the plugin's allow flag.
          beforeCreateOrganization: () =>
            hook(canCreateOrganization ? Effect.void : Effect.fail(APIError.fromStatus("FORBIDDEN"))),
          beforeAddMember: ({ member, user }) => hook(Effect.succeed({ data: { ...member, name: user.name } })),
          afterAddMember: ({ member, user }) =>
            hook(runAuditHook({ tag: OrganizationAuditHooks, run: (hooks) => hooks.onMemberAdded({ member, user }) })),
          afterUpdateMemberRole: ({ member, previousRole, user }) =>
            hook(
              runAuditHook({
                tag: OrganizationAuditHooks,
                run: (hooks) => hooks.onMemberRoleUpdated({ member, previousRole, user })
              })
            ),
          afterCreateTeam: () =>
            hook(runAuditHook({ tag: TeamAuditHooks, run: (hooks) => hooks.onTeamChange("Created") })),
          afterUpdateTeam: () =>
            hook(runAuditHook({ tag: TeamAuditHooks, run: (hooks) => hooks.onTeamChange("Updated") })),
          afterDeleteTeam: () =>
            hook(runAuditHook({ tag: TeamAuditHooks, run: (hooks) => hooks.onTeamChange("Deleted") })),
          afterAddTeamMember: () =>
            hook(runAuditHook({ tag: TeamAuditHooks, run: (hooks) => hooks.onTeamChange("MemberAdded") })),
          afterRemoveTeamMember: () =>
            hook(runAuditHook({ tag: TeamAuditHooks, run: (hooks) => hooks.onTeamChange("MemberRemoved") }))
        },
        ...invitationSender(O.fromUndefinedOr(settings.outbound).pipe(O.flatten))
      }),
      definedRoleLimits,
      // The way a person last signed in, in a cookie the sign-in page reads: written only by a request that opened a
      // session, so a refused sign-in leaves it as it was. It takes the session cookie's path, SameSite and Secure, is
      // readable by the page and lasts 30 days. Nothing is stored in the database.
      lastLoginMethod({
        cookieName: lastLoginMethodCookie,
        // Both identifiers open the same password form. All other routes use the plugin's own method resolution.
        customResolveMethod: ({ path }) => (path === "/sign-in/username" ? LoginMethod.Enum.email : null)
      }),
      // Better Auth's refusals in the reader's language: the code stays, and `message` is said in the language the app
      // would read the person in (`refusalLanguage`). Screens never show it; they say the app's sentence for the code.
      i18n({
        translations: refusalTranslations,
        defaultLocale: Shipped.Enum.en,
        detection: ["callback"],
        getLocale: flow(refusalLanguage, hook)
      })
    ]
  } satisfies Omit<BetterAuthOptions, "database" | "secret">
}

/** Five minutes, then a code is refused as expired; the person asks for another. */
const signInCodeLifetime = Duration.minutes(5)

/** Wrong codes allowed for one issued code before it is spent; the person then asks for another. */
const signInCodeAttempts = 3

/**
 * Routes disabled by {@link signInCodes}. Checking a code on its own would spend attempts outside a flow, and the
 * deprecated reset request duplicates `/email-otp/request-password-reset`. Verifying an address, resetting a password
 * and changing an address stay open.
 *
 * @category constants
 */
export const signInCodeClosedPaths = ["/email-otp/check-verification-otp", "/forget-password/email-otp"] as const

/** The account lookup Better Auth's request context offers. */
type AccountLookup = Pick<GenericEndpointContext["context"]["internalAdapter"], "findUserByEmail">

/**
 * Whether `email` names an account whose address is verified: false for no account, and for one whose address was
 * never proven (an account made by sign-up). Better Auth compares the address whatever its case.
 */
const verifiedAccount = ({
  accounts,
  email
}: {
  readonly accounts: AccountLookup
  readonly email: string
}): Effect.Effect<boolean> =>
  authCall({ call: "BetterAuth.findUserByEmail", run: () => accounts.findUserByEmail(email) }).pipe(
    Effect.map((found) => O.exists(O.fromNullOr(found), ({ user }) => user.emailVerified))
  )

/** Logs a {@link SignInCodeUndelivered} failure without the address or code and raises it as a defect. */
const dieUndelivered = <A, E, R>(effect: Effect.Effect<A, E | SignInCodeUndelivered, R>) =>
  effect.pipe(
    Effect.catchTag("SignInCodeUndelivered", (refused) =>
      Effect.logError("SignInCodeUndelivered").pipe(Effect.andThen(Effect.die(refused)))
    )
  )

const undecoded = (call: string) =>
  Effect.logError("A message's address or digits did not decode; nothing was sent").pipe(
    Effect.andThen(Effect.die(AuthCallRejected.make({ call })))
  )

type CodeRequest = { readonly email: string; readonly otp: string; readonly type: string }

const handedCode = ({ delivery, data }: { readonly delivery: SignInCodeDeliveryShape; readonly data: CodeRequest }) =>
  dieUndelivered(
    SignInCodeMessage.decodeUnknownEffect({ to: data.email, code: data.otp, purpose: data.type }).pipe(
      Effect.catchTag("SchemaError", () => undecoded("SignInCode.decode")),
      Effect.flatMap(delivery.deliver)
    )
  )

/** The invitation Better Auth asks this app to send. */
type InvitationMail = {
  readonly id: string
  readonly email: string
  readonly organization: { readonly name: string }
}

const invitationMail = ({
  delivery,
  data
}: {
  readonly delivery: SignInCodeDeliveryShape
  readonly data: InvitationMail
}) =>
  dieUndelivered(
    S.decodeEffect(InvitationMessage)({
      to: data.email,
      organization: data.organization.name,
      invitationId: data.id
    }).pipe(
      Effect.catchTag("SchemaError", () => undecoded("Invitation.decode")),
      Effect.flatMap(delivery.deliverInvitation)
    )
  )

/** `sendInvitationEmail` when a delivery is configured, and nothing when this construction sends no mail. */
const sendInvitation =
  (delivery: SignInCodeDeliveryShape): NonNullable<OrganizationOptions["sendInvitationEmail"]> =>
  (data) =>
    hook(invitationMail({ delivery, data }))

const invitationSender = (
  outbound: O.Option<SignInCodeDeliveryShape>
): Pick<OrganizationOptions, "sendInvitationEmail"> =>
  R.getSomes({ sendInvitationEmail: O.map(outbound, sendInvitation) })

const whenVerified = ({
  delivery,
  data,
  accounts,
  withheld
}: {
  readonly delivery: SignInCodeDeliveryShape
  readonly data: CodeRequest
  readonly accounts: O.Option<AccountLookup>
  readonly withheld: Effect.Effect<void>
}) =>
  O.match(accounts, {
    onNone: () => Effect.logWarning("A code was asked for outside a request; nothing was sent"),
    onSome: (lookup) =>
      verifiedAccount({ accounts: lookup, email: data.email }).pipe(
        Effect.flatMap((verified) => (verified ? handedCode({ delivery, data }) : withheld))
      )
  })

const signInWithheld = Effect.logInfo(
  "A sign-in code was asked for an account whose address is not verified; nothing was sent"
)
const resetWithheld = Effect.logInfo(
  "A reset code was asked for an account whose address is not verified; nothing was sent"
)

/**
 * Sends a {@link SignInCodeMessage} through the configured delivery. Sign-in and password reset require a
 * verified account. For address verification and changes, the plugin decides whether to request delivery.
 */
const signInCodeSent = ({
  delivery,
  data,
  accounts
}: {
  readonly delivery: SignInCodeDeliveryShape
  readonly data: CodeRequest
  readonly accounts: O.Option<AccountLookup>
}): Effect.Effect<void> => {
  if (CodeKind.is["sign-in"](data.type)) return whenVerified({ delivery, data, accounts, withheld: signInWithheld })
  if (CodeKind.is["forget-password"](data.type))
    return whenVerified({ delivery, data, accounts, withheld: resetWithheld })
  if (CodeKind.is["email-verification"](data.type) || CodeKind.is["change-email"](data.type))
    return handedCode({ delivery, data })
  return Effect.void
}

/** The address a sign-in by code names, as the request carries it. */
class CodeSignInBody extends S.Opaque<CodeSignInBody, { readonly brand: unique symbol }>()(
  S.Struct({
    email: S.RedactedFromValue(S.String).pipe(S.annotateKey({ description: "The address the code is for" }))
  }).pipe($I.annotate("CodeSignInBody", { description: "The address a sign-in by code names" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

/** The sign-in body at the schema boundary. */
declare namespace CodeSignInBody {
  export interface Encoded {
    readonly email: string
  }
}

/**
 * Refuses a sign-in or a password reset by code for an account whose address is not verified, with the answer an
 * unknown address gets (`INVALID_OTP`), before Better Auth would verify the code. A guessed reset code then cannot
 * replace the password or mark the address verified. A body without an address is left to the route.
 */
const signInByCodeAllowed = ({
  body,
  accounts
}: {
  readonly body: unknown
  readonly accounts: AccountLookup
}): Effect.Effect<void, APIError> =>
  O.match(CodeSignInBody.decodeUnknownOption(body), {
    onNone: () => Effect.void,
    onSome: ({ email }) =>
      authCall({ call: "BetterAuth.findUserByEmail", run: () => accounts.findUserByEmail(Redacted.value(email)) }).pipe(
        Effect.flatMap((found) =>
          O.exists(O.fromNullOr(found), ({ user }) => !user.emailVerified)
            ? Effect.fail(APIError.from("BAD_REQUEST", { code: "INVALID_OTP", message: "Invalid OTP" }))
            : Effect.void
        )
      )
  })

/** A sign-in or a password reset by code, the two routes held to a verified address. */
const verifiedCodeRoute = (path: string | undefined) =>
  path === "/sign-in/email-otp" || path === "/email-otp/reset-password"

/** The hook used by {@link signInCodes} to restrict sign-in and password reset to verified accounts. */
const verifiedAccountsOnly = {
  id: "sign-in-code-verified-accounts",
  hooks: {
    before: [
      {
        matcher: (context: { readonly path?: string | undefined }) => verifiedCodeRoute(context.path),
        handler: createAuthMiddleware((context) =>
          hook(signInByCodeAllowed({ body: context.body, accounts: context.context.internalAdapter }))
        )
      }
    ]
  }
} satisfies BetterAuthPlugin

/** Everything of Better Auth's configuration but its database and its secret. */
type AuthRules = ReturnType<typeof authRules>

/**
 * One {@link AuthPluginDeclaration} bundles email delivery, the verified-account hook for sign-in and reset,
 * and the routes disabled by {@link signInCodeClosedPaths}. Address verification, password reset and address
 * changes stay open. Both stores use the existing `verification` table for codes.
 *
 * @category constructors
 */
export const signInCodes = (delivery: SignInCodeDeliveryShape): AuthPluginDeclaration => ({
  id: "email-otp",
  stores: PluginStores.Enum.Both,
  plugins: [
    emailOTP({
      sendVerificationOTP: (data, context) =>
        hook(
          signInCodeSent({
            delivery,
            data,
            accounts: O.map(O.fromNullishOr(context), ({ context: { internalAdapter } }) => internalAdapter)
          })
        ),
      otpLength: 6,
      expiresIn: Duration.toSeconds(signInCodeLifetime),
      allowedAttempts: signInCodeAttempts,
      storeOTP: "hashed",
      disableSignUp: true,
      sendVerificationOnSignUp: false,
      overrideDefaultEmailVerification: true,
      changeEmail: { enabled: true, verifyCurrentEmail: true }
    }),
    verifiedAccountsOnly
  ],
  disabledPaths: signInCodeClosedPaths
})

/**
 * The configuration `rules` with the email-code plugin from {@link signInCodes} added and the routes in
 * {@link signInCodeClosedPaths} disabled.
 */
const signInCodesAdded = <Rules extends AuthRules>({
  rules,
  delivery
}: {
  readonly rules: Rules
  readonly delivery: SignInCodeDeliveryShape
}) => withDeclared({ rules, declared: [signInCodes(delivery)] })

/** Better Auth's configuration with sign-in by emailed code added. */
type WithSignInCodes<Rules extends AuthRules> = ReturnType<typeof signInCodesAdded<Rules>>

/**
 * Adds the plugin and route restrictions from {@link signInCodes} to the supplied configuration. Only an account that
 * already exists and whose address is verified can receive a code or sign in with one; an unknown address makes no
 * account, and neither it nor an unverified account is told anything different from a verified one. A code is six digits, stored hashed, lasts five minutes, opens one session and allows three wrong tries.
 * The session opens in the person's earliest organization, as a password sign-in does through the session hook in {@link authRules}.
 *
 * @category constructors
 */
export const withSignInCodes: {
  /**
   * Data-last, with the sign-in rules supplied in a pipe.
   *
   * **Example** (Add email sign-in)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { withSignInCodes } from "./AuthOptions.config.ts"
   *
   * const enableCodes = withSignInCodes({ deliver: () => Effect.void, deliverInvitation: () => Effect.void })
   * typeof enableCodes
   * // => "function"
   * ```
   */
  (delivery: SignInCodeDeliveryShape): <Rules extends AuthRules>(rules: Rules) => WithSignInCodes<Rules>
  /**
   * Data-first, supplying both the sign-in rules and the delivery service.
   *
   * **Example** (Add email sign-in)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { authRules, withSignInCodes } from "./AuthOptions.config.ts"
   *
   * const rules = authRules({
   *   baseURL: O.none(), secureCookies: true, pwnedPasswordCheck: false,
   *   mayCreateAccount: O.none(), passwordToVerify: O.none(), backgroundTasks: O.none(), rateLimit: true
   * })
   * const configured = withSignInCodes(rules, { deliver: () => Effect.void, deliverInvitation: () => Effect.void })
   * A.some(configured.plugins, (plugin) => plugin.id === "email-otp")
   * // => true
   * ```
   */
  <Rules extends AuthRules>(rules: Rules, delivery: SignInCodeDeliveryShape): WithSignInCodes<Rules>
} = dual(2, <Rules extends AuthRules>(rules: Rules, delivery: SignInCodeDeliveryShape): WithSignInCodes<Rules> =>
  signInCodesAdded({ rules, delivery })
)
