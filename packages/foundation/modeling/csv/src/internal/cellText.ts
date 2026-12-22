/**
 * The trim operation selected by the CSV reader's trim rules. The one thing a reader must not break:
 * preserve the original cell text if the trim decode fails.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./identity.ts"

/**
 * Cell text after the reader applies its trim rule
 *
 * @see {@link CsvText.Encoded} for the csv text supplied as a string
 * @category models
 */
export const CsvText = S.Trim.pipe(
  $I.annotate("CsvText", { description: "Cell text after the reader applies its trim rule" }),
  withStatics((schema) => ({ decodeResult: S.decodeResult(schema) }))
)

export type CsvText = typeof CsvText.Type

export declare namespace CsvText {
  /**
   * Cell text before the reader applies trimming.
   *
   * @see {@link CsvText} for the schema that checks the csv text supplied as a string
   * @category models
   */
  export type Encoded = string
}
