/**
 * The review of a file of inventory items: one pure function that turns the staged table, the column choices and the
 * person's decisions into rows that are ready, need a decision, cannot be imported as written, are left out or are
 * already there. The screen and the commit both call `review`, so the server can never write a row the screen
 * refused. The one thing a reader must not break: nothing here changes a value without saying so. A different reading
 * of a cell is in force only through a decision the person made or, with `ruleFixes` set to "apply", through a
 * form-only rule with one reading (spaces, capitals, a "$", yes for true), which is listed as a change, counted in
 * `fixed` and undone by one decision.
 *
 * Each rule is one kind of problem (`problemKinds`), one check (`fault`) and at most one proposal (`proposeFor`).
 */
import { LiteralKit } from "@beep/schema/LiteralKit"
import { StagedRow, StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { Field, fields, fieldLabels, fieldWords, requiredFields } from "@inventory/catalog-contract/values/Field.value"
import { Change, typedChange, acceptedProposal, appliedByRule } from "@inventory/catalog-contract/Import/Change.read"
import { Confidence } from "@inventory/catalog-contract/Import/values/Confidence.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { ItemFields, skuPattern, maxNameLength } from "@inventory/catalog-contract/Item/Item.read"
import { categories } from "@inventory/catalog-contract/values/Category.value"
import { uoms } from "@inventory/catalog-contract/Item/values/Uom.value"
import { stockingOf } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { unitsToDecimal, decimalUnits } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { Vendor } from "@inventory/catalog-contract/Item/values/Vendor.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import {
  ColumnMatch,
  UnusedColumn,
  MappingChoice,
  matchedColumn
} from "@inventory/catalog-contract/Import/Mapping.read"
import * as A from "effect/Array"
import { identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import {
  canonicalTags,
  readDate,
  readDecimal,
  dateReadings,
  readVendors,
  said,
  named,
  wholeNumber,
  readCount,
  emptyText,
  readDimensions,
  readUnitCost,
  itemText,
  isUom,
  isCategory,
  twoDigitYear,
  thousandsComma,
  decimalComma,
  tagsOf,
  categoryStem,
  wasRead,
  withPreferred
} from "./CellReading.rules.ts"
import {
  Suggestion,
  suggestionField as suggestionFieldOf,
  suggestionFits
} from "@inventory/catalog-contract/Suggestion/Suggestion.read"
import type { SuggestionByKind } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import {
  canonical,
  cellAt,
  cellValue,
  discontinuedYetActive,
  filledAt,
  hasSpacesRound,
  inCapitals,
  isBlank,
  isBooleanField,
  isCountField,
  isDateField,
  reviewText,
  ruleFor,
  sameValues
} from "./CellRules.rules.ts"
import { DateField } from "./values/DateField.value.ts"
import { keepSome, matchColumns, totalRowNumbers } from "./Mapping.rules.ts"
import { plural } from "../Words.rules.ts"
import {
  rowId,
  RowDecision,
  decisionOf,
  nothingDecided,
  SavedDecisions
} from "@inventory/catalog-contract/Import/Decision.payload"
import { isLeftOut, hasKeep } from "@inventory/catalog-contract/Import/values/RowPlace.value"
import { StoredChoice } from "@inventory/catalog-contract/Import/values/StoredChoice.value"
import { RowStatus } from "../values/RowStatus.value.ts"

const preferredOf = (vendors: ReadonlyArray<Vendor>): ReadonlyArray<Vendor> =>
  A.filter(vendors, (vendor) => vendor.isPreferred)

/**
 * Whether the rules' form-only fixes (spaces round a SKU or a name, "bx" for BX, a "$" before a cost, yes for true,
 * a date written out, tags in capitals, a category in capitals) wait for the person ("propose") or arrive in force,
 * listed and undoable ("apply"). One line to switch: the review screen and the server both read it.
 */
export const ruleFixes: "propose" | "apply" = "apply"

/**
 * Where an item is, as a sentence names it after "row": the row's number, and the file's word for the item when
 * the row holds several. A row that is one item reads as it always did.
 *
 * @example
 * rowPlace({ rowNumber: 8 }) // "8"
 * rowPlace({ rowNumber: 8, label: "Feb" }) // "8 · Feb"
 */
export const rowPlace = (input: { readonly rowNumber: number; readonly label: O.Option<string> }): string =>
  O.match(O.filter(input.label, Str.isNonEmpty), {
    onNone: () => `${input.rowNumber}`,
    onSome: (label) => `${input.rowNumber} · ${label}`
  })

/** Where an item of the file is, for a sentence: its row, and its word when its row holds several. */
const placeOf = (row: { readonly rowNumber: number; readonly part: O.Option<RowPart> }): string =>
  rowPlace({ rowNumber: row.rowNumber, label: O.map(row.part, (part) => part.label) })

/**
 * Which of its row's items one item is, when the row holds several: its number (1, 2, ...) in the row's own order,
 * and the value that tells the row's items apart, in the file's words ("Feb", a lot number).
 */
export type RowPart = { readonly number: number; readonly label: string }

/**
 * One item a row of the file holds: which of the row's items it is, with the file's own word for it, and its values
 * by field. A row that is one item has no part.
 */
export type RowItem = {
  /** Which of the row's several items it is; none when the row is one item. */
  readonly part: O.Option<RowPart>
  /** The item's values by field, read from the row. */
  readonly file: Readonly<Record<Field, string>>
}

/**
 * How one row of the file becomes items: given the row as staged and its values by field as the columns read
 * them, the items it holds. A file with a quantity column per month, or a row that lists two lots, returns one
 * item per month or lot (parts 1, 2, ...). A row that holds none returns nothing and is still one entry, part 0,
 * with the reason its values give: never dropped.
 */
export type ItemsOfRow = (input: {
  readonly row: StagedRow
  readonly file: Readonly<Record<Field, string>>
}) => ReadonlyArray<RowItem>

/** The example's file: each row is one item. */
export const oneItemPerRow: ItemsOfRow = ({ file }) => [{ part: O.none(), file }]

/**
 * How this project's files turn rows into items. One line to change, like `ruleFixes`: the review screen and the
 * server both review with it (the server through `ItemsOfRow` in `packages/catalog/model/src/Review/ItemsOfRow.reference.ts`, which defaults to it).
 */
export const itemsOfRow: ItemsOfRow = oneItemPerRow

/**
 * What a review knows of a file nothing has happened to yet: no row an earlier confirm of it created, each row read
 * as items by `itemsOfRow`, and no stored suggestion. A caller that has none of the three spreads it into `review`.
 */
export const noHistory: {
  readonly createdIds: ReadonlyArray<string>
  readonly itemsOf: ItemsOfRow
  readonly suggestions: ReadonlyArray<Suggestion>
} = { createdIds: [], itemsOf: itemsOfRow, suggestions: [] }

/**
 * The kinds of problem a row can have. The label is the tag on screen: one or two words, because every kind with
 * rows is a filter above the table and the screen has a budget of words. The full sentence is `Problem.message`.
 * `tone` is the kind's usual one; each problem carries its own (`Problem.tone`), since a SKU in lower case is a
 * decision and a SKU "ab-12" is a blocker.
 */
export const problemKinds = [
  { id: "missing", label: "Missing", tone: "blocker" },
  { id: "column", label: "No column", tone: "blocker" },
  { id: "stored", label: "SKU in use", tone: "blocker" },
  { id: "sku", label: "SKU", tone: "blocker" },
  { id: "name", label: "Name", tone: "blocker" },
  { id: "category", label: "Category", tone: "blocker" },
  { id: "uom", label: "Unit", tone: "blocker" },
  { id: "cost", label: "Cost", tone: "blocker" },
  { id: "number", label: "Number", tone: "blocker" },
  { id: "dimensions", label: "Dimensions", tone: "blocker" },
  { id: "vendors", label: "Vendors", tone: "blocker" },
  { id: "boolean", label: "True or false", tone: "decision" },
  { id: "date", label: "Date", tone: "decision" },
  { id: "discontinued", label: "Discontinued", tone: "decision" },
  { id: "tags", label: "Tags", tone: "decision" },
  { id: "spaces", label: "Spaces", tone: "decision" },
  { id: "changed", label: "Stored differs", tone: "decision" },
  { id: "clash", label: "SKU clash", tone: "decision" },
  { id: "duplicate", label: "Copy", tone: "decision" }
] as const
/** The id of one kind of problem (`problemKinds`): what a row's problem is filed under on the screen and in the API. */
export type ProblemKindId = (typeof problemKinds)[number]["id"]

/** A change to one cell that a rule proposes, with who proposes it, how sure it is and the evidence. */
export type Proposal = {
  readonly field: Field
  /** The kind of problem this change settles. */
  readonly kind: ProblemKindId
  readonly to: string
  /** Who proposes it: a fixed rule, or a language model whose suggestion the guard checked and stored. */
  readonly by: SuggestionByKind
  /**
   * The id of the stored suggestion behind it (`Suggestion.id`), when it came from one. Such a proposal is a guess
   * at a value the file does not hold: it never changes the row's outcome until the person accepts it.
   */
  readonly suggestionId: O.Option<string>
  /**
   * True when the change is one of form only and has one reading: another way of writing the same value. Only these
   * are in force without the person (with `ruleFixes` "apply"), and only these are "safe" to take all at once.
   */
  readonly lossless: boolean
  /** high: form only, one reading. medium: a likely reading to accept or reject. low: a question, nothing preselected. */
  readonly confidence: Confidence
  /** One sentence of evidence, with counts from the file's rows. */
  readonly basis: string
  /** The other values the person may pick when the proposal is a question (`confidence` low). */
  readonly alternatives: ReadonlyArray<string>
  /**
   * Words for `to` and then each of `alternatives`, in that order, when the values do not speak for themselves
   * ("2024-04-06 (month first)", "Acme Industrial preferred"); empty when they do.
   */
  readonly labels: ReadonlyArray<string>
  /**
   * The field each pick writes, for `to` and then each of `alternatives`, in that order, when a question's readings
   * are not all values of `field`: a row discontinued yet active is settled by Active false or by an empty
   * Discontinued on. Empty when every pick is a value of `field`.
   */
  readonly targets: ReadonlyArray<Field>
  /** Changes of one kind share a group, so one accept can settle them all. */
  readonly group: string
}

/** Why a row is not ready, in words for the person. */
export type Problem = {
  readonly kind: ProblemKindId
  /** blocker: only a typed or chosen value settles it (Cannot import). decision: there is a proposal or a choice to take. */
  readonly tone: "blocker" | "decision"
  readonly field: O.Option<Field>
  /** A full sentence naming the column and the value: the reason in the not-imported file. */
  readonly message: string
  /** What the edit button says when typing is the only honest option. */
  readonly ask: O.Option<string>
  /** The values the field may take, when it is one of a list (a category, a unit, true or false); empty otherwise. */
  readonly choices: ReadonlyArray<string>
  /** A few words beside the tag ("also row 31"). */
  readonly note: O.Option<string>
  readonly proposal: O.Option<Proposal>
  /** The ids (`rowId`) of the other rows that share this row's SKU. */
  readonly rivals: ReadonlyArray<string>
}

/**
 * The outcome of a row in the brief's words: Ready, Needs a decision (a proposal or a choice is open), Cannot import
 * (a value must be typed first), left out by the person, or already there. A row with both kinds of problem cannot
 * be imported: offering a fix beside a blocker does not change that.
 */
export type RowOutcome = "ready" | "decision" | "cannot" | "out" | "already"

/** One field where the stored item and the file's row say different things, each as the text a cell would hold. */
export type StoredDifference = { readonly field: Field; readonly stored: string; readonly file: string }

/** One item of the file as the review reads it: a row of the file, or one of the items a row holds. */
export type ReviewedRow = {
  /** Excel's number of the row it came from, never offset: two items of one row share it. */
  readonly rowNumber: number
  /** Which of its row's items it is, with the file's word for it, when the row holds several; none for one item. */
  readonly part: O.Option<RowPart>
  /** `rowId` of its row and part: what decisions, rivals and outcomes are keyed on. */
  readonly id: RowId
  /** The file's text by field. */
  readonly file: Readonly<Record<Field, string>>
  /** The values after the rules' fixes and the person's decisions: what would be imported. */
  readonly values: Readonly<Record<Field, string>>
  /** Every proposal for this row, whether or not it is in force. */
  readonly proposals: ReadonlyArray<Proposal>
  /** What is still open, values that need a real decision first, then the form-only fixes. */
  readonly problems: ReadonlyArray<Problem>
  readonly status: RowStatus
  /** `status` with `needs` told apart: a decision to take, or a value to type. */
  readonly outcome: RowOutcome
  readonly kept: boolean
  /**
   * The kept row whose keep leaves this one out, by `amongRivals`: nothing is written on this row, and it reads from
   * its own decision again once that keep is gone. None for a row the person left out themselves, and for every other.
   */
  readonly leftOutFor: O.Option<RowId>
  /** Every value that differs from the file: applied by a rule, accepted or typed by the person. */
  readonly changes: ReadonlyArray<Change>
  /** The item this row becomes; none unless it is ready. */
  readonly item: O.Option<ItemFields>
  /** True when the row is ready and replaces a stored item with the same SKU, as the person chose. */
  readonly update: boolean
  /** Where the stored item with this SKU differs from the row; empty unless it is stored with other values. */
  readonly stored: ReadonlyArray<StoredDifference>
  /** Why it would not be imported, as its first problem says it; none when ready. */
  readonly reason: O.Option<string>
  /**
   * Every reason it would not be imported, one sentence per problem, the first being `reason`; empty when ready. A
   * row with two problems (two preferred vendors, and a SKU another row has) names both: the not-imported rows
   * store these joined, and the screen shows them all or says how many more there are.
   */
  readonly reasons: ReadonlyArray<string>
}

/** A quantity added up in one unit of measure: totals never add different units. */
export type UnitTotal = { readonly unit: string; readonly quantity: number }

/** The whole review of one file. */
export type Review = {
  readonly mapping: ReadonlyArray<ColumnMatch>
  /** The file's columns no field reads ("Internal Notes"), each with how many rows hold a value. Never stored. */
  readonly unusedColumns: ReadonlyArray<UnusedColumn>
  readonly rows: ReadonlyArray<ReviewedRow>
  /** Rows the file uses to add itself up. A check, never an item. */
  readonly totalRows: ReadonlyArray<number>
  readonly counts: {
    /** Items reviewed: one per row of the file. ready + needs + out + already add up to it. */
    readonly rows: number
    /** Rows of the file behind them, total rows not counted. */
    readonly fileRows: number
    readonly ready: number
    /** decision + cannot. */
    readonly needs: number
    /** Rows that wait for a proposal or a choice to be taken: Needs a decision. */
    readonly decision: number
    /** Rows that wait for a typed value: Cannot import. */
    readonly cannot: number
    readonly out: number
    readonly already: number
    /** Ready rows that replace a stored item, as the person chose; counted in `ready` too. */
    readonly updates: number
  }
  /**
   * What the form-only rules changed without the person ("fixed for you"): how many rows, and how many cells, among
   * the rows not left out and not already there. Each is listed in its row's `changes` with `how` "applied by a rule".
   */
  readonly fixed: { readonly rows: number; readonly cells: number }
  readonly sums: {
    /** Unit cost times quantity on hand over every row whose two values read, in US dollars as a decimal string. */
    readonly fileStockValue: string
    /** The same over the rows that would be imported. */
    readonly readyStockValue: string
    /** The quantities on hand of the rows that would be imported, one total per unit of measure. */
    readonly readyQuantities: ReadonlyArray<UnitTotal>
  }
}

/**
 * One value for each field of an item, worked out field by field in the order the screens list them (`fieldLabels` is
 * written in that order, which the contract's `CatalogContract.test.ts` holds).
 */
const ofEachField = <V>(of: (field: Field) => V): Record<Field, V> => R.map(fieldLabels, (_label, field) => of(field))

/** One item of the file before any decision: where it is, and its values by field. */
type FileRow = {
  readonly rowNumber: number
  readonly part: O.Option<RowPart>
  readonly id: RowId
  /** Its position among the file's items. */
  readonly order: number
  readonly file: Readonly<Record<Field, string>>
}

/** What the review knows about the file before any decision: the items by field, and counts to quote as evidence. */
type Context = {
  readonly mapping: ReadonlyArray<ColumnMatch>
  readonly rows: ReadonlyArray<FileRow>
  /** Rows of the file the items come from, total rows not counted. */
  readonly fileRows: number
  /** The item the organization already has under this SKU key, if any. A hash lookup: a file can hold 50,000 rows. */
  readonly storedOf: (key: string) => O.Option<ItemFields>
  /** How many rows have exactly this text in this field. */
  readonly countOf: (field: Field, text: string) => number
  /** How many rows have a value in this field at all. */
  readonly filledOf: (field: Field) => number
  /** How each date column's own rows settle "03/04": rows that can only be day first, and only month first. */
  readonly dateOrder: Readonly<Record<DateField, { readonly dayFirst: number; readonly monthFirst: number }>>
  /** How many costs write a point for decimals ("12.33"): evidence that a lone comma is a decimal one. */
  readonly pointCosts: number
  /** The stored suggestions for this import: each answers only where no rule does. */
  readonly suggestions: ReadonlyArray<Suggestion>
}

const makeContext = (input: {
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
  readonly storedItems: ReadonlyArray<ItemFields>
  readonly itemsOf: ItemsOfRow
  readonly suggestions: ReadonlyArray<Suggestion>
}): Context & { readonly totals: ReadonlyArray<StagedRow>; readonly unusedColumns: ReadonlyArray<UnusedColumn> } => {
  const mapping = matchColumns(input)
  const columns = ofEachField((field): O.Option<number> =>
    O.map(
      O.flatMap(
        A.findFirst(mapping, (match) => match.field === field),
        matchedColumn
      ),
      (column) => column.index
    )
  )
  const totalNumbers = totalRowNumbers({ table: input.table, skuColumn: columns.sku })
  // A field with no column reads as an empty cell, as a cell the row ends before does.
  const read = (row: StagedRow): Readonly<Record<Field, string>> =>
    ofEachField((field) =>
      reviewText(
        O.flatMap(columns[field], (index) => cellAt(row, index)),
        field
      )
    )
  const fileRows = A.filter(input.table.rows, (row) => !A.contains(totalNumbers, row.rowNumber))
  // Each row of the file is behind at least one item: a row that holds none is one entry, part 0, never dropped.
  const parts = A.flatMap(fileRows, (row) => {
    const file = read(row)
    const found = input.itemsOf({ row, file })
    const held: ReadonlyArray<RowItem> = found.length > 0 ? found : [{ part: O.none(), file }]
    return A.map(held, (item) => ({ row, item }))
  })
  const rows = A.map(parts, ({ row, item }, order): FileRow => ({
    rowNumber: row.rowNumber,
    part: item.part,
    id: rowId({ rowNumber: row.rowNumber, part: O.map(item.part, (part) => part.number) }),
    order,
    file: item.file
  }))
  // Counted once per field and text, so evidence for 5,000 rows is not 5,000 passes over the file.
  const tallies = R.fromEntries(
    A.map(fields, (field) => [field, A.groupBy(rows, (row) => `v:${row.file[field]}`)] as const)
  )
  // A text no row has is in no tally: nothing found counts as no rows.
  const countOf = (field: Field, text: string): number =>
    O.match(
      O.flatMap(R.get(tallies, field), (tally) => R.get(tally, `v:${text}`)),
      { onNone: A.empty, onSome: identity }
    ).length
  const filledOf = (field: Field): number => rows.length - countOf(field, "")
  const orderOf = (field: DateField) => {
    // Only dates written in numbers say which comes first: "Jun 19, 2024" has one reading and settles nothing.
    const readings = A.map(
      A.filter(rows, (row) => /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(cellValue(row.file[field]))),
      (row) => dateReadings(row.file[field])
    )
    return {
      dayFirst: A.filter(readings, (r) => O.isSome(r.dayFirst) && O.isNone(r.monthFirst)).length,
      monthFirst: A.filter(readings, (r) => O.isNone(r.dayFirst) && O.isSome(r.monthFirst)).length
    }
  }
  const used = keepSome(mapping, (match) => O.map(matchedColumn(match), (column) => column.index))
  const stored = HashMap.fromIterable(A.map(input.storedItems, (item) => [skuKey(item), item] as const))
  return {
    mapping,
    rows,
    fileRows: fileRows.length,
    storedOf: (key) => HashMap.get(stored, key),
    countOf,
    filledOf,
    dateOrder: { firstReceivedOn: orderOf("firstReceivedOn"), discontinuedOn: orderOf("discontinuedOn") },
    pointCosts: A.filter(rows, (row) => /^\d+\.\d+$/.test(cellValue(row.file.unitCost))).length,
    suggestions: input.suggestions,
    totals: A.filter(input.table.rows, (row) => A.contains(totalNumbers, row.rowNumber)),
    unusedColumns: A.map(
      A.filter(input.table.columns, (column) => !A.contains(used, column.index)),
      (column) => ({
        ...column,
        filled: A.filter(fileRows, (row) => O.isSome(filledAt(row, column.index))).length
      })
    )
  }
}

/** The most rows a sentence about a repeated SKU names. Past it, it says how many more there are. */
export const maxRowsNamed = 10

/** What a row says when no rule gave it a sentence: a row that is not imported is still never without a reason. */
export const unreadReason = "A value could not be read."

const quoted = (text: string): string => (text === "" ? "An empty cell" : said(text))

/** A fixed rule's proposal: no stored suggestion behind it. */
const proposal = (parts: Omit<Proposal, "by" | "suggestionId">): Proposal => ({
  ...parts,
  by: "rule",
  suggestionId: O.none()
})

/**
 * The picks of a proposal with one value to take: no other value to pick, no words for it (it speaks for itself),
 * and it writes its own field. A proposal that asks spreads it first and gives what it has.
 */
const oneReading: Pick<Proposal, "alternatives" | "labels" | "targets"> = { alternatives: [], labels: [], targets: [] }

/** The kind a form-only fix is filed under, by its field. */
const ruleKind = (field: Field): ProblemKindId =>
  field === "sku" || field === "name"
    ? "spaces"
    : field === "uom"
      ? "uom"
      : field === "category"
        ? "category"
        : field === "unitCost"
          ? "cost"
          : field === "tags"
            ? "tags"
            : isBooleanField(field)
              ? "boolean"
              : "date"

/**
 * The one proposal for a field of a row, or none, read from the file's own values. Every `basis` is counted from the
 * file's rows. Confidence says what it is: high, a form-only fix with one reading (in force unless undone); medium, a
 * likely reading to accept or reject; low, a question with the other reading in `alternatives` and nothing
 * preselected, unless the column's own rows settle it, and then the whole column is one medium proposal.
 */
const proposeFor = (ctx: Context, row: FileRow, field: Field): O.Option<Proposal> =>
  O.orElse(proposeByRule(ctx, row, field), () => proposeStored(ctx, row, field))

/**
 * The stored suggestion for a field of a row as a proposal, where no rule answers: only for the exact cell it was
 * made for, and only while it still fits the row (`suggestionFits`). Never lossless, so it is in force only once
 * the person accepts it, and its group is the row's own, so one accept settles one row.
 */
const proposeStored = (ctx: Context, row: FileRow, field: Field): O.Option<Proposal> =>
  O.map(
    A.findLast(
      ctx.suggestions,
      // A row's suggestion for this very cell: a column's is offered beside the review, not on a row.
      (s): s is Exclude<Suggestion, { readonly kind: "column" }> =>
        Suggestion.isAnyOf(["name", "category"])(s) &&
        suggestionFieldOf(s) === field &&
        s.rowId === row.id &&
        s.from === row.file[field] &&
        suggestionFits({ kind: s.kind, to: s.to, file: row.file })
    ),
    (s): Proposal => ({
      field,
      kind: Suggestion.guards.name(s) ? "missing" : "category",
      to: s.to,
      by: s.by.kind,
      suggestionId: O.some(s.id),
      lossless: false,
      confidence: s.confidence,
      basis: s.basis,
      alternatives: [],
      labels: [],
      targets: [],
      group: `${field}:suggested:${row.id}`
    })
  )

const proposeByRule = (ctx: Context, row: FileRow, field: Field): O.Option<Proposal> => {
  const text = row.file[field]
  const trimmed = cellValue(text)
  const rows = plural(ctx.countOf(field, text), "row", "rows")
  const rule = ruleFor({ field, text })
  if (O.isSome(rule)) {
    const { to } = rule.value
    const others = plural(ctx.countOf(field, to), "row says", "rows say")
    const basis =
      field === "sku" || field === "name"
        ? `${quoted(text)} has spaces around it on ${rows}; the text itself is kept.`
        : isDateField(field)
          ? `${quoted(trimmed)} on ${rows} is ${to} written another way; it has no other reading.`
          : field === "tags"
            ? `${quoted(trimmed)} on ${rows} becomes ${said(to)}: tags are lower case, each once.`
            : field === "unitCost"
              ? `${quoted(trimmed)} on ${rows} carries a "$"; costs are in US dollars already, and ${plural(ctx.pointCosts, "row writes", "rows write")} the digits alone.`
              : `${quoted(trimmed)} on ${rows}; ${others} ${to}.`
    return O.some(
      proposal({
        ...oneReading,
        field,
        kind: ruleKind(field),
        to,
        lossless: true,
        confidence: "high",
        basis,
        group: isDateField(field) || field === "tags" || field === "unitCost" ? `${field}:form` : `${field}:${to}:form`
      })
    )
  }
  if (trimmed === "" && field !== "isActive") return O.none()
  if (field === "sku") {
    const upper = inCapitals(trimmed)
    if (!skuPattern.test(trimmed) && skuPattern.test(upper)) {
      const also = ctx.countOf("sku", upper)
      return O.some(
        proposal({
          ...oneReading,
          field,
          kind: "sku",
          to: upper,
          lossless: false,
          confidence: "medium",
          basis: `${said(trimmed)} is ${upper} in capitals, the form a SKU has${also > 0 ? `; ${plural(also, "other row already has", "other rows already have")} ${upper}, so the two would then share it` : ""}.`,
          group: "sku:capitals"
        })
      )
    }
  }
  if (field === "category" && !isCategory(text)) {
    const near = A.findFirst(categories, (category) => categoryStem(category) === categoryStem(text))
    if (O.isSome(near)) {
      return O.some(
        proposal({
          ...oneReading,
          field,
          kind: "category",
          to: near.value,
          lossless: false,
          confidence: "medium",
          basis: `${said(trimmed)} on ${rows} is close to ${near.value}, one of the ${categories.length} categories; ${plural(ctx.countOf(field, near.value), "row says", "rows say")} ${near.value}.`,
          group: `category:${near.value}:near`
        })
      )
    }
  }
  if (field === "unitCost" && O.isNone(readDecimal(text))) {
    const bare = cellValue(Str.replace(/^\$/, "")(trimmed))
    if (thousandsComma.test(bare)) {
      const digits = Str.replaceAll(",", "")(bare)
      const asDecimal = Str.replace(",", ".")(bare)
      const once = Str.split(",")(bare).length === 2 && !Str.includes(".")(bare)
      if (once && O.isSome(readDecimal(asDecimal))) {
        return O.some(
          proposal({
            ...oneReading,
            field,
            kind: "cost",
            to: digits,
            lossless: false,
            confidence: "low",
            basis: `${said(trimmed)} is ${digits} with a comma between thousands or ${asDecimal} with a decimal comma; the file does not say which.`,
            alternatives: [asDecimal],
            group: `unitCost:ask:${trimmed}`
          })
        )
      }
      if (O.isSome(readDecimal(digits))) {
        return O.some(
          proposal({
            ...oneReading,
            field,
            kind: "cost",
            to: digits,
            lossless: false,
            confidence: "medium",
            basis: `${said(trimmed)} reads as ${named(digits)} with a comma between thousands.`,
            group: "unitCost:thousands"
          })
        )
      }
    }
    if (decimalComma.test(bare)) {
      const asDecimal = Str.replace(",", ".")(bare)
      if (O.isSome(readDecimal(asDecimal))) {
        return O.some(
          proposal({
            ...oneReading,
            field,
            kind: "cost",
            to: asDecimal,
            lossless: false,
            confidence: "medium",
            basis: `${said(trimmed)} reads as ${asDecimal} with a decimal comma: a comma between thousands is followed by three digits. ${plural(ctx.pointCosts, "cost", "costs")} of ${ctx.filledOf(field)} in this file write a point.`,
            group: "unitCost:decimal-comma"
          })
        )
      }
    }
  }
  if (isCountField(field) && /^\d{1,3}(?:,\d{3})+$/.test(trimmed)) {
    const digits = Str.replaceAll(",", "")(trimmed)
    return O.some(
      proposal({
        ...oneReading,
        field,
        kind: "number",
        to: digits,
        lossless: false,
        confidence: "medium",
        basis: `${said(trimmed)} on ${rows} reads as ${named(digits)} with a comma between thousands: ${fieldWords[field]} is a whole number, so the comma is not a decimal one.`,
        group: `${field}:thousands`
      })
    )
  }
  if (isBooleanField(field) && trimmed !== "" && text !== "true" && text !== "false") {
    return O.some(
      proposal({
        ...oneReading,
        field,
        kind: "boolean",
        to: "true",
        lossless: false,
        confidence: "low",
        basis: `${said(trimmed)} on ${rows} is neither true nor false; ${plural(ctx.countOf(field, "true"), "row says", "rows say")} true and ${ctx.countOf(field, "false")} false. Only you know which this is.`,
        alternatives: ["false"],
        group: `${field}:ask:${trimmed}`
      })
    )
  }
  if (isDateField(field) && trimmed !== "" && O.isNone(readDate(text))) {
    const { dayFirst, monthFirst } = dateReadings(text)
    // A year written with two digits is never proposed: which century it means is the person's to say.
    if (twoDigitYear(text)) return O.none()
    if (O.isSome(dayFirst) && O.isSome(monthFirst)) {
      const { dayFirst: byDay, monthFirst: byMonth } = ctx.dateOrder[field]
      // The column's own rows settle the order only when they all point one way.
      if (byDay > 0 && byMonth === 0) {
        return O.some(
          proposal({
            ...oneReading,
            field,
            kind: "date",
            to: dayFirst.value,
            lossless: false,
            confidence: "medium",
            basis: `${plural(byDay, "date in this column can", "dates in this column can")} only be day first (as 13/04), and none can only be month first.`,
            group: `${field}:day-first`
          })
        )
      }
      if (byMonth > 0 && byDay === 0) {
        return O.some(
          proposal({
            ...oneReading,
            field,
            kind: "date",
            to: monthFirst.value,
            lossless: false,
            confidence: "medium",
            basis: `${plural(byMonth, "date in this column can", "dates in this column can")} only be month first (as 04/13), and none can only be day first.`,
            group: `${field}:month-first`
          })
        )
      }
      return O.some(
        proposal({
          ...oneReading,
          field,
          kind: "date",
          to: monthFirst.value,
          lossless: false,
          confidence: "low",
          basis: `${said(trimmed)} is ${monthFirst.value} with the month first or ${dayFirst.value} with the day first, and no other date in this column says which.`,
          alternatives: [dayFirst.value],
          labels: [`${monthFirst.value} (month first)`, `${dayFirst.value} (day first)`],
          group: `${field}:ask:${trimmed}`
        })
      )
    }
  }
  // Discontinued and active at once: one question on the row, asked on Active, with two ways out and neither taken
  // for the person. The second reading is a value of another cell (an empty Discontinued on), so `targets` names it.
  if (field === "isActive" && discontinuedYetActive(row.file)) {
    const date = cellValue(row.file.discontinuedOn)
    return O.some(
      proposal({
        ...oneReading,
        field,
        kind: "discontinued",
        to: "false",
        lossless: false,
        confidence: "low",
        basis: `The row is discontinued on ${date} and ${trimmed === "" ? "says nothing about Active, which means true" : "active"}; a discontinued item is not active. Either it is not active, or it has no discontinued date.`,
        alternatives: [""],
        labels: ["Not active", "No discontinued date"],
        targets: ["isActive", "discontinuedOn"],
        group: `discontinued:ask:${row.id}`
      })
    )
  }
  if (field === "vendors") {
    const read = readVendors(text)
    if (wasRead(read)) {
      const preferred = preferredOf(read.value)
      if (preferred.length > 1) {
        const picks = keepSome(read.value, (vendor, index) =>
          vendor.isPreferred
            ? O.map(withPreferred({ text, keep: index }), (to) => ({
                to,
                label: `${vendor.vendorName} preferred`
              }))
            : O.none()
        )
        const asked = O.map(A.head(picks), (head) =>
          proposal({
            ...oneReading,
            field,
            kind: "vendors",
            to: head.to,
            lossless: false,
            confidence: "low",
            basis: `${preferred.length} vendors are marked preferred (${A.join(
              A.map(preferred, (vendor) => named(vendor.vendorName)),
              ", "
            )}); an item has at most one.`,
            alternatives: A.map(A.drop(picks, 1), (pick) => pick.to),
            labels: A.map(picks, (pick) => pick.label),
            group: `vendors:preferred:${row.id}`
          })
        )
        if (O.isSome(asked)) return asked
      }
    }
  }
  return O.none()
}

type Wrong = {
  readonly kind: ProblemKindId
  readonly message: string
  readonly ask: O.Option<string>
  /** The values the field may take, when it is one of a list; empty otherwise. */
  readonly choices: ReadonlyArray<string>
}

/** What is wrong with one value of a row, with no proposal attached yet. None when it reads as an item stores it. */
const fault = (ctx: Context, field: Field, values: Readonly<Record<Field, string>>): O.Option<Wrong> => {
  const text = values[field]
  const label = fieldLabels[field]
  // What the edit button names: "SKU" keeps its capitals.
  const asked = fieldWords[field]
  const hasColumn = A.some(ctx.mapping, (match) => match.field === field && O.isSome(matchedColumn(match)))
  const empty = isBlank(text)
  const required = A.contains(requiredFields, field)
  if (!hasColumn && required && empty) {
    return O.some({
      kind: "column",
      message: `The file has no column for ${label}.`,
      ask: O.some(`Type the ${asked}`),
      choices: []
    })
  }
  if (empty && required)
    return O.some({ kind: "missing", message: `${label} is empty.`, ask: O.some(`Type the ${asked}`), choices: [] })
  // One problem for the row, filed on Active: the two cells contradict each other, and that is one question.
  if (field === "isActive" && (empty || text === "true") && discontinuedYetActive(values)) {
    return O.some({
      kind: "discontinued",
      message: `Discontinued on ${named(cellValue(values.discontinuedOn))}, yet Active is ${empty ? "empty, which means true" : "true"}. A discontinued item is not active.`,
      ask: O.some("Choose not active"),
      choices: ["true", "false"]
    })
  }
  if (empty) return O.none()
  if (field === "sku") {
    if (skuPattern.test(text)) return O.none()
    return hasSpacesRound(text) && skuPattern.test(cellValue(text))
      ? O.some({ kind: "spaces", message: `SKU ${said(text)} has spaces around it.`, ask: O.none(), choices: [] })
      : O.some({
          kind: "sku",
          message: `SKU ${said(cellValue(text))} is not three capital letters, a hyphen and four digits, like BLT-0042.`,
          ask: O.some("Type the SKU"),
          choices: []
        })
  }
  if (field === "name") {
    if (hasSpacesRound(text))
      return O.some({ kind: "spaces", message: `Name ${said(text)} has spaces around it.`, ask: O.none(), choices: [] })
    return text.length > maxNameLength
      ? O.some({
          kind: "name",
          message: `Name is ${text.length} characters long. A name has at most ${maxNameLength}.`,
          ask: O.some("Shorten the name"),
          choices: []
        })
      : O.none()
  }
  if (field === "category") {
    return isCategory(text)
      ? O.none()
      : O.some({
          kind: "category",
          message: `Category ${said(text)} is not one of the ${categories.length} categories.`,
          ask: O.some("Pick a category"),
          choices: categories
        })
  }
  if (field === "uom") {
    return isUom(text)
      ? O.none()
      : O.some({
          kind: "uom",
          message: `Unit of measure ${said(text)} is not one of ${A.join(uoms, ", ")}.`,
          ask: O.some("Pick a unit"),
          choices: uoms
        })
  }
  if (field === "unitCost") {
    if (O.isSome(readDecimal(text))) return O.none()
    const shown = cellValue(text)
    return O.some({
      kind: "cost",
      message: /^-\s*\$?[\d.,]+$/.test(shown)
        ? `Unit cost ${said(shown)} is below zero. A cost is 0 or more.`
        : /^\$?\d+\.\d{5,}$/.test(shown)
          ? `Unit cost ${said(shown)} has more than 4 decimals.`
          : `Unit cost ${said(shown)} is not an amount in dollars written as digits.`,
      ask: O.some("Type the unit cost"),
      choices: []
    })
  }
  if (isCountField(field)) {
    if (O.isSome(readCount(text))) return O.none()
    const shown = cellValue(text)
    return O.some({
      kind: "number",
      message: /^\d+\.\d+$/.test(shown)
        ? `${label} ${said(shown)} is not a whole number.`
        : /^-\d/.test(shown)
          ? `${label} ${said(shown)} is below zero.`
          : `${label} ${said(shown)} is not a whole number written as digits.`,
      ask: O.some(`Type the ${asked}`),
      choices: []
    })
  }
  if (isBooleanField(field)) {
    return text === "true" || text === "false"
      ? O.none()
      : O.some({
          kind: "boolean",
          message: `${label} ${said(cellValue(text))} is not true or false.`,
          ask: O.some("Choose true or false"),
          choices: ["true", "false"]
        })
  }
  if (field === "tags") {
    // A cell of separators only ("|") holds no tag: it is empty, not badly written.
    return canonicalTags(text) === text || canonicalTags(text) === ""
      ? O.none()
      : O.some({
          kind: "tags",
          message: `Tags ${said(text)} are not lower case, each once.`,
          ask: O.some("Type the tags"),
          choices: []
        })
  }
  if (isDateField(field)) {
    return O.isSome(readDate(text))
      ? O.none()
      : O.some({
          kind: "date",
          message: /^\d{4}-\d{2}-\d{2}$/.test(cellValue(text))
            ? `${label} ${said(cellValue(text))} is not a day on the calendar.`
            : twoDigitYear(text)
              ? `${label} “${cellValue(text)}” has a two-digit year; type it as year-month-day.`
              : `${label} ${said(cellValue(text))} is not written as year-month-day.`,
          ask: O.some("Type the date"),
          choices: []
        })
  }
  if (field === "dimensions") {
    const read = readDimensions(text)
    return wasRead(read)
      ? O.none()
      : O.some({
          kind: "dimensions",
          message: read.message,
          ask: O.some("Correct the dimensions, or clear them"),
          choices: []
        })
  }
  if (field === "vendors") {
    const read = readVendors(text)
    if (!wasRead(read)) {
      return O.some({
        kind: "vendors",
        message: read.message,
        ask: O.some("Correct the vendors, or clear them"),
        choices: []
      })
    }
    const preferred = preferredOf(read.value)
    return preferred.length > 1
      ? O.some({
          kind: "vendors",
          message: `${preferred.length} vendors are marked preferred (${A.join(
            A.map(preferred, (vendor) => named(vendor.vendorName)),
            ", "
          )}). An item has at most one.`,
          ask: O.some("Choose the preferred vendor"),
          choices: []
        })
      : O.none()
  }
  return O.none()
}

const emptyDecision: RowDecision = nothingDecided

/** What the person decided on a row: nothing, for a row they have not touched. */
const decidedFor = (decisions: SavedDecisions, id: string): RowDecision =>
  O.match(R.get(decisions, id), { onNone: () => emptyDecision, onSome: identity })

/** Whether a proposal is in force for a row: the person accepted it, or it is a form-only rule fix nobody undid. */
const inForce = (proposed: Proposal, decision: RowDecision): boolean =>
  A.contains(decision.accepted, proposed.field) || (proposed.lossless && !A.contains(decision.reverted, proposed.field))

const typedValue = (decision: RowDecision, field: Field): O.Option<string> => R.get(decision.edits, field)

type Rival = { readonly id: string; readonly place: string; readonly same: boolean }

/**
 * Where one of the rows that share a SKU stands, from its own decision alone: left out by the person; kept over the
 * others; decided on purpose some other way (a typed value, or an answer on a stored item); or undecided, which is
 * also a row whose only decisions are fixes accepted, by a person or with a group, whenever they were accepted.
 */
export const RivalStanding = LiteralKit(["leftOut", "kept", "decided", "undecided"]).annotate({
  identifier: "RivalStanding",
  description: "Where a row that shares its SKU with others stands, from its own decision alone"
})
/** The decoded value of `RivalStanding`. */
export type RivalStanding = typeof RivalStanding.Type
/** The encoded side of `RivalStanding`: the same four words. */
export declare namespace RivalStanding {
  export type Encoded = "leftOut" | "kept" | "decided" | "undecided"
}

/**
 * A row's standing among the rows that share its SKU.
 *
 * @example standingOf(decisionFromFlags({ accepted: ["uom"] })) // "undecided": an accepted fix is no decision on the row
 */
export const standingOf = (decision: RowDecision): RivalStanding =>
  isLeftOut(decision)
    ? "leftOut"
    : hasKeep(decision)
      ? "kept"
      : !R.isEmptyRecord(decision.edits) || !StoredChoice.guards.undecided(decision.stored)
        ? "decided"
        : "undecided"

/**
 * The rule for rows that share a SKU (decision 14 of the alchemy-domain brief): a keep is one decision, on the kept
 * row, and nothing is written on the others. While a row sharing the SKU holds a keep, an undecided rival is left out
 * by this rule (`leftOutFor`: the first kept rival in the order given). A rival the person left out stays out. A rival
 * kept or decided on purpose keeps its decision, so it and the kept row both still wait, as two kept rows do; with no
 * keep at all every row still in the file waits. `contenders` are the rivals this row still has to be told from; a
 * row with none is settled. A row the person left out is not asked about: the caller counts it out.
 *
 * @example amongRivals({ own: "undecided", rivals: [{ standing: "kept", row: 4 }] }).leftOutFor // some({ standing: "kept", row: 4 })
 * @example amongRivals({ own: "kept", rivals: [{ standing: "undecided" }] }).contenders // []
 * @example amongRivals({ own: "kept", rivals: [{ standing: "kept" }] }).contenders.length // 1: two keeps clash
 */
export const amongRivals = <Rival extends { readonly standing: RivalStanding }>(input: {
  readonly own: RivalStanding
  readonly rivals: ReadonlyArray<Rival>
}): { readonly leftOutFor: O.Option<Rival>; readonly contenders: ReadonlyArray<Rival> } => {
  const keeper = A.findFirst(input.rivals, (rival) => RivalStanding.is.kept(rival.standing))
  const kept = RivalStanding.is.kept(input.own) || O.isSome(keeper)
  return {
    leftOutFor: RivalStanding.is.undecided(input.own) ? keeper : O.none(),
    contenders: A.filter(
      input.rivals,
      (rival) => !RivalStanding.is.leftOut(rival.standing) && !(kept && RivalStanding.is.undecided(rival.standing))
    )
  }
}

/** Kinds that are a choice between things the screen already shows, even with no proposal attached. */
const choiceKinds: ReadonlyArray<ProblemKindId> = ["clash", "duplicate", "changed", "discontinued"]

// A stored suggestion beside a blocker does not change the row's outcome: a name nobody typed is still missing, and
// the row is counted under Cannot import with the suggestion offered beside it, until the person accepts it.
const toneOf = (kind: ProblemKindId, proposed: O.Option<Proposal>): "blocker" | "decision" =>
  O.exists(proposed, (p) => O.isNone(p.suggestionId)) || A.contains(choiceKinds, kind) ? "decision" : "blocker"

/**
 * The problems of one row given the values it would be imported with. A value that still reads as the file has it
 * carries its proposal; a value the person typed does not. Values only the person can give come first, then the
 * choices (a stored item that differs, a repeated SKU), the form-only fixes last, so the screen asks for the thing
 * only the person knows before the one-click ones.
 */
const problemsOf = (
  ctx: Context,
  row: FileRow,
  values: Readonly<Record<Field, string>>,
  rivals: ReadonlyArray<Rival>,
  changed: O.Option<Problem>
): ReadonlyArray<Problem> => {
  const found = keepSome(fields, (field): O.Option<Problem> =>
    O.map(fault(ctx, field, values), (wrong): Problem => {
      // A value the person typed carries no proposal: only the file's own text is proposed for.
      const proposed =
        values[field] === row.file[field]
          ? O.filter(proposeFor(ctx, row, field), (p) => p.kind === wrong.kind)
          : O.none<Proposal>()
      return {
        kind: wrong.kind,
        tone: toneOf(wrong.kind, proposed),
        field: O.some(field),
        message: wrong.message,
        ask: wrong.ask,
        choices: wrong.choices,
        note: O.none(),
        proposal: proposed,
        rivals: []
      }
    })
  )
  const key = skuKey({ sku: values.sku })
  const taken: ReadonlyArray<Problem> =
    key !== "" && O.isSome(ctx.storedOf(key)) && skuKey({ sku: row.file.sku }) !== key
      ? [
          {
            kind: "stored",
            tone: "blocker",
            field: O.some("sku"),
            message: `SKU ${named(cellValue(values.sku))} is already there: an item your organization has uses it.`,
            ask: O.some("Type another SKU"),
            choices: [],
            note: O.none(),
            proposal: O.none(),
            rivals: []
          }
        ]
      : []
  const ids = A.map(rivals, (rival) => rival.id)
  // The first rows by name, then how many more: a SKU on thousands of rows would otherwise name them all.
  const first = A.join(
    A.map(A.take(rivals, maxRowsNamed), (rival) => named(rival.place)),
    ", "
  )
  const where =
    rivals.length > maxRowsNamed ? `${first} and ${wholeNumber.format(rivals.length - maxRowsNamed)} more` : first
  // Rows that agree in every field are copies; rows that share only the SKU are two items clashing over it.
  const copies = A.every(rivals, (rival) => rival.same)
  const twice: ReadonlyArray<Problem> =
    rivals.length === 0
      ? []
      : [
          {
            kind: copies ? "duplicate" : "clash",
            tone: "decision",
            field: O.some("sku"),
            message: copies
              ? `This row is a copy of row ${where}.`
              : `SKU ${named(inCapitals(cellValue(values.sku)))} is also on row ${where} with different values. Keep one row, or leave one out.`,
            ask: O.some("Type another SKU"),
            choices: [],
            note: O.some(`${copies ? "copy of" : "also"} row ${where}`),
            proposal: O.none(),
            rivals: ids
          }
        ]
  const safe = (problem: Problem): boolean => O.exists(problem.proposal, (p) => p.lossless)
  return [...A.filter(found, (p) => !safe(p)), ...taken, ...A.fromOption(changed), ...twice, ...A.filter(found, safe)]
}

/**
 * Whether a row's values make an item: only such a row is compared with a stored item with its SKU. A re-match that
 * makes the row stop reading (or start) changes how it compares, whatever its differences said.
 *
 * @example readsAsItem(reviewedRow.values) // false when Unit cost reads "call for price"
 */
export const readsAsItem = (values: Readonly<Record<Field, string>>): boolean => O.isSome(toItem(values))

/**
 * The item a row's values make, or none when one of them does not read. Empty optional cells take the brief's
 * defaults: quantity on hand 0, active true, lot tracked false.
 */
const toItem = (values: Readonly<Record<Field, string>>): O.Option<ItemFields> => {
  const blank = (field: Field): boolean => isBlank(values[field])
  const category = A.findFirst(categories, (candidate) => candidate === values.category)
  const uom = A.findFirst(uoms, (candidate) => candidate === values.uom)
  const cost = readUnitCost(values.unitCost)
  const quantity = blank("quantityOnHand") ? O.some(0) : readCount(values.quantityOnHand)
  // An empty optional cell reads, as no value: the outer Option says whether the cell reads, the inner whether it holds one.
  const reorder = blank("reorderPoint") ? O.some(O.none<number>()) : O.map(readCount(values.reorderPoint), O.some)
  const flag = (field: "isActive" | "lotTracked", byDefault: boolean): O.Option<boolean> =>
    blank(field)
      ? O.some(byDefault)
      : values[field] === "true"
        ? O.some(true)
        : values[field] === "false"
          ? O.some(false)
          : O.none()
  const active = flag("isActive", true)
  const lot = flag("lotTracked", false)
  const date = (field: DateField): O.Option<O.Option<string>> =>
    blank(field) ? O.some(O.none()) : O.map(readDate(values[field]), O.some)
  const received = date("firstReceivedOn")
  const discontinued = date("discontinuedOn")
  const dimensions = readDimensions(values.dimensions)
  const vendors = readVendors(values.vendors)
  if (
    !skuPattern.test(values.sku) ||
    values.name === "" ||
    hasSpacesRound(values.name) ||
    values.name.length > maxNameLength ||
    O.isNone(category) ||
    O.isNone(uom) ||
    O.isNone(cost) ||
    O.isNone(quantity) ||
    O.isNone(reorder) ||
    O.isNone(active) ||
    O.isNone(lot) ||
    O.isNone(received) ||
    O.isNone(discontinued) ||
    !wasRead(dimensions) ||
    !wasRead(vendors) ||
    preferredOf(vendors.value).length > 1 ||
    (canonicalTags(values.tags) !== values.tags && canonicalTags(values.tags) !== "") ||
    (O.isSome(discontinued.value) && active.value)
  ) {
    return O.none()
  }
  return O.some({
    sku: values.sku,
    name: values.name,
    description: blank("description") ? O.none() : O.some(values.description),
    category: category.value,
    uom: uom.value,
    unitCost: cost.value,
    quantityOnHand: quantity.value,
    reorderPoint: reorder.value,
    stocking: stockingOf({ isActive: active.value, discontinuedOn: discontinued.value }),
    lotTracked: lot.value,
    tags: tagsOf(values.tags),
    firstReceivedOn: received.value,
    dimensions: dimensions.value,
    vendors: vendors.value
  })
}

/** Where a stored item and the file's row differ, field by field, as cell text. */
const differences = (stored: ItemFields, item: ItemFields): ReadonlyArray<StoredDifference> => {
  const was = itemText(stored)
  const now = itemText(item)
  return keepSome(fields, (field) =>
    was[field] === now[field] ? O.none() : O.some({ field, stored: was[field], file: now[field] })
  )
}

/** Unit cost times quantity on hand over the rows where both read, in ten-thousandths of a dollar. */
const stockValue = (rows: ReadonlyArray<ReviewedRow>): string =>
  unitsToDecimal(
    A.reduce(rows, 0n, (total, row) => {
      const cost = readUnitCost(row.values.unitCost)
      const quantity = isBlank(row.values.quantityOnHand) ? O.some(0) : readCount(row.values.quantityOnHand)
      return O.isSome(cost) && O.isSome(quantity) ? total + decimalUnits(cost.value) * BigInt(quantity.value) : total
    })
  )

/**
 * Why a row is left out when another row with its SKU was kept: the sentence names the kept row, and the SKU where
 * the two rows say different things (Benjamin, 2026-11-29: "Reason names the kept row").
 *
 * @example leftOutForKept({ sku: "ABC-0001", kept: "4", copy: true })
 * // "This row is a copy of row 4, which was kept. It is left out."
 * @example leftOutForKept({ sku: "ABC-0001", kept: "4", copy: false })
 * // "SKU ABC-0001 is also on row 4 with different values. Row 4 was kept, so this row is left out."
 */
export const leftOutForKept = (input: {
  readonly sku: string
  readonly kept: string
  readonly copy: boolean
}): string =>
  input.copy
    ? `This row is a copy of row ${named(input.kept)}, which was kept. It is left out.`
    : `SKU ${named(inCapitals(input.sku))} is also on row ${named(input.kept)} with different values. Row ${named(input.kept)} was kept, so this row is left out.`

/**
 * Reviews the file. Every row lands in exactly one of four places and the counts add up to the rows. A row is ready
 * only when every value reads exactly as an item stores it, through the file's own text, a form-only rule fix nobody
 * undid, or a decision the person made. Two rows with one SKU are both held until the person keeps one: the keep is
 * that row's decision alone, and the others are left out by `amongRivals`, each naming the kept row. A row whose
 * SKU reads and is stored is already there when it says what is stored, and also when another of its cells does not
 * read yet: the item is stored and the row adds nothing. The exception is a row the person acted on (a typed value,
 * an accepted proposal, or Replace): it waits and shows the cell that does not read (DECISIONS.md, "A stored SKU that
 * reads, with another cell that does not, on a row the person acted on"). When a row reads as an item that says
 * something else it waits for the person to keep the stored item or replace it, and nothing stored changes without
 * that.
 */
export const review = (input: {
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
  readonly decisions: SavedDecisions
  /** The organization's items that share a SKU with a row of the file (or with a SKU the person typed). */
  readonly storedItems: ReadonlyArray<ItemFields>
  /**
   * The ids (`rowId`) of rows an earlier confirm of this same import created. They are already there, whatever
   * their SKU.
   */
  readonly createdIds: ReadonlyArray<string>
  /** How a row becomes items: `itemsOfRow`, unless a test tries a file whose rows hold several. */
  readonly itemsOf: ItemsOfRow
  /**
   * The import's stored suggestions (`ImportView.suggestions`). Each becomes a proposal on its row that waits for
   * the person; the screen and the server pass the same list, so both see the same proposals.
   */
  readonly suggestions: ReadonlyArray<Suggestion>
}): Review => {
  const ctx = makeContext(input)
  const created = HashSet.fromIterable(input.createdIds)
  const decisionOf = (row: FileRow): RowDecision => decidedFor(input.decisions, row.id)

  const first = A.map(ctx.rows, (row) => {
    const decision = decisionOf(row)
    const proposals = keepSome(fields, (field) => proposeFor(ctx, row, field))
    const changes: Array<Change> = []
    const values = ofEachField((field) => {
      const typed = typedValue(decision, field)
      const proposed = A.findFirst(proposals, (p) => p.field === field)
      const text = row.file[field]
      if (O.isSome(typed)) {
        const to = canonical(field, typed.value)
        if (to !== text) {
          changes.push(typedChange({ field, from: text, to }))
        }
        return to
      }
      if (O.isSome(proposed) && inForce(proposed.value, decision)) {
        const p = proposed.value
        const accepted = A.contains(decision.accepted, field)
        const proposal = { field, from: text, to: p.to, basis: p.basis, confidence: O.some(p.confidence) }
        // In force without an accept only when it is a form-only rule's fix: `inForce` says so.
        changes.push(accepted ? acceptedProposal({ ...proposal, source: p.by }) : appliedByRule(proposal))
        return p.to
      }
      return text
    })
    const key = skuKey({ sku: values.sku })
    const mine = HashSet.has(created, row.id)
    // The file's own SKU is stored. Compared by key, so a SKU whose spaces were trimmed is still the file's SKU.
    const storedItem =
      !mine && key !== "" && skuKey({ sku: row.file.sku }) === key ? ctx.storedOf(key) : O.none<ItemFields>()
    const item = toItem(values)
    // It differs only when the row reads as an item and that item says something else than what is stored: then it
    // asks. A row whose SKU reads and is stored, with another cell that does not read yet, is already there all the
    // same: the item is stored, nothing in the row is compared, and nothing stored changes. Two things keep such a
    // row waiting: a SKU that does not read yet as written (lower case, with its proposal open), until it reads, and
    // the person's own act on the row (`theirs`, below).
    const stored = O.isSome(storedItem) && O.isSome(item) ? differences(storedItem.value, item.value) : []
    const differs = stored.length > 0
    const replace = differs && StoredChoice.guards.replace(decision.stored)
    // What the person did to this row stands: a row they typed a value on, accepted a proposal on, or chose to
    // replace the stored item with, is not put away as already there because a cell of it does not read. It waits
    // and shows that cell. An accepted proposal counts as a typed value does: the same SKU reached either way gives
    // the same outcome. Decided in DECISIONS.md: "A stored SKU that reads, with another cell that does not, on a row
    // the person acted on".
    const theirs =
      !R.isEmptyRecord(decision.edits) ||
      A.isReadonlyArrayNonEmpty(decision.accepted) ||
      StoredChoice.guards.replace(decision.stored)
    const already =
      mine ||
      (O.isSome(storedItem) &&
        skuPattern.test(values.sku) &&
        (O.isNone(item) ? !theirs : !differs || StoredChoice.guards.keep(decision.stored)))
    return {
      row,
      decision,
      proposals,
      values,
      changes,
      key,
      item,
      stored,
      differs,
      replace,
      already,
      mine,
      keptStored: differs && StoredChoice.guards.keep(decision.stored),
      out: isLeftOut(decision)
    }
  })

  // One item per SKU: rows that share a key are rivals, whatever the person has done to them so far.
  const groups = A.groupBy(
    A.filter(first, (entry) => entry.key !== "" && !entry.already),
    (entry) => `sku:${entry.key}`
  )
  const rows = A.map(first, (entry): ReviewedRow => {
    const group = O.match(R.get(groups, `sku:${entry.key}`), { onNone: A.empty, onSome: identity })
    const twins = A.filter(group, (other) => other.row.id !== entry.row.id)
    const kept = A.some(group, (other) => RivalStanding.is.kept(standingOf(other.decision)))
    const among = amongRivals({
      own: standingOf(entry.decision),
      rivals: A.map(twins, (other) => ({ standing: standingOf(other.decision), entry: other }))
    })
    // Left out by the keep of another row with its SKU. A row already there is skipped whatever its rivals hold.
    const keeper = entry.out || entry.already ? O.none() : O.map(among.leftOutFor, (rival) => rival.entry)
    const sku = cellValue(entry.values.sku)
    const changed: O.Option<Problem> =
      entry.differs && StoredChoice.guards.undecided(entry.decision.stored)
        ? O.some({
            kind: "changed",
            tone: "decision",
            field: O.some("sku"),
            message: `SKU ${named(sku)} is already there with other values (${A.join(
              A.map(entry.stored, (difference) => fieldLabels[difference.field]),
              ", "
            )}). Keep the stored item, or replace it with this row.`,
            ask: O.none(),
            choices: ["keep", "replace"],
            note: O.some(`${plural(entry.stored.length, "value differs", "values differ")}`),
            proposal: O.none(),
            rivals: []
          })
        : O.none()
    const all = problemsOf(
      ctx,
      entry.row,
      entry.values,
      entry.already
        ? []
        : // Once a row is kept, the rows left out for it are no longer in question: only the ones still contending are named.
          A.map(kept ? A.map(among.contenders, (rival) => rival.entry) : twins, (other) => ({
            id: other.row.id,
            place: placeOf(other.row),
            same: sameValues(entry.values, other.values)
          })),
      changed
    )
    const twice = (problem: Problem): boolean => problem.kind === "duplicate" || problem.kind === "clash"
    const problems = A.filter(all, (problem) => !twice(problem) || A.isReadonlyArrayNonEmpty(among.contenders))
    const open: RowStatus =
      entry.out || O.isSome(keeper) ? "out" : entry.already ? "already" : problems.length > 0 ? "needs" : "ready"
    const item = RowStatus.is.ready(open) ? entry.item : O.none<ItemFields>()
    const status: RowStatus = RowStatus.is.ready(open) && O.isNone(item) ? "needs" : open
    // A row that waits with no problem left still has a reason: one that does not read as an item.
    const waiting = (): O.Option<string> =>
      O.orElse(
        O.map(A.head(problems), (problem) => problem.message),
        () => (O.isNone(item) ? O.some(unreadReason) : O.none())
      )
    const reason = RowStatus.is.out(status)
      ? O.some(
          O.match(keeper, {
            onNone: () => "You left this row out.",
            onSome: (kept) =>
              leftOutForKept({ sku, kept: placeOf(kept.row), copy: sameValues(entry.values, kept.values) })
          })
        )
      : RowStatus.is.already(status)
        ? O.some(
            entry.mine
              ? "This row was imported from this file earlier."
              : entry.keptStored
                ? `SKU ${named(sku)} is already there with other values. You kept the stored item.`
                : `SKU ${named(sku)} is already there. It is skipped, not changed.`
          )
        : waiting()
    const shown = RowStatus.is.needs(status) ? problems : []
    return {
      rowNumber: entry.row.rowNumber,
      part: entry.row.part,
      id: entry.row.id,
      file: entry.row.file,
      values: entry.values,
      proposals: entry.proposals,
      problems: shown,
      status,
      outcome: !RowStatus.is.needs(status)
        ? status
        : shown.length === 0 || A.some(shown, (problem) => problem.tone === "blocker")
          ? "cannot"
          : "decision",
      kept: hasKeep(entry.decision),
      leftOutFor: O.map(keeper, (kept) => kept.row.id),
      changes: entry.changes,
      item,
      update: RowStatus.is.ready(status) && entry.replace,
      stored: entry.stored,
      reason,
      // Every problem of a row that waits, in the order the screen asks them: a row with two names both.
      reasons:
        RowStatus.is.needs(status) && problems.length > 0
          ? A.dedupe(A.map(problems, (problem) => problem.message))
          : A.fromOption(reason)
    }
  })

  const count = (status: RowStatus): number => A.filter(rows, (row) => row.status === status).length
  const outcome = (wanted: RowOutcome): number => A.filter(rows, (row) => row.outcome === wanted).length
  const ready = A.filter(rows, (row) => RowStatus.is.ready(row.status))
  const readyItems = keepSome(ready, (row) => row.item)
  const readyQuantities = keepSome(uoms, (unit): O.Option<UnitTotal> => {
    const inUnit = A.filter(readyItems, (item) => item.uom === unit)
    return inUnit.length === 0
      ? O.none()
      : O.some({ unit, quantity: A.reduce(inUnit, 0, (total, item) => total + item.quantityOnHand) })
  })
  const byRule = A.map(
    A.filter(rows, (row) => RowStatus.is.ready(row.status) || RowStatus.is.needs(row.status)),
    (row) => A.filter(row.changes, Change.guards.appliedByRule).length
  )

  return {
    mapping: ctx.mapping,
    unusedColumns: ctx.unusedColumns,
    rows,
    totalRows: A.map(ctx.totals, (row) => row.rowNumber),
    counts: {
      rows: rows.length,
      fileRows: ctx.fileRows,
      ready: count("ready"),
      needs: count("needs"),
      decision: outcome("decision"),
      cannot: outcome("cannot"),
      out: count("out"),
      already: count("already"),
      updates: A.filter(rows, (row) => row.update).length
    },
    fixed: {
      rows: A.filter(byRule, (cells) => cells > 0).length,
      cells: A.reduce(byRule, 0, (total, cells) => total + cells)
    },
    sums: {
      fileStockValue: stockValue(rows),
      readyStockValue: stockValue(ready),
      readyQuantities
    }
  }
}

/**
 * The first open problem of a row for the values on screen, with its proposal when the value is still the file's.
 * The review screen calls this after the person types a value, so the next thing wrong with the row shows at once.
 * It sees one row: a SKU typed to match another row's is caught by `review` on the next pass and by the commit.
 */
export const recheckRow = (input: {
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
  readonly storedItems: ReadonlyArray<ItemFields>
  readonly itemsOf: ItemsOfRow
  readonly suggestions: ReadonlyArray<Suggestion>
}): ((row: { readonly id: string; readonly values: Readonly<Record<string, string>> }) => O.Option<Problem>) => {
  const ctx = makeContext(input)
  // Keyed by plain text: the screen asks by the key its region holds for the row.
  const byId: Readonly<Record<string, (typeof ctx.rows)[number]>> = R.fromEntries(
    A.map(ctx.rows, (row) => [row.id, row] as const)
  )
  const byKey = A.groupBy(
    A.filter(ctx.rows, (row) => skuKey({ sku: row.file.sku }) !== ""),
    (row) => `sku:${skuKey({ sku: row.file.sku })}`
  )
  return (row) => {
    const known = R.get(byId, row.id)
    if (O.isNone(known)) return O.none()
    // A field the screen's row has no value for reads as an empty cell.
    const values = ofEachField((field) => {
      const text = O.match(R.get(row.values, field), { onNone: () => emptyText, onSome: identity })
      return text === known.value.file[field] ? text : canonical(field, text)
    })
    const rivals = A.map(
      A.filter(
        O.match(R.get(byKey, `sku:${skuKey({ sku: values.sku })}`), { onNone: A.empty, onSome: identity }),
        (other) => other.id !== row.id
      ),
      (other) => ({ id: other.id, place: placeOf(other), same: sameValues(values, other.file) })
    )
    return A.head(problemsOf(ctx, known.value, values, rivals, O.none()))
  }
}

/**
 * The draft a new import starts with. With `ruleFixes` "propose" every lossless rule fix is held back, so nothing
 * from the file is changed until the person takes it; with "apply" the draft is empty and the fixes are in force.
 *
 * @example
 * // A file whose row 18 has a form-only rule fix for its unit ("bx"): the fix is held back for the person.
 * firstDecisions({ table, choices: [], mode: "propose", itemsOf: itemsOfRow }) // { "row-18": decisionOf({ reverted: ["uom"] }) }
 * firstDecisions({ table, choices: [], mode: "apply", itemsOf: itemsOfRow }) // {}
 */
export const firstDecisions = (input: {
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
  readonly mode: "propose" | "apply"
  readonly itemsOf: ItemsOfRow
}): SavedDecisions => {
  if (input.mode === "apply") return {}
  const current = review({ ...input, decisions: {}, storedItems: [], createdIds: [], suggestions: [] })
  return R.fromEntries(
    keepSome(current.rows, (row) => {
      const safe = A.map(
        A.filter(row.proposals, (proposal) => proposal.lossless),
        (proposal) => proposal.field
      )
      return safe.length === 0 ? O.none() : O.some([row.id, decisionOf({ reverted: safe })] as const)
    })
  )
}

/**
 * Carries a draft over a change of columns: a lossless fix that did not exist before is held
 * back the same way the first draft holds them, and what the person already decided is kept as it is.
 */
export const carryDecisions = (input: {
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
  readonly decisions: SavedDecisions
  readonly mode: "propose" | "apply"
  readonly itemsOf: ItemsOfRow
}): SavedDecisions => {
  const fresh = firstDecisions(input)
  const kept = input.decisions
  const merged = A.map(A.dedupe([...R.keys(fresh), ...R.keys(kept)]), (id) => {
    const before = decidedFor(kept, id)
    const held = decidedFor(fresh, id).reverted
    const reverted = A.dedupe([...before.reverted, ...A.filter(held, (field) => !A.contains(before.accepted, field))])
    return [id, { ...before, reverted }] as const
  })
  return R.fromEntries(merged)
}
