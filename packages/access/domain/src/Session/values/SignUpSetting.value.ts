/**
 * {@link SignUpSetting} decodes SIGN_UP into the {@link SignUpRule} that determines who may create an account.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Match from "effect/Match"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { SignUpRule } from "./SignUpRule.value.ts"

const wordsOf = (setting: string): ReadonlyArray<string> => A.filter(Str.split(/[\s,]+/)(setting), Str.isNonEmpty)

const SignUpWords = S.Trim.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  S.decodeTo(
    S.Array(S.String),
    SchemaTransformation.transform({
      decode: wordsOf,
      encode: (words: ReadonlyArray<string>) => A.join(words, ",")
    })
  ),
  $I.annotate("SignUpWords", { description: "The sign-up setting's lower-case words" })
)

const encodeWords = Match.type<SignUpRule.Encoded>().pipe(
  Match.discriminatorsExhaustive("kind")({
    Open: () => Effect.succeed(["open"]),
    Invited: ({ emails }) => Effect.succeed(emails)
  })
)

const SignUpCodec = SignUpWords.pipe(
  S.decodeTo(SignUpRule, {
    decode: SchemaGetter.transform((words): SignUpRule.Encoded =>
      words.length === 1 && words[0] === "open"
        ? { kind: "Open" }
        : { kind: "Invited", emails: words.length === 1 && words[0] === "closed" ? [] : A.dedupe(words) }
    ),
    encode: SchemaGetter.transformEffect(encodeWords)
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

const GeneratedSettingText = S.Union([
  // literal-case: these are SIGN_UP environment values.
  S.Literals(["open", ""]),
  S.String.check(S.isPattern(/^[a-z]{1,32}@example\.test$/))
])

/**
 * The SIGN_UP setting decoded into an account admission rule
 *
 * **Details**
 *
 * Decodes the SIGN_UP setting into its complete admission rule.
 *
 * @see {@link SignUpSetting.Encoded} for the text accepted from the environment
 * @see {@link SignUpRule} for the admission policy decoded from the setting
 * @category models
 */
export const SignUpSetting = SignUpCodec.pipe(
  S.decodeTo(
    S.declare(SignUpRule.is, {
      toCodecArbitrary: () =>
        S.link<SignUpRule>()(GeneratedSettingText, {
          decode: SchemaGetter.transformEffect((text) =>
            SignUpCodec.decodeEffect(text).pipe(Effect.mapError((error) => error.issue))
          ),
          encode: SchemaGetter.forbiddenEncoding
        })
    })
  ),
  $I.annotate("SignUpSetting", { description: "The SIGN_UP setting decoded into an account admission rule" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeResult: S.decodeResult(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

export type SignUpSetting = typeof SignUpSetting.Type
export declare namespace SignUpSetting {
  /**
   * The environment setting's written form before it is decoded to an admission rule.
   *
   * @see {@link SignUpSetting} for how the setting becomes an admission rule
   * @category models
   */
  export type Encoded = string
}
