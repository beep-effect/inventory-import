/**
 * A row's decision as the review's model holds it: text it carries and never reads inside.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/**
 * A row's decision as text: the flags the `importDecision` table holds today, read through the contract's
 * `RowDecision` by the screen and by the server's `review`. Bounded as the contract bounds what a person may type into
 * one row's fifteen fields. No rule reads inside it.
 */
export const Flags = S.String.check(S.isMaxLength(600_000)).annotate({
  description: "A row's decision as text: the flags the contract's RowDecision is stored as"
})
/** The decoded value of `Flags`. */
export type Flags = typeof Flags.Type
/** `Flags` on the wire. */
export declare namespace Flags {
  export type Encoded = string
}
