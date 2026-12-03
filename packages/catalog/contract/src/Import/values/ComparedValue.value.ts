/**
 * One side of a stored-item comparison, before its field's value is written for the reader.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Count } from "../../Item/values/Count.value.ts"
import { UnitCost } from "../../Item/values/UnitCost.value.ts"

/** One value a review compares between the stored item and the file. */
export const ComparedValue = S.TaggedUnion({
  Empty: {},
  Yes: {},
  No: {},
  Text: { text: S.String },
  Quantity: { count: Count, unit: S.String },
  Dollars: { amount: UnitCost }
}).annotate({
  identifier: "ComparedValue",
  description: "One value a review compares between the stored item and the file"
})
export type ComparedValue = typeof ComparedValue.Type
export declare namespace ComparedValue {
  export type Encoded =
    | { readonly _tag: "Empty" }
    | { readonly _tag: "Yes" }
    | { readonly _tag: "No" }
    | { readonly _tag: "Text"; readonly text: string }
    | { readonly _tag: "Quantity"; readonly count: Count.Encoded; readonly unit: string }
    | { readonly _tag: "Dollars"; readonly amount: UnitCost.Encoded }
}
