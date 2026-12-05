/**
 * What a key does to a column's resize handle, pure: the arrow keys narrow or widen the column a step, Enter returns it
 * to its defined width, and F2 or Escape leave the handle for the heading's menu; F2 on the heading's menu enters the
 * handle. Any other key is the handle's to ignore.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * What a key does at a resize handle, or at the heading it belongs to.
 *
 * @category models
 */
export const ResizeKey = LiteralKit(["Narrow", "Widen", "Reset", "Enter", "Leave"]).pipe(
  $I.annotate("ResizeKey", {
    description: "What a key does at a resize handle: narrow, widen, reset, enter the handle or leave it."
  })
)

/**
 * Runtime type of {@link ResizeKey}.
 *
 * @category models
 */
export type ResizeKey = typeof ResizeKey.Type
export declare namespace ResizeKey {
  export type Encoded = "Narrow" | "Widen" | "Reset" | "Enter" | "Leave"
}

/**
 * Where the key was pressed: on the resize handle, or on its heading's menu button.
 *
 * @category models
 */
export const ResizeKeyAt = LiteralKit(["Handle", "Heading"])
export type ResizeKeyAt = typeof ResizeKeyAt.Type
export declare namespace ResizeKeyAt {
  export type Encoded = "Handle" | "Heading"
}

/**
 * What `key` does where it was pressed; none where the handle leaves it alone (Home, End, Tab and the rest), so the
 * page's own keys still work.
 *
 * Decided (F2 reaches a column's resize handle, and a key press is 8 px): F2 enters the handle from its heading and F2
 * or Escape leave it, since the grid's one tab stop and Enter opening the heading's menu leave no other key to reach
 * it; Enter resets, as a double click does. The grid's keys (`gridKeyOf`, build B) read no F2 and pass Left, Right, Enter and Escape on the
 * handle here. Left narrows and Right widens in either direction of writing.
 *
 * @category rules
 */
export const resizeKey: {
  (at: ResizeKeyAt): (key: string) => O.Option<ResizeKey>
  (key: string, at: ResizeKeyAt): O.Option<ResizeKey>
} = dual(2, (key: string, at: ResizeKeyAt): O.Option<ResizeKey> =>
  at === "Heading"
    ? key === "F2"
      ? O.some("Enter")
      : O.none()
    : key === "ArrowLeft"
      ? O.some("Narrow")
      : key === "ArrowRight"
        ? O.some("Widen")
        : key === "Enter"
          ? O.some("Reset")
          : key === "F2" || key === "Escape"
            ? O.some("Leave")
            : O.none()
)
