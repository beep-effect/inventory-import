/**
 * One decision of a row, or none, as this browser keeps it.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { RowDecision, RowDecisionFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"

import { $I } from "../../internal/identity.ts"

const persisted = RowDecisionFlags.fields
class BrowserFlags extends S.Opaque<BrowserFlags, { readonly brand: unique symbol }>()(
  S.Struct({
    out: persisted.out.pipe(S.toEncoded, S.optionalKey),
    kept: persisted.kept.pipe(S.toEncoded, S.optionalKey),
    accepted: persisted.accepted.pipe(S.toEncoded, S.optionalKey),
    reverted: persisted.reverted.pipe(S.toEncoded, S.optionalKey),
    edits: persisted.edits.pipe(S.toEncoded, S.optionalKey),
    // literal-case: read stored flags left by the earlier browser vocabulary
    stored: S.optionalKey(S.Literals(["Keep", "Replace", "keep", "replace"]))
  }).pipe(
    $I.annotate("BrowserFlags", { description: "Decision flags as the current browser or an older page stored them" })
  )
) {}
const storedChoices = { Keep: "Keep", Replace: "Replace", keep: "Keep", replace: "Replace" } as const

/**
 * The decision saved for one row, including older browser flags, or no decision
 *
 * **Details**
 *
 * The browser writes the current vocabulary.
 *
 * @see {@link StoredDecision.Encoded} for input fields such as `out` and `kept`
 * @category models
 */
export const StoredDecision = BrowserFlags.pipe(
  S.decodeTo(
    RowDecision,
    SchemaTransformation.transform({
      decode: ({ stored, ...rest }): RowDecision.Encoded => ({
        ...rest,
        ...O.match(O.fromUndefinedOr(stored), {
          onNone: () => ({}),
          onSome: (word) => ({ stored: storedChoices[word] })
        })
      }),
      encode: (flags: RowDecision.Encoded) => BrowserFlags.make(flags)
    })
  ),
  S.OptionFromNullOr,
  $I.annotate("StoredDecision", {
    description: "The decision saved for one row, including older browser flags, or no decision"
  })
)
export type StoredDecision = typeof StoredDecision.Type
export declare namespace StoredDecision {
  /**
   * The encoded form accepted by the `StoredDecision` schema.
   *
   * @see {@link StoredDecision} for the schema that checks input fields such as `out` and `kept`
   * @category models
   */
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
