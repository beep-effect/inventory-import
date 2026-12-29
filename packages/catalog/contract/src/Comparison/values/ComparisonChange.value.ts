/**
 * One change to an organization's stored items, in the order the inventory committed it. Each change names the one
 * before it, so a reader notices a change that never arrived.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { OrganizationId } from "@inventory/kernel/Ids"

import { ItemFields } from "../../Item/values/ItemFields.value.ts"
import { $I } from "../../internal/identity.ts"
import { LogPosition } from "./LogPosition.value.ts"

/**
 * Upsert: the item is stored with these fields. Delete: the item is no longer stored
 *
 * @see {@link ComparisonChangeKind.Encoded} for the input alternatives `"Upsert"` and `"Delete"`
 * @see {@link ComparisonChange} for the cases these tags distinguish
 * @category models
 */
export const ComparisonChangeKind = LiteralKit(["Upsert", "Delete"]).pipe(
  $I.annotate("ComparisonChangeKind", {
    description: "Upsert: the item is stored with these fields. Delete: the item is no longer stored"
  })
)
export type ComparisonChangeKind = typeof ComparisonChangeKind.Type
export declare namespace ComparisonChangeKind {
  /**
   * The encoded value of `ComparisonChangeKind`, written out.
   *
   * @see {@link ComparisonChangeKind} for the schema that distinguishes the cases `"Upsert"` and `"Delete"`
   * @category models
   */
  export type Encoded = "Upsert" | "Delete"
}

const placed = {
  organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization whose item changed" })),
  position: LogPosition.pipe(S.annotateKey({ description: "Where this change stands in the log" })),
  previousPosition: LogPosition.pipe(
    S.annotateKey({ description: "The position of the same organization's change before this one; 0 for the first" })
  )
}

const afterThePrevious = S.makeFilter(
  (change: { readonly position: LogPosition; readonly previousPosition: LogPosition }) =>
    change.position > change.previousPosition,
  {
    title: "After the previous change",
    description: "A change stands later in the log than the organization's change before it.",
    expected: "a position after the previous one"
  }
)

class ComparisonUpsert extends S.Opaque<ComparisonUpsert, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Upsert"),
    ...placed,
    fields: ItemFields.pipe(S.annotateKey({ description: "The item's fields after the change" }))
  })
    .check(afterThePrevious)
    .pipe($I.annotate("ComparisonUpsert", { description: "The item is stored with these fields" }))
) {}

class ComparisonDelete extends S.Opaque<ComparisonDelete, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Delete"),
    ...placed,
    sku: ItemFields.fields.sku.pipe(S.annotateKey({ description: "The SKU of the item that was removed" }))
  })
    .check(afterThePrevious)
    .pipe($I.annotate("ComparisonDelete", { description: "The item is no longer stored" }))
) {}

/**
 * One change to an organization's stored items
 *
 * @see {@link ComparisonChange.Encoded} for the cases tagged `Upsert` and `Delete`
 * @category models
 */
export const ComparisonChange = ComparisonChangeKind.mapMembers(() =>
  Tuple.make(ComparisonUpsert, ComparisonDelete)
).pipe(
  $I.annotate("ComparisonChange", { description: "One change to an organization's stored items" }),
  S.toTaggedUnion("kind")
)
export type ComparisonChange = typeof ComparisonChange.Type
export declare namespace ComparisonChange {
  /**
   * `ComparisonChange` on the wire.
   *
   * @see {@link ComparisonChange} for the schema that checks the cases tagged `Upsert` and `Delete`
   * @category models
   */
  export type Encoded =
    | {
        readonly kind: "Upsert"
        readonly organizationId: string
        readonly position: number
        readonly previousPosition: number
        readonly fields: ItemFields.Encoded
      }
    | {
        readonly kind: "Delete"
        readonly organizationId: string
        readonly position: number
        readonly previousPosition: number
        readonly sku: string
      }
}
