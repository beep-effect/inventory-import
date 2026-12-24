/**
 * The initials shown in the account menu.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../../../internal/identity.ts"

/**
 * The two initials shown in the signed-in person's avatar
 *
 * **Details**
 *
 * Takes the first letter of each word, keeps up to two letters and capitalizes them.
 *
 * @see {@link Initials.Encoded} for the name from which the avatar letters are taken
 * @category models
 */
export const Initials = S.String.pipe(
  S.decodeTo(S.String, {
    decode: SchemaGetter.transform((name: string) =>
      pipe(Str.split(name, /\s+/), A.filterMap(Filter.fromPredicateOption(Str.at(0))), A.join(""), Str.takeLeft(2))
    ),
    encode: SchemaGetter.passthrough()
  }),
  S.decodeTo(S.String, { decode: SchemaGetter.toUpperCase(), encode: SchemaGetter.passthrough() }),
  $I.annotate("Initials", { description: "The two initials shown in the signed-in person's avatar" }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

export type Initials = typeof Initials.Type

export declare namespace Initials {
  /**
   * The name from which the avatar initials are decoded.
   *
   * @see {@link Initials} for the decoder that takes up to two initials from the name
   * @category models
   */
  export type Encoded = string
}
