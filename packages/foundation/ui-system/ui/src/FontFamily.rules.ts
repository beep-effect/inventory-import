/**
 * The CSS property boundary for the canvas font used to measure table cells.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

/**
 * A computed CSS font stack, with the browser fallback for an empty property.
 *
 * @category constructors
 */
export const fontFamilyWithDefault = (fallback: string) =>
  S.String.pipe(
    S.decodeTo(
      S.NonEmptyString,
      SchemaTransformation.transform({
        decode: (value) => (Str.isEmpty(value) ? fallback : value),
        encode: (value) => value
      })
    )
  ).annotate({ description: "A nonempty font stack from a computed CSS property." })
