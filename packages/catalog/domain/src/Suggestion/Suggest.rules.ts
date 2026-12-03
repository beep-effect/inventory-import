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
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Tuple from "effect/Tuple"

import { matchedColumn } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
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
import { Category, categories } from "@inventory/catalog-contract/values/Category.value"
import { Field, fieldLabels } from "@inventory/catalog-contract/values/Field.value"

import { isCategory } from "../Review/CellReading.rules.ts"
import { cellValue, filledAt, isBlank, nameFromDescription, wordsIn } from "../Review/CellRules.rules.ts"
import type { Review, ReviewedRow } from "../Review/Review.rules.ts"
import { plural } from "../Words.rules.ts"
import { SuggestAnswer } from "./values/SuggestAnswer.value.ts"

/**
 * The most rows of one kind a single request asks about; the rest wait for the next press.
 *
 * @category constants
 */
export const suggestCap = 20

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
    (s) => Suggestion.isAnyOf(["name", "category"])(s) && s.rowId === row.id && suggestionField(s) === field
  )
)

const open: {
  (kind: "missing" | "category", field: Field): (row: ReviewedRow) => boolean
  (row: ReviewedRow, kind: "missing" | "category", field: Field): boolean
} = dual(3, (row: ReviewedRow, kind: "missing" | "category", field: Field): boolean =>
  A.some(
    row.problems,
    (problem) => problem.kind === kind && O.contains(problem.field, field) && O.isNone(problem.proposal)
  )
)

/**
 * The questions and allowed categories sent to the suggestion model.
 *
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
  }).annotate({ identifier: "SuggestDigest", description: "Open questions about one import, sent to the model." })
) {}

export declare namespace SuggestDigest {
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
    (row) => open(row, "missing", "name") && !isBlank(row.file.description) && !has(source, row, "name")
  )
  const uncategorised = A.filter(rows, (row) => open(row, "category", "category") && !has(source, row, "category"))
  const unmatched = A.filter(
    source.review.mapping,
    (match) =>
      O.isNone(matchedColumn(match))
      && !A.some(source.suggestions, (s) => Suggestion.guards.column(s) && s.field === match.field)
  )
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
              A.map(A.getSomes(A.map(source.table.rows, (row) => filledAt(row, column.index))), Str.slice(0, 40))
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
  SuggestAnswer.make(
    {
      names: A.getSomes(
        A.map(input.rowsWithoutName, (row) =>
          O.map(nameFromDescription(row.description), (name) => ({ rowNumber: row.rowNumber, name }))
        )
      ),
      categories: [],
      columns: []
    },
    { disableChecks: true }
  )

/**
 * One answer the guard turned down, and why, in a sentence.
 *
 * @category models
 */
export class Refused extends S.Opaque<Refused, { readonly brand: unique symbol }>()(
  S.Struct({ what: S.String, why: S.String }).annotate({
    identifier: "Refused",
    description: "A model suggestion the guard turned down, and why."
  })
) {}
export declare namespace Refused {
  export interface Encoded {
    readonly what: string
    readonly why: string
  }
}

class ProposedName extends S.Opaque<ProposedName, { readonly brand: unique symbol }>()(
  S.Struct(Struct.omit(Suggestion.cases.name.fields, ["id"])).annotate({
    identifier: "ProposedName",
    description: "A name suggestion before a storage identity is assigned."
  })
) {}

class ProposedCategory extends S.Opaque<ProposedCategory, { readonly brand: unique symbol }>()(
  S.Struct(Struct.omit(Suggestion.cases.category.fields, ["id"])).annotate({
    identifier: "ProposedCategory",
    description: "A category suggestion before a storage identity is assigned."
  })
) {}

class ProposedColumn extends S.Opaque<ProposedColumn, { readonly brand: unique symbol }>()(
  S.Struct(Struct.omit(Suggestion.cases.column.fields, ["id"])).annotate({
    identifier: "ProposedColumn",
    description: "A column suggestion before a storage identity is assigned."
  })
) {}

/**
 * A checked suggestion before it receives its storage identity.
 *
 * @category models
 */
export const ProposedSuggestion = SuggestionKind.mapMembers(() =>
  Tuple.make(ProposedName, ProposedCategory, ProposedColumn)
).pipe(
  S.annotate({ identifier: "ProposedSuggestion", description: "A checked suggestion before storage." }),
  S.toTaggedUnion("kind")
)
export type ProposedSuggestion = typeof ProposedSuggestion.Type
export declare namespace ProposedSuggestion {
  export type Encoded =
    | Omit<Suggestion.Name.Encoded, "id">
    | Omit<Suggestion.Category.Encoded, "id">
    | Omit<Suggestion.Column.Encoded, "id">
}

const readSuggestedName = S.decodeResult(S.String.check(S.isMinLength(1), S.isMaxLength(maxNameLength)))

/**
 * Checks every answer before it is stored, and keeps only what the file supports: a name for a row that was asked
 * about, not empty and at most 120 characters; a category copied from the list of five; a column the file has and
 * nothing reads, for a field that has none. The confidence is set here from the file's rows and is never above
 * medium: a model's own rating is not asked for and would not be used. The basis is counted here too.
 *
 * @category getters
 * @example
 * guard({ source, answer: { names: [], categories: [{ rowNumber: 40, category: "widgets" }], columns: [] }, by: suggestedByModel("m") })
 * // { suggestions: [], refused: [{ what: 'Category "widgets" for row 40', why: "It is not one of the 5 categories." }] }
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

  const names = A.map(
    A.dedupeWith(input.answer.names, (a, b) => a.rowNumber === b.rowNumber),
    (entry): Judged => {
      const what = `Name "${Str.slice(0, 60)(entry.name)}" for row ${entry.rowNumber}`
      const row = O.filter(rowOf(entry.rowNumber), (found) =>
        A.some(asked.rowsWithoutName, (shown) => shown.rowNumber === found.rowNumber)
      )
      if (O.isNone(row)) return no(what, "It is not a row with an empty name and a description.")
      const name = readSuggestedName(entry.name)
      if (Result.isFailure(name)) {
        return no(
          what,
          Str.isEmpty(entry.name)
            ? "It is empty."
            : `It is ${entry.name.length} characters long. A name has at most ${maxNameLength}.`
        )
      }
      const to = name.success
      if (!suggestionFits({ kind: "name", to, file: row.value.file })) return no(what, "The row has a name.")
      const description = cellValue(row.value.file.description)
      const told = wordsIn(description)
      // Medium only when every word of the name is a word of the description: then it says nothing the file does not.
      const drawn = SuggestionBy.guards.model(by) && A.every(wordsIn(to), (word) => A.contains(told, word))
      return Result.succeed(
        ProposedName.make({
          rowId: row.value.id,
          rowNumber: row.value.rowNumber,
          from: row.value.file.name,
          to,
          by,
          confidence: drawn ? "medium" : "low",
          basis: (SuggestionBy.guards.rule(by)
            ? ProposalEvidence.cases.NameFirstWords
            : drawn
              ? ProposalEvidence.cases.NameFromDescription
              : ProposalEvidence.cases.NameOtherWords
          ).make({ row: row.value.rowNumber, description: Str.slice(0, 200)(description) })
        })
      )
    }
  )

  const cats = A.map(
    A.dedupeWith(input.answer.categories, (a, b) => a.rowNumber === b.rowNumber),
    (entry): Judged => {
      const what = `Category "${Str.slice(0, 60)(entry.category)}" for row ${entry.rowNumber}`
      const row = O.filter(rowOf(entry.rowNumber), (found) =>
        A.some(asked.rowsWithoutCategory, (shown) => shown.rowNumber === found.rowNumber)
      )
      if (O.isNone(row)) return no(what, "It is not a row whose category is off the list.")
      const to = entry.category
      if (!S.is(Category)(to) || !suggestionFits({ kind: "category", to, file: row.value.file })) {
        return no(what, `It is not one of the ${categories.length} categories.`)
      }
      // The evidence a person would look at: the other rows whose name starts with the same word, and what they say.
      const first = A.head(wordsIn(row.value.values.name))
      const kin = A.filter(
        rows,
        (other) =>
          other.id !== row.value.id
          && O.exists(first, (word) => O.exists(A.head(wordsIn(other.values.name)), (theirs) => theirs === word))
          && isCategory(other.values.category)
      )
      const agree = A.filter(kin, (other) => other.values.category === to).length
      const written = cellValue(row.value.file.category)
      return Result.succeed(
        ProposedCategory.make({
          rowId: row.value.id,
          rowNumber: row.value.rowNumber,
          from: row.value.file.category,
          to: to,
          by,
          confidence: kin.length >= 2 && agree * 2 > kin.length ? "medium" : "low",
          basis:
            O.isNone(first) || A.isReadonlyArrayEmpty(kin)
              ? ProposalEvidence.cases.CategoryNoPeers.make({
                  written,
                  row: row.value.rowNumber,
                  count: categories.length
                })
              : ProposalEvidence.cases.CategoryPeers.make({
                  written,
                  row: row.value.rowNumber,
                  count: categories.length,
                  agree,
                  peers: kin.length,
                  first: first.value,
                  to
                })
        })
      )
    }
  )

  const columns = A.map(
    A.dedupeWith(input.answer.columns, (a, b) => a.field === b.field),
    (entry): Judged => {
      const what = `Column "${Str.slice(0, 60)(entry.heading)}" for ${entry.field}`
      const field = entry.field
      if (!S.is(Field)(field) || !A.some(asked.fieldsWithoutColumn, (open) => open.field === field)) {
        return no(what, "That field already has a column, or is not a field.")
      }
      const column = A.findFirst(source.review.unusedColumns, (candidate) => candidate.label === entry.heading)
      if (O.isNone(column)) return no(what, "That heading is not in the file, or a field already reads it.")
      const examples = O.match(
        A.findFirst(asked.unusedHeadings, (heading) => heading.heading === Str.slice(0, 80)(entry.heading)),
        { onNone: A.empty<string>, onSome: (heading) => heading.examples }
      )
      const total = source.review.counts.fileRows
      const evidence = { fieldLabel: field, heading: column.value.label, filled: column.value.filled, rows: total }
      return Result.succeed(
        ProposedColumn.make({
          field: field,
          column: column.value.index,
          heading: column.value.label,
          by,
          confidence: column.value.filled * 2 > total ? "medium" : "low",
          basis: A.isReadonlyArrayEmpty(examples)
            ? ProposalEvidence.cases.ColumnEvidence.make(evidence)
            : ProposalEvidence.cases.ColumnExamples.make({ ...evidence, examples })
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
 * What a request for suggestions did, in past-tense lines with real counts, for the person: what was suggested,
 * what the guard turned down, and what the rules left for them.
 *
 * @category formatting
 * @example suggestLines({ made, refused: 0, asked, by: "model" }) // ["Suggested 2 names", "Suggested 2 categories"]
 */
export const suggestLines = (input: {
  readonly made: ReadonlyArray<NewSuggestion>
  readonly refused: number
  readonly asked: SuggestDigest
  readonly by: SuggestionByKind
}): ReadonlyArray<string> => {
  const count = (kind: SuggestionKind): number => A.countBy(input.made, NewSuggestion.isAnyOf([kind]))
  const made = [
    { n: count("name"), words: ["name", "names"] as const, from: " from the description" },
    { n: count("category"), words: ["category", "categories"] as const, from: "" },
    { n: count("column"), words: ["column", "columns"] as const, from: "" }
  ]
  const lines = A.map(
    A.filter(made, (entry) => entry.n > 0),
    (entry) =>
      `Suggested ${plural(entry.n, entry.words[0], entry.words[1])}${SuggestionByKind.is.rule(input.by) ? entry.from : ""}`
  )
  const left = input.asked.rowsWithoutCategory.length - count("category")
  return [
    ...(A.isReadonlyArrayEmpty(lines) ? ["Suggested nothing: there was nothing left to suggest from"] : lines),
    ...(input.refused > 0
      ? [`Turned down ${plural(input.refused, "suggestion", "suggestions")} that did not pass the checks`]
      : []),
    ...(SuggestionByKind.is.rule(input.by) && left > 0
      ? [`Left ${plural(left, "category", "categories")} for you: a rule does not guess a category`]
      : [])
  ]
}

/**
 * Whether the review offers "Suggest fixes": when some row cannot be imported as written, or when a file column
 * matched no field while a field still has no column (the one thing a suggestion can do about a heading). A file
 * whose every field has a column is not offered it for a column nobody reads: there would be nothing to suggest.
 *
 * @category predicates
 * @example offersSuggestions({ cannot: 0, mapping, unusedColumns: [{ index: 1, letter: "B", label: "Min level", filled: 16 }] })
 * // true when `mapping` has a field with no column
 */
export const offersSuggestions = (
  review: Pick<Review, "mapping" | "unusedColumns"> & { readonly cannot: number }
): boolean =>
  review.cannot > 0
  || (A.isReadonlyArrayNonEmpty(review.unusedColumns)
    && A.some(review.mapping, (match) => O.isNone(matchedColumn(match))))
