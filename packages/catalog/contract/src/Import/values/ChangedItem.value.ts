/**
 * An item an import created that someone changed afterwards: what it is, who changed it last and when. The one thing
 * not to break: who changed it is a name for the screen, never an id.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { nullAsNone } from "@beep/schema/Wire"

import { Instant } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"

/**
 * An item changed after the import that created it
 *
 * **Details**
 *
 * An item an import created that someone changed afterwards: what it is, who changed it last and when.
 *
 * @see {@link ChangedItem.Encoded} for fields such as `sku` and `name`
 * @category models
 */
export class ChangedItem extends S.Opaque<ChangedItem, { readonly brand: unique symbol }>()(
  S.Struct({
    sku: S.String.annotateKey({ description: "The item's SKU" }),
    name: S.String.annotateKey({ description: "The item's name, for the list" }),
    changedBy: S.String.pipe(
      nullAsNone({
        description:
          "Who changed it last: the member's name as it was then, for the screen. Not an id; null when that was not stored"
      })
    ),
    changedAt: Instant.pipe(nullAsNone({ description: "When it was last changed; null when that was not stored" }))
  }).pipe($I.annotate("ChangedItem", { description: "An item changed after the import that created it" }))
) {}
export declare namespace ChangedItem {
  /**
   * `ChangedItem` on the wire.
   *
   * @see {@link ChangedItem} for the schema that checks fields such as `sku` and `name`
   * @category models
   */
  export interface Encoded {
    readonly sku: string
    readonly name: string
    readonly changedBy: string | null
    readonly changedAt: string | null
  }
}
