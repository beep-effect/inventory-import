/**
 * One vendor an item can be bought from.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { nullAsNone } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"
import { Count } from "./Count.value.ts"
import { UnitCost } from "./UnitCost.value.ts"

const LeadDaysCount = Count.pipe(
  $I.annotate("LeadDaysCount", {
    description: "Days from order to delivery; null when not given",
    examples: [54]
  })
)

/**
 * One vendor an item can be bought from
 *
 * **Details**
 *
 * One vendor an item can be bought from. At most three per item, at most one of them preferred.
 *
 * @category models
 */
export class Vendor extends S.Opaque<Vendor, { readonly brand: unique symbol }>()(
  S.Struct({
    vendorName: S.NonEmptyString.annotate({
      description: "The vendor's name",
      examples: ["Acme Industrial"]
    }).annotateKey({
      description: "Who the item is bought from (the file's `vendor_name`)",
      messageMissingKey: "Give the vendor's name."
    }),
    vendorSku: S.String.annotate({
      description: "The vendor's own code for the item; null for none",
      examples: ["TI-12311"]
    }).pipe(
      nullAsNone({ description: "The code the vendor sells the item under (the file's `vendor_sku`); null for none" })
    ),
    unitCost: UnitCost.annotateKey({
      description: "What one unit costs from this vendor, in US dollars, read from the digits (the file's `unit_cost`)",
      messageMissingKey: "Give the vendor's unit cost."
    }),
    leadTimeDays: LeadDaysCount.pipe(
      nullAsNone({
        description: "How many days the vendor takes to deliver (the file's `lead_time_days`); null when not given"
      })
    ),
    isPreferred: S.Boolean.annotate({
      description: "True for the one vendor the item is usually bought from",
      examples: [false]
    }).annotateKey({
      description:
        "Whether this is the vendor the item is usually bought from: at most one per item (the file's `is_preferred`)"
    })
  }).pipe($I.annotate("Vendor", { description: "One vendor an item can be bought from" }))
) {}

export declare namespace Vendor {
  /**
   * The encoded value of `Vendor`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly vendorName: string
    readonly vendorSku: string | null
    readonly unitCost: UnitCost.Encoded
    readonly leadTimeDays: Count.Encoded | null
    readonly isPreferred: boolean
  }
}
