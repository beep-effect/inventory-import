/**
 * What the item rows in memory hold, as `ItemRowStore.memory.ts` keeps it and hands it to the catalog twin. The one
 * thing not to break: this file reaches values only, because the port between the two twins names this state and the
 * model's proofs read whatever that port reaches.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as S from "effect/Schema"

import { WritePlace } from "@inventory/kernel/EventPlace"
import { ActivityId } from "@inventory/kernel/Ids"
import { ImportLine } from "@inventory/kernel/ImportLine"

import { $I } from "../../internal/identity.ts"
import { ItemInstance } from "./ItemInstance.value.ts"
import { ItemRow } from "./ItemRow.value.ts"
import { ReplacedCopy } from "./ReplacedCopy.value.ts"

/**
 * When a stored item was created and how many changes it has had since
 *
 * **Details**
 *
 * What D1 keeps beside a row in its `createdAt` and `revision` columns: the date the create carries, or else its
 * commit time, and 1 as the create made it, one more for each replace, restore and edit.
 *
 * @see {@link RowStanding.Encoded} for the `createdAt` and `revision` fields
 * @category models
 */
export class RowStanding extends S.Opaque<RowStanding, { readonly brand: unique symbol }>()(
  S.Struct({
    createdAt: S.DateTimeUtc.pipe(
      S.annotateKey({ description: "When the item was created: the date its create carries, or else its commit" })
    ),
    revision: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "1 as the create made it, one more for each replace, restore and edit since" })
    )
  }).pipe(
    $I.annotate("RowStanding", {
      description: "When a stored item was created and how many changes it has had since"
    })
  )
) {}
export declare namespace RowStanding {
  /**
   * The `RowStanding` shape as it is encoded.
   *
   * @see {@link RowStanding} for the schema that checks the `createdAt` and `revision` fields
   * @category models
   */
  export interface Encoded {
    readonly createdAt: DateTime.Utc
    readonly revision: number
  }
}

/**
 * The item projection's in-memory records and write marks.
 *
 * **Details**
 *
 * What the item rows in memory hold: each stored item's row by its instance, when it was created and how many changes
 * it has had (`standing`, by the same instance), every copy a replace put aside in the order they were written, and
 * the edit lines by Activity id and the place of every write already made.
 *
 * @see {@link ItemRowsState.Encoded} for the encoded state
 * @category models
 */
export class ItemRowsState extends S.Opaque<ItemRowsState, { readonly brand: unique symbol }>()(
  S.Struct({
    rows: S.HashMap(ItemInstance, ItemRow).pipe(S.withConstructorDefault(Effect.sync(HashMap.empty))),
    standing: S.HashMap(ItemInstance, RowStanding).pipe(S.withConstructorDefault(Effect.sync(HashMap.empty))),
    copies: S.Array(ReplacedCopy).pipe(S.withConstructorDefault(Effect.sync(A.empty<ReplacedCopy>))),
    editLines: S.HashMap(ActivityId, ImportLine).pipe(S.withConstructorDefault(Effect.sync(HashMap.empty))),
    marks: S.HashSet(WritePlace).pipe(S.withConstructorDefault(Effect.sync(HashSet.empty)))
  }).pipe($I.annotate("ItemRowsState", { description: "The item projection's in-memory records and write marks." }))
) {}
export declare namespace ItemRowsState {
  /**
   * The `ItemRowsState` shape as it is encoded.
   *
   * @see {@link ItemRowsState} for the decoded state
   * @category models
   */
  export interface Encoded {
    readonly rows: HashMap.HashMap<ItemInstance.Encoded, ItemRow.Encoded>
    readonly standing: HashMap.HashMap<ItemInstance.Encoded, RowStanding.Encoded>
    readonly copies: ReadonlyArray<ReplacedCopy.Encoded>
    readonly editLines: HashMap.HashMap<ActivityId.Encoded, ImportLine.Encoded>
    readonly marks: HashSet.HashSet<WritePlace.Encoded>
  }
}
