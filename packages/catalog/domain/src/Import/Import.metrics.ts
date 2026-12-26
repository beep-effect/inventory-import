/**
 * What the catalog measures of an import: the rows of each confirmed import, by the five outcome words the screens
 * count by. The handler's Confirm writes on it once the catalog's model took the press.
 * The one thing a reader must not break: no label names an organization or an import; those are on the spans.
 *
 * @packageDocumentation
 */

import * as Metric from "effect/Metric"

/**
 * Rows of confirmed imports, by `import.row.outcome`: ready, needs_a_decision, cannot_import, left_out or
 * already_there.
 *
 * **Details**
 *
 * A row counts once, by what the review had it as when Confirm was pressed, so the five add up to the rows in the
 * file. A Ready row whose item was edited after the press still counts as ready. The log line of the write says how many
 * rows were not imported.
 *
 * @category constants
 */
export const importRows = Metric.counter("import_rows", {
  description: "Rows of confirmed imports, by the outcome each had when Confirm was pressed",
  incremental: true
})
