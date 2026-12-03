/**
 * What one event of an item writes where its rows are stored, told by `_tag`. The one thing not to break: each
 * write carries the place of its event, so a write handed twice is written once.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { Fields, Version } from "../ItemText.schema.ts"
import { ItemInstance, organizationOfItem } from "./ItemInstance.value.ts"
import { ItemRow } from "./ItemRow.value.ts"
import { ReplacedCopy } from "./ReplacedCopy.value.ts"
import { WritePlace } from "./WritePlace.value.ts"

/**
 * **Details**
 *
 * What one event of an item writes, told by `_tag`, each with the place of its event:
 *
 * - `Created`: the item's row, as its create wrote it.
 * - `Replaced`: the new record and version on the row, and the copy of what was there (`ItemReplaced`'s `was` and
 *   `wasVersion`).
 * - `Restored`: the record and version put back on the row, and the copy that held them marked `restored`.
 * - `Removed`: the row is deleted.
 *
 * **Gotchas**
 *
 * `place`, `row` and `copy` carry no key annotation: annotating an `S.Opaque` field rebuilds it as its plain struct,
 * and the case would then hold a `WritePlace`, an `ItemRow` or a `ReplacedCopy` only in shape. Each describes itself.
 *
 * @category models
 * @since 0.0.0
 */
export const ItemRowWrite = S.TaggedUnion({
  Created: {
    place: WritePlace,
    row: ItemRow
  },
  Replaced: {
    place: WritePlace,
    fields: Fields.pipe(S.annotateKey({ description: "The record the item holds now, as one text" })),
    version: Version.pipe(S.annotateKey({ description: "The version the replace made" })),
    copy: ReplacedCopy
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
  }
}).pipe($I.annotate("ItemRowWrite", { description: "What one event of an item writes where its rows are stored" }))
/**
 * The decoded value of `ItemRowWrite`. Branch with `ItemRowWrite.match`.
 *
 * @category models
 * @since 0.0.0
 */
export type ItemRowWrite = typeof ItemRowWrite.Type
/**
 * The cases of `ItemRowWrite`, each under its tag, and each one's encoded side.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace ItemRowWrite {
  export type Created = Extract<ItemRowWrite, { readonly _tag: "Created" }>
  export namespace Created {
    export interface Encoded {
      readonly _tag: "Created"
      readonly place: WritePlace.Encoded
      readonly row: ItemRow.Encoded
    }
  }
  export type Replaced = Extract<ItemRowWrite, { readonly _tag: "Replaced" }>
  export namespace Replaced {
    export interface Encoded {
      readonly _tag: "Replaced"
      readonly place: WritePlace.Encoded
      readonly fields: Fields.Encoded
      readonly version: Version.Encoded
      readonly copy: ReplacedCopy.Encoded
    }
  }
  export type Restored = Extract<ItemRowWrite, { readonly _tag: "Restored" }>
  export namespace Restored {
    export interface Encoded {
      readonly _tag: "Restored"
      readonly place: WritePlace.Encoded
      readonly item: ItemInstance.Encoded
      readonly importId: string
      readonly fields: Fields.Encoded
      readonly version: Version.Encoded
    }
  }
  export type Removed = Extract<ItemRowWrite, { readonly _tag: "Removed" }>
  export namespace Removed {
    export interface Encoded {
      readonly _tag: "Removed"
      readonly place: WritePlace.Encoded
      readonly item: ItemInstance.Encoded
    }
  }
  export type Encoded = Created.Encoded | Replaced.Encoded | Restored.Encoded | Removed.Encoded
}

/**
 * The item a write is of.
 *
 * @category behavior
 * @since 0.0.0
 */
export const itemOfWrite = (write: ItemRowWrite): ItemInstance =>
  ItemRowWrite.match(write, {
    Created: (w) => w.row.item,
    Replaced: (w) => w.copy.item,
    Restored: (w) => w.item,
    Removed: (w) => w.item
  })

/**
 * Whether a write is the organization's: its item's instance names it, and a create's row names it too. A store
 * handed one organization's writes makes none that is not.
 *
 * @category behavior
 * @since 0.0.0
 */
export const isOfOrganization: {
  (organizationId: string): (self: ItemRowWrite) => boolean
  (self: ItemRowWrite, organizationId: string): boolean
} = dual(
  2,
  (self: ItemRowWrite, organizationId: string): boolean =>
    organizationOfItem(itemOfWrite(self)) === organizationId &&
    (!ItemRowWrite.guards.Created(self) || self.row.organizationId === organizationId)
)
