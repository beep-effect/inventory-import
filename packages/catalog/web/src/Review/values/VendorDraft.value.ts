/**
 * One vendor line as typed in the vendors popover.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * A vendor recovered into its complete form, even when its file cell was cut short
 *
 * @see {@link VendorDraft.Encoded} for fields such as `name` and `sku`
 * @category models
 */
export class VendorDraft extends S.Opaque<VendorDraft, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(
      S.annotateKey({ description: "Vendor name in the form" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    sku: S.String.pipe(
      S.annotateKey({ description: "Vendor's SKU in the form" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    cost: S.String.pipe(
      S.annotateKey({ description: "Vendor's price in the form" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    lead: S.String.pipe(
      S.annotateKey({ description: "Lead time in the form" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    preferred: S.Boolean.pipe(
      S.annotateKey({ description: "The file marks this vendor preferred" }),
      S.withConstructorDefault(Effect.succeed(false))
    )
  }).pipe(
    $I.annotate("VendorDraft", {
      description: "A vendor recovered into its complete form, even when its file cell was cut short"
    })
  )
) {
  /** A new vendor's opening form. */
  static readonly empty = this.make({})
}
export declare namespace VendorDraft {
  /**
   * The encoded form accepted by the `VendorDraft` schema.
   *
   * @see {@link VendorDraft} for the schema that checks fields such as `name` and `sku`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly sku: string
    readonly cost: string
    readonly lead: string
    readonly preferred: boolean
  }
}

/**
 * The vendor draft before a name has been entered.
 *
 * @category constants
 */
export const emptyVendor = VendorDraft.empty
