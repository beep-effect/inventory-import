/**
 * What the settings turned on that the sign-in page must know before anyone signs in, with whether making an
 * account is offered.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { nullAsNone } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"
import { TestAccountsOffer } from "./TestAccountsOffer.value.ts"

/**
 * Whether making an account is offered, and to whom
 *
 * **Details**
 *
 * Whether the sign-in page offers making an account: to anyone, to the emails the owner named, or to nobody. Which
 * emails are named is never sent to the browser.
 *
 * @see {@link SignUpOffer.Encoded} for the sign-up modes sent to the browser
 * @category models
 */
export const SignUpOffer = LiteralKit(["Open", "Invited", "Closed"]).pipe(
  $I.annotate("SignUpOffer", { description: "Whether making an account is offered, and to whom" })
)

export type SignUpOffer = typeof SignUpOffer.Type
export declare namespace SignUpOffer {
  /**
   * The sign-up mode offered by the current server.
   *
   * @see {@link SignUpOffer} for the schema that distinguishes who can create an account
   * @category models
   */
  export type Encoded = "Open" | "Invited" | "Closed"
}

const defaultSignUp = Effect.succeed(SignUpOffer.Enum.Closed)
const discordOff = Effect.succeed(false)
const selfServiceCreation = Effect.succeed(true)

/**
 * Sign-in features the settings turned on or off, as the browser needs to know them.
 *
 * **Details**
 *
 * The page reads these settings before sign-in. Everything here is public. The accounts in {@link TestAccountsOffer}
 * exist only in a local database and share the password published in the README.
 *
 * @see {@link SignInFeatures.Encoded} for the session wire shape.
 * @category models
 */
export class SignInFeatures extends S.Opaque<SignInFeatures, { readonly brand: unique symbol }>()(
  S.Struct({
    testAccounts: TestAccountsOffer.pipe(
      nullAsNone({
        description: "TEST_ACCOUNTS: the accounts to offer and their password, or null when it is off."
      })
    ),
    widgetSiteKey: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The public site key for the sign-in form's Turnstile widget." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    passkey: S.OptionFromOptionalKey(S.Boolean).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "The site's configured HTTPS origin accepts passkeys." })
    ),
    authenticator: S.OptionFromOptionalKey(S.Boolean).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "This site supports authenticator enrollment and verification." })
    ),
    emailCode: S.OptionFromOptionalKey(S.Boolean).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "The site offers sign-in by email code." })
    ),
    profileVerification: S.OptionFromOptionalKey(S.Boolean).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "This member may verify their existing address in Profile." })
    ),
    demoLinks: S.OptionFromOptionalKey(S.Boolean).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Reviewers can request another sign-in link for their own demo." })
    ),
    googleClientId: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The public Google client id, when Google sign-in and One Tap are configured." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    discord: S.Boolean.pipe(
      S.annotateKey({ description: "The site has both settings for Discord sign-in." }),
      S.withConstructorDefault(discordOff),
      S.withDecodingDefaultTypeKey(discordOff)
    ),
    microsoft: S.Boolean.pipe(
      S.annotateKey({ description: "Microsoft sign-in is configured." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    sso: S.Boolean.pipe(
      S.annotateKey({ description: "Single sign-on with a work account is served on this site." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    linkedAccounts: S.OptionFromOptionalKey(S.Boolean).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "This site lists the sign-in providers linked to the account." })
    ),
    connectedApps: S.OptionFromOptionalKey(S.Boolean).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "This site lists and revokes application consents." })
    ),
    pwnedPasswordCheck: S.Boolean.pipe(
      S.annotateKey({ description: "PWNED_PASSWORD_CHECK: a new password is checked against known data breaches." })
    ),
    canCreateOrganization: S.Boolean.pipe(
      S.annotateKey({ description: "Whether an account can create its own organization on this host." }),
      S.withConstructorDefault(selfServiceCreation),
      S.withDecodingDefaultTypeKey(selfServiceCreation)
    ),
    signUp: SignUpOffer.pipe(
      S.annotateKey({
        description:
          "SIGN_UP: whether the page offers making an account: open to anyone, to invited emails only, or closed."
      }),
      S.withConstructorDefault(defaultSignUp),
      S.withDecodingDefaultTypeKey(defaultSignUp)
    )
  }).pipe(
    $I.annotate("SignInFeatures", {
      description: "Sign-in features the settings turned on or off, as the browser needs to know them."
    })
  )
) {}

export declare namespace SignInFeatures {
  /**
   * The sign-in and registration features available on the current server.
   *
   * @see {@link SignInFeatures} for the decoded session features.
   * @category models
   */
  export interface Encoded {
    readonly testAccounts: TestAccountsOffer.Encoded | null
    readonly widgetSiteKey?: string
    readonly passkey?: boolean
    readonly authenticator?: boolean
    readonly emailCode?: boolean
    readonly profileVerification?: boolean
    readonly demoLinks?: boolean
    readonly googleClientId?: string
    readonly discord?: boolean
    readonly microsoft?: boolean
    readonly sso?: boolean
    readonly linkedAccounts?: boolean
    readonly connectedApps?: boolean
    readonly pwnedPasswordCheck: boolean
    readonly canCreateOrganization?: boolean
    readonly signUp?: SignUpOffer.Encoded
  }
}
