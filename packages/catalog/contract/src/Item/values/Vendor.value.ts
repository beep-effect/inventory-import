/**
 * One vendor an item can be bought from.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { nullAsNone } from "@beep/schema/Wire"

import { aboutClass, aboutPath, aboutProperty } from "@inventory/kernel/TermsPointer"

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
 * @see {@link Vendor.Encoded} for fields such as `vendorName` and `vendorSku`
 * @category models
 */
export class Vendor extends S.Opaque<Vendor, { readonly brand: unique symbol }>()(
  S.Struct({
    vendorName: S.NonEmptyString.annotate({
      description: "The vendor's name",
      examples: ["Acme Industrial"]
    })
      .annotateKey({
        description: "Who the item is bought from (the file's `vendor_name`)",
        messageMissingKey: "Give the vendor's name."
      })
      .pipe(S.annotateKey(aboutProperty("inv:vendorName"))),
    vendorSku: S.String.annotate({
      description: "The vendor's own code for the item; null for none",
      examples: ["TI-12311"]
    }).pipe(
      nullAsNone({ description: "The code the vendor sells the item under (the file's `vendor_sku`); null for none" }),
      S.annotateKey(
        aboutPath([
          {
            property: "inv:identifiedBy",
            node: "inv:ItemIdentifier",
            fixed: [{ property: "inv:identifierKind", concept: "inv:IdentifierKindScheme-vendorSku" }]
          },
          { property: "inv:identifierText" }
        ])
      )
    ),
    unitCost: UnitCost.annotateKey({
      description: "What one unit costs from this vendor, in US dollars, read from the digits (the file's `unit_cost`)",
      messageMissingKey: "Give the vendor's unit cost."
    }).pipe(
      S.annotateKey(aboutPath([{ property: "inv:unitPrice", node: "inv:MoneyAmount" }, { property: "inv:minorUnits" }]))
    ),
    leadTimeDays: LeadDaysCount.pipe(
      nullAsNone({
        description: "How many days the vendor takes to deliver (the file's `lead_time_days`); null when not given"
      }),
      S.annotateKey(
        aboutPath([{ property: "inv:leadTime", node: "inv:QuantityValue" }, { property: "inv:numericValue" }])
      )
    ),
    isPreferred: S.Boolean.annotate({
      description: "True for the one vendor the item is usually bought from",
      examples: [false]
    })
      .annotateKey({
        description:
          "Whether this is the vendor the item is usually bought from: at most one per item (the file's `is_preferred`)"
      })
      .pipe(S.annotateKey(aboutProperty("inv:isPreferred")))
  }).pipe(
    $I.annotate("Vendor", { ...aboutClass("inv:VendorItem"), description: "One vendor an item can be bought from" })
  )
) {}

export declare namespace Vendor {
  /**
   * The encoded value of `Vendor`, written out.
   *
   * @see {@link Vendor} for the schema that checks fields such as `vendorName` and `vendorSku`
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
