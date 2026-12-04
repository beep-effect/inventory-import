/**
 * A sign-in code and the message that carries it to an existing account's mailbox. Both the address and the code are
 * `Redacted` from the moment they are decoded: printed, logged or put on a span they read `<redacted>`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"

import { $I } from "../../internal/identity.ts"

/**
 * The digits Better Auth's email-code plugin issues: six, nothing else.
 *
 * @category schemas
 */
export const SignInCodeDigits = S.String.check(
  S.isPattern(/^\d{6}$/, { title: "Six digits", description: "A sign-in code of exactly six digits" })
).pipe($I.annotate("SignInCodeDigits", { description: "A sign-in code of exactly six digits" }))

/**
 * The decoded value of `SignInCodeDigits`.
 *
 * @category models
 */
export type SignInCodeDigits = typeof SignInCodeDigits.Type
/** The encoded value of `SignInCodeDigits`, written out. */
export declare namespace SignInCodeDigits {
  export type Encoded = string
}

/**
 * A sign-in code, held `Redacted` once decoded.
 *
 * @category schemas
 */
export const SignInCode = S.RedactedFromValue(SignInCodeDigits, { label: "SignInCode" }).pipe(
  $I.annotate("SignInCode", { description: "A sign-in code, redacted once decoded" })
)

/**
 * The decoded value of `SignInCode`.
 *
 * @category models
 */
export type SignInCode = typeof SignInCode.Type
/** The encoded value of `SignInCode`, written out: the digits as Better Auth hands them over. */
export declare namespace SignInCode {
  export type Encoded = string
}

/**
 * One sign-in code on its way to the mailbox of the account it opens.
 *
 * @category schemas
 */
export class SignInCodeMessage extends S.Opaque<SignInCodeMessage, { readonly brand: unique symbol }>()(
  S.Struct({
    to: AccountEmail.pipe(S.annotateKey({ description: "The existing account's email the code is sent to" })),
    code: SignInCode.pipe(S.annotateKey({ description: "The code that signs that account in" }))
  }).pipe($I.annotate("SignInCodeMessage", { description: "One sign-in code on its way to an account's mailbox" }))
) {}

/** The encoded value of `SignInCodeMessage`, written out. */
export declare namespace SignInCodeMessage {
  export interface Encoded {
    readonly to: AccountEmail.Encoded
    readonly code: SignInCode.Encoded
  }
}
