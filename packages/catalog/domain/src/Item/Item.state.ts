/**
 * What one item of one organization holds. Read as a namespace named `ItemState`: `ItemState.State`,
 * `ItemState.Stored`, `ItemState.guards.Stored`. The record is one text and the version is the id of the change that
 * made it. The item keeps no history: what a replace put over is carried by the event of the replace, and brought
 * back by a restore.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import { Fields, Version } from "./ItemText.schema.ts"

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
 * `createdBy` is a member's id, never a name: the record is kept for ever.
 *
 * @category models
 */
export class Stored extends S.Opaque<Stored, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Stored"),
    organizationId: S.String.pipe(S.annotateKey({ description: "The organization the item is" })),
    createdBy: S.String.pipe(S.annotateKey({ description: "The member whose confirm created it" })),
    fields: Fields.pipe(S.annotateKey({ description: "Its whole record, as one text" })),
    version: Version.pipe(S.annotateKey({ description: "The id of the change that made this record" }))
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
