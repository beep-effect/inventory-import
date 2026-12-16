/**
 * {@link SignUpRule} allows everyone ({@link SignUpOpen}) or only listed addresses ({@link SignUpInvited}).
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
 * @see {@link SignUpOpen.Encoded} for the tag that enables unrestricted admission
 * @category models
 */
export class SignUpOpen extends S.Opaque<SignUpOpen, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Open") }).pipe($I.annotate("SignUpOpen", { description: "Anyone may make an account" }))
) {}
export declare namespace SignUpOpen {
  /**
   * An admission rule that allows every valid email.
   *
   * @see {@link SignUpOpen} for the schema for admitting any valid email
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
 * @see {@link SignUpInvited.Encoded} for the tag and allowed addresses for restricted admission
 * @see {@link SignUpEmail} for how each address is trimmed and converted to lowercase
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
   * @see {@link SignUpInvited} for the schema that normalizes the invitation list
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
 * @see {@link SignUpRule.Encoded} for the two ways to specify who can sign up
 * @see {@link SignUpInvited} for how an empty invitation list closes registration
 * @see {@link SignUpOffer} for the registration options the sign-in page can display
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
   * @see {@link SignUpRule} for the schema that selects open or invitation-only admission
   * @category models
   */
  export type Encoded = SignUpOpen.Encoded | SignUpInvited.Encoded
}
