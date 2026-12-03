/**
 * An email as sign-up compares it: the kit's `Email`, so its edges are dropped, its case folded and its shape
 * checked, held as a `Redacted`. The one thing not to break: two emails are the same exactly when `Equal.equals`
 * says so, which holds because the text inside is normalized before it is wrapped.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { Email } from "@beep/schema/Email"

import { $AccessDomainId } from "../../internal/identity.ts"

// The identifiers keep the subject they had in SignUp.rules.ts: the annotations read "Session/SignUp".
const $I = $AccessDomainId.create("Session/SignUp")

/** Addresses the kit's `Email` reads, for a generator: its own checks cannot steer one. */
const GeneratedAddress = S.String.check(S.isPattern(/^[a-z][a-z0-9]{0,15}@[a-z]{1,12}\.(test|com)$/))

/** The normalized email key used to decide account admission, by the kit's rule, with a generator of its own. */
export const SignUpEmail = Email.pipe(
  S.decodeTo(
    S.declare(S.is(Email), {
      toCodecArbitrary: () =>
        S.link<Email>()(GeneratedAddress, {
          decode: SchemaGetter.transformEffect((text) =>
            S.decodeEffect(Email)(text).pipe(Effect.mapError((error) => error.issue))
          ),
          encode: SchemaGetter.forbiddenEncoding
        })
    })
  ),
  $I.annoteSchema("SignUpEmail", { description: "An email compared for sign-up, with edges dropped and case folded" })
)

/** The normalized email key accepted by the admission rule: the kit's `Email`. */
export type SignUpEmail = typeof SignUpEmail.Type
/** The encoded value of `SignUpEmail`, written out: the email as it was typed. */
export declare namespace SignUpEmail {
  export type Encoded = string
}
