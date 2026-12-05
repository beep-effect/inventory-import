/**
 * The words of moving, pinning and sizing a column, each set once: a heading menu's entries, the resize handle's name
 * and value, and the View list's reorder handle.
 *
 * @packageDocumentation
 */

/**
 * Moving, pinning and sizing's words.
 *
 * @category data
 */
export const columnWords = {
  /** The columns a frame too narrow cannot keep held at the start: "UoM and Name scroll with the other columns ...". */
  letGo: {
    one: "scrolls with the other columns here: held at the start, it would leave no room to see the rest.",
    many: "scroll with the other columns here: held at the start, they would leave no room to see the rest."
  },
  /** A heading menu's entries. */
  moveLeft: "Move left",
  moveRight: "Move right",
  pin: "Pin to start",
  unpin: "Unpin",
  /** The resize handle's name, for a screen reader: "Resize Unit cost". */
  resize: { before: "Resize", after: "" },
  /** The resize handle's value, for a screen reader: "104 pixels". */
  pixels: { one: "pixel", many: "pixels" },
  /** The View list's switch of the headings' type icons. */
  typeIcons: "Type icons",
  /** What the View list says once "Reset columns" was chosen, for a screen reader. */
  reset: "Columns reset to the table's order, widths and pins.",
  /** The View list's handle, for a screen reader: "Reorder Tags column". */
  reorder: { before: "Reorder", after: "column" },
  /**
   * What the View list says while a column moves in it, for a screen reader: the column by its label, its place among
   * the listed columns ("2 of 14 columns"), and, where a move is refused, why.
   */
  moving: {
    position: (place: number, of: number) => `position ${place} of ${of} columns`,
    lifted: "picked up at",
    over: "over",
    dropped: "dropped at",
    moved: "moved to",
    putBack: "put back at",
    stays: "stays at",
    keys: "Up and Down move it, Space drops it, Escape puts it back.",
    /** Why a column stays, by the run it moves within. */
    within: {
      Start: "it moves only among the pinned columns",
      None: "it moves only among the columns not pinned",
      End: "it moves only among the columns pinned to the end",
      Held: "the table holds it in place"
    }
  }
} as const
