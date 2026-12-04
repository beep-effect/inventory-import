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

import { storedFormat } from "./storedFormat.ts"

const fields = {
  id: SuggestionId,
  kind: SuggestionKind,
  rowId: RowId.pipe(emptyAsNone({ description: "The suggested row, or empty for a column suggestion" })),
  rowNumber: S.OptionFromNullOr(S.Int),
  field: Field,
  from: S.String,
  to: S.String,
  column: S.OptionFromNullOr(S.Int),
  by: SuggestionByKind,
  model: S.OptionFromNullOr(S.String),
  confidence: Suggestion.cases.Column.fields.confidence
}
const current = {
  ...fields,
  basisFormat: storedFormat.current,
  basis: S.fromJsonString(ProposalEvidence)
}
const earlier = {
  ...fields,
  basisFormat: storedFormat.earlier,
  basis: S.String
}
const Stored = S.Union([S.Struct(current), S.Struct(earlier)]).pipe(S.toTaggedUnion("basisFormat"))

const storedNames = { from: "fromValue", to: "toValue", column: "columnIndex", by: "madeBy" } as const

/** The same columns under their SQL aliases and under their stored names. */
export const suggestionRows = {
  selected: Stored,
  current,
  earlier,
  storedNames,
  stored: S.Union([
    S.Struct(current).pipe(S.encodeKeys(storedNames)),
    S.Struct(earlier).pipe(S.encodeKeys(storedNames))
  ]).pipe(S.toTaggedUnion("basisFormat"))
}
