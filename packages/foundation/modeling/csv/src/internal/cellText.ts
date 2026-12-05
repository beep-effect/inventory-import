/**
 * The trim operation selected by the CSV reader's trim rules. The one thing a reader must not break:
 * preserve the original cell text if the trim decode fails.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./identity.ts"

/**
 * Cell text after the reader applies its trim rule
 *
 * @category models
 */
export const CsvText = S.Trim.pipe(
  $I.annotate("CsvText", { description: "Cell text after the reader applies its trim rule" }),
  withStatics((schema) => {
    const decodeResult = S.decodeResult(schema)
    return {
      trim: (text: string): string => Result.match(decodeResult(text), { onFailure: () => text, onSuccess: identity })
    }
  })
)

export type CsvText = typeof CsvText.Type

export declare namespace CsvText {
  /**
   * Cell text before the reader applies trimming.
   *
   * @category models
   */
  export type Encoded = string
}
