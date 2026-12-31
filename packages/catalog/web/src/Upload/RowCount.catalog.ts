/**
 * Wording for the row counts the offline page shows before a file has a review.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"

import { $I } from "../internal/identity.ts"

/**
 * A number of rows the offline page says before the review opens.
 *
 * **Details**
 *
 * `InSheet` is said beside a sheet to choose from, and `Saving` while the rows are saved on the device.
 *
 * @see {@link RowCount.Encoded} for the `_tag` and `count` fields
 * @category models
 */
export const RowCount = S.TaggedUnion({
  InSheet: { count: S.Natural },
  Saving: { count: S.Natural }
}).pipe($I.annotate("RowCount", { description: "A number of rows the offline page says before the review opens." }))
export type RowCount = typeof RowCount.Type
export declare namespace RowCount {
  /**
   * The row count before decoding.
   *
   * @see {@link RowCount} for the schema that checks the `_tag` and `count` fields
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "InSheet"; readonly count: number }
    | { readonly _tag: "Saving"; readonly count: number }
}

/**
 * The words of each row count in every language the app speaks.
 *
 * @category constants
 */
export const rowCountBook = {
  cases: RowCount,
  en: {
    InSheet: ".input {$count :integer}\n.match $count\n1 {{1 row}}\n* {{{$count} rows}}",
    Saving:
      ".input {$count :integer}\n.match $count\n1 {{Saving 1 row on this device…}}\n* {{Saving {$count} rows on this device…}}"
  },
  es: {},
  "es-MX": {}
} satisfies Book<typeof RowCount>
