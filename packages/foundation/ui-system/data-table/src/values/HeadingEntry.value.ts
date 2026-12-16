/**
 * One entry of a heading's menu.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * One entry of a heading's menu: Sort, Hide, Format, Group by, Move left, Move right, Pin or Unpin.
 *
 * **Details**
 *
 * One entry of a heading's menu, in the order the menu lists them: Sort (today's Asc and Desc), Hide, Format, Group
 * by, Move left, Move right, Pin (to start) and Unpin.
 *
 * @category models
 */
export const HeadingEntry = LiteralKit([
  "Sort",
  "Hide",
  "Format",
  "GroupBy",
  "MoveLeft",
  "MoveRight",
  "Pin",
  "Unpin"
]).pipe(
  $I.annotate("HeadingEntry", {
    description: "One entry of a heading's menu: Sort, Hide, Format, Group by, Move left, Move right, Pin or Unpin."
  })
)

export type HeadingEntry = typeof HeadingEntry.Type

export declare namespace HeadingEntry {
  /**
   * Encoded form of {@link HeadingEntry}.
   *
   * @category models
   */
  export type Encoded = "Sort" | "Hide" | "Format" | "GroupBy" | "MoveLeft" | "MoveRight" | "Pin" | "Unpin"
}
