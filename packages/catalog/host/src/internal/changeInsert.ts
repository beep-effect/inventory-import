/**
 * Canonical changes encoded as the flat columns importChange already stores.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Struct from "effect/Struct"

import { LiteralKit } from "@beep/schema/LiteralKit"

import {
  Change,
  changeFromStored,
  changeHowWords,
  changeToStored
} from "@inventory/catalog-contract/Import/values/Change.value"
import { ChangeSource } from "@inventory/catalog-contract/Import/values/ChangeSource.value"
import { Confidence } from "@inventory/catalog-contract/Import/values/Confidence.value"
import { maxPart } from "@inventory/catalog-contract/Staging/Staged.read"
import { Field } from "@inventory/catalog-contract/values/Field.value"
import { RowNumber } from "@inventory/catalog-contract/values/RowNumber.value"
import type { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { oneItemPart } from "@inventory/catalog-domain/values/PlannedRow.value"

// A change as `importChange`'s columns hold it: the words of `how` are the ones the table has always stored.
const ChangeDecider = LiteralKit(["person", "rule"]).annotate({
  identifier: "ChangeDecider",
  description: "Who settled a cell change"
})
const ChangeAction = LiteralKit([
  changeHowWords.acceptedProposal,
  changeHowWords.typed,
  changeHowWords.appliedByRule
]).annotate({
  identifier: "ChangeAction",
  description: "The recorded words for how a cell was changed"
})

export const storedChange = {
  field: Field,
  from: S.String,
  to: S.String,
  source: ChangeSource,
  decidedBy: ChangeDecider,
  how: ChangeAction,
  basis: S.OptionFromNullOr(S.String),
  confidence: S.OptionFromNullOr(Confidence)
}

// Whether the row creates its item or replaces the stored one: a replace's change is recorded without looking for a
// created item.
const WrittenStatus = LiteralKit(["ready", "update"]).annotate({
  identifier: "WrittenStatus",
  description: "The status of a planned row that writes an item: create it, or replace the stored one"
})

const changeInsertFields = {
  // Checked as it is written: a row of the file, and its part (0 for a row that is one item, as SQL keeps it).
  rowNumber: RowNumber,
  part: S.Int.check(S.isBetween({ minimum: oneItemPart, maximum: maxPart })),
  sku: S.String,
  status: WrittenStatus,
  decidedByName: S.OptionFromNullOr(S.String)
}

export class ChangeInsert extends S.Opaque<ChangeInsert, { readonly brand: unique symbol }>()(
  S.Struct({ ...storedChange, ...changeInsertFields }).pipe(
    S.decodeTo(
      S.toType(S.Struct({ ...changeInsertFields, change: Change })),
      SchemaTransformation.transform({
        decode: (row) => ({
          ...Struct.pick(row, ["rowNumber", "part", "sku", "status", "decidedByName"]),
          change: changeFromStored(row)
        }),
        encode: ({ change, ...row }) => ({ ...changeToStored(change), ...row })
      })
    ),
    S.annotate({ description: "One value a confirm writes that differs from the file" })
  )
) {
  /** The changed values of a planned row that writes an item, each made with its checks. */
  static readonly ofPlanned = (
    row: Extract<PlannedRow, { readonly status: "ready" | "update" }>
  ): ReadonlyArray<ChangeInsert> =>
    A.map(row.changes, (entry) =>
      ChangeInsert.make({
        change: entry.change,
        decidedByName: entry.decidedByName,
        rowNumber: row.rowNumber,
        part: row.part,
        sku: row.sku,
        status: row.status
      })
    )
}

export declare namespace ChangeInsert {
  export interface Encoded {
    readonly rowNumber: number
    readonly part: number
    readonly sku: string
    readonly status: "ready" | "update"
    readonly decidedByName: string | null
    readonly field: Field.Encoded
    readonly from: string
    readonly to: string
    readonly source: ChangeSource.Encoded
    readonly decidedBy: "person" | "rule"
    readonly how: (typeof changeHowWords)[Change["how"]]
    readonly basis: string | null
    readonly confidence: Confidence.Encoded | null
  }
}
