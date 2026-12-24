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
 * @see {@link Keeping.Encoded} for the input alternatives `"Unwatched"` and `"Page"`
 * @category models
 */
export const Keeping = LiteralKit(["Unwatched", "Page"]).pipe(
  $I.annotate("Keeping", {
    description: "How long a read nobody looks at is kept: for keepUnwatched, or for the page's life"
  })
)

export type Keeping = typeof Keeping.Type

export declare namespace Keeping {
  /**
   * The encoded value of `Keeping`, written out.
   *
   * @see {@link Keeping} for the schema that distinguishes the cases `"Unwatched"` and `"Page"`
   * @category models
   */
  export type Encoded = "Unwatched" | "Page"
}
