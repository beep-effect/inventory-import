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
 * What follows a column's heading when its box is empty and the column needs a value.
 *
 * @category data
 */
export const emptyWords = "is empty. It needs a value."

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
 * What follows a column's heading when the store's own check refuses the value a save sent, before the value as the
 * box showed it.
 *
 * @category data
 */
export const cannotHoldWords = "cannot hold"
