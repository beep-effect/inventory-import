/**
 * The SIGN_UP setting, decoded from its words into who may make an account: a lone `open` or `closed`, or emails
 * only. The deploy reads the same words by the same rule before it ships, so the one thing not to break is that the
 * two keep reading one list alike.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Match from "effect/Match"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { Words } from "@beep/schema/Words"

import { $AccessDomainId } from "../../internal/identity.ts"
import { SignUpRule } from "./SignUpRule.value.ts"

// The identifiers keep the subject they had in SignUp.rules.ts: the annotations read "Session/SignUp".
const $I = $AccessDomainId.create("Session/SignUp")

/** A whole setting that is one word: `open` lets anyone make an account; `closed`, like an empty setting, nobody. */
const LoneOpen = S.Tuple([S.Literal("open")])
const LoneClosed = S.Tuple([S.Literal("closed")])

const encodeWords = Match.type<SignUpRule.Encoded>().pipe(
  Match.discriminatorsExhaustive("kind")({
    open: (): ReadonlyArray<string> => ["open"],
    invited: ({ emails }): ReadonlyArray<string> => emails
  })
)

// Every word but a lone `open` or `closed` is an invitation, and each is decoded as an email: a word that is not one
// refuses the whole setting, as the deploy refuses it (the same words, `Words`), so no invitation is dropped unseen.
const SignUpCodec = Words.pipe(
  S.decodeTo(SignUpRule, {
    decode: SchemaGetter.transform((words: ReadonlyArray<string>): SignUpRule.Encoded =>
      S.is(LoneOpen)(words)
        ? { kind: "open" }
        : { kind: "invited", emails: S.is(LoneClosed)(words) ? [] : A.dedupe(words) }
    ),
    encode: SchemaGetter.transform(encodeWords)
  })
)

const GeneratedSettingText = S.Union([
  S.Literals(["open", "closed", ""]),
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
