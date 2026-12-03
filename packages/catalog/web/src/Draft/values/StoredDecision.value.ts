/**
 * One decision of a row, or none, as this browser keeps it.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { RowDecision, RowDecisionFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"

const persisted = RowDecisionFlags.fields
const browserFlags = S.Struct({
  out: S.optionalKey(S.toEncoded(persisted.out)),
  kept: S.optionalKey(S.toEncoded(persisted.kept)),
  accepted: S.optionalKey(S.toEncoded(persisted.accepted)),
  reverted: S.optionalKey(S.toEncoded(persisted.reverted)),
  edits: S.optionalKey(S.toEncoded(persisted.edits)),
  // literal-case: read stored flags left by the earlier browser vocabulary
  stored: S.optionalKey(S.Literals(["Keep", "Replace", "keep", "replace"]))
})
const storedChoices = { Keep: "Keep", Replace: "Replace", keep: "Keep", replace: "Replace" } as const

/** A browser's kept decision, including the flags left by an older tab. It writes the current vocabulary. */
export const StoredDecision = browserFlags.pipe(
  S.decodeTo(
    RowDecision,
    SchemaTransformation.transform({
      decode: ({ stored, ...rest }) => ({
        ...rest,
        ...O.match(O.fromUndefinedOr(stored), {
          onNone: () => ({}),
          onSome: (word) => ({ stored: storedChoices[word] })
        })
      }),
      encode: identity
    })
  ),
  S.OptionFromNullOr
)
/** The decoded value of `StoredDecision`. */
export type StoredDecision = typeof StoredDecision.Type
export declare namespace StoredDecision {
  export type Encoded =
    | (Omit<RowDecision.Encoded, "stored"> & {
        // literal-case: read stored flags left by the earlier browser vocabulary
        readonly stored?: "Keep" | "Replace" | "keep" | "replace"
      })
    | null
}
