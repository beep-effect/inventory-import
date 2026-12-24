/**
 * Records whether a file heading matched a review column and how the match was made.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { ColumnCandidate } from "./ColumnCandidate.value.ts"

/**
 * Whether a column of ours was found in the file
 *
 * **Details**
 *
 * The two ways a column of ours stands against the file: found in it, or not.
 *
 * @see {@link ColumnMatchState.Encoded} for the input alternatives `"Matched"` and `"Unmatched"`
 * @category models
 */
export const ColumnMatchState = LiteralKit(["Matched", "Unmatched"]).pipe(
  $I.annotate("ColumnMatchState", { description: "Whether a column of ours was found in the file" })
)

export type ColumnMatchState = typeof ColumnMatchState.Type
export declare namespace ColumnMatchState {
  /**
   * The encoded value of `ColumnMatchState`, written out.
   *
   * @see {@link ColumnMatchState} for the schema that distinguishes the cases `"Matched"` and `"Unmatched"`
   * @category models
   */
  export type Encoded = "Matched" | "Unmatched"
}

/**
 * What matched a column: the heading's name, or a model
 *
 * **Details**
 *
 * Who found a matched column: the heading's name, or a model.
 *
 * @see {@link ColumnMatchSource.Encoded} for the input alternatives `"Name"` and `"Model"`
 * @category models
 */
export const ColumnMatchSource = LiteralKit(["Name", "Model"]).pipe(
  $I.annotate("ColumnMatchSource", { description: "What matched a column: the heading's name, or a model" })
)

export type ColumnMatchSource = typeof ColumnMatchSource.Type
export declare namespace ColumnMatchSource {
  /**
   * The encoded value of `ColumnMatchSource`, written out.
   *
   * @see {@link ColumnMatchSource} for the schema that distinguishes the cases `"Name"` and `"Model"`
   * @category models
   */
  export type Encoded = "Name" | "Model"
}

class MatchedColumn extends S.Opaque<MatchedColumn, { readonly brand: unique symbol }>()(
  S.Struct({
    state: S.tag("Matched"),
    source: S.String.pipe(S.annotateKey({ description: "The file column's heading" })),
    by: ColumnMatchSource.pipe(S.annotateKey({ description: "What matched it: the heading's name, or a model" })),
    samples: S.Array(S.String).pipe(S.annotateKey({ description: "A few of that column's values" }))
  }).pipe($I.annotate("MatchedColumn", { description: "The column was found in the file" }))
) {}

class UnmatchedColumn extends S.Opaque<UnmatchedColumn, { readonly brand: unique symbol }>()(
  S.Struct({
    state: S.tag("Unmatched"),
    candidates: S.Array(ColumnCandidate).pipe(
      S.annotateKey({ description: "The file columns the person may pick from" })
    )
  }).pipe($I.annotate("UnmatchedColumn", { description: "No file column was found for it" }))
) {}

/**
 * How a column of ours was found in the file
 *
 * **Details**
 *
 * How a column of ours was found in the file. `Unmatched` blocks the import until the person picks a source. Branch
 * with `ColumnMatch.match`.
 *
 * @see {@link ColumnMatch.Encoded} for the input alternatives `Matched.Encoded` and `Unmatched.Encoded`
 * @category models
 */
export const ColumnMatch = ColumnMatchState.mapMembers(() => Tuple.make(MatchedColumn, UnmatchedColumn)).pipe(
  S.toTaggedUnion("state"),
  $I.annotate("ColumnMatch", { description: "How a column of ours was found in the file" })
)

export type ColumnMatch = typeof ColumnMatch.Type
export declare namespace ColumnMatch {
  /**
   * The column was found in the file.
   *
   * @category models
   */
  export type Matched = Extract<ColumnMatch, { readonly state: "Matched" }>
  /**
   * No file column was found for it.
   *
   * @category models
   */
  export type Unmatched = Extract<ColumnMatch, { readonly state: "Unmatched" }>
  /**
   * The encoded form accepted by the `ColumnMatch` schema.
   *
   * @see {@link ColumnMatch} for the schema that distinguishes the cases `Matched.Encoded` and `Unmatched.Encoded`
   * @category models
   */
  export type Encoded = Matched.Encoded | Unmatched.Encoded
  /**
   * The serialized Matched case of ColumnMatch, available as `Encoded`.
   *
   * @category models
   */
  export namespace Matched {
    /**
     * The `Matched` case of `ColumnMatch` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly state: "Matched"
      readonly source: string
      readonly by: ColumnMatchSource.Encoded
      readonly samples: ReadonlyArray<string>
    }
  }
  /**
   * The serialized Unmatched case of ColumnMatch, available as `Encoded`.
   *
   * @category models
   */
  export namespace Unmatched {
    /**
     * The `Unmatched` case of `ColumnMatch` in its serialized form, with `state`, `candidates`.
     *
     * @category models
     */
    export interface Encoded {
      readonly state: "Unmatched"
      readonly candidates: ReadonlyArray<ColumnCandidate.Encoded>
    }
  }
}
