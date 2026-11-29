/**
 * The SIGN_UP setting, decoded from its words into who may make an account.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { $AccessDomainId } from "../../internal/identity.ts"
import { SignUpRule } from "./SignUpRule.value.ts"

// The identifiers keep the subject they had in SignUp.rules.ts: the annotations read "Session/SignUp".
const $I = $AccessDomainId.create("Session/SignUp")

const SignUpWords = S.Trim.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  S.decodeTo(
    S.Array(S.String),
    SchemaTransformation.transform({
      decode: (setting): ReadonlyArray<string> => A.filter(Str.split(/[\s,]+/)(setting), Str.isNonEmpty),
      encode: (words: ReadonlyArray<string>) => A.join(words, ",")
    })
  ),
  $I.annoteSchema("SignUpWords", { description: "The sign-up setting's lower-case words" })
)

/** Decodes the SIGN_UP setting into its complete admission rule. */
export const SignUpSetting = SignUpWords.pipe(
  S.decodeTo(
    SignUpRule,
    SchemaTransformation.transform({
      decode: (
        words
      ): { readonly kind: "open" } | { readonly kind: "invited"; readonly emails: ReadonlyArray<string> } =>
        words.length === 1 && words[0] === "open"
          ? { kind: "open" }
          : { kind: "invited", emails: A.dedupe(A.filter(words, (word) => Str.includes("@")(word))) },
      encode: (
        rule: { readonly kind: "open" } | { readonly kind: "invited"; readonly emails: ReadonlyArray<string> }
      ): ReadonlyArray<string> => (rule.kind === "open" ? ["open"] : rule.emails)
    })
  ),
  $I.annoteSchema("SignUpSetting", { description: "The SIGN_UP setting decoded into an account admission rule" })
)

/** The decoded value of `SignUpSetting`: a `SignUpRule`. */
export type SignUpSetting = typeof SignUpSetting.Type
/** The encoded value of `SignUpSetting`, written out: the setting's words as it holds them. */
export declare namespace SignUpSetting {
  export type Encoded = string
}
