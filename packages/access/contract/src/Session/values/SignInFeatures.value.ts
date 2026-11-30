/**
 * What the settings turned on that the sign-in page must know before anyone signs in, with whether making an
 * account is offered.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { nullAsNone } from "@inventory/kernel/Wire"

import { $AccessContractId } from "../../internal/identity.ts"
import { TestAccountsOffer } from "./TestAccountsOffer.value.ts"

// The identifier keeps the subject it had in SessionState.read.ts: the annotation reads "Session/SessionState".
const $I = $AccessContractId.create("Session/SessionState")

/**
 * Whether the sign-in page offers making an account: to anyone, to the emails the owner named, or to nobody. Which
 * emails are named is never sent to the browser.
 *
 * @category schemas
 */
export const SignUpOffer = LiteralKit(["open", "invited", "closed"]).pipe(
  $I.annoteSchema("SignUpOffer", { description: "Whether making an account is offered, and to whom" })
)

/**
 * Runtime type of {@link SignUpOffer}.
 *
 * @category models
 */
export type SignUpOffer = typeof SignUpOffer.Type
/** The encoded value of `SignUpOffer`, written out. */
export declare namespace SignUpOffer {
  export type Encoded = "open" | "invited" | "closed"
}

const defaultSignUp = Effect.succeed(SignUpOffer.Enum.closed)

/**
 * What the settings turned on that the sign-in page must know before anyone signs in. Everything here is public: the
 * test accounts' one password is in the README, and they exist only in a local database.
 *
 * @category schemas
 */
export class SignInFeatures extends S.Opaque<SignInFeatures, { readonly brand: unique symbol }>()(
  S.Struct({
    testAccounts: TestAccountsOffer.pipe(
      nullAsNone({
        description: "TEST_ACCOUNTS: the accounts to offer and their password, or null when it is off."
      })
    ),
    pwnedPasswordCheck: S.Boolean.pipe(
      S.annotateKey({ description: "PWNED_PASSWORD_CHECK: a new password is checked against known data breaches." })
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
    $I.annoteSchema("SignInFeatures", {
      description: "Sign-in features the settings turned on or off, as the browser needs to know them."
    })
  )
) {}

/** The encoded value of `SignInFeatures`, written out. */
export declare namespace SignInFeatures {
  export interface Encoded {
    readonly testAccounts: TestAccountsOffer.Encoded | null
    readonly pwnedPasswordCheck: boolean
    readonly signUp?: SignUpOffer.Encoded
  }
}
