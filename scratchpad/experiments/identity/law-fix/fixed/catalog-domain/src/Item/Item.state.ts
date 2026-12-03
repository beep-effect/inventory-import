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
 * @category models
 * @since 0.0.0
 */
export class Absent extends S.Opaque<Absent, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.tag("Absent") }).pipe($I.annotate("Absent", { description: "An item no import created yet" }))
) {}
/**
 * The encoded side of `Absent`: the same fields.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace Absent {
  export interface Encoded {
    readonly status: "Absent"
  }
}

/**
 * **Details**
 *
 * `createdBy` is a member's id, never a name: the record is kept for ever.
 *
 * @category models
 * @since 0.0.0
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
/**
 * The encoded side of `Stored`: the same fields.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace Stored {
  export interface Encoded {
    readonly status: "Stored"
    readonly organizationId: string
    readonly createdBy: string
    readonly fields: Fields.Encoded
    readonly version: Version.Encoded
  }
}

/**
 * **Details**
 *
 * A take-back removed it. Only a new create brings it back.
 *
 * @category models
 * @since 0.0.0
 */
export class Removed extends S.Opaque<Removed, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Removed"),
    organizationId: S.String.pipe(S.annotateKey({ description: "The organization the item was" }))
  }).pipe($I.annotate("Removed", { description: "An item a take-back removed" }))
) {}
/**
 * The encoded side of `Removed`: the same fields.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace Removed {
  export interface Encoded {
    readonly status: "Removed"
    readonly organizationId: string
  }
}

/**
 * **Details**
 *
 * An item is not there yet, stored with its record and version, or removed by a take-back.
 *
 * @category models
 * @since 0.0.0
 */
export const State = S.Union([Absent, Stored, Removed]).pipe(
  $I.annotate("State", { description: "What one item of one organization holds" }),
  S.toTaggedUnion("status")
)
/**
 * The decoded value of `State`: `Absent`, `Stored` or `Removed`, told apart by `status`.
 *
 * @category models
 * @since 0.0.0
 */
export type State = typeof State.Type
/**
 * The encoded side of `State`: one of its three cases.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace State {
  export type Encoded = Absent.Encoded | Stored.Encoded | Removed.Encoded
}
/**
 * The guards, the cases and `isAnyOf` of `State`: the file read as a namespace reads as the state does.
 *
 * @category models
 * @since 0.0.0
 */
export const { guards, cases, isAnyOf } = State
