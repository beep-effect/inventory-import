/**
 * What the catalog measures of an import: the rows of each confirmed import, by the five outcome words the screens
 * count by. The handler's Confirm writes on it once the store has written.
 * The one thing a reader must not break: no label names an organization or an import; those are on the spans.
 *
 * @packageDocumentation
 */

import * as Metric from "effect/Metric"

/**
 * Rows of confirmed imports, by `import.row.outcome`: ready, needs_a_decision, cannot_import, left_out or
 * already_there.
 *
 * @category constants
 */
export const importRows = Metric.counter("import_rows", {
  description: "Rows of confirmed imports, by the outcome each had at Confirm",
  incremental: true
})
