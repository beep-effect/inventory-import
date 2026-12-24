/**
 * One row's line above the review.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { RowDecision as DecisionValue } from "@inventory/catalog-contract/Import/values/RowDecision.value"

import { $I } from "../../internal/identity.ts"
import { Side } from "./Side.value.ts"

/**
 * The decisions still alive for a row and any comparison with the server
 *
 * **Details**
 *
 * One row's line above the review: the person's decisions of it that are alive, each once, and what the server holds
 * of it when that is none of them and somebody decided it since (`theirs`).
 *
 * @see {@link Line.Encoded} for the `sides` and `theirs` fields
 * @category models
 */
export class Line extends S.Opaque<Line, { readonly brand: unique symbol }>()(
  S.Struct({
    sides: S.Array(Side),
    theirs: DecisionValue.pipe(S.Option, S.Option)
  }).pipe(
    $I.annotate("Line", { description: "The decisions still alive for a row and any comparison with the server" })
  )
) {}
export declare namespace Line {
  /**
   * The encoded form accepted by the `Line` schema, with `sides`, `theirs`.
   *
   * @see {@link Line} for the schema that checks the `sides` and `theirs` fields
   * @category models
   */
  export interface Encoded {
    readonly sides: ReadonlyArray<Side.Encoded>
    readonly theirs: O.Option<O.Option<DecisionValue.Encoded>>
  }
}

/**
 * The lines above the review, by row.
 *
 * @category models
 */
export type Lines = R.ReadonlyRecord<string, Line>
