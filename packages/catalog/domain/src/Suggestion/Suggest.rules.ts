/**
 * "Suggest what the rules cannot": what is sent to a model about an import, and the guard on what comes back. Three
 * kinds only: a name for a row with an empty name, from its description; a category for a row whose category is not
 * one of the listed ones, from the item's name and description; a file column for a field no heading matched. The
 * one thing a reader must not break: every answer, a model's or a rule's, passes `guard` before it is stored, and
 * the guard, never the model, sets the confidence (medium at most) and writes the evidence from the file's own rows.
 * Nothing here changes a row: a suggestion is a proposal the person accepts or rejects in the review.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Tuple from "effect/Tuple"

import { matchedColumn } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { ProblemKindId } from "@inventory/catalog-contract/Import/values/ProblemKindId.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { SuggestionLine } from "@inventory/catalog-contract/Import/values/SuggestionLine.value"
import { maxNameLength } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { NewSuggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import {
  Suggestion,
  suggestionField,
  suggestionFits
} from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { SuggestionBy, SuggestionByKind } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { SuggestionKind } from "@inventory/catalog-contract/Suggestion/values/SuggestionKind.value"
import {
  Category,
  categories,
  categoryFromWord,
  categoryWords
} from "@inventory/catalog-contract/values/Category.value"
import { Field, fieldLabels } from "@inventory/catalog-contract/values/Field.value"

import { isCategory } from "../Review/CellReading.rules.ts"
import { cellValue, filledAt, isBlank, nameFromDescription, wordsIn } from "../Review/CellRules.rules.ts"
import type { Review, ReviewedRow } from "../Review/Review.rules.ts"
import { $I } from "../internal/identity.ts"
import { SuggestAnswer } from "./values/SuggestAnswer.value.ts"

/**
 * The most rows of one kind a single request asks about; the rest wait for the next press.
 *
 * @category constants
 */
export const suggestCap = 20

/**
 * How long after a press of Suggest fixes a pass that never reported back is ended, so the person can press again.
 *
 * @category constants
 */
export const passEndsAfter: Duration.Duration = Duration.minutes(10)

/**
 * The import as the suggestions see it: the staged file, its review as it stands, and what was suggested before.
 *
 * @category models
 */
export type SuggestSource = {
  readonly table: StagedTable
  readonly review: Review
  readonly suggestions: ReadonlyArray<Suggestion>
}

const has: {
  (row: ReviewedRow, field: Field): (source: SuggestSource) => boolean
  (source: SuggestSource, row: ReviewedRow, field: Field): boolean
} = dual(3, (source: SuggestSource, row: ReviewedRow, field: Field): boolean =>
  A.some(
    source.suggestions,
    (s) => Suggestion.isAnyOf(["Name", "Category"])(s) && s.rowId === row.id && suggestionField(s) === field
  )
)

const open: {
  (kind: "Missing" | "Category", field: Field): (row: ReviewedRow) => boolean
  (row: ReviewedRow, kind: "Missing" | "Category", field: Field): boolean
} = dual(3, (row: ReviewedRow, kind: "Missing" | "Category", field: Field): boolean =>
  A.some(
    row.problems,
    (problem) => ProblemKindId.is[kind](problem.kind) && O.contains(problem.field, field) && O.isNone(problem.proposal)
  )
)

/**
 * Open questions about one import, sent to the model.
 *
 * **Details**
 *
 * The questions and allowed categories sent to the suggestion model.
 *
 * @see {@link SuggestDigest.Encoded} for fields such as `rowsWithoutName` and `rowsWithoutCategory`
 * @category models
 */
export class SuggestDigest extends S.Opaque<SuggestDigest, { readonly brand: unique symbol }>()(
  S.Struct({
    rowsWithoutName: S.Array(S.Struct({ rowNumber: S.Int, sku: S.String, description: S.String, category: S.String })),
    rowsWithoutCategory: S.Array(
      S.Struct({ rowNumber: S.Int, written: S.String, name: S.String, description: S.String })
    ),
    categories: S.Array(Category),
    fieldsWithoutColumn: S.Array(S.Struct({ field: Field, label: S.String })),
    unusedHeadings: S.Array(S.Struct({ heading: S.String, filled: S.Natural, examples: S.Array(S.String) }))
  }).pipe($I.annotate("SuggestDigest", { description: "Open questions about one import, sent to the model." }))
) {
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
  )
}

export declare namespace SuggestDigest {
  /**
   * The `SuggestDigest` shape as it is encoded.
   *
   * @see {@link SuggestDigest} for the schema that checks fields such as `rowsWithoutName` and `rowsWithoutCategory`
   * @category models
   */
  export interface Encoded {
    readonly rowsWithoutName: ReadonlyArray<{
      readonly rowNumber: number
      readonly sku: string
      readonly description: string
      readonly category: string
    }>
    readonly rowsWithoutCategory: ReadonlyArray<{
      readonly rowNumber: number
      readonly written: string
      readonly name: string
      readonly description: string
    }>
    readonly categories: ReadonlyArray<Category.Encoded>
    readonly fieldsWithoutColumn: ReadonlyArray<{ readonly field: Field.Encoded; readonly label: string }>
    readonly unusedHeadings: ReadonlyArray<{
      readonly heading: string
      readonly filled: number
      readonly examples: ReadonlyArray<string>
    }>
  }
}

/**
 * What a model is sent instead of the file: the few rows it must answer for, each with only the cells that bear on
 * the answer, the list a category must come from, and the fields and headings left without a match. Rows that
 * already have a suggestion, are left out or are settled are not in it, so asking twice asks nothing twice. A row
 * with no name and no description is not in it either: there is nothing to suggest a name from.
 *
 * @category getters
 */
export const digest = (source: SuggestSource): SuggestDigest => {
  const rows = source.review.rows
  const nameless = A.filter(
    rows,
    (row) => open(row, "Missing", "name") && !isBlank(row.file.description) && !has(source, row, "name")
  )
  const uncategorised = A.filter(rows, (row) => open(row, "Category", "category") && !has(source, row, "category"))
  const unmatched = A.filter(
    source.review.mapping,
    (match) =>
      O.isNone(matchedColumn(match))
      && !A.some(source.suggestions, (s) => Suggestion.guards.Column(s) && s.field === match.field)
  )
  const totals = HashSet.fromIterable(source.review.totalRows)
  const dataRows = A.filter(source.table.rows, (row) => !HashSet.has(totals, row.rowNumber))
  return SuggestDigest.make({
    rowsWithoutName: A.map(A.take(nameless, suggestCap), (row) => ({
      rowNumber: row.rowNumber,
      sku: Str.slice(0, 40)(cellValue(row.file.sku)),
      description: Str.slice(0, 200)(cellValue(row.file.description)),
      category: Str.slice(0, 40)(row.values.category)
    })),
    rowsWithoutCategory: A.map(A.take(uncategorised, suggestCap), (row) => ({
      rowNumber: row.rowNumber,
      written: Str.slice(0, 60)(cellValue(row.file.category)),
      name: Str.slice(0, 120)(cellValue(row.values.name)),
      description: Str.slice(0, 200)(cellValue(row.file.description))
    })),
    categories,
    fieldsWithoutColumn: A.map(unmatched, (match) => ({ field: match.field, label: fieldLabels[match.field] })),
    unusedHeadings: A.isReadonlyArrayEmpty(unmatched)
      ? []
      : A.map(A.take(source.review.unusedColumns, 30), (column) => ({
          heading: Str.slice(0, 80)(column.label),
          filled: column.filled,
          examples: A.take(
            A.dedupe(
              A.map(
                A.filterMap(
                  dataRows,
                  Filter.fromPredicateOption((row) => filledAt(row, column.index))
                ),
                Str.slice(0, 40)
              )
            ),
            3
          )
        }))
  })
}

/**
 * How many questions a digest holds: with none, nobody is asked.
 *
 * @category getters
 */
export const questions = (input: SuggestDigest): number =>
  input.rowsWithoutName.length
  + input.rowsWithoutCategory.length
  + (A.isReadonlyArrayEmpty(input.unusedHeadings) ? 0 : input.fieldsWithoutColumn.length)

/**
 * The fixed rules' own answer, for when no model can be asked: a name from each description, and nothing else. A
 * rule does not guess a category or a column.
 *
 * @category getters
 */
export const answerByRules = (input: SuggestDigest): SuggestAnswer =>
  SuggestAnswer.make({
    names: A.filterMap(
      input.rowsWithoutName,
      Filter.fromPredicateOption((row) =>
        O.map(nameFromDescription(row.description), (name) => ({ rowNumber: row.rowNumber, name }))
      )
    ),
    categories: [],
    columns: []
  })

/**
 * A model suggestion the guard turned down, and why.
 *
 * **Details**
 *
 * One answer the guard turned down, and why, in a sentence.
 *
 * @see {@link Refused.Encoded} for the `what` and `why` fields
 * @category models
 */
export class Refused extends S.Opaque<Refused, { readonly brand: unique symbol }>()(
  S.Struct({ what: S.String, why: S.String }).pipe(
    $I.annotate("Refused", {
      description: "A model suggestion the guard turned down, and why."
    })
  )
) {}
export declare namespace Refused {
  /**
   * The `Refused` shape as it is encoded.
   *
   * @see {@link Refused} for the schema that checks the `what` and `why` fields
   * @category models
   */
  export interface Encoded {
    readonly what: string
    readonly why: string
  }
}

class ProposedName extends S.Opaque<ProposedName, { readonly brand: unique symbol }>()(
  S.Struct(Struct.omit(Suggestion.cases.Name.fields, ["id"])).pipe(
    $I.annotate("ProposedName", {
      description: "A name suggestion before a storage identity is assigned."
    })
  )
) {}

class ProposedCategory extends S.Opaque<ProposedCategory, { readonly brand: unique symbol }>()(
  S.Struct(Struct.omit(Suggestion.cases.Category.fields, ["id"])).pipe(
    $I.annotate("ProposedCategory", {
      description: "A category suggestion before a storage identity is assigned."
    })
  )
) {}

class ProposedColumn extends S.Opaque<ProposedColumn, { readonly brand: unique symbol }>()(
  S.Struct(Struct.omit(Suggestion.cases.Column.fields, ["id"])).pipe(
    $I.annotate("ProposedColumn", {
      description: "A column suggestion before a storage identity is assigned."
    })
  )
) {}

/**
 * A checked suggestion before storage.
 *
 * **Details**
 *
 * A checked suggestion before it receives its storage identity.
 *
 * @see {@link ProposedSuggestion.Encoded} for the name, category and column suggestions before storage assigns an id
 * @category models
 */
export const ProposedSuggestion = SuggestionKind.mapMembers(() =>
  Tuple.make(ProposedName, ProposedCategory, ProposedColumn)
).pipe(
  $I.annotate("ProposedSuggestion", { description: "A checked suggestion before storage." }),
  S.toTaggedUnion("kind")
)
export type ProposedSuggestion = typeof ProposedSuggestion.Type
export declare namespace ProposedSuggestion {
  /**
   * The `ProposedSuggestion` shape as it is encoded.
   *
   * @see {@link ProposedSuggestion} for the schema that checks the name, category and column suggestions before storage assigns an id
   * @category models
   */
  export type Encoded =
    | Omit<Suggestion.Name.Encoded, "id">
    | Omit<Suggestion.Category.Encoded, "id">
    | Omit<Suggestion.Column.Encoded, "id">
}

const SuggestedName = S.String.check(S.isMinLength(1), S.isMaxLength(maxNameLength)).pipe(
  withStatics((schema) => ({ decodeResult: S.decodeResult(schema) }))
)
type SuggestedName = typeof SuggestedName.Type
declare namespace SuggestedName {
  /** A suggested name as text, before the length check. */
  export type Encoded = string
}

/**
 * Checks every answer before it is stored, and keeps only what the file supports: a name for a row that was asked
 * about, not empty and at most 120 characters; a category copied from the list of five; a column the file has and
 * nothing reads, for a field that has none. The confidence is set here from the file's rows and is never above
 * medium: a model's own rating is not asked for and would not be used. The basis is counted here too.
 *
 * **Example** (Refuse a made-up category before saving suggestions)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
 * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
 * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
 * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
 * import { noHistory, review } from "@inventory/catalog-domain/Review/Review.rules"
 * import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
 * import { SuggestAnswer } from "@inventory/catalog-domain/Suggestion/values/SuggestAnswer.value"
 * import { suggestedByModel } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
 * import { guard } from "@inventory/catalog-domain/Suggestion/Suggest.rules"
 *
 * const table = StagedTable.make({
 *   fileName: "items.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
 *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "category" })],
 *   rows: [StagedRow.make({ rowNumber: 40, cells: [StagedCell.make({ text: "widgets", shown: O.none() })] })]
 * })
 * const current = review({ table, ...noHistory, choices: [], storedItems: [], decisions: {}, formatters: englishReviewFormatters })
 * const answer = SuggestAnswer.make({ names: [], categories: [{ rowNumber: 40, category: "widgets" }], columns: [] })
 * const checked = guard({ source: { table, review: current, suggestions: [] }, answer, by: suggestedByModel("example") })
 *
 * checked.suggestions // => []
 * checked.refused[0]?.why // => "It is not one of the 5 categories."
 * ```
 *
 * @category getters
 */
export const guard = (input: {
  readonly source: SuggestSource
  readonly answer: SuggestAnswer
  readonly by: SuggestionBy
}): { readonly suggestions: ReadonlyArray<ProposedSuggestion>; readonly refused: ReadonlyArray<Refused> } => {
  const { source, by } = input
  const asked = digest(source)
  const rows = source.review.rows
  const rowOf = (rowNumber: number): O.Option<ReviewedRow> => A.findFirst(rows, (row) => row.rowNumber === rowNumber)
  type Judged = Result.Result<ProposedSuggestion, Refused>
  const no: {
    (why: string): (what: string) => Judged
    (what: string, why: string): Judged
  } = dual(2, (what: string, why: string): Judged => Result.fail(Refused.make({ what, why })))

  /** A name that passed the guard, proposed with how much of it the row's description says. */
  const proposedName = (named: { readonly row: ReviewedRow; readonly to: SuggestedName }): ProposedName => {
    const { row, to } = named
    const description = cellValue(row.file.description)
    const told = wordsIn(description)
    // Medium only when every word of the name is a word of the description: then it says nothing the file does not.
    const drawn = SuggestionBy.guards.Model(by) && A.every(wordsIn(to), (word) => A.contains(told, word))
    return ProposedName.make({
      rowId: row.id,
      rowNumber: row.rowNumber,
      from: row.file.name,
      to,
      by,
      confidence: drawn ? "Medium" : "Low",
      basis: (SuggestionBy.guards.Rule(by)
        ? ProposalEvidence.cases.NameFirstWords
        : drawn
          ? ProposalEvidence.cases.NameFromDescription
          : ProposalEvidence.cases.NameOtherWords
      ).make({ row: row.rowNumber, description: Str.slice(0, 200)(description) })
    })
  }

  /** A category that passed the guard, proposed with what the rows whose name starts the same way say. */
  const proposedCategory = (pick: {
    readonly row: ReviewedRow
    readonly picked: Category
    readonly to: string
  }): ProposedCategory => {
    const { row, picked, to } = pick
    // The evidence a person would look at: the other rows whose name starts with the same word, and what they say.
    const first = A.head(wordsIn(row.values.name))
    const kin = A.filter(
      rows,
      (other) =>
        other.id !== row.id
        && O.exists(first, (word) => O.exists(A.head(wordsIn(other.values.name)), (theirs) => theirs === word))
        && isCategory(other.values.category)
    )
    const agree = A.filter(kin, (other) => other.values.category === to).length
    const written = cellValue(row.file.category)
    return ProposedCategory.make({
      rowId: row.id,
      rowNumber: row.rowNumber,
      from: row.file.category,
      to: picked,
      by,
      confidence: kin.length >= 2 && agree * 2 > kin.length ? "Medium" : "Low",
      basis:
        O.isNone(first) || A.isReadonlyArrayEmpty(kin)
          ? ProposalEvidence.cases.CategoryNoPeers.make({
              written,
              row: row.rowNumber,
              count: categories.length
            })
          : ProposalEvidence.cases.CategoryPeers.make({
              written,
              row: row.rowNumber,
              count: categories.length,
              agree,
              peers: kin.length,
              first: first.value,
              to
            })
    })
  }

  const names = A.map(
    A.dedupeWith(input.answer.names, (a, b) => a.rowNumber === b.rowNumber),
    (entry): Judged => {
      const what = `Name "${Str.slice(0, 60)(entry.name)}" for row ${entry.rowNumber}`
      const row = O.filter(rowOf(entry.rowNumber), (found) =>
        A.some(asked.rowsWithoutName, (shown) => shown.rowNumber === found.rowNumber)
      )
      if (O.isNone(row)) return no(what, "It is not a row with an empty name and a description.")
      const name = SuggestedName.decodeResult(entry.name)
      if (Result.isFailure(name)) {
        return no(
          what,
          Str.isEmpty(entry.name)
            ? "It is empty."
            : `It is ${entry.name.length} characters long. A name has at most ${maxNameLength}.`
        )
      }
      const to = name.success
      if (!suggestionFits({ kind: "Name", to, file: row.value.file })) return no(what, "The row has a name.")
      return Result.succeed(proposedName({ row: row.value, to }))
    }
  )

  const cats = A.map(
    A.dedupeWith(input.answer.categories, (a, b) => a.rowNumber === b.rowNumber),
    (entry): Judged => {
      const picked = Category.is(entry.category) ? O.some(entry.category) : categoryFromWord(entry.category)
      const to = O.match(picked, { onNone: () => entry.category, onSome: (category) => categoryWords[category] })
      const what = `Category "${Str.slice(0, 60)(to)}" for row ${entry.rowNumber}`
      const row = O.filter(rowOf(entry.rowNumber), (found) =>
        A.some(asked.rowsWithoutCategory, (shown) => shown.rowNumber === found.rowNumber)
      )
      if (O.isNone(row)) return no(what, "It is not a row whose category is off the list.")
      if (O.isNone(picked) || !suggestionFits({ kind: "Category", to: picked.value, file: row.value.file })) {
        return no(what, `It is not one of the ${categories.length} categories.`)
      }
      return Result.succeed(proposedCategory({ row: row.value, picked: picked.value, to }))
    }
  )

  const columns = A.map(
    A.dedupeWith(input.answer.columns, (a, b) => a.field === b.field),
    (entry): Judged => {
      const what = `Column "${Str.slice(0, 60)(entry.heading)}" for ${entry.field}`
      const field = entry.field
      if (!Field.is(field) || !A.some(asked.fieldsWithoutColumn, (open) => open.field === field)) {
        return no(what, "That field already has a column, or is not a field.")
      }
      const unused = source.review.unusedColumns
      const position = A.findFirstIndex(unused, (candidate) => candidate.label === entry.heading)
      const matched = O.flatMap(position, (index) => O.map(A.get(unused, index), (column) => ({ index, column })))
      if (O.isNone(matched)) return no(what, "That heading is not in the file, or a field already reads it.")
      const { index, column } = matched.value
      const examples = O.match(A.get(asked.unusedHeadings, index), {
        onNone: A.empty<string>,
        onSome: (heading) => heading.examples
      })
      const total = source.review.counts.fileRows
      const evidence = { fieldLabel: field, heading: column.label, filled: column.filled, rows: total }
      return Result.succeed(
        ProposedColumn.make({
          field: field,
          column: column.index,
          heading: column.label,
          by,
          confidence: column.filled * 2 > total ? "Medium" : "Low",
          basis: A.isReadonlyArrayNonEmpty(examples)
            ? ProposalEvidence.cases.ColumnExamples.make({ ...evidence, examples })
            : ProposalEvidence.cases.ColumnEvidence.make(evidence)
        })
      )
    }
  )

  const judged = [...names, ...cats, ...columns]
  return {
    suggestions: A.filterMap(judged, (entry) => entry),
    refused: A.filterMap(judged, Result.flip)
  }
}

/**
 * The lines for what a request made, kind by kind, each only when it made one: the names (worded for the rules when
 * they made them), the categories and the columns; one line saying it made none otherwise.
 */
const madeLines = (made: {
  readonly names: number
  readonly categories: number
  readonly columns: number
  readonly byRules: boolean
}): A.NonEmptyReadonlyArray<SuggestionLine> => {
  const c = SuggestionLine.cases
  const nameLine = made.byRules ? c.NamesFromDescription : c.Names
  const lines: ReadonlyArray<SuggestionLine> = [
    ...(made.names > 0 ? [nameLine.make({ count: made.names })] : []),
    ...(made.categories > 0 ? [c.Categories.make({ count: made.categories })] : []),
    ...(made.columns > 0 ? [c.Columns.make({ count: made.columns })] : [])
  ]
  return A.isReadonlyArrayNonEmpty(lines) ? lines : A.of(c.NoSuggestions.make({}))
}

/**
 * What the request made, what the guard refused, and which categories the fixed rules left for the person.
 *
 * @category getters
 */
export const suggestLines = (input: {
  readonly made: ReadonlyArray<NewSuggestion>
  readonly refused: number
  readonly asked: SuggestDigest
  readonly by: SuggestionByKind
}): A.NonEmptyReadonlyArray<SuggestionLine> => {
  const count = (kind: SuggestionKind): number => A.countBy(input.made, NewSuggestion.isAnyOf([kind]))
  const names = count("Name")
  const categories = count("Category")
  const columns = count("Column")
  const byRules = SuggestionByKind.is.Rule(input.by)
  const c = SuggestionLine.cases
  const result = madeLines({ names, categories, columns, byRules })
  const left = input.asked.rowsWithoutCategory.length - categories
  return [
    ...result,
    ...(input.refused > 0 ? [c.Refused.make({ count: input.refused })] : []),
    ...(byRules && left > 0 ? [c.CategoriesLeft.make({ count: left })] : [])
  ]
}

/**
 * Whether the review offers "Suggest fixes": when some row cannot be imported as written, or when a file column
 * matched no field while a field still has no column (the one thing a suggestion can do about a heading). A file
 * whose every field has a column is not offered it for a column nobody reads: there would be nothing to suggest.
 *
 * **Example** (Offer help for an unmatched field when a spare column holds data)
 *
 * ```ts
 * import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
 * import { UnusedColumn } from "@inventory/catalog-contract/Import/values/UnusedColumn.value"
 * import { offersSuggestions } from "@inventory/catalog-domain/Suggestion/Suggest.rules"
 *
 * const mapping = [ColumnMatch.cases.None.make({ field: "reorderPoint" })]
 * const unusedColumns = [UnusedColumn.make({ index: 1, letter: "B", label: "Min level", filled: 16 })]
 * offersSuggestions({ cannot: 0, mapping, unusedColumns }) // => true
 * offersSuggestions({ cannot: 0, mapping, unusedColumns: [] }) // => false
 * ```
 *
 * @category predicates
 */
export const offersSuggestions = (
  review: Pick<Review, "mapping" | "unusedColumns"> & { readonly cannot: number }
): boolean =>
  review.cannot > 0
  || (A.isReadonlyArrayNonEmpty(review.unusedColumns)
    && A.some(review.mapping, (match) => O.isNone(matchedColumn(match))))
import { withStatics } from "@beep/schema/SchemaUtils"
