/**
 * The filter menu's rows, as data: each is a condition the query holds, or one the person is still writing. Only the
 * first kind is ever in the query; the second is shown in the menu and never written until its value is complete.
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"

import { ObjectFilter } from "../core/Filter/Filter.model.ts"
import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { $I } from "../internal/identity.ts"
import { ConditionOperator } from "./Condition.ts"

/**
 * The key one row of the filter menu is told apart by while it is dragged or edited, made as today's `generateId`
 * makes a filter's id.
 *
 * @category models
 */
export const RowKey = S.NonEmptyString.pipe(
  $I.annotate("RowKey", { description: "The key one row of the filter menu is told apart by." })
)

/**
 * Runtime type of {@link RowKey}.
 *
 * @category models
 */
export type RowKey = typeof RowKey.Type

const key = RowKey.annotateKey({ description: "The row's key." })

/**
 * One row of the filter menu: `Applied`, a condition of the query (the port's filter, read back for its field,
 * comparison and value), or `Pending`, a field and a comparison whose value is not complete yet ("Name contains"
 * with nothing typed), which the query does not hold.
 *
 * @category models
 */
export const FilterMenuRow = S.TaggedUnion({
  Applied: {
    key,
    filter: ObjectFilter.annotateKey({ description: "The condition, as the query holds it." })
  },
  Pending: {
    key,
    property: PropertyApiName.annotateKey({ description: "The field the row filters." }),
    operator: ConditionOperator.annotateKey({ description: "The comparison chosen." }),
    texts: S.Array(S.String).annotateKey({ description: "What was typed or picked so far, as text." })
  }
}).pipe(
  $I.annotate("FilterMenuRow", {
    description: "One row of the filter menu: a condition of the query, or one still being written."
  })
)

/**
 * Runtime type of {@link FilterMenuRow}.
 *
 * @category models
 */
export type FilterMenuRow = typeof FilterMenuRow.Type

/**
 * What one row of the menu reads as: its field, its comparison and its value as text (none, one, the two ends, or the
 * values picked). The fields of a `Pending` row, less its key.
 *
 * @category models
 */
export type RowDraft = Omit<typeof FilterMenuRow.cases.Pending.Type, "_tag" | "key">
