/**
 * Whether an import can be taken back, and what that would do, worked out from what is stored. The one thing not to
 * break: an item someone changed is kept, and named.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { ConfirmId } from "../../values/ConfirmId.id.ts"
import { ChangedItem } from "./ChangedItem.value.ts"

/**
 * How many changed items a view lists by name; the rest are counted.
 *
 * @category constants
 */
export const changedItemsShown = 20

/**
 * Checks that each list fits within its reported total. The store returns at most the first `changedItemsShown`
 * items and the Result screen uses the total to decide whether to show the list.
 *
 * **Details**
 *
 * decision: 2026-12-01-import-counts-are-natural-numbers-that-add-up
 *
 * @category predicates
 */
export const listsWithinTheirTotals = S.makeFilter(
  (state: {
    readonly changed: ReadonlyArray<unknown>
    readonly changedCount: number
    readonly kept: ReadonlyArray<unknown>
    readonly keptCount: number
  }) => A.length(state.changed) <= state.changedCount && A.length(state.kept) <= state.keptCount,
  {
    title: "Lists within their totals",
    description: "The changed and kept items named are no more than their counts.",
    expected: "no more changed items named than changedCount, and no more kept items than keptCount"
  }
)

/**
 * What taking the import back would do now
 *
 * **Details**
 *
 * Whether the import can be taken back, and what that would do, worked out from what is stored. A take-back removes
 * the items of the confirms still in force that nobody has changed since (`removable`) and puts back the stored items
 * they replaced that nobody has changed since (`restorable`); an item someone changed is kept, and named. When every
 * such item has changed, nothing can be taken back, and the screen says so.
 *
 * @see {@link TakeBackState.Encoded} for fields such as `confirms` and `removable`
 * @category models
 */
export class TakeBackState extends S.Opaque<TakeBackState, { readonly brand: unique symbol }>()(
  S.Struct({
    confirms: S.Array(ConfirmId).annotateKey({
      description: "The confirms still in force: what a take-back of the import would reverse"
    }),
    removable: S.Natural.annotateKey({ description: "Items of those confirms still as the import created them" }),
    restorable: S.Natural.annotateKey({
      description:
        "Stored items those confirms replaced that are still as the replace left them: a take-back puts back their values from before"
    }),
    changed: S.Array(ChangedItem)
      .check(S.isMaxLength(changedItemsShown))
      .annotateKey({
        description: `Items those confirms created or replaced that someone changed since, at most ${changedItemsShown}: a take-back keeps them`
      }),
    changedCount: S.Natural.annotateKey({ description: "How many items of those confirms changed since, in all" }),
    kept: S.Array(ChangedItem)
      .check(S.isMaxLength(changedItemsShown))
      .annotateKey({
        description: `Items an earlier take-back of this import kept because they had changed, at most ${changedItemsShown}`
      }),
    keptCount: S.Natural.annotateKey({ description: "How many items earlier take-backs kept, in all" })
  })
    .check(listsWithinTheirTotals)
    .pipe($I.annotate("TakeBackState", { description: "What taking the import back would do now" }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
}
export declare namespace TakeBackState {
  /**
   * `TakeBackState` on the wire.
   *
   * @see {@link TakeBackState} for the schema that checks fields such as `confirms` and `removable`
   * @category models
   */
  export interface Encoded {
    readonly confirms: ReadonlyArray<string>
    readonly removable: number
    readonly restorable: number
    readonly changed: ReadonlyArray<ChangedItem.Encoded>
    readonly changedCount: number
    readonly kept: ReadonlyArray<ChangedItem.Encoded>
    readonly keptCount: number
  }
}
