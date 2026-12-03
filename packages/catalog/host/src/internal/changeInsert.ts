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
  ChangeHow,
  ChangeHowWords,
  changeFromStored,
  changeToStored
} from "@inventory/catalog-contract/Import/values/Change.value"
import { ChangeSource } from "@inventory/catalog-contract/Import/values/ChangeSource.value"
import { Confidence } from "@inventory/catalog-contract/Import/values/Confidence.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { maxPart } from "@inventory/catalog-contract/Staging/Staged.read"
import { Field } from "@inventory/catalog-contract/values/Field.value"
import { RowNumber } from "@inventory/catalog-contract/values/RowNumber.value"
import type { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { oneItemPart } from "@inventory/catalog-domain/values/PlannedRow.value"

import { storedFormat } from "./storedFormat.ts"

// A change as `importChange`'s columns hold it: the `how` member is the same case the wire carries.
const ChangeDecider = LiteralKit(["Person", "Rule"]).annotate({
  identifier: "ChangeDecider",
  description: "Who settled a cell change"
})
export const storedChange = {
  field: Field,
  from: S.String,
  to: S.String,
  source: ChangeSource,
  decidedBy: ChangeDecider,
  how: S.Union([ChangeHow, ChangeHowWords]),
  basis: S.OptionFromNullOr(S.String),
  confidence: S.OptionFromNullOr(Confidence)
}

// Older builds stored plain basis text under both English and PascalCase actions.
export const currentChange = {
  ...storedChange,
  basisFormat: storedFormat.current,
  how: ChangeHow,
  basis: ProposalEvidence.pipe(S.fromJsonString, S.OptionFromNullOr)
}
export const previousChange = { ...storedChange, basisFormat: storedFormat.earlier }

// Whether the row creates its item or replaces the stored one: a replace's change is recorded without looking for a
// created item.
const WrittenStatus = LiteralKit(["Ready", "Update"]).annotate({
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

export const ChangeInsert = S.Union([
  S.Struct({ ...currentChange, ...changeInsertFields }),
  S.Struct({ ...previousChange, ...changeInsertFields })
]).pipe(
  S.toTaggedUnion("basisFormat"),
  S.decodeTo(
    S.toType(S.Struct({ ...changeInsertFields, change: Change })),
    SchemaTransformation.transform({
      decode: (row) => ({
        ...Struct.pick(row, ["rowNumber", "part", "sku", "status", "decidedByName"]),
        change: changeFromStored(row)
      }),
      encode: ({ change, ...row }) => ({ ...changeToStored(change), ...row, basisFormat: "Case" as const })
    })
  ),
  S.annotate({ description: "One value a confirm writes that differs from the file" })
)
export type ChangeInsert = typeof ChangeInsert.Type

/** The changed values of a planned row that writes an item, each made with its checks. */
export const plannedChanges = (
  row: Extract<PlannedRow, { readonly status: "Ready" | "Update" }>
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

export declare namespace ChangeInsert {
  export type Encoded =
    | {
        readonly rowNumber: number
        readonly part: number
        readonly sku: string
        readonly status: "Ready" | "Update"
        readonly decidedByName: string | null
        readonly field: Field.Encoded
        readonly from: string
        readonly to: string
        readonly source: ChangeSource.Encoded
        readonly decidedBy: "Person" | "Rule"
        readonly basis: string | null
        readonly confidence: Confidence.Encoded | null
        readonly how: ChangeHow
        readonly basisFormat: "Case"
      }
    | {
        readonly rowNumber: number
        readonly part: number
        readonly sku: string
        readonly status: "Ready" | "Update"
        readonly decidedByName: string | null
        readonly field: Field.Encoded
        readonly from: string
        readonly to: string
        readonly source: ChangeSource.Encoded
        readonly decidedBy: "Person" | "Rule"
        readonly basis: string | null
        readonly confidence: Confidence.Encoded | null
        readonly how: ChangeHow | ChangeHowWords
        readonly basisFormat?: null
      }
}
