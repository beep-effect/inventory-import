/**
 * The words a proposed value's chip is read aloud with before its value, one for each state a screen reader hears.
 *
 * @packageDocumentation
 */

import type { ChangeState } from "./values/ChangeState.value.ts"

/**
 * How a chip's state is read aloud before its value.
 *
 * @category constants
 */
export const changeStateWords: Readonly<Record<Exclude<ChangeState, "Applied">, string>> = {
  Proposed: "proposed",
  Accepted: "accepted"
}
