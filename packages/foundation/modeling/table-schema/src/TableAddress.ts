/**
 * Where a table keeps what the person asked of it and how they look at it: in the page's address (so a reload or a
 * copied link shows the same rows), or in atoms of its own (a table beside another on its page, which would write the
 * same keys). Today's `urlState` switch, as data.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * Where a table keeps its query and its view.
 *
 * **Details**
 *
 * `Address`, under keys that start with its prefix (none for the one table that is the page, as today's Items, whose keys are `sort`, `search` and one key a filtered column), or `Local`, in its own atoms.
 *
 * **Example** (The page's own table, and one beside it)
 *
 * ```ts
 * import { TableKeep } from "@beep/table-schema/TableAddress"
 *
 * const page = TableKeep.cases.Address.make({ prefix: "" })
 * const beside = TableKeep.cases.Local.make({})
 * const tags = [page._tag, beside._tag]
 * tags // => ["Address", "Local"]
 * ```
 *
 * @see {@link TableKeep.Encoded} for the address prefix or the `Local` tag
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

export type TableKeep = typeof TableKeep.Type

export declare namespace TableKeep {
  /**
   * `TableKeep` on the wire.
   *
   * @see {@link TableKeep} for the schema that requires a prefix only for address storage
   * @category models
   */
  export type Encoded = { readonly _tag: "Address"; readonly prefix: string } | { readonly _tag: "Local" }
}

/**
 * One key of the address and its text.
 *
 * **Details**
 *
 * , as the address holds it. A key may appear more than once (two conditions on one column), and the order of the entries is the order of the conditions.
 *
 * @see {@link AddressEntry.Encoded} for the `readonly [string, string]` input for AddressEntry
 * @category models
 */
export const AddressEntry = S.Tuple([
  S.String.annotateKey({ description: "The key, with the table's prefix." }),
  S.String.annotateKey({ description: "Its text." })
]).pipe($I.annotate("AddressEntry", { description: "One key of the address and its text." }))

export type AddressEntry = typeof AddressEntry.Type

export declare namespace AddressEntry {
  /**
   * `AddressEntry` on the wire.
   *
   * @see {@link AddressEntry} for the schema that checks the `readonly [string, string]` input for AddressEntry
   * @category models
   */
  export type Encoded = readonly [string, string]
}

/**
 * A key of the address a table's query writes, other than a column's.
 *
 * **Details**
 *
 * The keys a table's query writes besides one key a filtered column (today's `sort`, `joinOperator`, `search`; a whole tree in `where`; the relative ranges in `within`). {@link isAddressKey} checks these keys and those reserved by {@link ViewKey} before a column name enters the address.
 *
 * @see {@link QueryKey.Encoded} for the input alternatives including `"sort"` and `"search"`
 * @category models
 */
// literal-case: the query keys of the table's address, spelled as the address writes them
export const QueryKey = LiteralKit(["sort", "joinOperator", "search", "where", "within"]).pipe(
  $I.annotate("QueryKey", { description: "A key of the address a table's query writes, other than a column's." })
)

export type QueryKey = typeof QueryKey.Type

export declare namespace QueryKey {
  /**
   * `QueryKey` on the wire.
   *
   * @see {@link QueryKey} for the schema that distinguishes the cases including `"sort"` and `"search"`
   * @category models
   */
  export type Encoded = "sort" | "search" | "where" | "joinOperator" | "within"
}

/**
 * A key of the address a table's view writes.
 *
 * **Details**
 *
 * The keys a table's view writes: besides what is hidden, held, formatted, totalled and grouped, the columns' order (`order`) and widths (`width`), each written only where the view differs from the one the table opened with. {@link isAddressKey} checks both these names and {@link QueryKey} names. A column cannot use either set. Its filter would be read as the view.
 *
 * @see {@link ViewKey.Encoded} for the input alternatives including `"format"` and `"group"`
 * @category models
 */
// literal-case: the view keys of the table's address, spelled as the address writes them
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

export type ViewKey = typeof ViewKey.Type

export declare namespace ViewKey {
  /**
   * `ViewKey` on the wire.
   *
   * @see {@link ViewKey} for the schema that distinguishes the cases including `"format"` and `"group"`
   * @category models
   */
  export type Encoded =
    | "format"
    | "group"
    | "hide"
    | "show"
    | "pin"
    | "total"
    | "coverage"
    | "icons"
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
