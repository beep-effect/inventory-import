/**
 * WHAT THE TABLE ASSISTANT MAY ASK OF A TABLE, AND NOTHING MORE. A person types what they want to see; a model (or the
 * fixed rules) answers with a `ViewCommand`: sort, filter, search, show or hide a column, clear. The command changes
 * the person's own view of a table, never stored data. The one thing not to break: every column and operator in an
 * answer is checked against the catalog the request carried (`checkCommand`), and an answer that names anything else
 * is refused whole, with a sentence, never applied in part.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { operatorsFor } from "@inventory/catalog-contract/Assistant/View.read"
import { CatalogColumn } from "@inventory/catalog-contract/Assistant/values/CatalogColumn.value"
import { ColumnCatalog } from "@inventory/catalog-contract/Assistant/values/ColumnCatalog.value"
import { ColumnType } from "@inventory/catalog-contract/Assistant/values/ColumnType.value"
import {
  ClearChange,
  FilterChange,
  HideChange,
  SearchChange,
  ShowChange,
  SortChange,
  ViewChange,
  maxSearchText
} from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
import { ViewOperator } from "@inventory/catalog-contract/Assistant/values/ViewOperator.value"
const nothing = "so nothing was changed."
const quoted = (text: string) => `“${text}”`

const findColumn: {
  (id: string): (columns: ColumnCatalog) => O.Option<CatalogColumn>
  (columns: ColumnCatalog, id: string): O.Option<CatalogColumn>
} = dual(2, (columns: ColumnCatalog, id: string): O.Option<CatalogColumn> =>
  A.findFirst(columns, (column) => column.id === id)
)

const isNumber = (text: string) => O.isSome(Str.match(/^-?\d+(\.\d+)?$/)(Str.trim(text)))

const isSearchText = S.is(SearchChange.fields.text)

/** What a search past its length bound is refused with, whether the rules or a model asked for it. */
const searchTooLong = `A search can be at most ${maxSearchText} characters, ${nothing}`

/** What a search on a table without a search box is refused with. */
const noSearchBox = `This table has no search box; ask for a filter on a column instead, ${nothing}`

// A search by its `kind` alone: `ViewChange.guards.Search` checks the whole value, so a search past the length bound
// failed it and was refused as a column named “undefined” instead of with the length sentence.
const isSearch = ViewChange.isAnyOf(["Search"])

const checkedSearch: {
  (searchable: boolean): (value: string) => Result.Result<ViewChange, string>
  (value: string, searchable: boolean): Result.Result<ViewChange, string>
} = dual(2, (value: string, searchable: boolean): Result.Result<ViewChange, string> => {
  if (!searchable) return Result.fail(noSearchBox)
  const text = Str.trim(value)
  if (!isSearchText(text)) {
    return Result.fail(searchTooLong)
  }
  return Result.succeed(SearchChange.make({ text }))
})

const checkedFilter: {
  (column: CatalogColumn): (change: FilterChange) => Result.Result<ViewChange, string>
  (change: FilterChange, column: CatalogColumn): Result.Result<ViewChange, string>
} = dual(2, (change: FilterChange, column: CatalogColumn): Result.Result<ViewChange, string> => {
  const allowed =
    A.contains(column.operators, change.operator) && A.contains(operatorsFor[column.type], change.operator)
  if (!allowed) {
    return Result.fail(`${column.label} cannot be compared that way (${quoted(change.operator)}), ${nothing}`)
  }
  const needsNone = ViewOperator.is.isEmpty(change.operator) || ViewOperator.is.isNotEmpty(change.operator)
  if (needsNone) {
    return Result.succeed(Struct.assign(change, { values: [] }))
  }
  const head = A.head(change.values)
  if (O.isNone(head)) return Result.fail(`The filter on ${column.label} had nothing to compare with, ${nothing}`)
  if (ColumnType.is.Select(column.type)) {
    const spelled = Result.all(
      Iterable.map(change.values, (value) =>
        Result.fromOption(
          A.findFirst(column.values, (known) => Str.toLowerCase(known) === Str.toLowerCase(Str.trim(value))),
          () => `${quoted(value)} is not one of the values of ${column.label}, ${nothing}`
        )
      )
    )
    return Result.map(spelled, (values) => Struct.assign(change, { values: A.dedupe(values) }))
  }
  return checkedScalar({ column, change, value: head.value })
})

const checkedScalar = ({
  column,
  change,
  value
}: {
  readonly column: CatalogColumn
  readonly change: FilterChange
  readonly value: string
}): Result.Result<ViewChange, string> => {
  const first = Str.trim(value)
  if (ColumnType.is.Boolean(column.type) && first !== "true" && first !== "false") {
    return Result.fail(`${column.label} is yes or no, and the answer said ${quoted(first)}, ${nothing}`)
  }
  if (ColumnType.is.Number(column.type) && !isNumber(first)) {
    return Result.fail(`${column.label} is a number, and the answer said ${quoted(first)}, ${nothing}`)
  }
  return Result.succeed(Struct.assign(change, { values: [first] }))
}

const checkedColumn: {
  (column: CatalogColumn): (change: ViewChange) => Result.Result<ViewChange, string>
  (change: ViewChange, column: CatalogColumn): Result.Result<ViewChange, string>
} = dual(2, (change: ViewChange, column: CatalogColumn): Result.Result<ViewChange, string> => {
  if (ViewChange.guards.Sort(change)) {
    if (!column.sortable) return Result.fail(`The table cannot be ordered by ${column.label}, ${nothing}`)
    return Result.succeed(change)
  }
  if (!ViewChange.guards.Filter(change)) {
    if (ViewChange.guards.Hide(change) && !column.hideable) {
      return Result.fail(`${column.label} is always shown, ${nothing}`)
    }
    return Result.succeed(change)
  }
  return checkedFilter(change, column)
})

/**
 * Checks a command against the catalog the request carried and returns the changes to apply, with each list value
 * spelled as the table spells it. One unknown column, operator or value refuses the whole command with a sentence:
 * a view changed in part without saying so would be worse than one not changed.
 *
 * **Example** (Refuse a command that names a missing column)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { HideChange } from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
 * import { checkCommand } from "@inventory/catalog-domain/Assistant/TableView.rules"
 *
 * const checked = checkCommand({
 *   changes: [HideChange.make({ column: "vendor" })], columns: [], searchable: false
 * })
 * Result.isFailure(checked) && checked.failure
 * // => "The answer named a column this table does not have (“vendor”), so nothing was changed."
 * ```
 *
 * @category getters
 */
export const checkCommand = (input: {
  readonly changes: ReadonlyArray<ViewChange>
  readonly columns: ColumnCatalog
  readonly searchable: boolean
}): Result.Result<ReadonlyArray<ViewChange>, string> => {
  const check = (change: ViewChange): Result.Result<ViewChange, string> => {
    if (ViewChange.guards.Clear(change)) {
      return Result.succeed(change)
    }
    if (isSearch(change)) return checkedSearch(change.text, input.searchable)
    const found = findColumn(input.columns, change.column)
    if (O.isNone(found)) {
      return Result.fail(`The answer named a column this table does not have (${quoted(change.column)}), ${nothing}`)
    }
    return checkedColumn(change, found.value)
  }
  return Result.all(Iterable.map(input.changes, check))
}

// THE FIXED RULES. They read the plain cases with no model: "find the steel brackets", "sort by name descending",
// "hide the note", "show Added", "only Each", "only items we count" and "only preferred" (a yes-or-no column), "clear".
// Anything else is refused with a sentence that says what they read, so the person knows what to type without the model.

/**
 * What the rules read, said to the person when they cannot read a request.
 *
 * @category constants
 */
export const rulesRead =
  "Without the model the assistant reads “find …”, “sort by …”, “hide …”, “show …”, “only …” and “clear”, joined by “and”."

const clean = (text: string) => Str.trim(Str.replace(/[.!?]+$/, "")(Str.trim(Str.toLowerCase(text))))

const columnNamed: {
  (words: string): (columns: ColumnCatalog) => O.Option<CatalogColumn>
  (columns: ColumnCatalog, words: string): O.Option<CatalogColumn>
} = dual(2, (columns: ColumnCatalog, words: string): O.Option<CatalogColumn> => {
  const wanted = clean(Str.replace(/^the\s+/, "")(Str.replace(/\s+column$/, "")(words)))
  const plain = Str.replace(/s$/, "")(wanted)
  return A.findFirst(columns, (column) => {
    const label = Str.toLowerCase(column.label)
    const id = Str.toLowerCase(column.id)
    return label === wanted || id === wanted || label === plain || id === plain
  })
})

/** Whether a column's heading or id is these words: "Preferred", "Preferred?", "Preferred vendor" for "preferred". */
const headedBy: {
  (words: string): (column: CatalogColumn) => boolean
  (column: CatalogColumn, words: string): boolean
} = dual(2, (column: CatalogColumn, words: string): boolean => {
  const label = Str.replace(/[?:]+$/, "")(Str.toLowerCase(column.label))
  const id = Str.toLowerCase(column.id)
  return label === words || id === words || Str.startsWith(`${words} `)(label)
})

const yesWords = ["yes", "true", "y"]

/**
 * "only preferred", "only the preferred ones", "only not preferred", "non-preferred": a yes-or-no column named by its
 * heading (or its heading's first words), kept to its yes rows or, after "not" or "non", its no rows. A list column
 * whose values are Yes and No reads the same way. None when no such column has that name.
 */
const flagNamed: {
  (words: string): (columns: ColumnCatalog) => O.Option<ViewChange>
  (columns: ColumnCatalog, words: string): O.Option<ViewChange>
} = dual(2, (columns: ColumnCatalog, words: string): O.Option<ViewChange> => {
  const negated = O.isSome(Str.match(/^(?:not |non-|non )/)(words))
  const rest = Str.replace(/^(?:the )?(?:not |non-|non )?(?:the )?/, "")(words)
  // A noun after the name is the rows themselves ("preferred ones", "preferred links"): the name is what is left.
  const names = A.dedupe([rest, Str.replace(/\s+\w+$/, "")(rest), Str.replace(/s$/, "")(rest)])
  return A.findFirst(names, (name) => {
    if (Str.isEmpty(name)) return O.none()
    const flag = A.findFirst(
      columns,
      (column) => ColumnType.is.Boolean(column.type) && A.contains(column.operators, "eq") && headedBy(column, name)
    )
    if (O.isSome(flag)) {
      return O.some(
        FilterChange.make({
          column: flag.value.id,
          operator: "eq",
          values: [negated ? "false" : "true"]
        })
      )
    }
    const listed = A.findFirst(
      columns,
      (column) =>
        ColumnType.is.Select(column.type)
        && A.contains(column.operators, "inArray")
        && headedBy(column, name)
        && A.some(column.values, (value) => A.contains(yesWords, Str.toLowerCase(value)))
    )
    if (O.isSome(listed)) {
      const yes = A.filter(listed.value.values, (value) => A.contains(yesWords, Str.toLowerCase(value)))
      return O.some(
        FilterChange.make({
          column: listed.value.id,
          operator: negated ? "notInArray" : "inArray",
          values: yes
        })
      )
    }
    return O.none()
  })
})

const descending = /\s+(descending|desc|reversed|in reverse|high to low|largest first|z to a|newest first)$/
const ascending = /\s+(ascending|asc|low to high|smallest first|a to z|oldest first)$/

/**
 * The text a pattern's first group found in a clause, or none when the clause does not match it.
 */
const groupOf =
  (pattern: RegExp) =>
  (clause: string): O.Option<string> =>
    O.flatMap(Str.match(pattern)(clause), (found) => O.fromUndefinedOr(found[1]))

// "Find the steel brackets", "search for gaskets", "look for BRK-04": the words after go into the table's search box,
// which matches each of them in any order. A table without a search box refuses it in `checkCommand`.
const searchWords = (clause: string): O.Option<string> =>
  groupOf(/^(?:find|search(?: for)?|look for|look up)\s+(?:(?:all|every)\s+)?(?:the\s+)?(.+)$/)(clause)

const flagChange: {
  (columns: ColumnCatalog): (wanted: string) => O.Option<ViewChange>
  (wanted: string, columns: ColumnCatalog): O.Option<ViewChange>
} = dual(2, (wanted: string, columns: ColumnCatalog): O.Option<ViewChange> => {
  const flag = flagNamed(columns, wanted)
  if (O.isSome(flag)) return flag
  const valued = A.findFirst(
    columns,
    (column) =>
      ColumnType.is.Select(column.type)
      && A.contains(column.operators, "inArray")
      && A.some(column.values, (value) => Str.toLowerCase(value) === wanted)
  )
  return O.map(valued, (column): ViewChange =>
    FilterChange.make({
      column: column.id,
      operator: "inArray",
      values: A.filter(column.values, (value) => Str.toLowerCase(value) === wanted)
    })
  )
})

const askedFlag = (clause: string): O.Option<string> =>
  O.orElse(groupOf(/^(?:show |list )?(?:only )?(?:the )?(?:items|rows) (?:that )?we (\w+)$/)(clause), () =>
    groupOf(/^(?:show |keep )?(?:only|just) (.+)$/)(clause)
  )

const readClause: {
  (clause: string, columns: ColumnCatalog): O.Option<ViewChange>
  (columns: ColumnCatalog): (clause: string) => O.Option<ViewChange>
} = dual(2, (clause: string, columns: ColumnCatalog): O.Option<ViewChange> =>
  Match.value(clause).pipe(
    Match.when(
      (clause) =>
        /^(clear|reset)( all| everything| the view| it)?$/.test(clause) || /^show (all|everything)$/.test(clause),
      () => O.some(ClearChange.make({ what: "Everything" }))
    ),
    Match.whenFilter(
      Filter.fromPredicateOption(groupOf(/^(?:clear|reset) (?:the )?(filters?|sort|sorting|order|search|columns)$/)),
      (part) =>
        O.some(
          ClearChange.make({
            what: Str.startsWith("filter")(part)
              ? "Filters"
              : part === "search"
                ? "Search"
                : part === "columns"
                  ? "Columns"
                  : "Sorting"
          })
        )
    ),
    Match.whenFilter(
      Filter.fromPredicateOption(
        groupOf(/^(?:sort|order)(?: it| them| the items| items| the rows| rows| the table)? by (.+)$/)
      ),
      (rest) => {
        const desc = descending.test(rest)
        const named = Str.replace(ascending, "")(Str.replace(descending, "")(rest))
        return columnNamed(columns, named).pipe(
          O.filter((column) => column.sortable),
          O.map((column): ViewChange => SortChange.make({ column: column.id, direction: desc ? "Desc" : "Asc" }))
        )
      }
    ),
    Match.whenFilter(Filter.fromPredicateOption(groupOf(/^hide (.+)$/)), (name) =>
      columnNamed(columns, name).pipe(
        O.filter((column) => column.hideable),
        O.map((column): ViewChange => HideChange.make({ column: column.id }))
      )
    ),
    Match.whenFilter(
      Filter.fromPredicateOption((clause: string) =>
        O.flatMap(groupOf(/^show (.+)$/)(clause), (name) => columnNamed(columns, name))
      ),
      (column) => O.some(ShowChange.make({ column: column.id }))
    ),
    Match.whenFilter(Filter.fromPredicateOption(askedFlag), (wanted) => flagChange(wanted, columns)),
    Match.orElse(() => O.none())
  )
)

/**
 * Reads a request with the fixed rules: each part joined by "and", a comma or "then" must be one they read, or the
 * whole request is refused with the part they could not read. The answer goes through `checkCommand` like a model's.
 *
 * **Example** (Filter the preferred vendors)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { CatalogColumn } from "@inventory/catalog-contract/Assistant/values/CatalogColumn.value"
 * import { readByRules } from "@inventory/catalog-domain/Assistant/TableView.rules"
 *
 * const preferred = CatalogColumn.make({
 *   id: "preferred", label: "Preferred vendor", type: "Boolean", operators: ["eq"],
 *   values: [], sortable: true, hideable: true
 * })
 * const result = readByRules({ prompt: "only preferred", columns: [preferred], searchable: false })
 * const change = Result.isSuccess(result) ? result.success[0] : undefined
 *
 * change?.kind === "Filter" && [change.column, change.operator, change.values]
 * // => ["preferred", "eq", ["true"]]
 * ```
 *
 * **Example** (Sort and hide columns in one request)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { CatalogColumn } from "@inventory/catalog-contract/Assistant/values/CatalogColumn.value"
 * import { readByRules } from "@inventory/catalog-domain/Assistant/TableView.rules"
 *
 * const note = CatalogColumn.make({
 *   id: "note", label: "Note", type: "Text", operators: [], values: [], sortable: true, hideable: true
 * })
 * const name = CatalogColumn.make({ ...note, id: "name", label: "Name" })
 * const result = readByRules({
 *   prompt: "Sort by name descending and hide the note", columns: [name, note], searchable: false
 * })
 * const [sort, hide] = Result.isSuccess(result) ? result.success : []
 *
 * sort?.kind === "Sort" && [sort.column, sort.direction] // => ["name", "Desc"]
 * hide?.kind === "Hide" && hide.column // => "note"
 * ```
 *
 * @category converting
 */
export const readByRules = (input: {
  readonly prompt: string
  readonly columns: ColumnCatalog
  readonly searchable: boolean
}): Result.Result<ReadonlyArray<ViewChange>, string> => {
  const clauses = A.filter(
    A.map(Str.split(/\s*(?:,|;|\band then\b|\bthen\b|\band\b)\s*/)(clean(input.prompt)), clean),
    Str.isNonEmpty
  )
  if (A.isReadonlyArrayEmpty(clauses)) return Result.fail(`Type what you want to see. ${rulesRead}`)
  // Each clause read: a change, or the words of a search past its length bound (kept aside, so the change is only
  // ever built with its checks on). A clause the rules cannot read refuses the whole request.
  const read = Result.all(
    Iterable.map(clauses, (clause) =>
      O.match(searchWords(clause), {
        onSome: (text): Result.Result<Result.Result<ViewChange, string>, string> =>
          Result.succeed(isSearchText(text) ? Result.succeed(SearchChange.make({ text })) : Result.fail(text)),
        onNone: () =>
          readClause(clause, input.columns).pipe(
            Result.fromOption(() => `The rules could not read ${quoted(clause)}.`),
            Result.map(Result.succeed)
          )
      })
    )
  )
  if (Result.isFailure(read)) return Result.fail(read.failure)
  const tooLong = A.findFirstIndex(read.success, Result.isFailure)
  const changes = A.getSuccesses(read.success)
  if (O.isNone(tooLong)) return Result.succeed(changes)
  // Refused as `checkCommand` refuses it in its place: a change before it that it refuses first, then no search box,
  // then the length.
  return Result.flatMap(
    checkCommand({ changes: A.take(changes, tooLong.value), columns: input.columns, searchable: input.searchable }),
    () => Result.fail(input.searchable ? searchTooLong : noSearchBox)
  )
}
