/**
 * The SIGN_UP setting, decoded from its words into who may make an account.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { $AccessDomainId } from "../../internal/identity.ts"
import { SignUpRule } from "./SignUpRule.value.ts"

// The identifiers keep the subject they had in SignUp.rules.ts: the annotations read "Session/SignUp".
const $I = $AccessDomainId.create("Session/SignUp")

const isInvitationWord = Str.includes("@")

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

const encodeWords = Match.type<SignUpRule.Encoded>().pipe(
  Match.discriminatorsExhaustive("kind")({
    Open: () => Effect.succeed(["open"]),
    Invited: ({ emails }) =>
      A.every(
        emails,
        (email) => isInvitationWord(email) && O.exists(S.decodeOption(SignUpWords)(email), A.contains(email))
      )
        ? Effect.succeed(emails)
        : Effect.fail(new SchemaIssue.InvalidValue({ message: "Invitations must be lowercase SIGN_UP email tokens" }))
  })
)

const SignUpCodec = SignUpWords.pipe(
  S.decodeTo(SignUpRule, {
    decode: SchemaGetter.transform((words): SignUpRule.Encoded =>
      words.length === 1 && words[0] === "open"
        ? { kind: "Open" }
        : { kind: "Invited", emails: A.dedupe(A.filter(words, isInvitationWord)) }
    ),
    encode: SchemaGetter.transformEffect(encodeWords)
  })
)

const GeneratedSettingText = S.Union([
  S.Literals(["open", ""]),
  S.String.check(S.isPattern(/^[a-z]{1,32}@example\.test$/))
])

/** Decodes the SIGN_UP setting into its complete admission rule. */
export const SignUpSetting = SignUpCodec.pipe(
  S.decodeTo(
    S.declare(S.is(SignUpRule), {
      toCodecArbitrary: () =>
        S.link<SignUpRule>()(GeneratedSettingText, {
          decode: SchemaGetter.transformEffect((text) =>
            S.decodeEffect(SignUpCodec)(text).pipe(Effect.mapError((error) => error.issue))
          ),
          encode: SchemaGetter.forbiddenEncoding
        })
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
