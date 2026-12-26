/**
 * What a take-back of one import reaches, as the model's rows hold it at one moment: its confirms, the items they
 * created and the stored items they replaced. The one thing not to break: a row carries the version its item is on now,
 * which is what tells an item someone changed from one a take-back can still act on.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ChangedItem } from "@inventory/catalog-contract/Import/values/ChangedItem.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"

import { ItemInstance } from "../../Item/values/ItemInstance.value.ts"
import { ItemRow } from "../../Item/values/ItemRow.value.ts"
import { ReplacedCopy } from "../../Item/values/ReplacedCopy.value.ts"
import { $I } from "../../internal/identity.ts"

/**
 * One confirm of an import, and how far its writes and its take-back have come
 *
 * @see {@link ConfirmStanding.Encoded} for fields such as `id` and `removed`
 * @category models
 */
export class ConfirmStanding extends S.Opaque<ConfirmStanding, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ConfirmId.pipe(S.annotateKey({ description: "The confirm" })),
    created: S.OptionFromNullOr(S.Natural).pipe(
      S.annotateKey({ description: "The items it created; none while they are still being written" })
    ),
    removed: S.OptionFromNullOr(S.Natural).pipe(
      S.annotateKey({ description: "The items its take-back removed; none until that take-back's walk is done" })
    )
  }).pipe(
    $I.annotate("ConfirmStanding", {
      description: "One confirm of an import, and how far its writes and its take-back have come"
    })
  )
) {}
export declare namespace ConfirmStanding {
  /**
   * The `ConfirmStanding` shape as it is encoded.
   *
   * @see {@link ConfirmStanding} for the schema that checks fields such as `id` and `removed`
   * @category models
   */
  export interface Encoded {
    readonly id: ConfirmId.Encoded
    readonly created: number | null
    readonly removed: number | null
  }
}

/** What a reached item says of itself: its name for the list, its instance, its confirm and its version now. */
const reachedFields = {
  ...ChangedItem.fields,
  item: ItemInstance.pipe(S.annotateKey({ description: "The item's instance" })),
  confirm: ItemRow.fields.confirm,
  version: ItemRow.fields.version
}

/**
 * A stored item one of the import's confirms created
 *
 * @see {@link CreatedInReach.Encoded} for fields such as `item` and `version`
 * @category models
 */
export class CreatedInReach extends S.Opaque<CreatedInReach, { readonly brand: unique symbol }>()(
  S.Struct({ ...reachedFields, row: ItemRow.fields.row, part: ItemRow.fields.part }).pipe(
    $I.annotate("CreatedInReach", { description: "A stored item one of the import's confirms created" })
  )
) {}
export declare namespace CreatedInReach {
  /**
   * The `CreatedInReach` shape as it is encoded.
   *
   * @see {@link CreatedInReach} for the schema that checks fields such as `item` and `version`
   * @category models
   */
  export interface Encoded extends ChangedItem.Encoded {
    readonly item: ItemInstance.Encoded
    readonly confirm: string
    readonly version: string
    readonly row: number
    readonly part: number
  }
}

/**
 * A stored item one of the import's confirms replaced and no take-back has put back
 *
 * @see {@link ReplacedInReach.Encoded} for fields such as `item` and `replacedBy`
 * @category models
 */
export class ReplacedInReach extends S.Opaque<ReplacedInReach, { readonly brand: unique symbol }>()(
  S.Struct({
    ...reachedFields,
    was: ReplacedCopy.fields.version,
    replacedBy: ReplacedCopy.fields.replacedBy
  }).pipe(
    $I.annotate("ReplacedInReach", {
      description: "A stored item one of the import's confirms replaced and no take-back has put back"
    })
  )
) {}
export declare namespace ReplacedInReach {
  /**
   * The `ReplacedInReach` shape as it is encoded.
   *
   * @see {@link ReplacedInReach} for the schema that checks fields such as `item` and `replacedBy`
   * @category models
   */
  export interface Encoded extends ChangedItem.Encoded {
    readonly item: ItemInstance.Encoded
    readonly confirm: string
    readonly version: string
    readonly was: string
    readonly replacedBy: string
  }
}

/**
 * What a take-back of one import reaches, read at one moment
 *
 * @see {@link TakeBackReach.Encoded} for the `confirms`, `created` and `replaced` fields
 * @category models
 */
export class TakeBackReach extends S.Opaque<TakeBackReach, { readonly brand: unique symbol }>()(
  S.Struct({
    confirms: S.Array(ConfirmStanding).pipe(
      S.annotateKey({ description: "Every confirm of the import, earliest first, taken back or not" })
    ),
    created: S.Array(CreatedInReach).pipe(
      S.annotateKey({ description: "The items those confirms created that are still stored" })
    ),
    replaced: S.Array(ReplacedInReach).pipe(
      S.annotateKey({
        description:
          "The stored items those confirms replaced that no take-back has put back, one for each replace, in the order the replaces were written"
      })
    )
  }).pipe($I.annotate("TakeBackReach", { description: "What a take-back of one import reaches, read at one moment" }))
) {}
export declare namespace TakeBackReach {
  /**
   * The `TakeBackReach` shape as it is encoded.
   *
   * @see {@link TakeBackReach} for the schema that checks the `confirms`, `created` and `replaced` fields
   * @category models
   */
  export interface Encoded {
    readonly confirms: ReadonlyArray<ConfirmStanding.Encoded>
    readonly created: ReadonlyArray<CreatedInReach.Encoded>
    readonly replaced: ReadonlyArray<ReplacedInReach.Encoded>
  }
}
