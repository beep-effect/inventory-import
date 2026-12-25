/**
 * What the catalog measures of an import: the rows of each confirmed import, by the five outcome words the screens
 * count by, and by the part Result adds for a row whose item changed after Confirm. The handler's Confirm writes on it
 * once the store has written.
 * The one thing a reader must not break: no label names an organization or an import; those are on the spans.
 *
 * @packageDocumentation
 */

import * as Metric from "effect/Metric"

/**
 * Rows of confirmed imports, by `import.row.outcome`: ready, needs_a_decision, cannot_import, left_out,
 * already_there or changed_after_confirm.
 *
 * **Details**
 *
 * A row counts once, so the six add up to the rows in the file. `changed_after_confirm` is a row the review had Ready
 * that was not written, because its item was edited after the press.
 *
 * @category constants
 */
export const importRows = Metric.counter("import_rows", {
  description: "Rows of confirmed imports, by the outcome each had once Confirm was written",
  incremental: true
})
