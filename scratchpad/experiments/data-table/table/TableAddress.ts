/**
 * Where a table keeps what the person asked of it and how they look at it: in the page's address (so a reload or a
 * copied link shows the same rows), or in atoms of its own (a table beside another on its page, which would write the
 * same keys). Today's `urlState` switch, as data.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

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
  export type Encoded = { readonly _tag: "Address"; readonly prefix: string } | { readonly _tag: "Local" }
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
  export type Encoded = readonly [string, string]
}

/**
 * The keys a table's query writes besides one key a filtered column (today's `sort`, `joinOperator`, `search`; a whole
 * tree in `where`; the relative ranges in `within`). A column may not be named as one of them.
 *
 * @category models
 */
// literal-case: existing query parameter names in table URLs
export const QueryKey = LiteralKit(["sort", "joinOperator", "search", "where", "within"]).pipe(
  $I.annotate("QueryKey", { description: "A key of the address a table's query writes, other than a column's." })
)

/**
 * Runtime type of {@link QueryKey}.
 *
 * @category models
 */
export type QueryKey = typeof QueryKey.Type

/**
 * Companion namespace for {@link QueryKey}.
 *
 * @category type-level
 */
export declare namespace QueryKey {
  /**
   * Encoded form of {@link QueryKey}.
   *
   * @category type-level
   */
  export type Encoded = "sort" | "joinOperator" | "search" | "where" | "within"
}

/**
 * The keys a table's view writes: besides what is hidden, held, formatted, totalled and grouped, the columns' order
 * (`order`) and widths (`width`), each written only where the view differs from the one the table opened with. A
 * column may not be named as one of them either: its filter would be read as the view.
 *
 * @category models
 */
// literal-case: existing view parameter names in table URLs
export const ViewKey = LiteralKit([
  "hide",
  "show",
  "pin",
  "format",
  "total",
  "coverage",
  "icons",
  "group",
  "closed",
  "order",
  "width"
]).pipe($I.annotate("ViewKey", { description: "A key of the address a table's view writes." }))

/**
 * Runtime type of {@link ViewKey}.
 *
 * @category models
 */
export type ViewKey = typeof ViewKey.Type

/**
 * Companion namespace for {@link ViewKey}.
 *
 * @category type-level
 */
export declare namespace ViewKey {
  /**
   * Encoded form of {@link ViewKey}.
   *
   * @category type-level
   */
  export type Encoded =
    | "hide"
    | "show"
    | "pin"
    | "format"
    | "total"
    | "coverage"
    | "icons"
    | "group"
    | "closed"
    | "order"
    | "width"
}

/**
 * Whether the address uses this name for its own query or view, so a column's filter could not use it.
 *
 * @category predicates
 */
export const isAddressKey = (name: string): boolean => S.is(QueryKey)(name) || S.is(ViewKey)(name)
