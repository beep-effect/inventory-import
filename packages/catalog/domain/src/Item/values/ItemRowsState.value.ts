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
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { WritePlace } from "@inventory/kernel/EventPlace"
import { ActivityId } from "@inventory/kernel/Ids"
import { ImportLine } from "@inventory/kernel/ImportLine"

import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { Version } from "../ItemText.schema.ts"
import { ItemInstance } from "./ItemInstance.value.ts"
import { ItemRow } from "./ItemRow.value.ts"
import { ReplacedCopy } from "./ReplacedCopy.value.ts"

/**
 * Who changed a stored item last, and when
 *
 * **Details**
 *
 * What D1 keeps beside a row in its `changedById` and `changedAt` columns. The twin holds no members, so it keeps no
 * name.
 *
 * @see {@link RowChange.Encoded} for the `by` and `at` fields
 * @category models
 */
export class RowChange extends S.Opaque<RowChange, { readonly brand: unique symbol }>()(
  S.Struct({
    by: S.String.pipe(S.annotateKey({ description: "The member whose replace or edit it was" })),
    at: S.DateTimeUtc.pipe(S.annotateKey({ description: "When that replace or edit was committed" }))
  }).pipe($I.annotate("RowChange", { description: "Who changed a stored item last, and when" }))
) {}
export declare namespace RowChange {
  /**
   * The `RowChange` shape as it is encoded.
   *
   * @see {@link RowChange} for the schema that checks the `by` and `at` fields
   * @category models
   */
  export interface Encoded {
    readonly by: string
    readonly at: DateTime.Utc
  }
}

/**
 * The replace a kept copy belongs to: the item, the import that replaced it and the version the replace made
 *
 * @see {@link ReplaceKey.Encoded} for the `item`, `importId` and `version` fields
 * @category models
 */
export class ReplaceKey extends S.Opaque<ReplaceKey, { readonly brand: unique symbol }>()(
  S.Struct({
    item: ItemInstance.pipe(S.annotateKey({ description: "The item replaced" })),
    importId: ImportKey.pipe(S.annotateKey({ description: "The import that replaced it" })),
    version: Version.pipe(S.annotateKey({ description: "The version the replace made" }))
  }).pipe(
    $I.annotate("ReplaceKey", {
      description:
        "The replace a kept copy belongs to: the item, the import that replaced it and the version the replace made"
    })
  )
) {}
export declare namespace ReplaceKey {
  /**
   * The `ReplaceKey` shape as it is encoded.
   *
   * @see {@link ReplaceKey} for the schema that checks the `item`, `importId` and `version` fields
   * @category models
   */
  export interface Encoded {
    readonly item: ItemInstance.Encoded
    readonly importId: ImportKey.Encoded
    readonly version: Version.Encoded
  }
}

/**
 * When a stored item was created, how many changes it has had since and whose the last one is
 *
 * **Details**
 *
 * What D1 keeps beside a row in its `createdAt`, `revision` and `changed` columns: the date the create carries, or
 * else its commit time; 1 as the create made it, one more for each replace, restore and edit; and the last replace or
 * edit, which a restore sets back to the one before the replace it undid.
 *
 * @see {@link RowStanding.Encoded} for fields such as `createdAt` and `revision`
 * @category models
 */
export class RowStanding extends S.Opaque<RowStanding, { readonly brand: unique symbol }>()(
  S.Struct({
    createdAt: S.DateTimeUtc.pipe(
      S.annotateKey({ description: "When the item was created: the date its create carries, or else its commit" })
    ),
    revision: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "1 as the create made it, one more for each replace, restore and edit since" })
    ),
    changed: S.Option(RowChange).pipe(
      S.annotateKey({ description: "The last replace or edit; none while the item is as its create made it" }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("RowStanding", {
      description: "When a stored item was created, how many changes it has had since and whose the last one is"
    })
  )
) {}
export declare namespace RowStanding {
  /**
   * The `RowStanding` shape as it is encoded.
   *
   * @see {@link RowStanding} for the schema that checks fields such as `createdAt` and `revision`
   * @category models
   */
  export interface Encoded {
    readonly createdAt: DateTime.Utc
    readonly revision: number
    readonly changed: O.Option<RowChange.Encoded>
  }
}

/**
 * The item projection's in-memory records and write marks.
 *
 * **Details**
 *
 * What the item rows in memory hold: each stored item's row by its instance, when it was created and how many changes
 * it has had (`standing`, by the same instance), every copy a replace put aside in the order they were written, the
 * change each replace found on its item (`before`, none kept where the item was as created), and the edit lines by
 * Activity id and the place of every write already made.
 *
 * @see {@link ItemRowsState.Encoded} for the encoded state
 * @category models
 */
export class ItemRowsState extends S.Opaque<ItemRowsState, { readonly brand: unique symbol }>()(
  S.Struct({
    rows: S.HashMap(ItemInstance, ItemRow).pipe(S.withConstructorDefault(Effect.sync(HashMap.empty))),
    standing: S.HashMap(ItemInstance, RowStanding).pipe(S.withConstructorDefault(Effect.sync(HashMap.empty))),
    copies: S.Array(ReplacedCopy).pipe(S.withConstructorDefault(Effect.sync(A.empty<ReplacedCopy>))),
    before: S.HashMap(ReplaceKey, RowChange).pipe(S.withConstructorDefault(Effect.sync(HashMap.empty))),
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
    readonly before: HashMap.HashMap<ReplaceKey.Encoded, RowChange.Encoded>
    readonly editLines: HashMap.HashMap<ActivityId.Encoded, ImportLine.Encoded>
    readonly marks: HashSet.HashSet<WritePlace.Encoded>
  }
}
