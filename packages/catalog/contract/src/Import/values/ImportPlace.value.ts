/**
 * How far an import had come when something was read of it: its last change, then its revision. A colleague's decision
 * or match moves the change alone, so the revision by itself never says which of two pictures is the newer.
 *
 * @packageDocumentation
 */

import * as Equivalence from "effect/Equivalence"
import * as Order from "effect/Order"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * How far an import had come when it was read
 *
 * **Details**
 *
 * A view, a stored draft and a refusal each say both numbers, so each can be placed against the others with
 * `ImportPlace.Order`: by change first, then by revision.
 *
 * @see {@link ImportPlace.Encoded} for the `change` and `revision` fields
 * @category models
 */
export class ImportPlace extends S.Opaque<ImportPlace, { readonly brand: unique symbol }>()(
  S.Struct({
    change: S.Int.annotateKey({ description: "The import's last change that was read", examples: [12] }),
    revision: S.Int.annotateKey({ description: "The import's revision that was read", examples: [3] })
  }).pipe($I.annotate("ImportPlace", { description: "How far an import had come when it was read" }))
) {
  /** The earlier picture first: by the import's change, then by its revision. */
  static readonly Order: Order.Order<ImportPlace.Encoded> = Order.combine(
    Order.mapInput(Order.Number, (place: ImportPlace.Encoded) => place.change),
    Order.mapInput(Order.Number, (place: ImportPlace.Encoded) => place.revision)
  )
  /** Whether two pictures are of one place: neither is the newer. */
  static readonly same: Equivalence.Equivalence<ImportPlace.Encoded> = Equivalence.make(
    (one: ImportPlace.Encoded, other: ImportPlace.Encoded) => ImportPlace.Order(one, other) === 0
  )
}
export declare namespace ImportPlace {
  /**
   * `ImportPlace` on the wire.
   *
   * @see {@link ImportPlace} for the schema that checks the `change` and `revision` fields
   * @category models
   */
  export interface Encoded {
    readonly change: number
    readonly revision: number
  }
}
