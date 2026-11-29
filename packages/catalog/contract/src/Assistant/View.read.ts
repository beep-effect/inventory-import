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

import { nullAsNone } from "@inventory/kernel/Wire"

import { AnsweredBy } from "../values/AnsweredBy.value.ts"
import type { ColumnType } from "./values/ColumnType.value.ts"
import { ViewChange } from "./values/ViewChange.value.ts"
import type { ViewOperator } from "./values/ViewOperator.value.ts"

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
