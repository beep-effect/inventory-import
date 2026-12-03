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
  out: persisted.out.pipe(S.toEncoded, S.optionalKey),
  kept: persisted.kept.pipe(S.toEncoded, S.optionalKey),
  accepted: persisted.accepted.pipe(S.toEncoded, S.optionalKey),
  reverted: persisted.reverted.pipe(S.toEncoded, S.optionalKey),
  edits: persisted.edits.pipe(S.toEncoded, S.optionalKey),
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
  export type Encoded = {
    readonly out?: boolean
    readonly kept?: boolean
    readonly accepted?: ReadonlyArray<string>
    readonly reverted?: ReadonlyArray<string>
    readonly edits?: { readonly [field: string]: string }
    // literal-case: read stored flags left by the earlier browser vocabulary
    readonly stored?: "Keep" | "Replace" | "keep" | "replace"
  } | null
}
