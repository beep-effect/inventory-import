/**
 * Rows the person unticked in each fix group, as the saved progress stores them. Its identity is the one it had in
 * `SavedProgress.schema.ts`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { RowKey } from "../../Draft/values/RowKey.value.ts"
import { $I } from "../../internal/identity.ts"

/**
 * Rows the person unticked in each fix group
 *
 * **Details**
 *
 * Rows the person unticked, keyed by the fix group they were unticked in.
 *
 * @category models
 */
export const UntickedRows = S.Record(
  S.String.annotateKey({ description: "The fix group's id" }),
  S.Array(RowKey.annotateKey({ description: "An unticked row's id" })).annotateKey({
    description: "The unticked rows in this fix group"
  })
).pipe($I.annotate("UntickedRows", { description: "Rows the person unticked in each fix group" }))
/** The decoded unticked rows by fix group. */
export type UntickedRows = typeof UntickedRows.Type
export declare namespace UntickedRows {
  /**
   * Unticked rows as they are stored.
   *
   * @category models
   */
  export type Encoded = { readonly [groupId: string]: ReadonlyArray<RowKey.Encoded> }
}
