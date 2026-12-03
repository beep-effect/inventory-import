/**
 * What a confirm compares: the screen's digest of what it draws against the plan's of what it will write.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * What every row becomes at a confirm, as one digest: the screen's of what it draws, and the plan's of what it will
 * write. The import compares the two and never reads inside them. It is a hash, never the rows themselves, so it is
 * bounded at 200 characters: a bound this model sets, as it does for `ImportKey` and `RowKey`.
 */
export const Digest = S.String.check(S.isMaxLength(200)).pipe($I.annotate("Digest", {
  description: "What every row becomes at a confirm, as one digest"
}))
/** The decoded value of `Digest`. */
export type Digest = typeof Digest.Type
/** `Digest` on the wire. */
export declare namespace Digest {
  export type Encoded = string
}
