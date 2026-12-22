/**
 * A suggestion for something the fixed rules cannot settle: a name, a category, or a file column for a field. It
 * never applies itself; the person accepts or rejects it. Its table's columns are read and written by the two
 * mappers here, so the stored rows keep their shape.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Tuple from "effect/Tuple"

import { withStatics } from "@beep/schema/SchemaUtils"
import { absentAsNone } from "@beep/schema/Wire"

import { Confidence } from "../../Import/values/Confidence.value.ts"
import { ProposalEvidence, recordedEvidence } from "../../Import/values/ProposalEvidence.value.ts"
import { maxNameLength } from "../../Item/values/ItemFields.value.ts"
import { $I } from "../../internal/identity.ts"
import { Category, categoryFromWord } from "../../values/Category.value.ts"
import { Field } from "../../values/Field.value.ts"
import { RowId } from "../../values/RowId.id.ts"
import { SuggestionId } from "../../values/SuggestionId.id.ts"
import type { SuggestionByKind } from "./SuggestionBy.value.ts"
import { SuggestionBy } from "./SuggestionBy.value.ts"
import { SuggestionKind } from "./SuggestionKind.value.ts"
import { SuggestionScore } from "./SuggestionScore.value.ts"

const suggestionId = SuggestionId.pipe(S.annotateKey({ description: "The suggestion's id" }))
const SuggestionConfidence = Confidence.pick(["Medium", "Low"]).pipe(
  S.annotateKey({
    description: "How sure it is, set by the guard from the file's rows, never by the model: medium at most"
  })
)
type SuggestionConfidence = typeof SuggestionConfidence.Type
const suggestionScore = SuggestionScore.pipe(
  absentAsNone({ description: "The probability that the proposed fix is right, when the model suggestion was scored" }),
  S.withConstructorDefault(Effect.succeedNone)
)
const suggestionBasis = ProposalEvidence.pipe(
  S.annotateKey({ description: "One sentence of evidence, written by code from the file's rows" })
)
// What a suggestion for one row's cell says: the row, the cell as the file has it, and the value suggested.
const rowSuggestion = {
  id: suggestionId,
  rowId: RowId.pipe(S.annotateKey({ description: "The row it is for, as the review keys rows (`row-7`)" })),
  rowNumber: S.Int.pipe(S.annotateKey({ description: "That row's number in the file" })),
  from: S.String.pipe(S.annotateKey({ description: "The cell exactly as the file has it" })),
  to: S.String.pipe(S.annotateKey({ description: "The suggested value", examples: ["Nylon Coil"] })),
  by: SuggestionBy,
  confidence: SuggestionConfidence,
  score: suggestionScore,
  basis: suggestionBasis
}

class NameSuggestion extends S.Opaque<NameSuggestion, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Name"), ...rowSuggestion }).pipe(
    $I.annotate("NameSuggestion", {
      description: "A name for a row whose name is empty, from its description"
    })
  )
) {}

class CategorySuggestion extends S.Opaque<CategorySuggestion, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Category"), ...rowSuggestion }).pipe(
    $I.annotate("CategorySuggestion", {
      description: "A listed category for a row whose category is not one of them"
    })
  )
) {}

class ColumnSuggestion extends S.Opaque<ColumnSuggestion, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Column"),
    id: suggestionId,
    field: Field,
    column: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The file column's position from 0: what `match` takes" })
    ),
    heading: S.String.pipe(S.annotateKey({ description: "That file column's heading" })),
    by: SuggestionBy,
    confidence: SuggestionConfidence,
    score: suggestionScore,
    basis: suggestionBasis
  }).pipe(
    $I.annotate("ColumnSuggestion", {
      description: "A file column for a field no heading matched"
    })
  )
) {}

/**
 * A stored suggestion for something the fixed rules cannot settle; the person accepts or rejects it
 *
 * **Details**
 *
 * A stored suggestion for something the fixed rules cannot settle: a name for a row with none (`name`), a category
 * for a row whose category is not on the list (`category`), or a file column for a field no heading matched
 * (`column`). A model or a rule made it and the guard in Suggest.ts checked it before it was stored. It never
 * applies itself: a name or a category becomes a proposal in `review` that the person accepts or rejects, and a
 * column is offered for the person to match.
 * A scored model suggestion also carries the probability that its proposed fix is right.
 *
 * @see {@link Suggestion.Encoded} for the input alternatives including `Name.Encoded` and `Category.Encoded`
 * @category models
 */
export const Suggestion = SuggestionKind.mapMembers(() =>
  Tuple.make(NameSuggestion, CategorySuggestion, ColumnSuggestion)
).pipe(
  $I.annotate("Suggestion", {
    description: "A stored suggestion for something the fixed rules cannot settle; the person accepts or rejects it"
  }),
  S.toTaggedUnion("kind"),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)
export type Suggestion = typeof Suggestion.Type
export declare namespace Suggestion {
  /**
   * `Suggestion` on the wire.
   *
   * @see {@link Suggestion} for the schema that distinguishes the cases including `Name.Encoded` and `Category.Encoded`
   * @category models
   */
  export type Encoded = Name.Encoded | Category.Encoded | Column.Encoded
  /**
   * A proposed item name and the row it would change. See `Encoded` for the serialized fields.
   *
   * @category models
   */
  export namespace Name {
    /**
     * The `Name` case of `Suggestion` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Name"
      readonly id: string
      readonly rowId: string
      readonly rowNumber: number
      readonly from: string
      readonly to: string
      readonly by: SuggestionBy.Encoded
      readonly confidence: "Medium" | "Low"
      readonly score?: number
      readonly basis: ProposalEvidence.Encoded
    }
  }
  /**
   * A proposed category and the row it would change. See `Encoded` for the serialized fields.
   *
   * @category models
   */
  export namespace Category {
    /**
     * The `Category` case of `Suggestion` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Category"
      readonly id: string
      readonly rowId: string
      readonly rowNumber: number
      readonly from: string
      readonly to: string
      readonly by: SuggestionBy.Encoded
      readonly confidence: "Medium" | "Low"
      readonly score?: number
      readonly basis: ProposalEvidence.Encoded
    }
  }
  /**
   * A proposed match between a column heading and a catalog field. See `Encoded` for the serialized fields.
   *
   * @category models
   */
  export namespace Column {
    /**
     * The `Column` case of `Suggestion` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Column"
      readonly id: string
      readonly field: Field.Encoded
      readonly column: number
      readonly heading: string
      readonly by: SuggestionBy.Encoded
      readonly confidence: "Medium" | "Low"
      readonly score?: number
      readonly basis: ProposalEvidence.Encoded
    }
  }
}

const NewNameSuggestion = NameSuggestion.mapFields(Struct.omit(["id"])).pipe(
  $I.annotate("NewNameSuggestion", { description: "A name suggested for a row, before it is stored" })
)
const NewCategorySuggestion = CategorySuggestion.mapFields(Struct.omit(["id"])).pipe(
  $I.annotate("NewCategorySuggestion", { description: "A category suggested for a row, before it is stored" })
)
const NewColumnSuggestion = ColumnSuggestion.mapFields(Struct.omit(["id"])).pipe(
  $I.annotate("NewColumnSuggestion", { description: "A file column suggested for a field, before it is stored" })
)

/**
 * A suggestion before it is stored: everything but its id
 *
 * @see {@link NewSuggestion.Encoded} for suggestion records before an id is assigned
 * @category models
 */
export const NewSuggestion = SuggestionKind.mapMembers(() =>
  Tuple.make(NewNameSuggestion, NewCategorySuggestion, NewColumnSuggestion)
).pipe(
  $I.annotate("NewSuggestion", { description: "A suggestion before it is stored: everything but its id" }),
  S.toTaggedUnion("kind"),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)
export type NewSuggestion = typeof NewSuggestion.Type
export declare namespace NewSuggestion {
  /**
   * `NewSuggestion` written out: a {@link Suggestion} with no id.
   *
   * @see {@link NewSuggestion} for the schema that checks suggestion records before an id is assigned
   * @category models
   */
  export type Encoded =
    | Omit<Suggestion.Name.Encoded, "id">
    | Omit<Suggestion.Category.Encoded, "id">
    | Omit<Suggestion.Column.Encoded, "id">
}

/**
 * The field a suggestion is for: its own for a column, and the one its kind names for a row's cell.
 *
 * @category getters
 */
export const suggestionField = (suggestion: NewSuggestion): Field =>
  NewSuggestion.match(suggestion, {
    Name: (): Field => "name",
    Category: (): Field => "category",
    Column: (column) => column.field
  })

/**
 * A new suggestion as it is stored, with its id.
 *
 * @category constructors
 */
export const storedSuggestion = (input: { readonly id: SuggestionId; readonly made: NewSuggestion }): Suggestion =>
  NewSuggestion.match(input.made, {
    Name: (cell): Suggestion => NameSuggestion.make({ ...cell, id: input.id }),
    Category: (cell): Suggestion => CategorySuggestion.make({ ...cell, id: input.id }),
    Column: (column): Suggestion => ColumnSuggestion.make({ ...column, id: input.id })
  })

/**
 * A suggestion as the columns of `importSuggestion` hold it, decoded: a column suggestion has no row and a row's has
 * no column, and only a model's names one. The table stores an empty row id, and nulls, for those; its adapter
 * decodes them to none.
 *
 * @category models
 */
export type StoredSuggestionRow = {
  readonly id: SuggestionId
  readonly kind: SuggestionKind
  readonly rowId: O.Option<RowId>
  readonly rowNumber: O.Option<number>
  readonly field: Field
  readonly from: string
  readonly to: string
  readonly column: O.Option<number>
  readonly by: SuggestionByKind
  readonly model: O.Option<string>
  readonly confidence: SuggestionConfidence
  readonly score: O.Option<number>
  readonly basis: string | ProposalEvidence
}

/**
 * A suggestion as its table's columns: a column suggestion stores its heading as the value suggested.
 *
 * @category converting
 */
export const suggestionToStored = (suggestion: Suggestion) => {
  const shared = {
    id: suggestion.id,
    kind: suggestion.kind,
    field: suggestionField(suggestion),
    by: suggestion.by.kind,
    model: SuggestionBy.guards.Model(suggestion.by) ? O.some(suggestion.by.model) : O.none<string>(),
    confidence: suggestion.confidence,
    score: suggestion.score,
    basis: recordedEvidence(suggestion.basis)
  }
  return Suggestion.guards.Column(suggestion)
    ? {
        ...shared,
        rowId: O.none(),
        rowNumber: O.none(),
        from: "",
        to: suggestion.heading,
        column: O.some(suggestion.column)
      }
    : {
        ...shared,
        rowId: O.some(suggestion.rowId),
        rowNumber: O.some(suggestion.rowNumber),
        from: suggestion.from,
        to: suggestion.to,
        column: O.none()
      }
}

// A stored suggestion read as the wire would carry it: a row that breaks a rule written since (a model's name over
// 200 characters, a column before the first) gives none, not a failure.

/**
 * Decodes one stored suggestion. An incomplete row or invalid value yields none, so a bad row can be skipped
 * while the rest of the suggestions remain available.
 *
 * **Details**
 *
 * decision: 2026-12-01-stored-import-records-new-writes-checked-old-read-leniently
 *
 * @category converting
 */
export const suggestionFromStored = (row: StoredSuggestionRow): O.Option<Suggestion> => {
  const by: SuggestionBy.Encoded = row.model.pipe(
    O.filter((model) => row.by === "Model" && Str.isNonEmpty(model)),
    O.match({ onNone: () => ({ kind: "Rule" }), onSome: (model) => ({ kind: "Model", model }) })
  )
  const said = {
    id: row.id,
    by,
    confidence: row.confidence,
    ...R.getSomes({ score: row.score }),
    basis: typeof row.basis === "string" ? ProposalEvidence.cases.Legacy.make({ text: row.basis }) : row.basis
  }
  if (SuggestionKind.is.Column(row.kind)) {
    return O.flatMap(row.column, (column) =>
      Suggestion.decodeUnknownOption({ kind: "Column", field: row.field, column, heading: row.to, ...said })
    )
  }
  const { kind } = row
  return O.flatMap(O.all({ rowId: row.rowId, rowNumber: row.rowNumber }), ({ rowId, rowNumber }) =>
    Suggestion.decodeUnknownOption({ kind, rowId, rowNumber, from: row.from, to: row.to, ...said })
  )
}

// One of the listed categories, told by the category's own schema.
// A name as a model may propose it: no space before or after, and something in it.
const isProposableName = S.is(S.Trimmed.check(S.isNonEmpty(), S.isMaxLength(maxNameLength)))
// A cell that holds nothing but spaces, or nothing at all.
const isBlank = S.is(S.String.check(S.isPattern(/^\s*$/)))

/**
 * Whether a suggestion still fits its row: a name only for a row whose name is empty, at most 120 characters; a
 * category only one of the listed ones, for a row whose category is not listed. The guard asks before storing and
 * the review asks again before showing, so a stored row that no longer fits is never proposed.
 *
 * @category predicates
 */
export const suggestionFits = (input: {
  readonly kind: SuggestionKind
  readonly to: string
  readonly file: R.ReadonlyRecord<Field, string>
}): boolean =>
  SuggestionKind.match(input.kind, {
    Name: () => isBlank(input.file.name) && isProposableName(input.to),
    Category: () => Category.is(input.to) && !O.isSome(categoryFromWord(input.file.category)),
    Column: () => false
  })

/**
 * Where a stored suggestion applies: a field's column, or one row's name or category.
 *
 * **Details**
 *
 * An import keeps one suggestion for each place, so a second request stores nothing where one is kept.
 *
 * @category getters
 */
export const suggestionPlace = (suggestion: Suggestion): string =>
  Suggestion.match(suggestion, {
    Column: (column) => `:${column.field}`,
    Name: (cell) => `${cell.rowId}:name`,
    Category: (cell) => `${cell.rowId}:category`
  })
