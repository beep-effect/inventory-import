/**
 * The history a row keeps below its decisions, sealed into one text: how long it may grow, what stands for one that
 * was let go, and the bound a command's history is held to.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/**
 * What a row may keep below its decisions, in characters. Past it the oldest are let go and an undo stops there, so
 * nobody is ever refused a decision because of the history, and the state stays far from the largest value an object
 * stores.
 *
 * @category constants
 * @since 0.0.0
 */
export const MOST_BELOW = 1_000_000
/**
 * What stands for a history that was let go. It can never be a seal: a seal starts with a number.
 *
 * @category constants
 * @since 0.0.0
 */
export const CUT = "cut"

/**
 * **Details**
 *
 * A history is sealed only while it is at most `MOST_BELOW` long, so no true `below` a sender brings is longer. Not for
 * the `below` a row or an undo's event holds: `seal` can grow a history past the bound before it is let go.
 *
 * @category models
 * @since 0.0.0
 */
export const Below = S.String.check(S.isMaxLength(MOST_BELOW)).annotate({
  description: "A sealed history as a command brings it: at most MOST_BELOW characters"
})
/**
 * The decoded value of `Below`: a text of at most `MOST_BELOW` characters.
 *
 * @category models
 * @since 0.0.0
 */
export type Below = typeof Below.Type
/** `Below` on the wire. */
export declare namespace Below {
  export type Encoded = string
}
