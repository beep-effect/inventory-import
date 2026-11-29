/**
 * WHAT THE TABLE ASSISTANT MAY ASK OF A TABLE, AND NOTHING MORE. A person types what they want to see; a model (or the
 * fixed rules) answers with a `ViewCommand`: sort, filter, search, show or hide a column, clear. The command changes
 * the person's own view of a table, never stored data. The one thing not to break: every column and operator in an
 * answer is checked against the catalog the request carried (`checkCommand`), and an answer that names anything else
 * is refused whole, with a sentence, never applied in part.
 *
 * @packageDocumentation
 */

import type * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { nullAsNone } from "@inventory/kernel/Wire"

import { AnsweredBy } from "../values/AnsweredBy.value.ts"
import { ColumnId } from "./values/ColumnId.value.ts"
import type { ColumnType } from "./values/ColumnType.value.ts"
import { ViewOperator } from "./values/ViewOperator.value.ts"

const Text = (max: number) => S.String.check(S.isMaxLength(max))

/** The longest request a person can type, in characters. */
export const maxPrompt = 300

/**
 * The closed set of comparisons per type of column. A catalog may allow fewer for a column, never more: a boolean is
 * only ever "is yes" or "is no", and a list column is compared only with its own values.
 */
export const operatorsFor: Readonly<Record<ColumnType, ReadonlyArray<ViewOperator>>> = {
  text: ["iLike", "notILike", "eq", "ne"],
  number: ["eq", "ne", "lt", "lte", "gt", "gte", "isEmpty", "isNotEmpty"],
  boolean: ["eq"],
  select: ["inArray", "notInArray"]
}

/** Order the table by one column. It replaces the order the table had. */
export class SortChange extends S.Opaque<SortChange, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("sort"),
    column: ColumnId,
    direction: S.Literals(["asc", "desc"]).annotateKey({ description: "asc: A to Z, low to high. desc: the reverse" })
  }).annotate({ description: "Order the table by one column, replacing the order it had" })
) {}
/** `SortChange` on the wire. */
export declare namespace SortChange {
  export interface Encoded {
    readonly kind: "sort"
    readonly column: string
    readonly direction: "asc" | "desc"
  }
}

/** Keep only the rows whose column passes a comparison. It replaces any filter the column had. */
export class FilterChange extends S.Opaque<FilterChange, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("filter"),
    column: ColumnId,
    operator: ViewOperator,
    values: S.Array(Text(200)).check(S.isMaxLength(50)).annotateKey({
      description:
        'What to compare with. One entry for text and number; "true" or "false" for boolean; one or more of the column\'s values for select; none for isEmpty and isNotEmpty'
    })
  }).annotate({ description: "Keep only rows whose column passes a comparison, replacing any filter the column had" })
) {}
/** `FilterChange` on the wire. */
export declare namespace FilterChange {
  export interface Encoded {
    readonly kind: "filter"
    readonly column: string
    readonly operator: ViewOperator.Encoded
    readonly values: ReadonlyArray<string>
  }
}

/** The longest text a search change may put in a table's search box, in characters. */
export const maxSearchText = 200

/**
 * Put words into the table's one search box, which finds each of them in any order. Only a table whose request
 * says it has a search box allows it.
 */
export class SearchChange extends S.Opaque<SearchChange, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("search"),
    text: Text(maxSearchText).annotateKey({
      description:
        'The words to put in the search box, as the person would type them ("m8 washer"); empty to stop searching'
    })
  }).annotate({ description: "Search the table: the words are found in any order, ignoring case and accents" })
) {}
/** `SearchChange` on the wire. */
export declare namespace SearchChange {
  export interface Encoded {
    readonly kind: "search"
    readonly text: string
  }
}

/** Show one column the view had hidden. */
export class ShowChange extends S.Opaque<ShowChange, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("show"),
    column: ColumnId
  }).annotate({ description: "Show one column" })
) {}
/** `ShowChange` on the wire. */
export declare namespace ShowChange {
  export interface Encoded {
    readonly kind: "show"
    readonly column: string
  }
}

/** Hide one column. A column the table always shows cannot be hidden: `checkCommand` refuses it. */
export class HideChange extends S.Opaque<HideChange, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("hide"),
    column: ColumnId
  }).annotate({ description: "Hide one column" })
) {}
/** `HideChange` on the wire. */
export declare namespace HideChange {
  export interface Encoded {
    readonly kind: "hide"
    readonly column: string
  }
}

/** Put part of the view back as the table opens: its filters, its order, its search, its columns, or all of them. */
export class ClearChange extends S.Opaque<ClearChange, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("clear"),
    what: S.Literals(["everything", "filters", "sorting", "search", "columns"])
  }).annotate({ description: "Put part of the view back as the table opens" })
) {}
/** `ClearChange` on the wire. */
export declare namespace ClearChange {
  export interface Encoded {
    readonly kind: "clear"
    readonly what: "everything" | "filters" | "sorting" | "search" | "columns"
  }
}

/** The six changes a view can take. */
export const ViewChangeKind = LiteralKit(["sort", "filter", "search", "show", "hide", "clear"]).annotate({
  description: "What a change to a view does: sort, filter, search, show a column, hide a column, or clear"
})
/** The decoded value of `ViewChangeKind`. */
export type ViewChangeKind = typeof ViewChangeKind.Type
/** `ViewChangeKind` on the wire. */
export declare namespace ViewChangeKind {
  export type Encoded = "sort" | "filter" | "search" | "show" | "hide" | "clear"
}

/**
 * One change to a table's view, by `kind`. Branch with `ViewChange.match`. The description is given before
 * `S.toTaggedUnion`: annotating after it rebuilds the union without its `match` and `guards`.
 */
export const ViewChange = ViewChangeKind.mapMembers(() =>
  Tuple.make(SortChange, FilterChange, SearchChange, ShowChange, HideChange, ClearChange)
).pipe(
  S.annotate({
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

/** The most changes one request can make. */
export const maxChanges = 12

/**
 * What a model answers to a request: the changes, in order, and in one sentence anything asked that they cannot do.
 * This Schema is what the model is shown and what its reply is decoded against.
 */
export class ViewCommand extends S.Opaque<ViewCommand, { readonly brand: unique symbol }>()(
  S.Struct({
    changes: S.Array(ViewChange).check(S.isMaxLength(maxChanges)),
    cannot: Text(300).annotateKey({
      description:
        "In one plain sentence, what the person asked that these changes cannot do (a column the table does not have, grouping, charts, changing data). Empty when everything was done"
    })
  }).annotate({ description: "The changes to make to the table's view, and what was asked that they cannot do" })
) {}
/** `ViewCommand` on the wire. */
export declare namespace ViewCommand {
  export interface Encoded {
    readonly changes: ReadonlyArray<ViewChange.Encoded>
    readonly cannot: string
  }
}

/** A request the assistant could turn into changes, and who read it. */
export class ViewAnswer extends S.Opaque<ViewAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    changes: S.Array(ViewChange).annotateKey({
      description: "The changes to make to the view, in order; each was checked against the table's columns"
    }),
    // Who read the request: a model, or the rules with the reason no model did.
    answeredBy: AnsweredBy,
    note: S.String.pipe(
      nullAsNone({ description: "A sentence for the person about what was not done. Null when there is none" })
    )
  }).annotate({ identifier: "ViewAnswer", description: "The changes a request asked for, and who read it" })
) {}
/** `ViewAnswer` on the wire. */
export declare namespace ViewAnswer {
  export interface Encoded {
    readonly changes: ReadonlyArray<ViewChange.Encoded>
    readonly answeredBy: AnsweredBy.Encoded
    readonly note: string | null
  }
}

/** A request the assistant would not apply, said for the person. Nothing in the view changes. */
export class ViewRefusal extends S.Opaque<ViewRefusal, { readonly brand: unique symbol }>()(
  S.Struct({
    reason: S.String.annotateKey({ description: "What could not be done and what to try, for the person" }),
    // Who read the request: a model, or the rules with the reason no model did.
    answeredBy: AnsweredBy,
    note: S.String.pipe(
      nullAsNone({ description: "A sentence for the person about what was not done. Null when there is none" })
    )
  }).annotate({
    identifier: "ViewRefusal",
    description: "A request the assistant would not apply, said for the person"
  })
) {}
/** `ViewRefusal` on the wire. */
export declare namespace ViewRefusal {
  export interface Encoded {
    readonly reason: string
    readonly answeredBy: AnsweredBy.Encoded
    readonly note: string | null
  }
}

/** The outcome of a request: changes to apply, or a refusal. Answered with 200 either way. */
export const ViewOutcome = S.Result(ViewAnswer, ViewRefusal).annotate({
  description: "The changes to apply to the view, or why none will be applied"
})
/** The decoded value of `ViewOutcome`. */
export type ViewOutcome = typeof ViewOutcome.Type
/** `ViewOutcome` on the wire. */
export declare namespace ViewOutcome {
  export type Encoded = Result.Result<ViewAnswer.Encoded, ViewRefusal.Encoded>
}
