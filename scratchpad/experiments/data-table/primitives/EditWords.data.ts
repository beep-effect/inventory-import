/**
 * The words a cell's editor says, set once: what a box says of a value its column cannot read, by the editor it is
 * typed in, the column's heading put before each. The sentences built from them are `EditReading.rules.ts`'s.
 *
 * @packageDocumentation
 */

import type { EditorKind } from "../table/Edit.policy.ts"

/**
 * What follows a column's heading when its box holds what the floor cannot read, by the column's editor.
 *
 * @category data
 */
export const unreadWords = {
  Choice: "is not one of its values. Pick one from the list.",
  Whole: "is not a whole number. Write it as digits, for example 120.",
  Fraction: "is not a number. Write it as digits, for example 2.5.",
  Exact: "is not a number. Write it as digits, for example 12.50.",
  Text: "is not a text.",
  Day: "is not a date. Write it as year, month and day: 2026-03-04.",
  Words: "is not a list of words.",
  None: "does not change here."
} as const satisfies { readonly [K in EditorKind]: string }

/**
 * What a cell says of a value it does not save, or of a record that is gone: each follows the column's heading but
 * `gone`, which is said in its own words (decision a-save-to-a-record-that-is-gone-says-so).
 *
 * @category data
 */
export const refusedWords = {
  /** The box is empty and the column needs a value. */
  empty: "is empty. It needs a value.",
  /** The box holds a whole number below 0 and the column counts from 0. */
  belowZero: "cannot be below 0.",
  /** The store's own check refuses the value a save sent, before the value as the box showed it. */
  cannotHold: "cannot hold",
  /** The record is not there any more. */
  gone: "This item is not there any more: it may have been taken back with its import."
} as const

/**
 * What follows a column's heading when its box holds what a catalog value type's owner cannot read: a cost, a day.
 *
 * @category data
 */
export const catalogUnreadWords = {
  cost: "is not an amount in dollars with up to 4 decimals. Write it as digits, for example 12.50.",
  day: unreadWords.Day
} as const

/**
 * What the line says of this visit's saved edits and their undo, the record's name, the column's heading and the
 * values put in by `EditLog.rules.ts`'s sentences.
 *
 * @category data
 */
export const logWords = {
  earlierDropped: { before: "Your earlier edits to", after: "can no longer be undone: someone changed it since." },
  setTo: "set to",
  cannotUndo: "so this cannot be undone.",
  nothing: "Nothing to undo.",
  stillSaving: { before: "Wait:", after: "is still saving." },
  changedSince: { before: "Not undone: someone changed", after: "since." },
  to: "to",
  backTo: "back to",
  undo: "Undo",
  saving: "Saving"
} as const

/**
 * What a cell says when someone saved its record after its editor opened, and the words of the person's two choices,
 * each put before a value: take the stored one, or save their own.
 *
 * @category data
 */
export const conflictWords = {
  meanwhile: "Someone saved this item meanwhile",
  isNow: "is now",
  isStill: "is still",
  take: "Take",
  save: "Save"
} as const

/**
 * What the harness's controls are called: the role the table is given, and the two ways to change a stored record as
 * someone else would.
 *
 * @category data
 */
export const harnessWords = {
  role: "Role",
  editor: "Editor",
  viewer: "Viewer",
  meddle: "Someone else",
  saveAsSomeoneElse: "Save as someone else",
  remove: "Remove",
  theirs: "(theirs)"
} as const

/**
 * The words of the editors' own controls.
 *
 * @category data
 */
export const editorWords = {
  pickDay: "Pick a day"
} as const

/**
 * What the quiet line under an edited row held in place says it will do when focus leaves the row. The first two are
 * the editing report's words. PROVISIONAL, not asked: `reorders`, for a row the sort moves, is new.
 *
 * @category data
 */
export const heldWords = {
  leaves: "No longer in this filter: it goes when you move on.",
  regroups: { before: "Now in", after: "it moves when you move on." },
  reorders: "Its place in the order changes when you move on."
} as const

/**
 * The words of a notice before an edit saves, the labels, counts and unit put in by `uomNoticeSentence`.
 *
 * @category data
 */
export const noticeWords = { willRead: "will read" } as const
