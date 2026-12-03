/**
 * The decision history of a person reviewing an import.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import { Flags } from "../../values/Flags.value.ts"
import { Label } from "../../values/Label.value.ts"
import { RowKey } from "../../values/RowKey.id.ts"
import { Step } from "../../values/Step.value.ts"

const fields = {
  step: Step.annotateKey({ description: "The step in which the decision was made" }),
  label: Label.annotateKey({ description: "The label recorded with the decision" }),
  change: Change.annotateKey({ description: "The change that recorded the decision" }),
  inForce: S.Boolean.annotateKey({ description: "Whether the row or group still holds this decision" }),
  undone: S.Boolean.annotateKey({ description: "Whether the actor took back this decision" }),
  undoneAt: Change.annotateKey({ description: "The change that took it back, for ordering Redo; 0 otherwise" }),
  redo: S.Boolean.annotateKey({ description: "Whether the actor can redo this decision in this review" })
}

/** A decision on a single row or a group. A group entry identifies the group by its step and change. */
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
}).pipe($I.annotate("DecisionStep", { description: "One decision in a person's review history" }))

/** A decoded entry in a person's history. */
export type DecisionStep = typeof DecisionStep.Type

/** A history entry on the wire. */
export declare namespace DecisionStep {
  export type Row = Extract<DecisionStep, { readonly _tag: "Row" }>
  export namespace Row {
    export type Encoded = {
      readonly _tag: "Row"
      readonly step: string
      readonly label: string
      readonly change: number
      readonly inForce: boolean
      readonly undone: boolean
      readonly undoneAt: number
      readonly redo: boolean
      readonly row: string
      readonly flags: string
    }
  }
  export type Group = Extract<DecisionStep, { readonly _tag: "Group" }>
  export namespace Group {
    export type Encoded = {
      readonly _tag: "Group"
      readonly step: string
      readonly label: string
      readonly change: number
      readonly inForce: boolean
      readonly undone: boolean
      readonly undoneAt: number
      readonly redo: boolean
      readonly group: number
    }
  }
  export type Encoded = Row.Encoded | Group.Encoded
}

/** The change that most recently moved the step on either stack. */
export const latestChange = (step: DecisionStep): number => (step.undone ? step.undoneAt : step.change)
