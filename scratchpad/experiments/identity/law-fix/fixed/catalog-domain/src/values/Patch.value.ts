/**
 * What one act on a group does to its rows, as the group's state and the command that decides it hold it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * What one act on a group does to each of its rows, as one text: the field it fills and with what, or that the rows
 * are left out. No rule reads inside it.
 */
export const Patch = S.String.check(S.isMaxLength(10_000)).pipe($I.annotate("Patch", {
  description: "What one act on a group does to each of its rows, as one text"
}))
/** The decoded value of `Patch`. */
export type Patch = typeof Patch.Type
/** `Patch` on the wire. */
export declare namespace Patch {
  export type Encoded = string
}
