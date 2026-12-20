/**
 * The messages and action offered when an item cannot be opened or saved.
 *
 * @packageDocumentation
 */

/**
 * The editor keeps the same action for a refused edit and a conflict.
 *
 * @category constants
 */
export const itemEditorWords = {
  again: "Edit again",
  changed: "Changed by someone else",
  notice:
    "The boxes you changed still show what you entered. The other boxes show the latest saved values. Review them before saving.",
  unavailable: "This item could not be opened. Refresh the page and try again.",
  notSent: "The save could not be sent"
} as const
