/**
 * Who may make an account: anyone, or only the emails named in the SIGN_UP setting (Benjamin's decision "infra
 * I8"). A union and its two cases.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { SignUpOffer } from "@inventory/access-contract/Session/values/SignInFeatures.value"

import { $AccessDomainId } from "../../internal/identity.ts"
import { SignUpEmail } from "./SignUpEmail.value.ts"

// The identifiers keep the subject they had in SignUp.rules.ts: the annotations read "Session/SignUp".
const $I = $AccessDomainId.create("Session/SignUp")

/** Anyone may make an account: development, and a copy whose owner chose it. */
export class SignUpOpen extends S.Opaque<SignUpOpen, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Open") }).pipe($I.annoteSchema("SignUpOpen", { description: "Anyone may make an account" }))
) {}
/** The encoded value of `SignUpOpen`, written out. */
export declare namespace SignUpOpen {
  export interface Encoded {
    readonly kind: "Open"
  }
}

/** Only these emails may make an account. With none named, nobody can: sign-up is closed. */
export class SignUpInvited extends S.Opaque<SignUpInvited, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Invited"),
    // Each entry decodes as the key sign-up compares with (edges dropped, case folded), so an entry written in upper
    // case or with spaces still admits the person it names.
    emails: S.Array(
      SignUpEmail.check(S.isMaxLength(254)).annotateKey({ description: "One email, trimmed and in lower case" })
    ).pipe(S.annotateKey({ description: "The emails that may make an account, trimmed and in lower case" }))
  }).pipe($I.annoteSchema("SignUpInvited", { description: "Only the named emails may make an account" }))
) {}
/** The encoded value of `SignUpInvited`, written out. */
export declare namespace SignUpInvited {
  export interface Encoded {
    readonly kind: "Invited"
    readonly emails: ReadonlyArray<string>
  }
}

/**
 * Who may make an account.
 *
 * @category schemas
 */
export const SignUpRule = LiteralKit(["Open", "Invited"])
  .mapMembers(() => Tuple.make(SignUpOpen, SignUpInvited))
  .pipe(
    S.toTaggedUnion("kind"),
    $I.annoteSchema("SignUpRule", { description: "Who may make an account" }),
    withStatics((schema) => ({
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

/**
 * Runtime type of {@link SignUpRule}.
 *
 * @category models
 */
export type SignUpRule = typeof SignUpRule.Type
/** The encoded value of `SignUpRule`, written out: one of its cases, `SignUpOpen` or `SignUpInvited`. */
export declare namespace SignUpRule {
  export type Encoded = SignUpOpen.Encoded | SignUpInvited.Encoded
}
