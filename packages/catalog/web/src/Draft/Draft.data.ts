/**
 * The draft runtime's constants: how long a claim on a gone tab's kept rows is held.
 *
 * @packageDocumentation
 */

import type * as Duration from "effect/Duration"

/**
 * How long a claim is kept after this tab has read and erased the entry it took. An assumption, not a guarantee: that
 * every other tab of this browser sees the erase in its own copy of the browser's storage within half a second. Nothing
 * here can check that: this tab's own copy reads the entry as gone at once, whatever the others read. A tab whose copy
 * lags longer than that, and that claims the same entry after this claim is let go, would find it still there and take
 * it up a second time. Kept short so that a tab of that id that comes back and is gone again (a reload, then a close)
 * is soon taken up again.
 */
export const claimKept: Duration.Input = "500 millis"
