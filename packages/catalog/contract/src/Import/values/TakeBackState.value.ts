/**
 * Whether an import can be taken back, and what that would do, worked out from what is stored. The one thing not to
 * break: an item someone changed is kept, and named.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ConfirmId } from "../../values/ConfirmId.id.ts"
import { ChangedItem } from "./ChangedItem.value.ts"

/** How many changed items a view lists by name; the rest are counted. */
export const changedItemsShown = 20

/**
 * Whether the import can be taken back, and what that would do, worked out from what is stored. A take-back removes
 * the items of the confirms still in force that nobody has changed since (`removable`) and puts back the stored items
 * they replaced that nobody has changed since (`restorable`); an item someone changed is kept, and named. When every
 * such item has changed, nothing can be taken back, and the screen says so.
 */
export class TakeBackState extends S.Opaque<TakeBackState, { readonly brand: unique symbol }>()(
  S.Struct({
    confirms: S.Array(ConfirmId).annotateKey({
      description: "The confirms still in force: what a take-back of the import would reverse"
    }),
    removable: S.Int.annotateKey({ description: "Items of those confirms still as the import created them" }),
    restorable: S.Int.annotateKey({
      description:
        "Stored items those confirms replaced that are still as the replace left them: a take-back puts back their values from before"
    }),
    changed: S.Array(ChangedItem).annotateKey({
      description: `Items those confirms created or replaced that someone changed since, at most ${changedItemsShown}: a take-back keeps them`
    }),
    changedCount: S.Int.annotateKey({ description: "How many items of those confirms changed since, in all" }),
    kept: S.Array(ChangedItem).annotateKey({
      description: `Items an earlier take-back of this import kept because they had changed, at most ${changedItemsShown}`
    }),
    keptCount: S.Int.annotateKey({ description: "How many items earlier take-backs kept, in all" })
  }).annotate({ identifier: "TakeBackState", description: "What taking the import back would do now" })
) {}
/** `TakeBackState` on the wire. */
export declare namespace TakeBackState {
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
