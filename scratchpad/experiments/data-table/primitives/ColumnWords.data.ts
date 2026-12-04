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
  /** A heading menu's entries. */
  moveLeft: "Move left",
  moveRight: "Move right",
  pin: "Pin to start",
  unpin: "Unpin",
  /** The resize handle's name, for a screen reader: "Resize Unit cost". */
  resize: { before: "Resize", after: "" },
  /** The resize handle's value, for a screen reader: "104 pixels". */
  pixels: { one: "pixel", many: "pixels" },
  /** The View list's handle, for a screen reader: "Reorder Tags column". */
  reorder: { before: "Reorder", after: "column" }
} as const
