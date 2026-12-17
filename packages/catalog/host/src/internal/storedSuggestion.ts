/**
 * Column decoder shared by readers of stored suggestions.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { emptyAsNone } from "@beep/schema/Wire"

import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { SuggestionByKind } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { SuggestionKind } from "@inventory/catalog-contract/Suggestion/values/SuggestionKind.value"
import { Field } from "@inventory/catalog-contract/values/Field.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"

import { $I } from "./identity.ts"
import { storedFormat } from "./storedFormat.ts"

const fields = {
  id: SuggestionId,
  kind: SuggestionKind,
  rowId: RowId.pipe(emptyAsNone({ description: "The suggested row, or empty for a column suggestion" })),
  rowNumber: S.OptionFromNullOr(S.Int).pipe(
    $I.annotate("SuggestionRowNumber", {
      description: "The row number recorded for a suggestion, when it concerns a row."
    })
  ),
  field: Field,
  from: S.String.pipe($I.annotate("SuggestionFrom", { description: "The previous text recorded for a suggestion." })),
  to: S.String.pipe($I.annotate("SuggestionTo", { description: "The proposed text recorded for a suggestion." })),
  column: S.OptionFromNullOr(S.Int).pipe(
    $I.annotate("Column", { description: "The column index recorded for a heading suggestion, when available." })
  ),
  by: SuggestionByKind,
  model: S.OptionFromNullOr(S.String).pipe(
    $I.annotate("Model", { description: "The model recorded for a suggestion, when one supplied it." })
  ),
  confidence: Suggestion.cases.Column.fields.confidence,
  score: S.OptionFromNullOr(S.Finite).pipe(
    $I.annotate("Score", { description: "The probability recorded for a scored model suggestion, when it was scored." })
  )
}
const current = {
  ...fields,
  basisFormat: storedFormat.current,
  basis: S.fromJsonString(ProposalEvidence).pipe(
    $I.annotate("SuggestionBasis", {
      description: "The structured evidence recorded for a suggestion in the current format."
    })
  )
}
const earlier = {
  ...fields,
  basisFormat: storedFormat.earlier,
  basis: S.String.pipe(
    $I.annotate("LegacySuggestionBasis", {
      description: "The original wording recorded as evidence for a historical suggestion."
    })
  )
}
const Stored = S.Union([S.Struct(current), S.Struct(earlier)]).pipe(
  $I.annotate("Stored", { description: "A suggestion read in either the current or historical storage format." }),
  S.toTaggedUnion("basisFormat")
)

const storedNames = { from: "fromValue", to: "toValue", column: "columnIndex", by: "madeBy" } as const

/**
 * The same columns under their SQL aliases and under their stored names.
 *
 * @category constants
 */
export const suggestionRows = {
  selected: Stored,
  current,
  earlier,
  storedNames,
  stored: S.Union([
    S.Struct(current).pipe(S.encodeKeys(storedNames)),
    S.Struct(earlier).pipe(S.encodeKeys(storedNames))
  ]).pipe(
    $I.annotate("StorageStored", {
      description: "A suggestion in the current or historical format under its stored column names."
    }),
    S.toTaggedUnion("basisFormat")
  )
}
