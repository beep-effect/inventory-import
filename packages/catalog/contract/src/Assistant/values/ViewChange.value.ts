/**
 * One change to a table's view, by `kind`: sort, filter, search, show or hide a column, or clear; its six cases,
 * and the bounded text a change and a command carry. The one thing not to break: a change names a column only by its
 * id, which `checkCommand` checks against the request's catalog.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { ColumnId } from "./ColumnId.value.ts"
import { ViewOperator } from "./ViewOperator.value.ts"

/** Text of at most `max` characters: what a change and a command may carry. */
export const Text = (max: number) => S.String.check(S.isMaxLength(max))

/**
 * Order the table by one column, replacing the order it had
 *
 * **Details**
 *
 * Order the table by one column. It replaces the order the table had.
 *
 * @category models
 */
export class SortChange extends S.Opaque<SortChange, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Sort"),
    column: ColumnId,
    direction: S.Literals(["Asc", "Desc"]).annotateKey({ description: "asc: A to Z, low to high. Desc: the reverse" })
  }).pipe($I.annotate("SortChange", { description: "Order the table by one column, replacing the order it had" }))
) {}
/** `SortChange` on the wire. */
export declare namespace SortChange {
  export interface Encoded {
    readonly kind: "Sort"
    readonly column: string
    readonly direction: "Asc" | "Desc"
  }
}

/**
 * Keep only rows whose column passes a comparison, replacing any filter the column had
 *
 * **Details**
 *
 * Keep only the rows whose column passes a comparison. It replaces any filter the column had.
 *
 * @category models
 */
export class FilterChange extends S.Opaque<FilterChange, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Filter"),
    column: ColumnId,
    operator: ViewOperator,
    values: S.Array(Text(200)).check(S.isMaxLength(50)).annotateKey({
      description:
        'What to compare with. One entry for text and number; "true" or "false" for boolean; one or more of the column\'s values for select; none for isEmpty and isNotEmpty'
    })
  }).pipe(
    $I.annotate("FilterChange", {
      description: "Keep only rows whose column passes a comparison, replacing any filter the column had"
    })
  )
) {}
/** `FilterChange` on the wire. */
export declare namespace FilterChange {
  export interface Encoded {
    readonly kind: "Filter"
    readonly column: string
    readonly operator: ViewOperator.Encoded
    readonly values: ReadonlyArray<string>
  }
}

/** The longest text a search change may put in a table's search box, in characters. */
export const maxSearchText = 200

/**
 * Search the table: the words are found in any order, ignoring case and accents
 *
 * **Details**
 *
 * Put words into the table's one search box, which finds each of them in any order. Only a table whose request
 * says it has a search box allows it.
 *
 * @category models
 */
export class SearchChange extends S.Opaque<SearchChange, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Search"),
    text: Text(maxSearchText).annotateKey({
      description:
        'The words to put in the search box, as the person would type them ("m8 washer"); empty to stop searching'
    })
  }).pipe(
    $I.annotate("SearchChange", {
      description: "Search the table: the words are found in any order, ignoring case and accents"
    })
  )
) {}
/** `SearchChange` on the wire. */
export declare namespace SearchChange {
  export interface Encoded {
    readonly kind: "Search"
    readonly text: string
  }
}

/**
 * Show one column
 *
 * **Details**
 *
 * Show one column the view had hidden.
 *
 * @category models
 */
export class ShowChange extends S.Opaque<ShowChange, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Show"),
    column: ColumnId
  }).pipe($I.annotate("ShowChange", { description: "Show one column" }))
) {}
/** `ShowChange` on the wire. */
export declare namespace ShowChange {
  export interface Encoded {
    readonly kind: "Show"
    readonly column: string
  }
}

/**
 * Hide one column
 *
 * **Details**
 *
 * Hide one column. A column the table always shows cannot be hidden: `checkCommand` refuses it.
 *
 * @category models
 */
export class HideChange extends S.Opaque<HideChange, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Hide"),
    column: ColumnId
  }).pipe($I.annotate("HideChange", { description: "Hide one column" }))
) {}
/** `HideChange` on the wire. */
export declare namespace HideChange {
  export interface Encoded {
    readonly kind: "Hide"
    readonly column: string
  }
}

/**
 * Put part of the view back as the table opens
 *
 * **Details**
 *
 * Put part of the view back as the table opens: its filters, its order, its search, its columns, or all of them.
 *
 * @category models
 */
export class ClearChange extends S.Opaque<ClearChange, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Clear"),
    what: S.Literals(["Everything", "Filters", "Sorting", "Search", "Columns"])
  }).pipe($I.annotate("ClearChange", { description: "Put part of the view back as the table opens" }))
) {}
/** `ClearChange` on the wire. */
export declare namespace ClearChange {
  export interface Encoded {
    readonly kind: "Clear"
    readonly what: "Everything" | "Filters" | "Sorting" | "Search" | "Columns"
  }
}

/**
 * What a change to a view does: sort, filter, search, show a column, hide a column, or clear
 *
 * **Details**
 *
 * The six changes a view can take.
 *
 * @category models
 */
export const ViewChangeKind = LiteralKit(["Sort", "Filter", "Search", "Show", "Hide", "Clear"]).pipe(
  $I.annotate("ViewChangeKind", {
    description: "What a change to a view does: sort, filter, search, show a column, hide a column, or clear"
  })
)
/** The decoded value of `ViewChangeKind`. */
export type ViewChangeKind = typeof ViewChangeKind.Type
/** `ViewChangeKind` on the wire. */
export declare namespace ViewChangeKind {
  export type Encoded = "Sort" | "Filter" | "Search" | "Show" | "Hide" | "Clear"
}

/**
 * One change to a table's view: sort, filter, search, show or hide a column, or clear
 *
 * **Details**
 *
 * One change to a table's view, by `kind`. Branch with `ViewChange.match`. The description is given before
 * `S.toTaggedUnion`: annotating after it rebuilds the union without its `match` and `guards`.
 *
 * @category models
 */
export const ViewChange = ViewChangeKind.mapMembers(() =>
  Tuple.make(SortChange, FilterChange, SearchChange, ShowChange, HideChange, ClearChange)
).pipe(
  $I.annotate("ViewChange", {
    description: "One change to a table's view: sort, filter, search, show or hide a column, or clear"
  }),
  S.toTaggedUnion("kind")
)
/** The decoded value of `ViewChange`. */
export type ViewChange = typeof ViewChange.Type
/** `ViewChange` on the wire. */
export declare namespace ViewChange {
  export type Encoded =
    | SortChange.Encoded
    | FilterChange.Encoded
    | SearchChange.Encoded
    | ShowChange.Encoded
    | HideChange.Encoded
    | ClearChange.Encoded
}
