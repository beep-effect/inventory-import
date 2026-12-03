/**
 * `ColumnMatch`, as `ReviewRegion.schema.ts` and `internal/schema/vocabulary.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $ReviewId } from "../../internal/identity.ts"
import { ColumnCandidate } from "./ColumnCandidate.value.ts"

const $I = $ReviewId.create("ReviewRegion")

/** The two ways a column of ours stands against the file: found in it, or not. */
export const ColumnMatchState = LiteralKit(["Matched", "Unmatched"]).pipe(
  $I.annoteSchema("ColumnMatchState", { description: "Whether a column of ours was found in the file" })
)

/** The decoded value of `ColumnMatchState`. */
export type ColumnMatchState = typeof ColumnMatchState.Type
/** The encoded value of `ColumnMatchState`, written out. */
export declare namespace ColumnMatchState {
  export type Encoded = "Matched" | "Unmatched"
}

/** Who found a matched column: the heading's name, or a model. */
export const ColumnMatchSource = LiteralKit(["Name", "Model"]).pipe(
  $I.annoteSchema("ColumnMatchSource", { description: "What matched a column: the heading's name, or a model" })
)

/** The decoded value of `ColumnMatchSource`. */
export type ColumnMatchSource = typeof ColumnMatchSource.Type
/** The encoded value of `ColumnMatchSource`, written out. */
export declare namespace ColumnMatchSource {
  export type Encoded = "Name" | "Model"
}

class MatchedColumn extends S.Opaque<MatchedColumn, { readonly brand: unique symbol }>()(
  S.Struct({
    state: S.tag("Matched"),
    source: S.String.pipe(S.annotateKey({ description: "The file column's heading" })),
    by: ColumnMatchSource.pipe(S.annotateKey({ description: "What matched it: the heading's name, or a model" })),
    samples: S.Array(S.String).pipe(S.annotateKey({ description: "A few of that column's values" }))
  }).pipe($I.annoteSchema("MatchedColumn", { description: "The column was found in the file" }))
) {}

class UnmatchedColumn extends S.Opaque<UnmatchedColumn, { readonly brand: unique symbol }>()(
  S.Struct({
    state: S.tag("Unmatched"),
    candidates: S.Array(ColumnCandidate).pipe(
      S.annotateKey({ description: "The file columns the person may pick from" })
    )
  }).pipe($I.annoteSchema("UnmatchedColumn", { description: "No file column was found for it" }))
) {}

/**
 * How a column of ours was found in the file. `Unmatched` blocks the import until the person picks a source. Branch
 * with `ColumnMatch.match`.
 */
export const ColumnMatch = ColumnMatchState.mapMembers(() => Tuple.make(MatchedColumn, UnmatchedColumn)).pipe(
  S.toTaggedUnion("state"),
  $I.annoteSchema("ColumnMatch", { description: "How a column of ours was found in the file" })
)

/** The decoded value of `ColumnMatch`. */
export type ColumnMatch = typeof ColumnMatch.Type
/** Each case of `ColumnMatch`, and `ColumnMatch` as it is encoded. */
export declare namespace ColumnMatch {
  /** The column was found in the file. */
  export type Matched = Extract<ColumnMatch, { readonly state: "Matched" }>
  /** No file column was found for it. */
  export type Unmatched = Extract<ColumnMatch, { readonly state: "Unmatched" }>
  export type Encoded = Matched.Encoded | Unmatched.Encoded
  export namespace Matched {
    export interface Encoded {
      readonly state: "Matched"
      readonly source: string
      readonly by: ColumnMatchSource.Encoded
      readonly samples: ReadonlyArray<string>
    }
  }
  export namespace Unmatched {
    export interface Encoded {
      readonly state: "Unmatched"
      readonly candidates: ReadonlyArray<ColumnCandidate.Encoded>
    }
  }
}
