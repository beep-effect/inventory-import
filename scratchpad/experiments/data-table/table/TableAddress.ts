/**
 * Where a table keeps what the person asked of it and how they look at it: in the page's address (so a reload or a
 * copied link shows the same rows), or in atoms of its own (a table beside another on its page, which would write the
 * same keys). Today's `urlState` switch, as data.
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * Where a table keeps its query and its view: `Address`, under keys that start with its prefix (none for the one
 * table that is the page, as today's Items, whose keys are `sort`, `search` and one key a filtered column), or `Local`,
 * in its own atoms.
 *
 * **Example** (The page's own table, and one beside it)
 *
 * ```ts
 * import { TableKeep } from "./TableAddress.ts"
 *
 * const page = TableKeep.cases.Address.make({ prefix: "" })
 * const beside = TableKeep.cases.Local.make({})
 * const tags = [page._tag, beside._tag]
 * tags // => ["Address", "Local"]
 * ```
 *
 * @category models
 */
export const TableKeep = S.TaggedUnion({
  Address: {
    prefix: S.String.annotateKey({
      description: "What each of the table's keys starts with, before a dot; empty for the page's one table."
    })
  },
  Local: {}
}).pipe($I.annotate("TableKeep", { description: "Where a table keeps its query and its view." }))

/**
 * Runtime type of {@link TableKeep}.
 *
 * @category models
 */
export type TableKeep = typeof TableKeep.Type

/**
 * Companion namespace for {@link TableKeep}.
 *
 * @category type-level
 */
export declare namespace TableKeep {
  /**
   * Encoded form of {@link TableKeep}.
   *
   * @category type-level
   */
  export type Encoded = typeof TableKeep.Encoded
}

/**
 * One key of the address and its text, as the address holds it. A key may appear more than once (two conditions on
 * one column), and the order of the entries is the order of the conditions.
 *
 * @category models
 */
export const AddressEntry = S.Tuple([
  S.String.annotateKey({ description: "The key, with the table's prefix." }),
  S.String.annotateKey({ description: "Its text." })
]).pipe($I.annotate("AddressEntry", { description: "One key of the address and its text." }))

/**
 * Runtime type of {@link AddressEntry}.
 *
 * @category models
 */
export type AddressEntry = typeof AddressEntry.Type

/**
 * Companion namespace for {@link AddressEntry}.
 *
 * @category type-level
 */
export declare namespace AddressEntry {
  /**
   * Encoded form of {@link AddressEntry}.
   *
   * @category type-level
   */
  export type Encoded = typeof AddressEntry.Encoded
}
