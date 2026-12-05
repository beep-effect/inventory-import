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
 * A sign-in code of exactly six digits
 *
 * @category models
 */
export const SignInCodeDigits = S.String.check(
  S.isPattern(/^\d{6}$/, { title: "Six digits", description: "A sign-in code of exactly six digits" })
).pipe($I.annotate("SignInCodeDigits", { description: "A sign-in code of exactly six digits" }))

/**
 * A sign-in code of exactly six digits
 *
 * @category models
 */
export type SignInCodeDigits = typeof SignInCodeDigits.Type
/**
 * A sign-in code of exactly six digits
 *
 * @category models
 */
export declare namespace SignInCodeDigits {
  /**
   * The sign-in code or message as carried on the wire.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * A sign-in code, redacted once decoded
 *
 * @category models
 */
export const SignInCode = S.RedactedFromValue(SignInCodeDigits, { label: "SignInCode" }).pipe(
  $I.annotate("SignInCode", { description: "A sign-in code, redacted once decoded" })
)

/**
 * A sign-in code, redacted once decoded
 *
 * @category models
 */
export type SignInCode = typeof SignInCode.Type
/**
 * A sign-in code, redacted once decoded
 *
 * @category models
 */
export declare namespace SignInCode {
  /**
   * The sign-in code or message as carried on the wire.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * One sign-in code on its way to an account's mailbox
 *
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

/**
 * One sign-in code on its way to an account's mailbox
 *
 * @category models
 */
export declare namespace SignInCodeMessage {
  /**
   * The sign-in code or message as carried on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly to: AccountEmail.Encoded
    readonly code: SignInCode.Encoded
  }
}
