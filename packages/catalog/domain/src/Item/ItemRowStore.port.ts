/**
 * Where `ItemRows` writes what one item's events say: the item's row, the copy a replace put aside, the record a
 * take-back put back, and the removal. Read as a namespace named `ItemRowStore`. It speaks the model's own words: the
 * record is the item's one text and the version is the id of the change that made it, as the `Item` aggregate holds
 * them. What the stored table makes of either (its columns, today's `revision` number) is the adapter's, at its
 * layer. Each write carries the place of the event it came from, so a write handed twice is written once: on D1 a
 * marker row keyed by that place, every other statement conditional on its absence (decision 18).
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { ImportKey } from "../values/ImportKey.id.ts"
import { ConfirmKey, Fields, OrganizationKey, SourcePart, SourceRow, Version } from "./ItemText.schema.ts"

/**
 * The item a write is of: its instance's id, its organization and its SKU's key with a `/` between (`itemKeyOf`).
 *
 * @category models
 * @since 0.0.0
 */
export const ItemInstance = S.String.check(S.isMinLength(1), S.isMaxLength(129)).annotate({
  description: "An item's instance: its organization's id and its SKU's key, with a `/` between"
})
/**
 * The decoded value of `ItemInstance`.
 *
 * @category models
 * @since 0.0.0
 */
export type ItemInstance = typeof ItemInstance.Type
/**
 * The encoded side of `ItemInstance`: the same text.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace ItemInstance {
  export type Encoded = string
}

/**
 * Where an event is in its item's stream: the stream and the event's number in it. A write is made once for each.
 *
 * @category models
 * @since 0.0.0
 */
export class WritePlace extends S.Opaque<WritePlace, { readonly brand: unique symbol }>()(
  S.Struct({
    stream: S.String.check(S.isMinLength(1)).pipe(S.annotateKey({ description: "The item's stream" })),
    seq: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "The event's number in that stream, from 1" })
    )
  }).annotate({ description: "Where an event is in its item's stream: what makes each write happen once" })
) {}
/**
 * The encoded side of `WritePlace`: the same fields.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace WritePlace {
  export interface Encoded {
    readonly stream: string
    readonly seq: number
  }
}

/**
 * **Details**
 *
 * One stored item as its create wrote it: whose it is, who confirmed it, where in which import's file it came from,
 * its record and its version. A replace and a restore change the record and the version only, so the origin always
 * names the import that created it, which is what tells "created by this import" from "was there".
 *
 * @category models
 * @since 0.0.0
 */
export class ItemRow extends S.Opaque<ItemRow, { readonly brand: unique symbol }>()(
  S.Struct({
    item: ItemInstance.pipe(S.annotateKey({ description: "The item's instance" })),
    organizationId: OrganizationKey.pipe(S.annotateKey({ description: "The organization the item is" })),
    createdBy: S.String.pipe(S.annotateKey({ description: "The member whose confirm created it" })),
    importId: ImportKey.pipe(S.annotateKey({ description: "The import whose confirm created it" })),
    confirm: ConfirmKey.pipe(S.annotateKey({ description: "That confirm, as its sender names it" })),
    row: SourceRow.pipe(S.annotateKey({ description: "The number of the file's row it came from" })),
    part: SourcePart.pipe(S.annotateKey({ description: "Which item of that row it is; 0 when the row holds one" })),
    fields: Fields.pipe(S.annotateKey({ description: "Its whole record, as one text" })),
    version: Version.pipe(S.annotateKey({ description: "The id of the change that made this record" }))
  }).annotate({ description: "One stored item: its origin, its record and its version" })
) {}
/**
 * The encoded side of `ItemRow`: the same fields.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace ItemRow {
  export interface Encoded {
    readonly item: ItemInstance.Encoded
    readonly organizationId: OrganizationKey.Encoded
    readonly createdBy: string
    readonly importId: string
    readonly confirm: ConfirmKey.Encoded
    readonly row: SourceRow.Encoded
    readonly part: SourcePart.Encoded
    readonly fields: Fields.Encoded
    readonly version: Version.Encoded
  }
}

/**
 * **Details**
 *
 * What one replace put aside: the record and the version the item held, which import's confirm replaced it and who
 * confirmed, and the version the replace made. A take-back of that import puts it back while the item is still on
 * that version, and marks the copy `restored`.
 *
 * @category models
 * @since 0.0.0
 */
export class ReplacedCopy extends S.Opaque<ReplacedCopy, { readonly brand: unique symbol }>()(
  S.Struct({
    item: ItemInstance.pipe(S.annotateKey({ description: "The item that was replaced" })),
    importId: ImportKey.pipe(S.annotateKey({ description: "The import whose confirm replaced it" })),
    confirm: ConfirmKey.pipe(S.annotateKey({ description: "That confirm, as its sender names it" })),
    by: S.String.pipe(S.annotateKey({ description: "The member whose confirm replaced it" })),
    fields: Fields.pipe(S.annotateKey({ description: "The record the replace put aside, as one text" })),
    version: Version.pipe(S.annotateKey({ description: "The version of the record the replace put aside" })),
    replacedBy: Version.pipe(S.annotateKey({ description: "The version the replace made" })),
    restored: S.Boolean.pipe(S.annotateKey({ description: "Whether a take-back has put this record back" }))
  }).annotate({ description: "What one replace of an item put aside, kept so a take-back can put it back" })
) {}
/**
 * The encoded side of `ReplacedCopy`: the same fields.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace ReplacedCopy {
  export interface Encoded {
    readonly item: ItemInstance.Encoded
    readonly importId: string
    readonly confirm: ConfirmKey.Encoded
    readonly by: string
    readonly fields: Fields.Encoded
    readonly version: Version.Encoded
    readonly replacedBy: Version.Encoded
    readonly restored: boolean
  }
}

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
}).annotate({ description: "What one event of an item writes where its rows are stored" })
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
 * What `ItemRowStore` does.
 *
 * @category services
 * @since 0.0.0
 */
export interface ItemRowStoreShape {
  /** Writes one item's writes, in order, each at most once by its place. */
  readonly write: (writes: ReadonlyArray<ItemRowWrite>) => Effect.Effect<void>
}

/**
 * Where the rows of items are stored, as `ItemRows` writes them.
 *
 * **Details**
 *
 * `write` is handed one item's writes in the order of its events, and writes them as one batch: on D1 one batch per
 * item, never across items. A write whose place was written before writes nothing, so a batch handed twice, whole or
 * in part, leaves what the first left.
 *
 * **Gotchas**
 *
 * It never fails: a store that cannot write dies, and the host hands the batch again (decision 19).
 *
 * @category services
 * @since 0.0.0
 */
export class ItemRowStore extends Context.Service<ItemRowStore, ItemRowStoreShape>()(
  "@inventory/catalog-domain/Item/ItemRowStore.port/ItemRowStore"
) {}
