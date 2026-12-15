/**
 * What one item of one organization holds. Read as a namespace named `ItemState`: `ItemState.State`,
 * `ItemState.Stored`, `ItemState.guards.Stored`. The record is one text and the version is the id of the change that
 * made it; the aisle label, which only an edit writes, is beside the record. The item keeps no history: what a
 * replace put over is carried by the event of the replace, and brought back by a restore.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import { Aisle, Fields, Version } from "./ItemText.schema.ts"

/**
 * An item no import created yet
 *
 * @category models
 */
export class Absent extends S.Opaque<Absent, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.tag("Absent") }).pipe($I.annotate("Absent", { description: "An item no import created yet" }))
) {}
export declare namespace Absent {
  /**
   * The `Absent` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly status: "Absent"
  }
}

/**
 * A stored item: its record and the version that made it
 *
 * **Details**
 *
 * `createdBy` is a member's id, never a name: the record is kept for ever. `aisle` is beside the record, not in it:
 * only an edit writes it, so a replace and a restore leave it as it is.
 *
 * @category models
 */
export class Stored extends S.Opaque<Stored, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Stored"),
    organizationId: S.String.pipe(S.annotateKey({ description: "The organization the item is" })),
    createdBy: S.String.pipe(S.annotateKey({ description: "The member whose confirm created it" })),
    fields: Fields.pipe(S.annotateKey({ description: "Its whole record, as one text" })),
    version: Version.pipe(S.annotateKey({ description: "The id of the change that made this record" })),
    // An optional key on the wire (decision 35), read as empty on an item stored before an edit could give one.
    aisle: Aisle.pipe(
      S.annotateKey({ description: "Where on the floor it is kept, as an edit gave it; empty when none did" }),
      S.withConstructorDefault(Effect.succeed("")),
      S.withDecodingDefaultTypeKey(Effect.succeed(""))
    )
  }).pipe($I.annotate("Stored", { description: "A stored item: its record and the version that made it" }))
) {}
export declare namespace Stored {
  /**
   * The `Stored` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly status: "Stored"
    readonly organizationId: string
    readonly createdBy: string
    readonly fields: Fields.Encoded
    readonly version: Version.Encoded
    readonly aisle?: Aisle.Encoded
  }
}

/**
 * An item a take-back removed
 *
 * **Details**
 *
 * A take-back removed it. Only a new create brings it back.
 *
 * @category models
 */
export class Removed extends S.Opaque<Removed, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Removed"),
    organizationId: S.String.pipe(S.annotateKey({ description: "The organization the item was" }))
  }).pipe($I.annotate("Removed", { description: "An item a take-back removed" }))
) {}
export declare namespace Removed {
  /**
   * The `Removed` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly status: "Removed"
    readonly organizationId: string
  }
}

/**
 * What one item of one organization holds
 *
 * **Details**
 *
 * An item is not there yet, stored with its record and version, or removed by a take-back.
 *
 * @category models
 */
export const State = S.Union([Absent, Stored, Removed]).pipe(
  $I.annotate("ItemState", { description: "What one item of one organization holds" }),
  S.toTaggedUnion("status")
)
export type State = typeof State.Type
export declare namespace State {
  /**
   * The `State` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = Absent.Encoded | Stored.Encoded | Removed.Encoded
}
/**
 * The guards of `State`, one per case: the file read as a namespace reads as the state does.
 *
 * @category predicates
 */
export const guards = State.guards

/** A record and its version, as a replace or a restore gives them. */
type Record = { readonly fields: Fields; readonly version: Version }

/**
 * A stored item given a record and its version, keeping whose it is, who created it and where it is kept; any other
 * state is left as it was. A replace and a restore both make this of an item.
 *
 * @category combinators
 */
export const withRecord: {
  /**
   * Data-last: the record first, for a pipe.
   *
   * **Example** (Replacing a stored item's record in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   *
   * const stored = ItemState.Stored.make({
   *   organizationId: "org-1",
   *   createdBy: "member-1",
   *   fields: "BOLT-01|Bolt",
   *   version: "v1"
   * })
   * const replaced = pipe(stored, ItemState.withRecord({ fields: "BOLT-01|Hex bolt", version: "v2" }))
   * ItemState.guards.Stored(replaced) ? [replaced.fields, replaced.version, replaced.createdBy] : []
   * // => ["BOLT-01|Hex bolt", "v2", "member-1"]
   * ```
   */
  (record: Record): (s: State) => State
  /**
   * Data-first: the item, then the record.
   *
   * **Example** (Leaving a removed item as it was)
   *
   * ```ts
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   *
   * const removed = ItemState.Removed.make({ organizationId: "org-1" })
   * ItemState.withRecord(removed, { fields: "BOLT-01|Bolt", version: "v2" }).status
   * // => "Removed"
   * ```
   */
  (s: State, record: Record): State
} = dual(2, (s: State, record: Record): State =>
  guards.Stored(s)
    ? Stored.make({
        status: "Stored",
        organizationId: s.organizationId,
        createdBy: s.createdBy,
        fields: record.fields,
        version: record.version,
        aisle: s.aisle
      })
    : s
)

/** A record, where the item is kept and the version, as an edit gives them. */
type Edit = { readonly fields: Fields; readonly aisle: Aisle; readonly version: Version }

/**
 * A stored item given the record, the aisle label and the version of an edit, keeping whose it is and who created it;
 * any other state is left as it was. An edit makes this of an item.
 *
 * @category combinators
 */
export const withEdit: {
  /**
   * Data-last: the edit first, for a pipe.
   *
   * **Example** (Editing a stored item in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   *
   * const stored = ItemState.Stored.make({
   *   organizationId: "org-1",
   *   createdBy: "member-1",
   *   fields: "BOLT-01|Bolt",
   *   version: "v1"
   * })
   * const edited = pipe(stored, ItemState.withEdit({ fields: "BOLT-01|Hex bolt", aisle: "A-12", version: "e1" }))
   * ItemState.guards.Stored(edited) ? [edited.fields, edited.aisle, edited.version, edited.createdBy] : []
   * // => ["BOLT-01|Hex bolt", "A-12", "e1", "member-1"]
   * ```
   */
  (edit: Edit): (s: State) => State
  /**
   * Data-first: the item, then the edit.
   *
   * **Example** (Leaving a removed item as it was)
   *
   * ```ts
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   *
   * const removed = ItemState.Removed.make({ organizationId: "org-1" })
   * ItemState.withEdit(removed, { fields: "BOLT-01|Bolt", aisle: "A-12", version: "e1" }).status
   * // => "Removed"
   * ```
   */
  (s: State, edit: Edit): State
} = dual(2, (s: State, edit: Edit): State =>
  guards.Stored(s)
    ? Stored.make({
        status: "Stored",
        organizationId: s.organizationId,
        createdBy: s.createdBy,
        fields: edit.fields,
        version: edit.version,
        aisle: edit.aisle
      })
    : s
)
/**
 * The schemas of `State`'s cases, by status.
 *
 * @category models
 */
export const cases = State.cases
/**
 * Whether a state is any of the cases named.
 *
 * @category predicates
 */
export const isAnyOf = State.isAnyOf
