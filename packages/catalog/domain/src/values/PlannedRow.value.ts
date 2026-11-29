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

import { Change } from "@inventory/catalog-contract/Import/values/Change.value"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { maxReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { maxPart } from "@inventory/catalog-contract/Staging/Staged.read"
import { RowNumber } from "@inventory/catalog-contract/values/RowNumber.value"

import { Sentence } from "../Confirm/values/Sentence.value.ts"

/** A value of a ready row that differs from its file, and who decided it when a person did. */
export class PlannedChange extends S.Opaque<PlannedChange, { readonly brand: unique symbol }>()(
  S.Struct({
    change: Change,
    decidedByName: S.Option(S.String).pipe(
      S.annotateKey({
        description: "Who accepted or typed the value; none when a rule applied it, or when no name is recorded"
      })
    )
  }).annotate({ identifier: "PlannedChange", description: "A changed value a confirm will record" })
) {}
/** `PlannedChange` on the wire. */
export declare namespace PlannedChange {
  export interface Encoded {
    readonly change: Change.Encoded
    readonly decidedByName: O.Option<string>
  }
}

/** The four things a confirm does with an item of the file. */
export const PlannedStatus = LiteralKit(["ready", "update", "already", "notImported"]).annotate({
  identifier: "PlannedStatus",
  description: "Create the item, replace the stored one, skip it as already there, or leave it out"
})
/** The decoded value of `PlannedStatus`. */
export type PlannedStatus = typeof PlannedStatus.Type
/** `PlannedStatus` on the wire. */
export declare namespace PlannedStatus {
  export type Encoded = "ready" | "update" | "already" | "notImported"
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
/** The part a planned row of one item is written with: 0, the stored form's word for no part (`place.part`). */
export const oneItemPart = 0

const written = {
  ...place,
  item: ItemFields,
  changes: S.Array(PlannedChange).pipe(
    S.annotateKey({ description: "The values that differ from the file, for the record of changed values" })
  )
}

// A whole reason: a sentence (`Sentence`) never longer than the outcome rows store, so no plan holds a reason the store cannot write.
const reason = Sentence.check(S.isMaxLength(maxReason)).pipe(
  S.annotateKey({ description: "Every reason the row is not imported, joined: what the not-imported rows store" })
)

export class PlannedReady extends S.Opaque<PlannedReady, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.tag("ready"), ...written }).annotate({
    identifier: "PlannedReady",
    description: "The row becomes a new item"
  })
) {}
/** `PlannedReady` on the wire. */
export declare namespace PlannedReady {
  export interface Encoded {
    readonly status: "ready"
    readonly rowNumber: RowNumber.Encoded
    readonly part: number
    readonly sku: string
    readonly name: string
    readonly item: ItemFields.Encoded
    readonly changes: ReadonlyArray<PlannedChange.Encoded>
  }
}

export class PlannedUpdate extends S.Opaque<PlannedUpdate, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.tag("update"), ...written }).annotate({
    identifier: "PlannedUpdate",
    description: "The row replaces the stored item with its SKU, as the person chose"
  })
) {}
/** `PlannedUpdate` on the wire. */
export declare namespace PlannedUpdate {
  export interface Encoded {
    readonly status: "update"
    readonly rowNumber: RowNumber.Encoded
    readonly part: number
    readonly sku: string
    readonly name: string
    readonly item: ItemFields.Encoded
    readonly changes: ReadonlyArray<PlannedChange.Encoded>
  }
}

export class PlannedAlready extends S.Opaque<PlannedAlready, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.tag("already"), ...place, reason }).annotate({
    identifier: "PlannedAlready",
    description: "The row says what is stored already: nothing is written for it"
  })
) {}
/** `PlannedAlready` on the wire. */
export declare namespace PlannedAlready {
  export interface Encoded {
    readonly status: "already"
    readonly rowNumber: RowNumber.Encoded
    readonly part: number
    readonly sku: string
    readonly name: string
    readonly reason: string
  }
}

export class PlannedNotImported extends S.Opaque<PlannedNotImported, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.tag("notImported"), ...place, reason, decidedBy: DecidedBy }).annotate({
    identifier: "PlannedNotImported",
    description: "The row is left out: by the person, or because nobody settled it"
  })
) {}
/** `PlannedNotImported` on the wire. */
export declare namespace PlannedNotImported {
  export interface Encoded {
    readonly status: "notImported"
    readonly rowNumber: RowNumber.Encoded
    readonly part: number
    readonly sku: string
    readonly name: string
    readonly reason: string
    readonly decidedBy: DecidedBy.Encoded
  }
}

/** What a confirm does with one item of the file, by `status`. */
export const PlannedRow = PlannedStatus.mapMembers(() =>
  Tuple.make(PlannedReady, PlannedUpdate, PlannedAlready, PlannedNotImported)
).pipe(
  S.annotate({ identifier: "PlannedRow", description: "What a confirm does with one item of the file" }),
  S.toTaggedUnion("status")
)
/** The decoded value of `PlannedRow`. */
export type PlannedRow = typeof PlannedRow.Type
/** `PlannedRow` on the wire. */
export declare namespace PlannedRow {
  export type Encoded =
    | PlannedReady.Encoded
    | PlannedUpdate.Encoded
    | PlannedAlready.Encoded
    | PlannedNotImported.Encoded
}
