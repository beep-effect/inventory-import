/**
 * The words in the Matched column tell the person how each field got its column.
 *
 * @packageDocumentation
 */

import type { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"

/**
 * The label for each way a field can be matched.
 *
 * @category constants
 */
export const howWords: Readonly<Record<ColumnMatch["how"], string>> = {
  Heading: "By its heading",
  Person: "By a person",
  None: "Not matched"
}
