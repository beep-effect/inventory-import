/**
 * The account-admission rule, either open or restricted to the email addresses named in `SIGN_UP`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { SignUpOffer } from "@inventory/access-contract/Session/values/SignInFeatures.value"

import { $I } from "../../internal/identity.ts"
import { SignUpEmail } from "./SignUpEmail.value.ts"

/**
 * Anyone may make an account
 *
 * **Details**
 *
 * Anyone may make an account: development, and a copy whose owner chose it.
 *
 * @category models
 */
export class SignUpOpen extends S.Opaque<SignUpOpen, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Open") }).pipe($I.annotate("SignUpOpen", { description: "Anyone may make an account" }))
) {}
export declare namespace SignUpOpen {
  /**
   * An admission rule that allows every valid email.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Open"
  }
}

/**
 * Only the named emails may make an account
 *
 * **Details**
 *
 * Only these emails may make an account. With none named, nobody can: sign-up is closed.
 *
 * @category models
 */
export class SignUpInvited extends S.Opaque<SignUpInvited, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Invited"),
    // Each entry decodes as the key sign-up compares with (edges dropped, case folded), so an entry written in upper
    // case or with spaces still admits the person it names.
    emails: S.Array(SignUpEmail.annotateKey({ description: "One email, trimmed and in lower case" })).pipe(
      S.annotateKey({ description: "The emails that may make an account, trimmed and in lower case" })
    )
  }).pipe($I.annotate("SignUpInvited", { description: "Only the named emails may make an account" }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
}
export declare namespace SignUpInvited {
  /**
   * The invitation mode with the email addresses it admits.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Invited"
    readonly emails: ReadonlyArray<string>
  }
}

/**
 * Who may make an account
 *
 * @category models
 */
export const SignUpRule = LiteralKit(["Open", "Invited"])
  .mapMembers(() => Tuple.make(SignUpOpen, SignUpInvited))
  .pipe(
    S.toTaggedUnion("kind"),
    $I.annotate("SignUpRule", { description: "Who may make an account" }),
    withStatics((schema) => ({
      is: S.is(schema),
      allows: schema.match({
        Open: () => (_email: SignUpEmail) => true,
        Invited:
          ({ emails }) =>
          (email: SignUpEmail) =>
            A.contains(emails, email)
      }),
      offer: schema.match({
        Open: (): SignUpOffer => SignUpOffer.Enum.Open,
        Invited: ({ emails }): SignUpOffer =>
          A.isReadonlyArrayEmpty(emails) ? SignUpOffer.Enum.Closed : SignUpOffer.Enum.Invited
      })
    }))
  )

export type SignUpRule = typeof SignUpRule.Type
export declare namespace SignUpRule {
  /**
   * The account-admission rule in either open or invited mode.
   *
   * @category models
   */
  export type Encoded = SignUpOpen.Encoded | SignUpInvited.Encoded
}
