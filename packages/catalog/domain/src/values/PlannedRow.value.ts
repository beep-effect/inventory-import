/**
 * What a confirm does with one item of a file, by `status`, worked out before anything is written. A row is
 * planned as ready only where the review made an item for it, so the store is never handed an item the screen refused.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { Change } from "@inventory/catalog-contract/Import/values/Change.value"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { OutcomeReason, maxReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { maxPart } from "@inventory/catalog-contract/Staging/Staged.read"
import { RowNumber } from "@inventory/catalog-contract/values/RowNumber.value"

import { Sentence } from "../Confirm/values/Sentence.value.ts"
import { $I } from "../internal/identity.ts"

/**
 * A changed value a confirm will record
 *
 * **Details**
 *
 * A value of a ready row that differs from its file, and who decided it when a person did.
 *
 * @see {@link PlannedChange.Encoded} for the `change` and `decidedByName` fields
 * @category models
 */
export class PlannedChange extends S.Opaque<PlannedChange, { readonly brand: unique symbol }>()(
  S.Struct({
    change: Change,
    decidedByName: S.Option(S.String).pipe(
      S.annotateKey({
        description: "Who accepted or typed the value; none when a rule applied it, or when no name is recorded"
      })
    )
  }).pipe($I.annotate("PlannedChange", { description: "A changed value a confirm will record" }))
) {}
export declare namespace PlannedChange {
  /**
   * The `PlannedChange` shape as it is encoded.
   *
   * @see {@link PlannedChange} for the schema that checks the `change` and `decidedByName` fields
   * @category models
   */
  export interface Encoded {
    readonly change: Change.Encoded
    readonly decidedByName: O.Option<string>
  }
}

/**
 * Create the item, replace the stored one, skip it as already there, or leave it out
 *
 * **Details**
 *
 * The four things a confirm does with an item of the file.
 *
 * @see {@link PlannedStatus.Encoded} for the input alternatives including `"Ready"` and `"Update"`
 * @category models
 */
export const PlannedStatus = LiteralKit(["Ready", "Update", "Already", "NotImported"]).pipe(
  $I.annotate("PlannedStatus", {
    description: "Create the item, replace the stored one, skip it as already there, or leave it out"
  })
)
export type PlannedStatus = typeof PlannedStatus.Type
export declare namespace PlannedStatus {
  /**
   * The `PlannedStatus` shape as it is encoded.
   *
   * @see {@link PlannedStatus} for the schema that distinguishes the cases including `"Ready"` and `"Update"`
   * @category models
   */
  export type Encoded = "Ready" | "Update" | "Already" | "NotImported"
}

// Where the item is in the file, and what the file calls it. The row and the part are the ones the contract's row id
// is made of (`rowId`): a row of the file from 1 up, and a part that is 0 for a row of one item.
const place = {
  rowNumber: RowNumber.pipe(S.annotateKey({ description: "The row of the file" })),
  part: S.Int.check(S.isBetween({ minimum: 0, maximum: maxPart })).pipe(
    S.annotateKey({ description: "Which of its row's items it is: 0 when the row is one item" })
  ),
  sku: S.String.pipe(S.annotateKey({ description: "The row's SKU as the review reads it" })),
  name: S.String.pipe(S.annotateKey({ description: "The row's name as the review reads it" }))
}
/**
 * The part a planned row of one item is written with: 0, the stored form's word for no part (`place.part`).
 *
 * @category constants
 */
export const oneItemPart = 0

const written = {
  ...place,
  item: ItemFields,
  changes: S.Array(PlannedChange).pipe(
    S.annotateKey({ description: "The values that differ from the file, for the record of changed values" })
  )
}

// A whole reason: a sentence (`Sentence`) never longer than the outcome rows store, so no plan holds a reason the store cannot write.
// An item that changed after the confirm is held as its case, not its sentence: each reader is told in their own language.
const reason = S.Union([
  OutcomeReason.cases.RowReasons,
  OutcomeReason.cases.ChangedAfterConfirm,
  Sentence.check(S.isMaxLength(maxReason))
]).pipe(
  S.annotateKey({ description: "Every reason the row is not imported, joined: what the not-imported rows store" })
)

/**
 * The row becomes a new item
 *
 * @see {@link PlannedReady.Encoded} for fields such as `status` and `rowNumber`
 * @category models
 */
export class PlannedReady extends S.Opaque<PlannedReady, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.tag("Ready"), ...written }).pipe(
    $I.annotate("PlannedReady", {
      description: "The row becomes a new item"
    })
  )
) {}
export declare namespace PlannedReady {
  /**
   * The `PlannedReady` shape as it is encoded.
   *
   * @see {@link PlannedReady} for the schema that checks fields such as `status` and `rowNumber`
   * @category models
   */
  export interface Encoded {
    readonly status: "Ready"
    readonly rowNumber: RowNumber.Encoded
    readonly part: number
    readonly sku: string
    readonly name: string
    readonly item: ItemFields.Encoded
    readonly changes: ReadonlyArray<PlannedChange.Encoded>
  }
}

/**
 * The row replaces the stored item with its SKU, as the person chose
 *
 * @see {@link PlannedUpdate.Encoded} for fields such as `status` and `rowNumber`
 * @category models
 */
export class PlannedUpdate extends S.Opaque<PlannedUpdate, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.tag("Update"), ...written }).pipe(
    $I.annotate("PlannedUpdate", {
      description: "The row replaces the stored item with its SKU, as the person chose"
    })
  )
) {}
export declare namespace PlannedUpdate {
  /**
   * The `PlannedUpdate` shape as it is encoded.
   *
   * @see {@link PlannedUpdate} for the schema that checks fields such as `status` and `rowNumber`
   * @category models
   */
  export interface Encoded {
    readonly status: "Update"
    readonly rowNumber: RowNumber.Encoded
    readonly part: number
    readonly sku: string
    readonly name: string
    readonly item: ItemFields.Encoded
    readonly changes: ReadonlyArray<PlannedChange.Encoded>
  }
}

/**
 * The row says what is stored already: nothing is written for it
 *
 * @see {@link PlannedAlready.Encoded} for fields such as `status` and `rowNumber`
 * @category models
 */
export class PlannedAlready extends S.Opaque<PlannedAlready, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.tag("Already"), ...place, reason }).pipe(
    $I.annotate("PlannedAlready", {
      description: "The row says what is stored already: nothing is written for it"
    })
  )
) {}
export declare namespace PlannedAlready {
  /**
   * The `PlannedAlready` shape as it is encoded.
   *
   * @see {@link PlannedAlready} for the schema that checks fields such as `status` and `rowNumber`
   * @category models
   */
  export interface Encoded {
    readonly status: "Already"
    readonly rowNumber: RowNumber.Encoded
    readonly part: number
    readonly sku: string
    readonly name: string
    readonly reason: Extract<OutcomeReason.Encoded, { readonly _tag: "RowReasons" | "ChangedAfterConfirm" }> | string
  }
}

/**
 * The row is left out: by the person, or because nobody settled it
 *
 * @see {@link PlannedNotImported.Encoded} for fields such as `status` and `rowNumber`
 * @category models
 */
export class PlannedNotImported extends S.Opaque<PlannedNotImported, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.tag("NotImported"), ...place, reason, decidedBy: DecidedBy }).pipe(
    $I.annotate("PlannedNotImported", {
      description: "The row is left out: by the person, or because nobody settled it"
    })
  )
) {}
export declare namespace PlannedNotImported {
  /**
   * The `PlannedNotImported` shape as it is encoded.
   *
   * @see {@link PlannedNotImported} for the schema that checks fields such as `status` and `rowNumber`
   * @category models
   */
  export interface Encoded {
    readonly status: "NotImported"
    readonly rowNumber: RowNumber.Encoded
    readonly part: number
    readonly sku: string
    readonly name: string
    readonly reason: Extract<OutcomeReason.Encoded, { readonly _tag: "RowReasons" | "ChangedAfterConfirm" }> | string
    readonly decidedBy: DecidedBy.Encoded
  }
}

/**
 * What a confirm does with one item of the file
 *
 * **Details**
 *
 * What a confirm does with one item of the file, by `status`.
 *
 * @see {@link PlannedRow.Encoded} for the input alternatives including `PlannedReady.Encoded` and `PlannedUpdate.Encoded`
 * @category models
 */
export const PlannedRow = PlannedStatus.mapMembers(() =>
  Tuple.make(PlannedReady, PlannedUpdate, PlannedAlready, PlannedNotImported)
).pipe(
  $I.annotate("PlannedRow", { description: "What a confirm does with one item of the file" }),
  S.toTaggedUnion("status"),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type PlannedRow = typeof PlannedRow.Type
export declare namespace PlannedRow {
  /**
   * The `PlannedRow` shape as it is encoded.
   *
   * @see {@link PlannedRow} for the schema that distinguishes the cases including `PlannedReady.Encoded` and `PlannedUpdate.Encoded`
   * @category models
   */
  export type Encoded =
    | PlannedReady.Encoded
    | PlannedUpdate.Encoded
    | PlannedAlready.Encoded
    | PlannedNotImported.Encoded
}
