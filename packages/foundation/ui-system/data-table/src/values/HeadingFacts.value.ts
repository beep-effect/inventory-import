/**
 * What a heading's menu is drawn from.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * What a heading's menu is decided from.
 *
 * **Details**
 *
 * What a heading's menu is decided from: whether today's table shows the heading as a plain label, and what its
 * column can do.
 *
 * @see {@link HeadingFacts.Encoded} for fields such as `plain` and `sortable`
 * @category models
 */
export class HeadingFacts extends S.Opaque<HeadingFacts, { readonly brand: unique symbol }>()(
  S.Struct({
    plain: S.Boolean.annotateKey({
      description: "Today's table shows the heading as its label alone: it sorts and hides nothing from there."
    }),
    sortable: S.Boolean.annotateKey({ description: "The column can be sorted." }),
    hideable: S.Boolean.annotateKey({ description: "The column can be hidden." }),
    formats: S.Boolean.annotateKey({ description: "The column has at least one format choice." }),
    groups: S.Boolean.annotateKey({ description: "The column's data type may group rows." }),
    moveLeft: S.Boolean.annotateKey({
      description: "A shown column stands before it among the columns held where it is held, and either may move."
    }),
    moveRight: S.Boolean.annotateKey({
      description: "A shown column stands after it among the columns held where it is held, and either may move."
    }),
    pinnable: S.Boolean.annotateKey({ description: "A person may pin the column to the start, and it is not pinned." }),
    unpinnable: S.Boolean.annotateKey({ description: "A person pinned the column to the start." })
  }).pipe($I.annotate("HeadingFacts", { description: "What a heading's menu is decided from." }))
) {}

export declare namespace HeadingFacts {
  /**
   * Encoded form of {@link HeadingFacts}.
   *
   * @see {@link HeadingFacts} for the schema that checks fields such as `plain` and `sortable`
   * @category models
   */
  export interface Encoded {
    readonly plain: boolean
    readonly sortable: boolean
    readonly hideable: boolean
    readonly formats: boolean
    readonly groups: boolean
    readonly moveLeft: boolean
    readonly moveRight: boolean
    readonly pinnable: boolean
    readonly unpinnable: boolean
  }
}
