/**
 * The words in the Matched column tell the person how each field got its column.
 *
 * @packageDocumentation
 */

import type { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"

/** The label for each way a field can be matched. */
export const howWords: Readonly<Record<ColumnMatch["how"], string>> = {
  heading: "By its heading",
  person: "By a person",
  none: "Not matched"
}
