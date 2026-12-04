/**
 * The initials shown in the account menu.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { $I } from "../../../internal/identity.ts"

/**
 * The two initials shown in the signed-in person's avatar
 *
 * **Details**
 *
 * Takes the first letter of each word, keeps up to two letters and capitalizes them.
 *
 * @category models
 */
export const Initials = S.String.pipe(
  S.decodeTo(S.String, {
    decode: SchemaGetter.transform((name: string) =>
      pipe(
        Str.split(name, /\s+/),
        A.map((word) => Str.at(word, 0)),
        A.getSomes,
        A.join(""),
        Str.takeLeft(2)
      )
    ),
    encode: SchemaGetter.passthrough()
  }),
  S.decodeTo(S.String, { decode: SchemaGetter.toUpperCase(), encode: SchemaGetter.passthrough() }),
  $I.annotate("Initials", { description: "The two initials shown in the signed-in person's avatar" })
)

export type Initials = typeof Initials.Type

export declare namespace Initials {
  /**
   * The name from which the avatar initials are decoded.
   *
   * @category models
   */
  export type Encoded = string
}
