/**
 * The trim operation selected by the CSV reader's trim rules. The one thing a reader must not break:
 * preserve the original cell text if the trim decode fails.
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"
import * as Result from "effect/Result"
import { identity } from "effect/Function"

const cell = S.decodeResult(S.Trim)
/** CsvTrimRule selects this parser transformation; a typed string always decodes successfully. */
export const CsvText = {
  apply: (text: string): string => Result.match(cell(text), { onFailure: () => text, onSuccess: identity })
}
