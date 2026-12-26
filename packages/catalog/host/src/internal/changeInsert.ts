/**
 * Canonical changes encoded as the flat columns `importChange` holds. Nothing writes that table now.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { ChangeHow, ChangeHowWords } from "@inventory/catalog-contract/Import/values/Change.value"
import { ChangeSource } from "@inventory/catalog-contract/Import/values/ChangeSource.value"
import { Confidence } from "@inventory/catalog-contract/Import/values/Confidence.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { Field } from "@inventory/catalog-contract/values/Field.value"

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
