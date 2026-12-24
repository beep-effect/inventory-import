/**
 * The decision history of a person reviewing an import.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { ActionNotice } from "../../Review/values/ActionNotice.value.ts"
import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import { Flags } from "../../values/Flags.value.ts"
import { Label } from "../../values/Label.value.ts"
import { RowKey } from "../../values/RowKey.id.ts"
import { Step } from "../../values/Step.value.ts"
import { recordedNoticeField } from "./DraftFact.value.ts"

const fields = {
  step: Step.annotateKey({ description: "The step in which the decision was made" }),
  label: Label.annotateKey({ description: "The label recorded with the decision" }),
  notice: recordedNoticeField,
  change: Change.annotateKey({ description: "The change that recorded the decision" }),
  inForce: S.Boolean.annotateKey({ description: "Whether the row or group still holds this decision" }),
  undone: S.Boolean.annotateKey({ description: "Whether the actor took back this decision" }),
  undoneAt: Change.annotateKey({ description: "The change that took it back, for ordering Redo; 0 otherwise" }),
  redo: S.Boolean.annotateKey({ description: "Whether the actor can redo this decision in this review" })
}

/**
 * One decision in a person's review history
 *
 * **Details**
 *
 * A decision on a single row or a group. A group entry identifies the group by its step and change.
 *
 * @see {@link DecisionStep.Encoded} for the input alternatives `Row.Encoded` and `Group.Encoded`
 * @category models
 */
export const DecisionStep = S.TaggedUnion({
  Row: {
    ...fields,
    row: RowKey.annotateKey({ description: "The row the decision reached" }),
    flags: Flags.annotateKey({ description: "The decision recorded on the row, as flags" })
  },
  Group: {
    ...fields,
    group: Change.annotateKey({ description: "The change that recorded the group" })
  }
}).pipe(
  $I.annotate("DecisionStep", { description: "One decision in a person's review history" }),
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)

export type DecisionStep = typeof DecisionStep.Type

export declare namespace DecisionStep {
  /**
   * A step that acts on one row.
   *
   * @category models
   */
  export type Row = Extract<DecisionStep, { readonly _tag: "Row" }>
  /**
   * A step that acts on one row.
   *
   * @category models
   */
  export namespace Row {
    /**
     * The `Row` shape as it is encoded.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "Row"
      readonly step: string
      readonly label: string
      readonly notice?: ActionNotice.Encoded
      readonly change: number
      readonly inForce: boolean
      readonly undone: boolean
      readonly undoneAt: number
      readonly redo: boolean
      readonly row: string
      readonly flags: string
    }
  }
  /**
   * A step that acts on a group of rows.
   *
   * @category models
   */
  export type Group = Extract<DecisionStep, { readonly _tag: "Group" }>
  /**
   * A step that acts on a group of rows.
   *
   * @category models
   */
  export namespace Group {
    /**
     * The `Group` shape as it is encoded.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "Group"
      readonly step: string
      readonly label: string
      readonly notice?: ActionNotice.Encoded
      readonly change: number
      readonly inForce: boolean
      readonly undone: boolean
      readonly undoneAt: number
      readonly redo: boolean
      readonly group: number
    }
  }
  /**
   * The `DecisionStep` shape as it is encoded.
   *
   * @see {@link DecisionStep} for the schema that distinguishes the cases `Row.Encoded` and `Group.Encoded`
   * @category models
   */
  export type Encoded = Row.Encoded | Group.Encoded
}

/**
 * The change that most recently moved the step on either stack.
 *
 * @category getters
 */
export const latestChange = (step: DecisionStep): number => (step.undone ? step.undoneAt : step.change)
