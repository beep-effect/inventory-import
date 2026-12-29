/**
 * The messages the inventory feed sends. Anything else stops the reader: a message nobody understood may have been a
 * change.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { ComparisonRecord } from "@inventory/catalog-contract/Comparison/values/ComparisonRecord.value"
import { CoverageMarker } from "@inventory/catalog-contract/Comparison/values/Coverage.value"

import { $I } from "./identity.ts"

/**
 * What a row of the feed holds
 *
 * @see {@link FeedKind.Encoded} for the words the `kind` column may hold
 * @category models
 */
export const FeedKind = LiteralKit(["Item", "Coverage"]).pipe(
  $I.annotate("FeedKind", { description: "What a row of the feed holds" })
)
export type FeedKind = typeof FeedKind.Type
export declare namespace FeedKind {
  /**
   * The word itself, as it is written.
   *
   * @see {@link FeedKind} for the check of the `kind` column
   * @category models
   */
  export type Encoded = FeedKind
}

/**
 * An item of the feed under the key it is stored with
 *
 * **Details**
 *
 * Its key, the build it belongs to and the item as JSON text.
 *
 * @see {@link ItemRow.Encoded} for the row as the feed sends it, with the item still text
 * @category models
 */
export class ItemRow extends S.Opaque<ItemRow, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Item"),
    item: S.String.annotateKey({ description: "The organization and the SKU key, with a slash between" }),
    generation: CoverageMarker.fields.generation,
    body: S.fromJsonString(ComparisonRecord).annotateKey({ description: "The item" })
  })
    .check(
      S.makeFilter(({ item, body }) => item === `${body.organizationId}/${body.fields.sku}`, {
        expected: "a key that names the item it is stored with"
      })
    )
    .pipe($I.annotate("ItemRow", { description: "An item of the feed under the key it is stored with" }))
) {}
export declare namespace ItemRow {
  /**
   * An item row with its body still JSON text.
   *
   * @see {@link ItemRow} for the check that the key names the item in the body
   * @category models
   */
  export interface Encoded {
    readonly kind: "Item"
    readonly item: string
    readonly generation: string
    readonly body: string
  }
}

/**
 * What a complete copy holds, as a row of the feed
 *
 * **Details**
 *
 * It is kept in the items' own table, so both arrive in one order.
 *
 * @see {@link MarkerRow.Encoded} for the row as the feed sends it, with the marker still text
 * @category models
 */
export class MarkerRow extends S.Opaque<MarkerRow, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Coverage"),
    item: S.String.annotateKey({ description: "The organization alone" }),
    generation: CoverageMarker.fields.generation,
    body: S.fromJsonString(CoverageMarker).annotateKey({ description: "The marker" })
  })
    .check(
      S.makeFilter(({ item, generation, body }) => item === body.cut.organizationId && generation === body.generation, {
        expected: "a marker stored under its own organization and build"
      })
    )
    .pipe($I.annotate("MarkerRow", { description: "What a complete copy holds, as a row of the feed" }))
) {}
export declare namespace MarkerRow {
  /**
   * A marker row with its body still JSON text.
   *
   * @see {@link MarkerRow} for the check that the marker is stored under its own build
   * @category models
   */
  export interface Encoded {
    readonly kind: "Coverage"
    readonly item: string
    readonly generation: string
    readonly body: string
  }
}

/**
 * One row of the feed: an item or the coverage marker
 *
 * @see {@link FeedRow.Encoded} for the two rows the feed may send
 * @category models
 */
export const FeedRow = S.Union([ItemRow, MarkerRow]).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("FeedRow", { description: "One row of the feed: an item or the coverage marker" })
)
export type FeedRow = typeof FeedRow.Type
export declare namespace FeedRow {
  /**
   * Either row, told apart by its `kind` column.
   *
   * @see {@link FeedRow} for reading a row by its `kind`
   * @category models
   */
  export type Encoded = ItemRow.Encoded | MarkerRow.Encoded
}

class Written extends S.Opaque<Written, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tagDefaultOmit("Written"),
    // literal-case: the feed's own words
    headers: S.Struct({ operation: S.Literals(["insert", "update"]) }),
    value: FeedRow
  }).pipe($I.annotate("Written", { description: "A row as it is now" }))
) {}

class Removed extends S.Opaque<Removed, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tagDefaultOmit("Removed"),
    // literal-case: the feed's own word
    headers: S.Struct({ operation: S.Literal("delete") }),
    value: S.Struct({ kind: FeedKind, item: S.String })
  }).pipe($I.annotate("Removed", { description: "The key of a row that is gone" }))
) {}

class Control extends S.Opaque<Control, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tagDefaultOmit("Control"),
    // literal-case: the feed's own words
    headers: S.Struct({ control: S.Literals(["up-to-date", "must-refetch", "snapshot-end"]) })
  }).pipe($I.annotate("Control", { description: "Where the reader stands in the feed" }))
) {}

/**
 * One message of the feed
 *
 * **Details**
 *
 * The feed sends no tag: its headers tell the cases apart, and reading adds the name.
 *
 * @see {@link ShapeMessage.Encoded} for a message as the client hands it over
 * @category models
 */
export const ShapeMessage = S.Union([Written, Removed, Control]).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("ShapeMessage", { description: "One message of the feed" })
)
export type ShapeMessage = typeof ShapeMessage.Type
export declare namespace ShapeMessage {
  /**
   * A message told apart by its headers, without a name.
   *
   * @see {@link ShapeMessage} for the name each case gets when it is read
   * @category models
   */
  export type Encoded =
    | {
        readonly kind?: "Written"
        readonly headers: { readonly operation: "insert" | "update" }
        readonly value: FeedRow.Encoded
      }
    | {
        readonly kind?: "Removed"
        readonly headers: { readonly operation: "delete" }
        readonly value: { readonly kind: "Item" | "Coverage"; readonly item: string }
      }
    | {
        readonly kind?: "Control"
        readonly headers: { readonly control: "up-to-date" | "must-refetch" | "snapshot-end" }
      }
}

/**
 * The messages of one answer, in order
 *
 * @see {@link ShapeMessages.Encoded} for what one answer holds before it is read
 * @category models
 */
export const ShapeMessages = S.Array(ShapeMessage).pipe(
  $I.annotate("ShapeMessages", { description: "The messages of one answer, in order" }),
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)
export type ShapeMessages = typeof ShapeMessages.Type
export declare namespace ShapeMessages {
  /**
   * One answer of the feed, not yet read.
   *
   * @see {@link ShapeMessages} for reading a whole answer or none of it
   * @category models
   */
  export type Encoded = ReadonlyArray<ShapeMessage.Encoded>
}
