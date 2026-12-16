/**
 * The words of grouping, each set once: the toolbar's Group menu, a heading's "Group by", a group row's button and
 * the refusal of a grouping a column does not allow.
 *
 * @packageDocumentation
 */

/**
 * Grouping's words.
 *
 * @category constants
 */
export const groupWords = {
  /** The toolbar's button. */
  group: "Group",
  /** A heading menu's entry, and the menu's heading while the rows are grouped. */
  groupBy: "Group by",
  /** The menu's heading while the rows are not grouped, and what it says under it. */
  noGrouping: "No grouping applied",
  addToGroup: "Add grouping to put rows with the same value together.",
  changeGrouping: "Modify grouping to put rows with the same value together.",
  /** The menu's buttons. */
  add: "Add grouping",
  reset: "Reset grouping",
  /** A grouping's field chooser, for a screen reader: "Category grouping field". */
  field: "grouping field",
  /** A grouping's field list: its search and what it says when nothing matches. */
  searchFields: "Search fields...",
  noFields: "No fields found.",
  /** A grouping's Remove and drag handle, for a screen reader: "Remove Category grouping". */
  remove: { before: "Remove", after: "grouping" },
  reorder: { before: "Reorder", after: "grouping" },
  /** A group row's button, for a screen reader: "Category components, 29 items". */
  rowsOf: "items",
  /** A refused grouping: "Rows are not grouped by Tags." */
  notGrouped: { before: "Rows are not grouped by", after: "." }
} as const
