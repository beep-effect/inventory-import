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
import { withStatics } from "@beep/schema/SchemaUtils"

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

import { $I } from "./identity.ts"
import { storedFormat } from "./storedFormat.ts"

// A change as `importChange`'s columns hold it: the `how` member is the same case the wire carries.
const ChangeDecider = LiteralKit(["Person", "Rule"]).pipe(
  $I.annotate("ChangeDecider", {
    description: "Who settled a cell change"
  })
)
/**
 * The field codecs shared by current and historical change records.
 *
 * @category constants
 */
export const storedChange = {
  field: Field,
  from: S.String.pipe($I.annotate("From", { description: "The item field's value before the stored change." })),
  to: S.String.pipe($I.annotate("To", { description: "The item field's value after the stored change." })),
  source: ChangeSource,
  decidedBy: ChangeDecider,
  how: S.Union([ChangeHow, ChangeHowWords]).pipe(
    $I.annotate("How", { description: "The action that produced the stored change, including historical wording." })
  ),
  basis: S.OptionFromNullOr(S.String).pipe(
    $I.annotate("Basis", { description: "The historical wording that explains a change or suggestion." })
  ),
  confidence: S.OptionFromNullOr(Confidence).pipe(
    $I.annotate("Confidence", { description: "The confidence recorded for a suggested change." })
  )
}

// Older builds stored plain basis text under both English and PascalCase actions.
/**
 * Columns for a change whose basis records a case.
 *
 * @category constants
 */
export const currentChange = {
  ...storedChange,
  basisFormat: storedFormat.current,
  how: ChangeHow,
  basis: ProposalEvidence.pipe(
    S.fromJsonString,
    S.OptionFromNullOr,
    $I.annotate("ChangeBasis", { description: "The evidence recorded for a change in the current format." })
  )
}
/**
 * Columns for a historical change whose basis preserves the original wording.
 *
 * @category constants
 */
export const previousChange = { ...storedChange, basisFormat: storedFormat.earlier }

// Whether the row creates its item or replaces the stored one: a replace's change is recorded without looking for a
// created item.
const WrittenStatus = LiteralKit(["Ready", "Update"]).pipe(
  $I.annotate("WrittenStatus", {
    description: "The status of a planned row that writes an item: create it, or replace the stored one"
  })
)

const changeInsertFields = {
  // Checked as it is written: a row of the file, and its part (0 for a row that is one item, as SQL keeps it).
  rowNumber: RowNumber,
  part: S.Int.check(S.isBetween({ minimum: oneItemPart, maximum: maxPart })),
  sku: S.String,
  status: WrittenStatus,
  decidedByName: S.OptionFromNullOr(S.String)
}

/**
 * One value a confirm writes that differs from the file
 *
 * @see {@link ChangeInsert.Encoded} for the input alternatives `Recorded` and `Historical`
 * @category models
 */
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
  $I.annotate("ChangeInsert", { description: "One value a confirm writes that differs from the file" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema),
    equivalence: S.toEquivalence(schema)
  }))
)
export type ChangeInsert = typeof ChangeInsert.Type

/**
 * The changed values of a planned row that writes an item, each made with its checks.
 *
 * @category converting
 */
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
  interface Columns {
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
  }
  interface Recorded extends Columns {
    readonly how: ChangeHow
    readonly basisFormat: "Case"
  }
  interface Historical extends Columns {
    readonly how: ChangeHow | ChangeHowWords
    readonly basisFormat?: null
  }
  /**
   * The columns bound for a current change or a change from the recorded history.
   *
   * @see {@link ChangeInsert} for the schema that distinguishes the cases `Recorded` and `Historical`
   * @category models
   */
  export type Encoded = Recorded | Historical
}
