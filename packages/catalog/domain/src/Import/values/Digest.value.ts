/**
 * What a confirm compares: the screen's digest of what it draws against the plan's of what it will write.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * What every row becomes at a confirm, as one digest
 *
 * **Details**
 *
 * What every row becomes at a confirm, as one digest: the screen's of what it draws, and the plan's of what it will
 * write. The import compares the two and never reads inside them. It is a hash, never the rows themselves, so it is
 * bounded at 200 characters: a bound this model sets, as it does for `ImportKey` and `RowKey`.
 *
 * @category models
 */
export const Digest = S.String.check(S.isMaxLength(200)).pipe(
  $I.annotate("Digest", {
    description: "What every row becomes at a confirm, as one digest"
  })
)
export type Digest = typeof Digest.Type
export declare namespace Digest {
  /**
   * The `Digest` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = string
}
