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

import { withStatics } from "@beep/schema/SchemaUtils"
import { nullAsNone } from "@beep/schema/Wire"

import { $I } from "../internal/identity.ts"
import { AnsweredBy } from "../values/AnsweredBy.value.ts"
import { ViewChange } from "./values/ViewChange.value.ts"

/**
 * The longest request a person can type, in characters.
 *
 * @category constants
 */
export const maxPrompt = 300

/**
 * The closed set of comparisons per type of column, kept where the column that checks against it is.
 *
 * @category constants
 */
export { operatorsFor } from "./values/CatalogColumn.value.ts"

/**
 * The changes a request asked for, and who read it
 *
 * **Details**
 *
 * A request the assistant could turn into changes, and who read it.
 *
 * @see {@link ViewAnswer.Encoded} for fields such as `changes` and `answeredBy`
 * @category models
 */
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
  }).pipe($I.annotate("ViewAnswer", { description: "The changes a request asked for, and who read it" }))
) {}
export declare namespace ViewAnswer {
  /**
   * `ViewAnswer` on the wire.
   *
   * @see {@link ViewAnswer} for the schema that checks fields such as `changes` and `answeredBy`
   * @category models
   */
  export interface Encoded {
    readonly changes: ReadonlyArray<ViewChange.Encoded>
    readonly answeredBy: AnsweredBy.Encoded
    readonly note: string | null
  }
}

/**
 * A request the assistant would not apply, said for the person
 *
 * **Details**
 *
 * A request the assistant would not apply, said for the person. Nothing in the view changes.
 *
 * @see {@link ViewRefusal.Encoded} for fields such as `reason` and `answeredBy`
 * @category models
 */
export class ViewRefusal extends S.Opaque<ViewRefusal, { readonly brand: unique symbol }>()(
  S.Struct({
    reason: S.String.annotateKey({ description: "What could not be done and what to try, for the person" }),
    // Who read the request: a model, or the rules with the reason no model did.
    answeredBy: AnsweredBy,
    note: S.String.pipe(
      nullAsNone({ description: "A sentence for the person about what was not done. Null when there is none" })
    )
  }).pipe(
    $I.annotate("ViewRefusal", {
      description: "A request the assistant would not apply, said for the person"
    })
  )
) {}
export declare namespace ViewRefusal {
  /**
   * `ViewRefusal` on the wire.
   *
   * @see {@link ViewRefusal} for the schema that checks fields such as `reason` and `answeredBy`
   * @category models
   */
  export interface Encoded {
    readonly reason: string
    readonly answeredBy: AnsweredBy.Encoded
    readonly note: string | null
  }
}

/**
 * The changes to apply to the view, or why none will be applied
 *
 * **Details**
 *
 * The outcome of a request: changes to apply, or a refusal. Answered with 200 either way.
 *
 * @see {@link ViewOutcome.Encoded} for the result carrying a view answer or a refusal
 * @category models
 */
export const ViewOutcome = S.Result(ViewAnswer, ViewRefusal).pipe(
  $I.annotate("ViewOutcome", {
    description: "The changes to apply to the view, or why none will be applied"
  }),
  withStatics((schema) => ({
    JsonValue: S.toCodecJson(schema).pipe(withStatics((wire) => ({ decodeUnknownEffect: S.decodeUnknownEffect(wire) })))
  }))
)
export type ViewOutcome = typeof ViewOutcome.Type
export declare namespace ViewOutcome {
  /**
   * `ViewOutcome` on the wire.
   *
   * @see {@link ViewOutcome} for the schema that checks the result carrying a view answer or a refusal
   * @category models
   */
  export type Encoded = Result.Result<ViewAnswer.Encoded, ViewRefusal.Encoded>
}
