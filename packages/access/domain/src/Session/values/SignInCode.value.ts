/**
 * A {@link SignInCodeMessage} carries a {@link SignInCode} to an existing account. The address and code are
 * `Redacted` from the moment they are decoded: printed, logged or put on a span they read `<redacted>`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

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
 * The purpose Better Auth supplies with an emailed code
 *
 * @see {@link CodeKind.Encoded} for the plugin's spelling of each purpose
 * @category models
 */
// literal-case: Better Auth's email OTP types, which it sends and reads as written
export const CodeKind = LiteralKit(["sign-in", "email-verification", "forget-password", "change-email"]).pipe(
  $I.annotate("CodeKind", { description: "The purpose Better Auth supplies with an emailed code" })
)
export type CodeKind = typeof CodeKind.Type
export declare namespace CodeKind {
  /**
   * The purpose as sent by the email OTP plugin.
   *
   * @see {@link CodeKind} for the schema that checks the plugin's purpose
   * @category models
   */
  export type Encoded = "sign-in" | "email-verification" | "forget-password" | "change-email"
}

/**
 * One code and its purpose on the way to a mailbox
 *
 * @see {@link SignInCodeMessage.Encoded} for the recipient and code supplied for delivery
 * @see {@link SignInCode} for the redacted code the message carries
 * @see {@link AccountEmail} for the recipient address rule
 * @category models
 */
export class SignInCodeMessage extends S.Opaque<SignInCodeMessage, { readonly brand: unique symbol }>()(
  S.Struct({
    purpose: CodeKind.pipe(S.annotateKey({ description: "The action this code authorizes" })),
    to: AccountEmail.pipe(S.annotateKey({ description: "The address the code is sent to" })),
    code: SignInCode.pipe(S.annotateKey({ description: "The six digits for this action" }))
  }).pipe($I.annotate("SignInCodeMessage", { description: "One code and its purpose on the way to a mailbox" }))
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
    readonly purpose: CodeKind.Encoded
    readonly to: AccountEmail.Encoded
    readonly code: SignInCode.Encoded
  }
}
