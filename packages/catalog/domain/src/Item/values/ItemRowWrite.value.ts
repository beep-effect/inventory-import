/**
 * What one event of an item writes where its rows are stored, told by `_tag`. The one thing not to break: each
 * write carries the place of its event, so a write handed twice is written once.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { WritePlace } from "@inventory/kernel/EventPlace"

import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { Aisle, Fields, Version } from "../ItemText.schema.ts"
import { EditAudit } from "./EditAudit.value.ts"
import { ItemInstance, organizationOfItem } from "./ItemInstance.value.ts"
import { ItemRow } from "./ItemRow.value.ts"
import { ReplacedCopy } from "./ReplacedCopy.value.ts"

/**
 * What one event of an item writes where its rows are stored
 *
 * **Details**
 *
 * What one event of an item writes, told by `_tag`, each with the place of its event:
 *
 * - `Created`: the item's row, as its create wrote it, and when the item was created: the date its create
 *   carries, or else its commit.
 * - `Replaced`: the new record and version on the row, the copy of what was there (`ItemReplaced`'s `was` and
 *   `wasVersion`) and the commit time. The member who made the change is the copy's `by`.
 * - `Restored`: the record and version put back on the row, and the copy that held them marked `restored`. It names
 *   no member and no time: the store puts back the ones it kept beside that copy.
 * - `Removed`: the row is deleted.
 * - `Edited`: the record, the aisle label and the version a person's edit made, who edited it, the commit time
 *   and any attribution for the projection to write to Activity.
 *
 * **Gotchas**
 *
 * `place`, `row` and `copy` carry no key annotation: annotating an `S.Opaque` field rebuilds it as its plain struct,
 * and the case would then hold a `WritePlace`, an `ItemRow` or a `ReplacedCopy` only in shape. Each describes itself.
 *
 * @see {@link ItemRowWrite.Encoded} for the encoded writes
 * @category models
 */
export const ItemRowWrite = S.TaggedUnion({
  Created: {
    place: WritePlace,
    row: ItemRow,
    at: S.DateTimeUtc.pipe(
      S.annotateKey({ description: "When the item was created: the date its create carries, or else its commit" })
    )
  },
  Replaced: {
    place: WritePlace,
    fields: Fields.pipe(S.annotateKey({ description: "The record the item holds now, as one text" })),
    version: Version.pipe(S.annotateKey({ description: "The version the replace made" })),
    copy: ReplacedCopy,
    at: S.DateTimeUtc.pipe(S.annotateKey({ description: "When the replace was committed" }))
  },
  Restored: {
    place: WritePlace,
    item: ItemInstance.pipe(S.annotateKey({ description: "The item put back" })),
    importId: ImportKey.pipe(S.annotateKey({ description: "The import whose replace was taken back" })),
    fields: Fields.pipe(S.annotateKey({ description: "The record put back, as one text" })),
    version: Version.pipe(S.annotateKey({ description: "The version put back: the one the replace found" }))
  },
  Removed: {
    place: WritePlace,
    item: ItemInstance.pipe(S.annotateKey({ description: "The item removed" }))
  },
  Edited: {
    place: WritePlace,
    item: ItemInstance.pipe(S.annotateKey({ description: "The item edited" })),
    fields: Fields.pipe(S.annotateKey({ description: "The record the item holds now, as one text" })),
    aisle: Aisle.pipe(S.annotateKey({ description: "Where on the floor it is kept now; empty for nowhere said" })),
    version: Version.pipe(S.annotateKey({ description: "The version the edit made" })),
    by: S.String.pipe(S.annotateKey({ description: "The member who made the edit" })),
    at: S.DateTimeUtc.pipe(S.annotateKey({ description: "When the edit was committed" })),
    audit: S.Option(EditAudit).pipe(S.annotateKey({ description: "The attribution for a projection-owned line" }))
  }
}).pipe(
  $I.annotate("ItemRowWrite", { description: "What one event of an item writes where its rows are stored" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type ItemRowWrite = typeof ItemRowWrite.Type
export declare namespace ItemRowWrite {
  /**
   * The stored row written for a newly created item.
   *
   * @category models
   */
  export type Created = Extract<ItemRowWrite, { readonly _tag: "Created" }>
  /**
   * The stored row written for a newly created item.
   *
   * @category models
   */
  export namespace Created {
    /**
     * The `Created` shape as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Created"
      readonly place: WritePlace.Encoded
      readonly row: ItemRow.Encoded
      readonly at: DateTime.Utc
    }
  }
  /**
   * The row and prior copy written for a replacement.
   *
   * @category models
   */
  export type Replaced = Extract<ItemRowWrite, { readonly _tag: "Replaced" }>
  /**
   * The row and prior copy written for a replacement.
   *
   * @category models
   */
  export namespace Replaced {
    /**
     * The `Replaced` shape as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Replaced"
      readonly place: WritePlace.Encoded
      readonly fields: Fields.Encoded
      readonly version: Version.Encoded
      readonly copy: ReplacedCopy.Encoded
      readonly at: DateTime.Utc
    }
  }
  /**
   * The stored row put back by a take-back.
   *
   * @category models
   */
  export type Restored = Extract<ItemRowWrite, { readonly _tag: "Restored" }>
  /**
   * The stored row put back by a take-back.
   *
   * @category models
   */
  export namespace Restored {
    /**
     * The `Restored` shape as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Restored"
      readonly place: WritePlace.Encoded
      readonly item: ItemInstance.Encoded
      readonly importId: string
      readonly fields: Fields.Encoded
      readonly version: Version.Encoded
    }
  }
  /**
   * The stored row removed by a take-back.
   *
   * @category models
   */
  export type Removed = Extract<ItemRowWrite, { readonly _tag: "Removed" }>
  /**
   * The stored row removed by a take-back.
   *
   * @category models
   */
  export namespace Removed {
    /**
     * The `Removed` shape as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Removed"
      readonly place: WritePlace.Encoded
      readonly item: ItemInstance.Encoded
    }
  }
  /**
   * The stored row changed by a person's edit.
   *
   * @category models
   */
  export type Edited = Extract<ItemRowWrite, { readonly _tag: "Edited" }>
  /**
   * The stored row changed by a person's edit.
   *
   * @category models
   */
  export namespace Edited {
    /**
     * The `Edited` shape as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Edited"
      readonly place: WritePlace.Encoded
      readonly item: ItemInstance.Encoded
      readonly fields: Fields.Encoded
      readonly aisle: Aisle.Encoded
      readonly version: Version.Encoded
      readonly by: string
      readonly at: DateTime.Utc
      readonly audit: O.Option<EditAudit.Encoded>
    }
  }
  /**
   * The `ItemRowWrite` shape as it is encoded.
   *
   * @see {@link ItemRowWrite} for the decoded writes
   * @category models
   */
  export type Encoded = Created.Encoded | Replaced.Encoded | Restored.Encoded | Removed.Encoded | Edited.Encoded
}

/**
 * The item a write is of.
 *
 * @category getters
 */
export const itemOfWrite = (write: ItemRowWrite): ItemInstance =>
  ItemRowWrite.match(write, {
    Created: (w) => w.row.item,
    Replaced: (w) => w.copy.item,
    Restored: (w) => w.item,
    Removed: (w) => w.item,
    Edited: (w) => w.item
  })

/**
 * Whether a write is the organization's: its item's instance names it, and a create's row names it too. A store
 * handed one organization's writes makes none that is not.
 *
 * @category predicates
 */
export const isOfOrganization: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Recognize which organization can write the row)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
   * import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
   * import { WritePlace } from "@inventory/kernel/EventPlace"
   * import { isOfOrganization } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
   *
   * const item = "org-1/BOLT"
   * const write = ItemRowWrite.cases.Created.make({
   *   place: WritePlace.make({ stream: `Item/${item}`, seq: 1 }),
   *   row: ItemRow.make({
   *     item, organizationId: "org-1", createdBy: "ana", importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
   *     confirm: "plan-1", row: 2, part: 0, fields: '{"sku":"BOLT"}', version: "v1"
   *   }),
   *   at: DateTime.makeUnsafe(0)
   * })
   * const after = isOfOrganization("org-2")(write)
   *
   * after // => false
   * ```
   */
  (organizationId: string): (self: ItemRowWrite) => boolean
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Recognize which organization can write the row)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
   * import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
   * import { WritePlace } from "@inventory/kernel/EventPlace"
   * import { isOfOrganization } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
   *
   * const item = "org-1/BOLT"
   * const write = ItemRowWrite.cases.Created.make({
   *   place: WritePlace.make({ stream: `Item/${item}`, seq: 1 }),
   *   row: ItemRow.make({
   *     item, organizationId: "org-1", createdBy: "ana", importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
   *     confirm: "plan-1", row: 2, part: 0, fields: '{"sku":"BOLT"}', version: "v1"
   *   }),
   *   at: DateTime.makeUnsafe(0)
   * })
   * const after = isOfOrganization(write, "org-2")
   *
   * after // => false
   * ```
   */
  (self: ItemRowWrite, organizationId: string): boolean
} = dual(
  2,
  (self: ItemRowWrite, organizationId: string): boolean =>
    organizationOfItem(itemOfWrite(self)) === organizationId &&
    (!ItemRowWrite.guards.Created(self) || self.row.organizationId === organizationId)
)
