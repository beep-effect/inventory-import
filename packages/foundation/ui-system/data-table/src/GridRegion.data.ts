/**
 * The data attributes the grid marks its cells and lines with.
 *
 * @packageDocumentation
 */

/**
 * The marks the frame puts on the drawn table, read here.
 *
 * **Details**
 *
 * - `line`, `kind` and `open` on a row: its line key, its kind (`Heading`, `Group`, `Item`, `Totals`) and, on a group's
 *   row, whether it is open.
 * - `column` on a cell: its column's id.
 * - `target` on a cell's control: what focus goes to in that cell (on a group's row, its button).
 *
 * @category constants
 */
export const gridMarks = {
  line: "data-grid-line",
  kind: "data-grid-kind",
  open: "data-grid-open",
  column: "data-grid-column",
  target: "data-grid-target"
} as const
