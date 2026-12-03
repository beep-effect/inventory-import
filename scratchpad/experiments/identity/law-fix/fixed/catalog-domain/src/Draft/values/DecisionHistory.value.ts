/**
 * The decision history that DraftRows stores for an import.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { $I } from "../../internal/identity.ts"
import { DecisionStep } from "./DecisionStep.value.ts"
import { UndoLevel } from "./UndoLevel.value.ts"

/** One stored decision, its author, and the undo input when it is the row's current decision. */
export class DecisionHistory extends S.Opaque<DecisionHistory, { readonly brand: unique symbol }>()(
  S.Struct({
    by: S.String.annotateKey({ description: "The member who made the decision" }),
    entry: DecisionStep,
    under: S.NullOr(UndoLevel).pipe(
      S.annotateKey({ description: "The undo input for the current decision on a row" }),
      S.decodeTo(UndoLevel.pipe(S.toType, S.Option), SchemaTransformation.optionFromNullOr())
    )
  }).pipe($I.annotate("DecisionHistory", { description: "One decision in the stored review history" }))
) {}

/** A stored decision on the wire. */
export declare namespace DecisionHistory {
  export interface Encoded {
    readonly by: string
    readonly entry: DecisionStep.Encoded
    readonly under: UndoLevel.Encoded | null
  }
}
