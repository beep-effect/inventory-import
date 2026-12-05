/**
 * How long a read nobody looks at is kept, as a word a query's options name. The one thing a reader must not break:
 * the two words, `unwatched` and `page`, are what every caller of `makeApiAtoms`' `query` writes.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * How long a read nobody looks at is kept: for keepUnwatched, or for the page's life
 *
 * **Details**
 *
 * How long a read nobody looks at is kept: `keepUnwatched`, or the page's life for an answer that never changes.
 *
 * @category models
 */
export const Keeping = LiteralKit(["Unwatched", "Page"]).pipe(
  $I.annotate("Keeping", {
    description: "How long a read nobody looks at is kept: for keepUnwatched, or for the page's life"
  })
)

/** The decoded value of `Keeping`. */
export type Keeping = typeof Keeping.Type

export declare namespace Keeping {
  /**
   * The encoded value of `Keeping`, written out.
   *
   * @category models
   */
  export type Encoded = "Unwatched" | "Page"
}
