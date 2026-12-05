/**
 * The trim operation selected by the CSV reader's trim rules. The one thing a reader must not break:
 * preserve the original cell text if the trim decode fails.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

/** CsvTrimRule selects this transformation for cell text. */
export const CsvText = {
  apply: (text: string): string =>
    Result.match(S.decodeResult(S.Trim)(text), { onFailure: () => text, onSuccess: identity })
}
