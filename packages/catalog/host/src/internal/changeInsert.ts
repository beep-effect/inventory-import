/**
 * Canonical changes encoded as the flat columns importChange already stores.
 *
 * @packageDocumentation
 */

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
import { Field } from "@inventory/catalog-contract/values/Field.value"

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

const changeInsertFields = {
  rowNumber: S.Int,
  part: S.Int,
  sku: S.String,
  update: S.Boolean,
  decidedByName: S.OptionFromNullOr(S.String)
}

export class ChangeInsert extends S.Opaque<ChangeInsert, { readonly brand: unique symbol }>()(
  S.Struct({ ...storedChange, ...changeInsertFields }).pipe(
    S.decodeTo(
      S.toType(S.Struct({ ...changeInsertFields, change: Change })),
      SchemaTransformation.transform({
        decode: (row) => ({
          ...Struct.pick(row, ["rowNumber", "part", "sku", "update", "decidedByName"]),
          change: changeFromStored(row)
        }),
        encode: ({ change, ...row }) => ({ ...changeToStored(change), ...row })
      })
    ),
    S.annotate({ description: "One value a confirm writes that differs from the file" })
  )
) {}

export declare namespace ChangeInsert {
  export interface Encoded {
    readonly rowNumber: number
    readonly part: number
    readonly sku: string
    readonly update: boolean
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
