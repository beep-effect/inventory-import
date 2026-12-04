/**
 * The filter popup's draft and its changes, pure: the operator chosen, the values typed or ticked as text, and the
 * problem Apply found. Nothing in it reaches the query until Apply reads it whole (`conditionOfDraft`).
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import type { Condition, ConditionOperator } from "../table/Condition.ts"
import { valuesOf } from "../table/Condition.ts"
import type { DraftProblem } from "../table/QueryEdit.rules.ts"
import { operatorsFor } from "../table/QueryEdit.rules.ts"
import type { ResolvedColumn } from "../table/Resolve.ts"

/**
 * The popup's draft: the operator, the values as text in order (codes ticked, for a list), and what Apply said.
 *
 * @category models
 */
export interface Draft {
  readonly operator: O.Option<ConditionOperator>
  readonly values: ReadonlyArray<string>
  readonly problem: O.Option<DraftProblem>
}

/**
 * What a popup is opened on: the column, and the chip it edits (its place and its condition) or none for a new one.
 *
 * @category models
 */
export interface FilterPopupInput {
  readonly column: Pick<ResolvedColumn<never>, "property" | "label" | "words" | "filters">
  readonly editing: O.Option<{ readonly index: number; readonly condition: Condition }>
}

/**
 * The draft a popup opens with: the chip's condition when it edits one, else the column's first operator and no value.
 *
 * @category rules
 */
export const draftStart = (input: FilterPopupInput): Draft =>
  O.match(input.editing, {
    onNone: () => ({ operator: A.head(operatorsFor(input.column)), values: [], problem: O.none() }),
    onSome: ({ condition }) => ({
      operator: O.some(condition.operator),
      values: A.map(valuesOf(condition), (value) => `${value}`),
      problem: O.none()
    })
  })

/**
 * Another operator: its values start empty, and the problem goes.
 *
 * @category rules
 */
export const chooseOperator: {
  (operator: ConditionOperator): (draft: Draft) => Draft
  (draft: Draft, operator: ConditionOperator): Draft
} = dual(2, (_draft: Draft, operator: ConditionOperator): Draft => ({
  operator: O.some(operator),
  values: [],
  problem: O.none()
}))

/**
 * A value typed at a place (0 for one value or the start of a range, 1 for its end); the problem goes.
 *
 * @category rules
 */
export const typeValue: {
  (index: number, text: string): (draft: Draft) => Draft
  (draft: Draft, index: number, text: string): Draft
} = dual(3, (draft: Draft, index: number, text: string): Draft => {
  const room = A.makeBy(Math.max(draft.values.length, index + 1), (at) =>
    O.getOrElse(A.get(draft.values, at), () => "")
  )
  return {
    ...draft,
    values: O.getOrElse(A.replace(room, index, text), () => room),
    problem: O.none()
  }
})

/**
 * A value of a list ticked or unticked; the problem goes.
 *
 * @category rules
 */
export const tickValue: {
  (code: string, ticked: boolean): (draft: Draft) => Draft
  (draft: Draft, code: string, ticked: boolean): Draft
} = dual(3, (draft: Draft, code: string, ticked: boolean): Draft => ({
  ...draft,
  values: ticked
    ? A.contains(draft.values, code)
      ? draft.values
      : A.append(draft.values, code)
    : A.filter(draft.values, (value) => value !== code),
  problem: O.none()
}))

/**
 * What Apply found wrong, kept so the popup says it under the field and stays open.
 *
 * @category rules
 */
export const withProblem: {
  (problem: DraftProblem): (draft: Draft) => Draft
  (draft: Draft, problem: DraftProblem): Draft
} = dual(2, (draft: Draft, problem: DraftProblem): Draft => ({ ...draft, problem: O.some(problem) }))
