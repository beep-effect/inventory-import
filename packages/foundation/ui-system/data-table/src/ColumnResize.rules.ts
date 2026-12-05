/**
 * What a key does to a column's resize handle, pure: the arrow keys narrow or widen the column a step, Enter returns it
 * to its defined width, and F2 or Escape leave the handle for the heading's menu; F2 on the heading's menu enters the
 * handle. Any other key is the handle's to ignore.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"

import { ResizeKey } from "./values/ResizeKey.value.ts"
import type { ResizeKeyAt } from "./values/ResizeKeyAt.value.ts"

/**
 * What `key` does where it was pressed; none where the handle leaves it alone (Home, End, Tab and the rest), so the
 * page's own keys still work.
 *
 * **Details**
 *
 * Decided (F2 reaches a column's resize handle, and a key press is 8 px): F2 enters the handle from its heading and F2
 * or Escape leave it, since the grid's one tab stop and Enter opening the heading's menu leave no other key to reach
 * it; Enter resets, as a double click does. The grid's keys (`gridKeyOf`, build B) read no F2 and pass Left, Right, Enter and Escape on the
 * handle here. Left narrows and Right widens in either direction of writing.
 *
 * @category getters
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
