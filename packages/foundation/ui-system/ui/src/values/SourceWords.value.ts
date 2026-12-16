/**
 * The words for one source of a proposal: the short tag beside it, what a screen reader says, and the tip on hover.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * The words for one proposal source.
 *
 * **Details**
 *
 * The short tag, accessible words and tooltip for one attribution source.
 *
 * @category models
 */
export class SourceWords extends S.Opaque<SourceWords, { readonly brand: unique symbol }>()(
  S.Struct({
    tag: S.String.annotateKey({ description: "The short tag shown beside a proposal" }),
    hidden: S.String.annotateKey({ description: "Attribution read aloud beside a proposal" }),
    tip: S.String.annotateKey({ description: "Attribution shown on hover" })
  }).pipe($I.annotate("SourceWords", { description: "The words for one proposal source." }))
) {}

export declare namespace SourceWords {
  /**
   * The three plain text fields of the attribution copy.
   *
   * @category models
   */
  export interface Encoded {
    readonly tag: string
    readonly hidden: string
    readonly tip: string
  }
}
