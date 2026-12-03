/**
 * A setting's words, as a person types a list into one variable: the text split at commas and white space, lower-cased,
 * with no empty word. A setting read in two places (a deploy that checks it, a Worker that obeys it) splits it here,
 * so both count the same words in the same order; the one thing not to break is that the split stays one rule.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { $SchemaId } from "./internal/SchemaId.ts"

const $I = $SchemaId.create("Words")

/** One word of a setting: lower case, with no comma and no white space in it. */
const Word = S.String.check(S.isPattern(/^[^\s,]+$/), S.isLowercased()).pipe(
  $I.annoteSchema("Word", { description: "One word of a setting: lower case, no comma, no white space" })
)

/**
 * A setting's words: the text lower-cased and split at every run of commas and white space, the empty pieces at its
 * ends dropped. Encoding joins the words with commas, which reads back as the same words.
 *
 * **Example** (A list with a stray comma and spaces)
 *
 * ```ts
 * import { Words } from "@beep/schema/Words"
 * import * as S from "effect/Schema"
 * S.decodeSync(Words)(" Ana@Example.test,, ben@example.test ") // ["ana@example.test", "ben@example.test"]
 * ```
 *
 * @category schemas
 */
export const Words = S.String.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  S.decodeTo(
    S.Array(Word),
    SchemaTransformation.transform({
      decode: (text: string): ReadonlyArray<string> =>
        A.filter(Str.split(/[\s,]+/)(text), Str.isNonEmpty),
      encode: (words: ReadonlyArray<string>): string => A.join(words, ",")
    })
  ),
  $I.annoteSchema("Words", { description: "A setting's words, split at commas and white space, lower case" })
)

/**
 * The decoded value of `Words`.
 *
 * @category models
 */
export type Words = typeof Words.Type

/**
 * The encoded value of `Words`, written out: the setting's text.
 *
 * @category models
 */
export declare namespace Words {
  export type Encoded = string
}
