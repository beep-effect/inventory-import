/**
 * Row edits held by the review draft before a save or confirm sends them.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"

import { $I } from "../../internal/identity.ts"

/**
 * Decisions and withdrawals pending in a review draft
 *
 * **Details**
 *
 * The request constructor checks the API's row keys and size limits.
 *
 * @category models
 */
export class DraftDelta extends S.Opaque<DraftDelta, { readonly brand: unique symbol }>()(
  S.Struct({
    set: S.Record(S.String, RowDecision).annotateKey({ description: "Rows with a decision to send" }),
    clear: S.Array(S.String).annotateKey({ description: "Rows whose decision was taken back" })
  }).pipe($I.annotate("DraftDelta", { description: "Decisions and withdrawals pending in a review draft" }))
) {}

export declare namespace DraftDelta {
  /**
   * Rows to save and rows to clear in the encoded draft.
   *
   * @category models
   */
  export interface Encoded {
    readonly set: Readonly<Record<string, RowDecision.Encoded>>
    readonly clear: ReadonlyArray<string>
  }
}
