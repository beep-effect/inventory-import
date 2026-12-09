/**
 * Where an item was made, as plain text the person wrote: a country's name or code, never checked against a list.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * The longest country of origin an item may hold, in characters.
 *
 * @category constants
 */
export const maxCountryOfOriginLength = 100

/**
 * Where an item was made, as plain text: up to `maxCountryOfOriginLength` characters.
 *
 * @category models
 */
export const CountryOfOrigin = S.String.check(S.isMaxLength(maxCountryOfOriginLength)).pipe(
  $I.annotate("CountryOfOrigin", {
    description: "Where the item was made, as plain text, up to 100 characters",
    examples: ["Germany"]
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type CountryOfOrigin = typeof CountryOfOrigin.Type
export declare namespace CountryOfOrigin {
  /**
   * The encoded value of `CountryOfOrigin`, written out.
   *
   * @category models
   */
  export type Encoded = string
}
