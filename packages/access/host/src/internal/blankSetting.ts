/**
 * Settings that may be left blank: {@link absentWhenBlank} reads a {@link BlankSetting} as none, and none is written
 * back as blank. The sign-in settings, the Stripe secrets and the Dub token share this one reading. {@link orBlank}
 * supplies the fallback on encode.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./identity.ts"

/**
 * An empty setting: no text, or only spaces
 *
 * @see {@link BlankSetting.Encoded} for the input text checked for whitespace.
 * @category models
 */
export const BlankSetting = S.String.check(S.isPattern(/^\s*$/)).pipe(
  $I.annotate("BlankSetting", { description: "An empty setting: no text, or only spaces" }),
  withStatics((schema) => ({ is: S.is(schema) }))
)
export type BlankSetting = typeof BlankSetting.Type
export declare namespace BlankSetting {
  /**
   * The setting's text before it is decoded.
   *
   * @see {@link BlankSetting} for the schema that accepts only empty or whitespace text.
   * @category models
   */
  export type Encoded = string
}

/**
 * The encoded side of a setting that may be left blank: the value it holds, or `blank` for none, as used by
 * {@link absentWhenBlank}.
 *
 * @category getters
 */
export const orBlank =
  <E>(blank: E) =>
  (value: O.Option<E>): E =>
    O.getOrElse(value, () => blank)

/**
 * A secret setting read as none when it matches {@link BlankSetting}, and as the redacted secret otherwise.
 * {@link orBlank} supplies the empty text on encode.
 *
 * @category constructors
 */
export const absentWhenBlank = SchemaTransformation.transform({
  decode: (text: string): O.Option<Redacted.Redacted<string>> =>
    BlankSetting.is(text) ? O.none() : O.some(Redacted.make(text)),
  encode: (value: O.Option<Redacted.Redacted<string>>): string => value.pipe(O.map(Redacted.value), orBlank(""))
})
