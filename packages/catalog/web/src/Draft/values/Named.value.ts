/**
 * Decisions of the person's to be named, row by row.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { RowDecision as DecisionValue } from "@inventory/catalog-contract/Import/values/RowDecision.value"

import { $I } from "../../internal/identity.ts"

/**
 * The person's decisions to name, with other sides and the decisions held by the import
 *
 * **Details**
 *
 * Decisions of the person's to be named, row by row: one of each row, beside it whatever else of the same row was alive
 * (a closed tab's beside this tab's), each once; and, for a row decided since, what the import holds of it.
 *
 * @see {@link Named.Encoded} for fields such as `rows` and `beside`
 * @category models
 */
export class Named extends S.Opaque<Named, { readonly brand: unique symbol }>()(
  S.Struct({
    rows: S.Record(S.String, DecisionValue.pipe(S.Option)).annotateKey({
      description: "The person's decision of every named row"
    }),
    beside: S.Record(S.String, DecisionValue.pipe(S.Option, S.Array)).pipe(
      S.annotateKey({ description: "Other decisions of the same rows; none before other sides were kept" }),
      S.withConstructorDefault(Effect.succeed(R.empty()))
    ),
    theirs: S.Record(S.String, DecisionValue.pipe(S.Option)).pipe(
      S.annotateKey({ description: "Decisions held by the import; none before that comparison was kept" }),
      S.withConstructorDefault(Effect.succeed(R.empty()))
    )
  }).pipe(
    $I.annotate("Named", {
      description: "The person's decisions to name, with other sides and the decisions held by the import"
    })
  )
) {}
export declare namespace Named {
  /**
   * The encoded form accepted by the `Named` schema, with `rows`, `beside`, `theirs`.
   *
   * @see {@link Named} for the schema that checks fields such as `rows` and `beside`
   * @category models
   */
  export interface Encoded {
    readonly rows: R.ReadonlyRecord<string, O.Option<DecisionValue.Encoded>>
    readonly beside: R.ReadonlyRecord<string, ReadonlyArray<O.Option<DecisionValue.Encoded>>>
    readonly theirs: R.ReadonlyRecord<string, O.Option<DecisionValue.Encoded>>
  }
}
