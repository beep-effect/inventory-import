/**
 * The sign-in settings, read as `effect/Config` from the ConfigProvider the app gives (the Worker's `env`, or a
 * test's values). Secrets are `Config.Redacted`: printed or logged they read "<redacted>".
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { PublicUrl } from "@beep/better-auth/BetterAuthConfig"

import { SignUpInvited, SignUpOpen } from "@inventory/access-domain/Session/values/SignUpRule.value"
import { SignUpSetting } from "@inventory/access-domain/Session/values/SignUpSetting.value"

import { DubTokenSetting } from "./DubLead.config.ts"
import { StripeSecretSetting, WebhookSecretSetting } from "./OrganizationBilling.config.ts"
import { testAccountPassword } from "./TestAccounts.config.ts"
import { $I } from "./internal/identity.ts"

const emptyUrl = ""
const OptionalPublicUrl = S.Union([S.Literal(emptyUrl), PublicUrl]).pipe(
  S.decodeTo(
    S.Option(PublicUrl),
    SchemaTransformation.transform({
      decode: (url) => (P.isString(url) ? O.none() : O.some(url)),
      encode: (url): "" | URL => O.match(url, { onNone: () => emptyUrl, onSome: (value) => value })
    })
  ),
  $I.annotate("OptionalPublicUrl", { description: "The public sign-in origin, or none for an empty setting" })
)

/**
 * A deployed stage's own password for its test accounts
 *
 * **Details**
 *
 * A deployed stage's own password for its test accounts: any text but the password written in the repository. That
 * one opens the test accounts on every developer's machine, so a stage given it would open them to anyone who has read
 * the README. Blank stays allowed here: blank is no password at all.
 *
 * @category models
 */
export const StagePassword = S.String.check(
  S.makeFilter((password: string) => password !== testAccountPassword, {
    title: "Not the repository's password",
    description: "A stage's own password for its test accounts, never the one written in the repository",
    expected: "a password other than the one written in the repository"
  })
).pipe($I.annotate("StagePassword", { description: "A deployed stage's own password for its test accounts" }))
export type StagePassword = typeof StagePassword.Type
export declare namespace StagePassword {
  /**
   * The text supplied by the stage sign-in setting before it is redacted in code.
   *
   * @category models
   */
  export type Encoded = string
}

const nonBlankCheck = S.isPattern(/\S/, {
  title: "Nonblank secret",
  description: "A secret with at least one non-whitespace character"
})
const NonBlankSecret = S.String.check(nonBlankCheck).pipe(
  $I.annotate("NonBlankSecret", { description: "A secret with at least one non-whitespace character" })
)

const optionalSecret = ({
  value,
  nonBlank
}: {
  readonly value: typeof S.String
  readonly nonBlank: typeof S.String
}) => {
  const redactedNonBlank = S.Redacted(nonBlank)
  return value.pipe(
    S.Redacted,
    S.decodeTo(
      S.Option(redactedNonBlank),
      SchemaTransformation.transform({
        decode: O.liftPredicate(S.is(redactedNonBlank)),
        encode: O.match({ onNone: () => Redacted.make(""), onSome: (value) => value })
      })
    )
  )
}

const SigningSecret = optionalSecret({ value: S.String, nonBlank: NonBlankSecret }).pipe(
  $I.annotate("SigningSecret", { description: "The cookie signing secret, or none for a blank setting" })
)

const OptionalStagePassword = optionalSecret({
  value: StagePassword,
  nonBlank: StagePassword.check(nonBlankCheck)
}).pipe($I.annotate("OptionalStagePassword", { description: "The stage's password, or none for a blank setting" }))

/**
 * Codecs for the optional origin and redacted secrets read from the environment.
 *
 * @category constants
 */
export const authSettingCodecs = { OptionalPublicUrl, SigningSecret, OptionalStagePassword }

/**
 * The sign-in settings. The shortest secret accepted, 32 characters, is `@beep/better-auth`'s rule. `production` is
 * the build's: a production build turns the breached-password check on and the test accounts off unless a variable
 * says otherwise.
 *
 * **Details**
 *
 * - `BETTER_AUTH_SECRET`: secret. Signs the session cookies; at least 32 characters (`openssl rand -base64 32`).
 *   Required in production. In development `bun run dev` writes one into `.dev.vars` when there is none.
 * - `BETTER_AUTH_URL`: the address people open the app at, an http(s) origin (`https://app.example.com`). Unset locally: each request's
 *   own origin is used, so any dev or preview port works. When set it is the only trusted origin, and cookies are
 *   Secure exactly when it is `https:`.
 * - `PWNED_PASSWORD_CHECK`: `true` or `false`. Refuse a new password found in known breaches (Have I Been Pwned).
 *   Default: on in a production build, off in development. On, a sign-up is refused when the service cannot be reached.
 * - `TEST_ACCOUNTS`: `true` or `false`. Offer the seeded test accounts in one click on the sign-in page. Default: on in
 *   development, off in a production build. Only accounts the database holds are offered, and only `bun run dev`
 *   writes them, so a deployed database has none whatever this says.
 * - `TEST_ACCOUNT_PASSWORD`: secret. A deployed test or preview stage's own password for its test accounts, minted by
 *   its stack. Set, it opens the seeded test accounts, the password written in the repository is refused for every
 *   account, and the sign-in page offers no test account in one click. The repository's own password is refused
 *   here. Unset on a developer's machine and in production.
 * - `SIGN_UP`: who may make an account. `open`, `closed`, or the emails that may, separated by commas. Default:
 *   closed in a production build, open in development. A value that is not `open` never opens it.
 * - `STRIPE_SECRET_KEY`: secret. A Stripe test key (`sk_test_` or `rk_test_`), supplied from an `op://` reference.
 *   Empty leaves billing off. A live key (`sk_live_` or `rk_live_`) refuses to start. Set it only together with
 *   `STRIPE_WEBHOOK_SECRET`.
 * - `STRIPE_WEBHOOK_SECRET`: secret. The `whsec_` value Stripe signs webhooks with, supplied from an `op://` reference.
 *   Empty leaves billing off.
 * - `DUB_API_KEY`: secret. A Dub token, supplied from an `op://` reference. Empty sends no lead. A lead is Dub's click
 *   id and the new account's id, and only for an email sign-up the admission rule allows.
 *
 * @category constructors
 */
export const authSettings = (build: { readonly production: boolean }) =>
  Config.all({
    secret: Config.schema(SigningSecret, "BETTER_AUTH_SECRET").pipe(Config.withDefault(O.none())),
    publicUrl: Config.schema(OptionalPublicUrl, "BETTER_AUTH_URL").pipe(Config.withDefault(O.none())),
    pwnedPasswordCheck: Config.Boolean("PWNED_PASSWORD_CHECK").pipe(Config.withDefault(build.production)),
    testAccounts: Config.Boolean("TEST_ACCOUNTS").pipe(Config.withDefault(!build.production)),
    testAccountPassword: Config.schema(OptionalStagePassword, "TEST_ACCOUNT_PASSWORD").pipe(
      Config.withDefault(O.none())
    ),
    signUp: Config.schema(SignUpSetting, "SIGN_UP").pipe(
      Config.withDefault(build.production ? SignUpInvited.make({ emails: [] }) : SignUpOpen.make({}))
    ),
    stripeSecretKey: Config.schema(StripeSecretSetting, "STRIPE_SECRET_KEY").pipe(Config.withDefault(O.none())),
    stripeWebhookSecret: Config.schema(WebhookSecretSetting, "STRIPE_WEBHOOK_SECRET").pipe(
      Config.withDefault(O.none())
    ),
    dubToken: Config.schema(DubTokenSetting, "DUB_API_KEY").pipe(Config.withDefault(O.none()))
  })

/**
 * The decoded sign-in settings.
 *
 * @category models
 */
export type AuthSettings = Config.Success<ReturnType<typeof authSettings>>
