/**
 * Column decoder shared by readers of stored suggestions.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { emptyAsNone } from "@beep/schema/Wire"

import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { SuggestionByKind } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { SuggestionKind } from "@inventory/catalog-contract/Suggestion/values/SuggestionKind.value"
import { Field } from "@inventory/catalog-contract/values/Field.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"

class Stored extends S.Opaque<Stored, { readonly brand: unique symbol }>()(
  S.Struct({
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
    confidence: Suggestion.cases.column.fields.confidence,
    basis: S.String
  }).annotate({ description: "A suggestion as its table holds it: the row id is empty, not null, for a column" })
) {}

/** The same columns under their SQL aliases and under their stored names. */
export const suggestionRows = {
  selected: Stored,
  stored: Stored.pipe(S.encodeKeys({ from: "fromValue", to: "toValue", column: "columnIndex", by: "madeBy" }))
}
