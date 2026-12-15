/**
 * JSON quoting for the paths and patterns walker messages report.
 *
 * **Details**
 *
 * One schema codec shared by the defect and error messages of every walker module, so a path with a quote or a
 * newline in it reads unambiguously.
 *
 * @packageDocumentation
 */

import * as Result from "effect/Result"
import * as S from "effect/Schema"

const encodeJsonString = S.encodeResult(S.fromJsonString(S.String))

/**
 * Quote a string as a JSON string literal.
 *
 * **Details**
 *
 * Encoding a string to JSON cannot fail; were it ever to, the string is shown as it is.
 *
 * **Example** (Quote a path)
 *
 * ```ts
 * import { quoteJson } from "./quote.ts"
 *
 * quoteJson("src/a b") // => "\"src/a b\""
 * ```
 *
 * @category formatting
 */
export const quoteJson = (value: string): string =>
  encodeJsonString(value).pipe(
    Result.mapError(() => value),
    Result.merge
  )
