/**
 * The decision history that DraftRows stores for an import.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { DecisionStep } from "./DecisionStep.value.ts"
import { UndoLevel } from "./UndoLevel.value.ts"

/** One stored decision, its author, and the undo input when it is the row's current decision. */
export class DecisionHistory extends S.Opaque<DecisionHistory, { readonly brand: unique symbol }>()(
  S.Struct({
    by: S.String.annotateKey({ description: "The member who made the decision" }),
    entry: DecisionStep,
    under: S.OptionFromNullOr(UndoLevel).annotateKey({
      description: "The undo input for the current decision on a row"
    })
  }).annotate({ description: "One decision in the stored review history" })
) {}

/** A stored decision on the wire. */
export declare namespace DecisionHistory {
  export interface Encoded {
    readonly by: string
    readonly entry: DecisionStep.Encoded
    readonly under: UndoLevel.Encoded | null
  }
}
