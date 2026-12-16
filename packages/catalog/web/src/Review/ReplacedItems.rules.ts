/**
 * What a confirm would write over stored items, said beside a refusal for a changed item: each item's SKU, then every
 * value that differs as Items holds it now and as this file has it, so the person sees what they would replace before
 * they confirm again.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import type { WordsShape } from "@beep/locale/Words"

import { details, englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { compared } from "@inventory/catalog-domain/Review/CellReading.rules"
import { differenceLine } from "@inventory/catalog-domain/Review/Review.rules"

/**
 * One stored item a confirm would replace, in words: its SKU, then each value that differs, as Items holds it and as
 * this file has it (the review's own line for a difference, which the row's question also says).
 *
 * **Example** (Comparing the stored name with its proposed replacement)
 *
 * ```ts
 * import { englishWords } from "@inventory/catalog-contract/Import/RowReason.catalog"
 * import { replacingSentence } from "@inventory/catalog-web/Review/ReplacedItems.rules"
 *
 * replacingSentence({ sku: "SHH-9574", stored: [{ field: "name", stored: "Oak Foam Insert, edited", file: "Oak Foam Insert XL" }], words: englishWords })
 * // => "SHH-9574: Name is “Oak Foam Insert, edited” in Items, “Oak Foam Insert XL” in this file"
 * ```
 *
 * @category formatting
 */
export const replacingSentence = (row: {
  readonly sku: string
  readonly stored: ReadonlyArray<{ readonly field: Field; readonly stored: string; readonly file: string }>
  readonly words: WordsShape
}): string => {
  const { words } = row
  const sayDifference = words.say(details)
  const differences = A.map(row.stored, (difference) =>
    words.tag === englishWords.tag
      ? differenceLine(difference)
      : sayDifference(
          details.cases.cases.Difference.make({
            field: difference.field,
            stored: compared(difference.stored),
            file: compared(difference.file)
          })
        )
  )
  return `${row.sku}: ${A.join(differences, "; ")}`
}
