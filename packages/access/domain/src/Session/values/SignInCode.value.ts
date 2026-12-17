/**
 * A {@link SignInCodeMessage} carries a {@link SignInCode} to an existing account. The address and code are
 * `Redacted` from the moment they are decoded: printed, logged or put on a span they read `<redacted>`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"

import { $I } from "../../internal/identity.ts"

/**
 * A sign-in code of exactly six digits
 *
 * @see {@link SignInCodeDigits.Encoded} for the text accepted before redaction
 * @see {@link SignInCode} for the schema that redacts the validated digits
 * @category models
 */
export const SignInCodeDigits = S.String.check(
  S.isPattern(/^\d{6}$/, { title: "Six digits", description: "A sign-in code of exactly six digits" })
).pipe($I.annotate("SignInCodeDigits", { description: "A sign-in code of exactly six digits" }))

export type SignInCodeDigits = typeof SignInCodeDigits.Type
export declare namespace SignInCodeDigits {
  /**
   * The sign-in code or message as carried on the wire.
   *
   * @see {@link SignInCodeDigits} for the six-digit validation rule
   * @category models
   */
  export type Encoded = string
}

/**
 * A sign-in code, redacted once decoded
 *
 * @see {@link SignInCode.Encoded} for the code before the decoder redacts it
 * @see {@link SignInCodeDigits} for the format checked before redaction
 * @category models
 */
export const SignInCode = S.RedactedFromValue(SignInCodeDigits, { label: "SignInCode" }).pipe(
  $I.annotate("SignInCode", { description: "A sign-in code, redacted once decoded" })
)

export type SignInCode = typeof SignInCode.Type
export declare namespace SignInCode {
  /**
   * The sign-in code or message as carried on the wire.
   *
   * @see {@link SignInCode} for the schema that redacts the validated code
   * @category models
   */
  export type Encoded = string
}

/**
 * One sign-in code on its way to an account's mailbox
 *
 * @see {@link SignInCodeMessage.Encoded} for the recipient and code supplied for delivery
 * @see {@link SignInCode} for the redacted code the message carries
 * @see {@link AccountEmail} for the recipient address rule
 * @category models
 */
export class SignInCodeMessage extends S.Opaque<SignInCodeMessage, { readonly brand: unique symbol }>()(
  S.Struct({
    to: AccountEmail.pipe(S.annotateKey({ description: "The existing account's email the code is sent to" })),
    code: SignInCode.pipe(S.annotateKey({ description: "The code that signs that account in" }))
  }).pipe($I.annotate("SignInCodeMessage", { description: "One sign-in code on its way to an account's mailbox" }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace SignInCodeMessage {
  /**
   * The sign-in code or message as carried on the wire.
   *
   * @see {@link SignInCodeMessage} for the schema that checks an outgoing sign-in message
   * @category models
   */
  export interface Encoded {
    readonly to: AccountEmail.Encoded
    readonly code: SignInCode.Encoded
  }
}
