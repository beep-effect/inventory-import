/**
 * The review of a file of records: one pure function that turns the staged table, the column choices and the
 * person's decisions into rows that are ready, need the person, are left out or are already there. The screen and
 * the commit both call `review`, so the server can never write a row the screen refused. The one thing a reader must
 * not break: nothing here changes a value on its own. A different reading of a cell is in force only through a
 * decision the person made (or, with `ruleFixes` set to "apply", a lossless rule the person can undo).
 *
 * The rules below are the example record's (src/domain/Record.ts): a brief's own thing replaces them. Each rule is
 * one kind of problem (`problemKinds`), one check (`fault`) and at most one proposal (`proposeFor`).
 */
import { Array as Arr, HashSet, Option, Record as Rec, Schema, String as Str } from "effect"
import { type FileProblem, fileProblem } from "./FileProblem.ts"
import { codeKey, isoDate, readCents, readDate, readQuantity, type RecordFields, units } from "./Record.ts"
import type { SpreadsheetTable } from "./Spreadsheet.ts"

/**
 * Whether the rules' lossless fixes (another spelling of a listed unit, spaces round a code, a date written another
 * way) wait for the person ("propose") or arrive in force with an undo ("apply"). One line to switch: the review
 * screen and the server's first draft both read it.
 */
export const ruleFixes: "propose" | "apply" = "propose"

/** The fields of a record, in the order the screens list them. */
export const fields = ["code", "name", "quantity", "unit", "price", "date", "note"] as const

/** One field of a record that a file column can be matched to. */
export const Field = Schema.Literals(fields).annotate({
  description: "One field of a record that a file column can be matched to"
})
/** The decoded value of `Field`: one field of a record that a file column can be matched to. */
export type Field = typeof Field.Type

/** The words the screens use for each field. Every reason uses these, never the property name. */
export const fieldLabels: Record<Field, string> = {
  code: "Code",
  name: "Name",
  quantity: "Quantity",
  unit: "Unit",
  price: "Price",
  date: "Date",
  note: "Note"
}

/** Fields a record must have. A file with no column for one of these cannot produce a ready row. */
export const requiredFields: ReadonlyArray<Field> = ["code", "name", "quantity", "unit", "date"]

const bounded = (max: number) => Schema.String.check(Schema.isMaxLength(max))

/** One cell as the reader found it: `text` with nothing coerced, and `shown` when Excel displays it differently. */
export const StagedCell = Schema.Struct({
  text: bounded(32767).annotate({ description: "The cell's value as text, nothing coerced", examples: ["120"] }),
  shown: Schema.optionalKey(bounded(32767)).annotate({
    description: "What Excel displays, when that differs from the value; left out otherwise"
  })
}).annotate({
  identifier: "StagedCell",
  description:
    "One cell as the reader found it: `text` with nothing coerced, and `shown` when Excel displays it differently"
})
/** The decoded value of `StagedCell`: one cell as the reader found it. */
export type StagedCell = typeof StagedCell.Type

/**
 * One data row of the file. `rowNumber` is the row the person sees in Excel: a row's identity, and, with its part,
 * the identity of each record the row holds (`rowId`). Never offset to tell a row's records apart.
 */
export const StagedRow = Schema.Struct({
  rowNumber: Schema.Int.annotate({ description: "The row number Excel shows, so 'row 56' on a screen is findable" }),
  cells: Schema.Array(StagedCell).annotate({ description: "The row's cells, in the order of the file's columns" })
}).annotate({ identifier: "StagedRow", description: "One data row of the file" })
/** The decoded value of `StagedRow`: one data row of the file. */
export type StagedRow = typeof StagedRow.Type

/** A column of the file: its position, Excel's letter and the heading as shown. */
export const StagedColumn = Schema.Struct({
  index: Schema.Int.annotate({ description: "The column's position in the file, from 0", examples: [3] }),
  letter: bounded(8).annotate({ description: "The column's letter in Excel: A, B, AA", examples: ["D"] }),
  label: bounded(32767).annotate({ description: "The heading as the file shows it", examples: ["Unit"] })
}).annotate({
  identifier: "StagedColumn",
  description: "A column of the file: its position, Excel's letter and the heading as shown"
})
/** The decoded value of `StagedColumn`: a column of the file. */
export type StagedColumn = typeof StagedColumn.Type

/** Something the reader did, skipped or noticed, as the sentence it wrote. */
export const StagedNote = Schema.Struct({
  kind: bounded(40).annotate({ description: "What kind of note it is, as the reader names it" }),
  level: Schema.Literals(["info", "warning"]).annotate({ description: "warning: something the person should look at" }),
  message: bounded(4000).annotate({ description: "The sentence the reader wrote" }),
  rows: Schema.Array(Schema.Int).annotate({
    description: "The rows of the file it is about, as Excel numbers them; empty when it is about the whole file"
  })
}).annotate({
  identifier: "StagedNote",
  description: "Something the reader did, skipped or noticed, as the sentence it wrote"
})
/** The decoded value of `StagedNote`: something the reader did, skipped or noticed, as the sentence it wrote. */
export type StagedNote = typeof StagedNote.Type

/**
 * An uploaded file as the server keeps it until the person confirms: the reader's table, trimmed to what the
 * review needs. Nothing in it is a record yet.
 */
export const StagedTable = Schema.Struct({
  fileName: bounded(255).annotate({ description: "The file's name as it was chosen", examples: ["records.csv"] }),
  kind: Schema.Literals(["csv", "xlsx"]).annotate({ description: "What kind of file it was read as" }),
  sheet: Schema.NullOr(bounded(200)).annotate({ description: "The sheet the table came from; null for a CSV" }),
  headerRowNumber: Schema.Int.annotate({
    description: "The row the headings are on, as Excel numbers it",
    examples: [1]
  }),
  columns: Schema.Array(StagedColumn).annotate({ description: "The file's columns, in order" }),
  rows: Schema.Array(StagedRow).annotate({ description: "The data rows, in file order" }),
  notes: Schema.Array(StagedNote).annotate({ description: "What the reader did, skipped or noticed" })
}).annotate({
  identifier: "StagedTable",
  description:
    "An uploaded file as the server keeps it until the person confirms: the reader's table, trimmed to what the review needs"
})
/** The decoded value of `StagedTable`: an uploaded file as the server keeps it until the person confirms. */
export type StagedTable = typeof StagedTable.Type

const { rows: _rows, ...headFields } = StagedTable.fields

/**
 * A staged file without its rows: name, sheet, columns and the reader's notes. An upload sends it first and the rows
 * after it in chunks, and the server stores it beside the rows, so the rows never travel with it.
 */
export const StagedHead = Schema.Struct(headFields).annotate({
  identifier: "StagedHead",
  description: "A staged file without its rows: name, sheet, columns and the reader's notes"
})
/** The decoded value of `StagedHead`: a staged file without its rows. */
export type StagedHead = typeof StagedHead.Type

/**
 * Trims the reader's table to what the server stages. Nothing is coerced: each cell keeps its stored text, and
 * what Excel displays when that differs.
 */
export const stageTable = (input: { readonly table: SpreadsheetTable }): StagedTable => {
  const { table } = input
  return {
    fileName: table.fileName,
    kind: table.kind,
    sheet: table.format._tag === "xlsx" ? table.format.chosen.name : null,
    headerRowNumber: table.headerRowNumber,
    columns: Arr.map(table.columns, (column) => ({ index: column.index, letter: column.letter, label: column.label })),
    rows: Arr.map(table.rows, (row) => ({
      rowNumber: row.rowNumber,
      cells: Arr.map(row.cells, (cell) =>
        cell.shown === undefined || cell.shown === cell.text
          ? { text: cell.text }
          : { text: cell.text, shown: cell.shown }
      )
    })),
    notes: Arr.map(table.notes, (note) => ({
      kind: note.kind,
      level: note.level,
      message: note.message,
      rows: note.rows
    }))
  }
}

/**
 * The most rows one import stages. Past it the person is asked to split the file. Measured on a local D1
 * (`SCALE=50000 bun run test test/server/Scale.http.test.ts`): 50,000 rows stage in 6 to 16 s, review in 0.7 s
 * and confirm in about 11 s, in 200 statements of two bound values each. Larger files were not measured.
 */
export const maxStagedRows = 50000

/**
 * Why a file cannot be staged, as a `FileProblem` for the person, or null when it can. It takes counts, not rows, so
 * the reader asks before anything is sent, the server asks again when an upload begins (before any row arrives) and
 * once more when it finishes, and the words are the same wherever it is refused.
 *
 * @example stagingProblem({ fileName: "records.csv", rowCount: 50001, columnCount: 10 })?.problem
 * // '"records.csv" has 50001 rows. Up to 50000 can be imported at a time.'
 */
export const stagingProblem = (input: {
  readonly fileName: string
  readonly rowCount: number
  readonly columnCount: number
}): FileProblem | null => {
  const { fileName, rowCount, columnCount } = input
  if (rowCount <= 0) return fileProblem.noRows({ fileName })
  if (rowCount > maxStagedRows) return fileProblem.tooManyRows({ fileName, rows: rowCount, limit: maxStagedRows })
  if (columnCount > 200) return fileProblem.tooManyColumns({ fileName, columns: columnCount })
  return null
}

/** A column the person chose for a field. `column` null means none, on purpose. */
export const MappingChoice = Schema.Struct({
  field: Field,
  column: Schema.NullOr(Schema.Int).annotate({
    description: "The file column's position, from 0; null for none, on purpose"
  }),
  by: Schema.Literals(["person"]).annotate({ description: "Who chose it: always a person" })
}).annotate({
  identifier: "MappingChoice",
  description: "A column the person chose for a field; column null means none, on purpose"
})
/** The decoded value of `MappingChoice`: the column chosen for a field, or none. */
export type MappingChoice = typeof MappingChoice.Type

/** How one field is filled: from which file column, and how that was settled. */
export const ColumnMatch = Schema.Struct({
  field: Field,
  column: Schema.NullOr(Schema.Int).annotate({
    description: "The file column's position, from 0; null when no column fills the field"
  }),
  header: Schema.NullOr(Schema.String).annotate({ description: "That column's heading; null with no column" }),
  how: Schema.Literals(["heading", "person", "none"]).annotate({
    description: "Matched by its heading, chosen by a person, or not matched"
  }),
  examples: Schema.Array(Schema.String).annotate({
    description: "A few values from that column, to check the match by eye"
  })
}).annotate({
  identifier: "ColumnMatch",
  description: "How one field is filled: from which file column, and how that was settled"
})
/** The decoded value of `ColumnMatch`: how one field is filled. */
export type ColumnMatch = typeof ColumnMatch.Type

/** How sure a proposal's source is, in a word. Code sets it from the file's own rows. */
export const Confidence = Schema.Literals(["high", "medium", "low"]).annotate({
  description: "How sure a proposal's source is, in a word"
})
/** The decoded value of `Confidence`: how sure a proposal's source is, in a word. */
export type Confidence = typeof Confidence.Type

/**
 * What the person has decided about one row, in the review screen's own serialisable shape: left out, kept over
 * another row with the same code, proposals accepted or undone by field, and values typed by field.
 */
export const RowDecision = Schema.Struct({
  out: Schema.optionalKey(Schema.Boolean).annotate({ description: "True: the person left the row out" }),
  kept: Schema.optionalKey(Schema.Boolean).annotate({
    description: "True: the person kept this row over another with the same code"
  }),
  accepted: Schema.optionalKey(Schema.Array(bounded(40)).check(Schema.isMaxLength(fields.length))).annotate({
    description: "Fields whose proposal the person accepted"
  }),
  reverted: Schema.optionalKey(Schema.Array(bounded(40)).check(Schema.isMaxLength(fields.length))).annotate({
    description: "Fields whose proposal the person undid: the file's value stands"
  }),
  edits: Schema.optionalKey(
    Schema.Record(bounded(40), bounded(500)).check(Schema.isMaxProperties(fields.length))
  ).annotate({ description: "Values the person typed, by field" })
}).annotate({
  identifier: "RowDecision",
  description:
    "What the person has decided about one row, in the review screen's own serialisable shape: left out, kept over another row with the same code, proposals accepted or undone by field, and values typed by field"
})
/** The decoded value of `RowDecision`: what the person decided about one row. */
export type RowDecision = typeof RowDecision.Type

/** Every row's decision by row id (`row-56`). This is the draft the server keeps while the person reviews. */
export const SavedDecisions = Schema.Record(bounded(40), RowDecision)
  .check(Schema.isMaxProperties(50000))
  .annotate({ description: "Every row's decision by row id (`row-56`)" })
/** The decoded value of `SavedDecisions`: every row's decision by row id (`row-56`). */
export type SavedDecisions = typeof SavedDecisions.Type

/**
 * The id the review screen, the saved decisions and the commit use for one record of the file: its row's number,
 * and its part when the row holds several records. A row that is one record (no part, or part 0) is "row-56", as it
 * always was; the second record of row 8 is "row-8.2", well inside the 40 characters a decision's key may have.
 *
 * @example
 * rowId({ rowNumber: 56 }) // "row-56"
 * rowId({ rowNumber: 8, part: 2 }) // "row-8.2"
 */
export const rowId = (input: { readonly rowNumber: number; readonly part?: number | undefined }): string =>
  input.part === undefined || input.part === 0 ? `row-${input.rowNumber}` : `row-${input.rowNumber}.${input.part}`

/**
 * Where a record is, as a sentence names it after "row": the row's number, and the file's word for the record when
 * the row holds several. A row that is one record reads as it always did.
 *
 * @example
 * rowPlace({ rowNumber: 8 }) // "8"
 * rowPlace({ rowNumber: 8, label: "Feb" }) // "8 · Feb"
 */
export const rowPlace = (input: { readonly rowNumber: number; readonly label?: string | null | undefined }): string =>
  input.label === undefined || input.label === null || input.label === ""
    ? `${input.rowNumber}`
    : `${input.rowNumber} · ${input.label}`

/**
 * One record a row of the file holds: which of the row's records it is, the file's own word for it, and its values
 * by field. A row that is one record has part 0 and no label.
 */
export type RowRecord = {
  /** 0 when the row is one record; 1, 2, ... for each of several, in the row's own order. */
  readonly part: number
  /** The value that tells the row's records apart, in the file's words ("Feb", a lot number); null for part 0. */
  readonly label: string | null
  /** The record's values by field, read from the row. */
  readonly file: Readonly<Record<Field, string>>
}

/**
 * How one row of the file becomes records: given the row as staged and its values by field as the columns read
 * them, the records it holds. A file with a quantity column per month, or a row that lists two lots, returns one
 * record per month or lot (parts 1, 2, ...). A row that holds none returns nothing and is still one entry, part 0,
 * with the reason its values give: never dropped.
 */
export type RecordsOfRow = (input: {
  readonly row: StagedRow
  readonly file: Readonly<Record<Field, string>>
}) => ReadonlyArray<RowRecord>

/** The example's file: each row is one record. */
export const oneRecordPerRow: RecordsOfRow = ({ file }) => [{ part: 0, label: null, file }]

/**
 * How this project's files turn rows into records. One line to change, like `ruleFixes`: the review screen and the
 * server both review with it (the server through `RecordsOfRow` in `src/server/ImportShape.ts`, which defaults to it).
 */
export const recordsOfRow: RecordsOfRow = oneRecordPerRow

/**
 * The kinds of problem a row can have. The label is the tag on screen: one or two words, because every kind with
 * rows is a filter above the table and the screen has a budget of words. The full sentence is `Problem.message`.
 */
export const problemKinds = [
  { id: "missing", label: "Missing", tone: "blocker" },
  { id: "column", label: "No column", tone: "blocker" },
  { id: "stored", label: "Code in use", tone: "blocker" },
  { id: "unit", label: "Unit", tone: "decision" },
  { id: "number", label: "Number", tone: "decision" },
  { id: "date", label: "Date", tone: "decision" },
  { id: "price", label: "Price", tone: "decision" },
  { id: "spaces", label: "Spaces", tone: "decision" },
  { id: "clash", label: "Code clash", tone: "decision" },
  { id: "duplicate", label: "Copy", tone: "decision" }
] as const
/** The id of one kind of problem (`problemKinds`): what a row's problem is filed under on the screen and in the API. */
export type ProblemKindId = (typeof problemKinds)[number]["id"]

/** A change to one cell that a rule proposes, with how sure it is and the evidence. */
export type Proposal = {
  readonly field: Field
  /** The kind of problem this change settles. */
  readonly kind: ProblemKindId
  readonly to: string
  readonly by: "rule"
  /** True when the change loses nothing: another way of writing the same value. Only these are "safe". */
  readonly lossless: boolean
  readonly confidence: Confidence
  /** One sentence of evidence from the file's rows. */
  readonly basis: string
  /** The other values the person may pick when the proposal is a question (`confidence` low). */
  readonly alternatives: ReadonlyArray<string>
  /** Identical changes share a group, so one accept can settle them all. */
  readonly group: string
}

/** Why a row is not ready, in words for the person. */
export type Problem = {
  readonly kind: ProblemKindId
  readonly field: Field | null
  /** A full sentence naming the column and the value: the reason in the not-imported file. */
  readonly message: string
  /** What the edit button says when typing is the only honest option. */
  readonly ask: string | null
  /** A few words beside the tag ("also row 31"). */
  readonly note: string | null
  readonly proposal: Proposal | null
  /** The ids (`rowId`) of the other records that share this record's code. */
  readonly rivals: ReadonlyArray<string>
}

/** One value that differs from the file, and who is behind it: what the activity view shows per row. */
export const Change = Schema.Struct({
  field: Field,
  from: Schema.String.annotate({ description: "The value as the file gives it", examples: ["kg"] }),
  to: Schema.String.annotate({ description: "The value the import wrote in its place", examples: ["Kilogram"] }),
  source: Schema.Literals(["rule", "person"]).annotate({ description: "Where the new value came from" }),
  decidedBy: Schema.Literals(["person", "rule"]).annotate({ description: "Who put it in force" }),
  how: Schema.Literals(["accepted a proposal", "typed or chose a value", "applied by a rule"]).annotate({
    description: "How the new value came to stand, in the words the activity view shows"
  }),
  basis: Schema.NullOr(Schema.String).annotate({
    description: "What a proposal rested on, in a sentence; null for a value a person typed"
  }),
  confidence: Schema.NullOr(Confidence).annotate({
    description: "How sure a proposal's source was; null where there was no proposal"
  })
}).annotate({
  identifier: "Change",
  description: "One value that differs from the file, and who is behind it: what the activity view shows per row"
})
/** The decoded value of `Change`: one value that differs from the file, and who is behind it. */
export type Change = typeof Change.Type

/** Where a record stands. The four counts add up to the records of the file. */
export type RowStatus = "ready" | "needs" | "out" | "already"

/** One record of the file as the review reads it: a row of the file, or one of the records a row holds. */
export type ReviewedRow = {
  /** Excel's number of the row it came from, never offset: two records of one row share it. */
  readonly rowNumber: number
  /** Which of its row's records it is, when the row holds several (1, 2, ...); absent for a row that is one record. */
  readonly part?: number
  /** The file's word for it among its row's records ("Feb"), when the row holds several. */
  readonly partLabel?: string
  /** `rowId` of its row and part: what decisions, rivals and outcomes are keyed on. */
  readonly id: string
  /** The file's text by field. */
  readonly file: Readonly<Record<Field, string>>
  /** The values after the person's decisions: what would be imported. */
  readonly values: Readonly<Record<Field, string>>
  /** Every proposal for this row, whether or not it is in force. */
  readonly proposals: ReadonlyArray<Proposal>
  /** What is still open, values that need a real decision first, then the lossless fixes. */
  readonly problems: ReadonlyArray<Problem>
  readonly status: RowStatus
  readonly kept: boolean
  readonly changes: ReadonlyArray<Change>
  /** The record this row becomes; null unless it is ready. */
  readonly record: RecordFields | null
  /** Why it would not be imported; null when ready. */
  readonly reason: string | null
}

/** A quantity added up in one unit: totals never add different units. */
export type UnitTotal = { readonly unit: string; readonly quantity: number }

/** The whole review of one file. */
export type Review = {
  readonly mapping: ReadonlyArray<ColumnMatch>
  readonly unusedColumns: ReadonlyArray<StagedColumn>
  readonly rows: ReadonlyArray<ReviewedRow>
  /** Rows the file uses to add itself up. A check, never a record. */
  readonly totalRows: ReadonlyArray<number>
  readonly counts: {
    /** Records reviewed: one per row of the file, or more when a row holds several. The four below add up to it. */
    readonly rows: number
    /** Rows of the file behind them, total rows not counted: "12 rows in the file, 31 records". */
    readonly fileRows: number
    readonly ready: number
    readonly needs: number
    readonly out: number
    readonly already: number
  }
  readonly sums: {
    /** Every price the file holds that reads as money, in whole cents. */
    readonly filePriceCents: number
    /** The price on the file's own total row, when it has one. */
    readonly totalRowPriceCents: number | null
    /** The prices of the rows that would be imported. */
    readonly readyPriceCents: number
    /** The quantities of the rows that would be imported, one total per unit. */
    readonly readyQuantities: ReadonlyArray<UnitTotal>
  }
}

/** Fields read from a cell's stored text, not from what Excel shows: money from the digits, a date cell as ISO. */
const storedTextFields: ReadonlyArray<Field> = ["price", "date"]

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

/** Maps and keeps the values that exist. Effect 4's `Arr.filterMap` takes a Result, not an Option. */
const keepSome = <A, B>(list: ReadonlyArray<A>, f: (a: A, index: number) => Option.Option<B>): Array<B> =>
  Arr.getSomes(Arr.map(list, f))

const headingKey = (heading: string): string => Str.toLowerCase(Str.replace(/[^a-z0-9]/gi, "")(heading))

const headingWords: Record<Field, ReadonlyArray<string>> = {
  code: ["code", "sku", "itemcode", "partnumber", "partno", "reference", "ref", "id"],
  name: ["name", "item", "itemname", "title"],
  quantity: ["quantity", "qty", "count", "onhand"],
  unit: ["unit", "uom", "unitofmeasure", "units"],
  price: ["price", "unitprice", "cost", "unitcost"],
  date: ["date", "day", "dated"],
  note: ["note", "notes", "remark", "remarks", "comment", "comments", "memo"]
}

/**
 * The text of a cell as the review reads it. A price is read from the stored digits, so a cost Excel shows as
 * "$3.65" but stores as 3.6549 is held, not rounded, and a date cell from its stored date (ISO), whatever format
 * Excel shows it in. Everything else is what the person sees: a code stored as 123 with a five-digit format is
 * "00123". Spaces round a value are kept: trimming them is a proposal.
 */
const cellText = (field: Field, cell: StagedCell | undefined): string => {
  const text = cell === undefined ? "" : Arr.contains(storedTextFields, field) ? cell.text : (cell.shown ?? cell.text)
  // A cell holding only spaces is an empty cell: the screen then says "Empty" instead of showing nothing.
  return Str.trim(text) === "" ? "" : text
}

const shownText = (cell: StagedCell | undefined): string => (cell === undefined ? "" : (cell.shown ?? cell.text))

const isTotalText = (text: string): boolean => /^(grand\s+)?totals?:?$/i.test(Str.trim(text))

/** The rows that add the file up: the ones the reader named, and any row with a cell that says only "Total". */
const totalRowNumbers = (table: StagedTable): ReadonlyArray<number> => {
  const noted = Arr.flatMap(table.notes, (note: StagedNote): ReadonlyArray<number> =>
    note.kind === "totalRow" ? note.rows : []
  )
  const worded = Arr.map(
    Arr.filter(table.rows, (row) => Arr.some(row.cells, (cell) => isTotalText(shownText(cell)))),
    (row) => row.rowNumber
  )
  return Arr.dedupe([...noted, ...worded])
}

/**
 * Which file column fills which field. Headings are matched by name, ignoring case, spaces and punctuation; a
 * choice the person made overrides that. A field with no column stays empty and its rows say so, instead of the app
 * guessing from the data.
 */
export const matchColumns = (input: {
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
}): ReadonlyArray<ColumnMatch> => {
  const { table } = input
  const totals = totalRowNumbers(table)
  const records = Arr.filter(table.rows, (row) => !Arr.contains(totals, row.rowNumber))
  // A column a person gave to one field is not also matched to another by its heading.
  const taken = keepSome(input.choices, (choice) => Option.fromNullishOr(choice.column))
  return Arr.map(fields, (field): ColumnMatch => {
    const choice = Arr.findLast(input.choices, (candidate) => candidate.field === field)
    const byName = Arr.findFirst(
      table.columns,
      (column) => Arr.contains(headingWords[field], headingKey(column.label)) && !Arr.contains(taken, column.index)
    )
    const column = Option.isSome(choice)
      ? Option.flatMap(Option.fromNullishOr(choice.value.column), (index) =>
          Arr.findFirst(table.columns, (candidate) => candidate.index === index)
        )
      : byName
    const how = Option.isSome(choice)
      ? Option.isNone(column)
        ? ("none" as const)
        : choice.value.by
      : Option.isSome(byName)
        ? ("heading" as const)
        : ("none" as const)
    if (Option.isNone(column)) return { field, column: null, header: null, how, examples: [] }
    const index = column.value.index
    const examples = Arr.take(
      Arr.dedupe(
        Arr.filter(
          Arr.map(records, (row) => Str.trim(shownText(row.cells[index]))),
          (text) => text !== ""
        )
      ),
      3
    )
    return { field, column: index, header: column.value.label, how, examples }
  })
}

/** Other ways of writing each listed unit, by their lower-case form. */
const unitWords: Record<string, (typeof units)[number]> = {
  ea: "Each",
  each: "Each",
  pc: "Each",
  pcs: "Each",
  piece: "Each",
  pieces: "Each",
  bx: "Box",
  box: "Box",
  boxes: "Box",
  kg: "Kilogram",
  kgs: "Kilogram",
  kilo: "Kilogram",
  kilos: "Kilogram",
  kilogram: "Kilogram",
  kilograms: "Kilogram",
  l: "Liter",
  ltr: "Liter",
  liter: "Liter",
  liters: "Liter",
  litre: "Liter",
  litres: "Liter",
  m: "Meter",
  meter: "Meter",
  meters: "Meter",
  metre: "Meter",
  metres: "Meter",
  h: "Hour",
  hr: "Hour",
  hrs: "Hour",
  hour: "Hour",
  hours: "Hour"
}

const wordKey = (text: string): string => Str.toLowerCase(Str.replace(/\.+$/, "")(Str.trim(text)))

const isUnit = (text: string): boolean => Arr.contains(units as ReadonlyArray<string>, text)

const monthNames = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]

const monthOf = (word: string): number => {
  const at = Arr.findFirstIndex(monthNames, (name) => Str.startsWith(name)(Str.toLowerCase(word)))
  return Option.isSome(at) && word.length >= 3 ? at.value + 1 : 0
}

const fullYear = (text: string): number => (text.length === 2 ? 2000 + Number(text) : Number(text))

/**
 * The readings of a date written another way than year-month-day: one for "4 Mar 2026", "March 4, 2026" or
 * "13/04/2026", two for "03/04/2026" (day first, then month first), none for text that is not a date. A two-digit
 * year is read as 20xx.
 *
 * @example dateReadings("13/04/2026") // { dayFirst: Some("2026-04-13"), monthFirst: None }
 * @example dateReadings("03/04/2026") // { dayFirst: Some("2026-04-03"), monthFirst: Some("2026-03-04") }
 */
export const dateReadings = (
  text: string
): { readonly dayFirst: Option.Option<string>; readonly monthFirst: Option.Option<string> } => {
  const trimmed = Str.trim(text)
  const numeric = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/.exec(trimmed)
  if (numeric !== null) {
    const a = Number(numeric[1])
    const b = Number(numeric[2])
    const year = fullYear(numeric[3] ?? "")
    return {
      dayFirst: isoDate({ year, month: b, day: a }),
      monthFirst: a === b ? Option.none() : isoDate({ year, month: a, day: b })
    }
  }
  const dayMonth = /^(\d{1,2})[\s-]+([a-z]+)\.?,?[\s-]+(\d{4})$/i.exec(trimmed)
  if (dayMonth !== null) {
    const day = isoDate({ year: Number(dayMonth[3]), month: monthOf(dayMonth[2] ?? ""), day: Number(dayMonth[1]) })
    return { dayFirst: day, monthFirst: Option.none() }
  }
  const monthDay = /^([a-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/i.exec(trimmed)
  if (monthDay !== null) {
    const day = isoDate({ year: Number(monthDay[3]), month: monthOf(monthDay[1] ?? ""), day: Number(monthDay[2]) })
    return { dayFirst: day, monthFirst: Option.none() }
  }
  return { dayFirst: Option.none(), monthFirst: Option.none() }
}

/** Digits grouped in thousands by commas, with a point for decimals: "1,250" or "12,000.5". */
const thousandsComma = /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/
/** One comma between digits that cannot be thousands: "2,5" or "12,75". */
const decimalComma = /^\d+,\d+$/

/**
 * What a typed value is stored as. A person who types "kg" means Kilogram, so their own typing is read through the
 * same word list; a value from the file never is (that would be a silent change).
 */
const canonical = (field: Field, text: string): string => {
  const trimmed = Str.trim(text)
  if (field === "unit") {
    return isUnit(trimmed) ? trimmed : Option.getOrElse(Rec.get(unitWords, wordKey(text)), () => trimmed)
  }
  return field === "price" || field === "note" ? text : trimmed
}

/**
 * The fixed rules' reading of one cell that does not read as written, or none: another spelling of a listed unit,
 * spaces round a code or a name, a date written another way with one reading. Each is lossless: it says the same
 * thing in the form a record stores.
 *
 * @example ruleFor({ field: "unit", text: "kg" }) // Some({ to: "Kilogram", lossless: true, rule: "a usual way to write Kilogram" })
 */
export const ruleFor = (input: {
  readonly field: Field
  readonly text: string
}): Option.Option<{ readonly to: string; readonly lossless: boolean; readonly rule: string }> => {
  const { field, text } = input
  const trimmed = Str.trim(text)
  if (trimmed === "") return Option.none()
  if (field === "unit") {
    if (isUnit(text)) return Option.none()
    return Option.map(Rec.get(unitWords, wordKey(text)), (to) => ({
      to,
      lossless: true,
      rule: Str.toLowerCase(trimmed) === Str.toLowerCase(to) ? "the same word" : `a usual way to write ${to}`
    }))
  }
  if ((field === "code" || field === "name") && text !== trimmed) {
    return Option.some({ to: trimmed, lossless: true, rule: "spaces around the value" })
  }
  if (field === "date" && Option.isNone(readDate(text))) {
    const { dayFirst, monthFirst } = dateReadings(text)
    if (Option.isSome(dayFirst) && Option.isNone(monthFirst)) {
      return Option.some({ to: dayFirst.value, lossless: true, rule: "the same date written year-month-day" })
    }
    if (Option.isNone(dayFirst) && Option.isSome(monthFirst)) {
      return Option.some({ to: monthFirst.value, lossless: true, rule: "the same date written year-month-day" })
    }
  }
  return Option.none()
}

/** One record of the file before any decision: where it is, and its values by field. */
type RecordRow = {
  readonly rowNumber: number
  readonly part: number
  readonly label: string | null
  readonly id: string
  /** Its position among the file's records, so "the first one kept" follows the file's order. */
  readonly order: number
  readonly file: Readonly<Record<Field, string>>
}

/** What the review knows about the file before any decision: the records by field, and counts to quote as evidence. */
type Context = {
  readonly mapping: ReadonlyArray<ColumnMatch>
  readonly rows: ReadonlyArray<RecordRow>
  /** Rows of the file the records come from, total rows not counted. */
  readonly fileRows: number
  /** Whether the organization already has a record with this code key. A hash lookup: a file can hold 50,000 rows. */
  readonly isStored: (key: string) => boolean
  /** How many rows have exactly this text in this field. */
  readonly countOf: (field: Field, text: string) => number
  /** How the file's own dates settle "03/04": rows that can only be day first, and rows that can only be month first. */
  readonly dateOrder: { readonly dayFirst: number; readonly monthFirst: number }
  /** How many quantities write a point for decimals ("2.5"): evidence that a comma groups thousands. */
  readonly pointDecimals: number
}

const makeContext = (input: {
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
  readonly storedCodeKeys: ReadonlyArray<string>
  readonly recordsOf?: RecordsOfRow | undefined
}): Context & { readonly totals: ReadonlyArray<StagedRow>; readonly unusedColumns: ReadonlyArray<StagedColumn> } => {
  const mapping = matchColumns(input)
  const totalNumbers = totalRowNumbers(input.table)
  const columnOf = (field: Field): number | null =>
    Option.getOrNull(
      Option.map(
        Arr.findFirst(mapping, (match) => match.field === field),
        (match) => match.column
      )
    )
  const columns = Rec.fromEntries(Arr.map(fields, (field) => [field, columnOf(field)] as const))
  const read = (row: StagedRow): Readonly<Record<Field, string>> =>
    Rec.fromEntries(
      Arr.map(fields, (field) => {
        const column = columns[field]
        return [field, column === null || column === undefined ? "" : cellText(field, row.cells[column])] as const
      })
    ) as Record<Field, string>
  const recordsOf = input.recordsOf ?? recordsOfRow
  const fileRows = Arr.filter(input.table.rows, (row) => !Arr.contains(totalNumbers, row.rowNumber))
  // Each row of the file is behind at least one record: a row that holds none is one entry, part 0, never dropped.
  const parts = Arr.flatMap(fileRows, (row) => {
    const file = read(row)
    const found = recordsOf({ row, file })
    const held: ReadonlyArray<RowRecord> = found.length > 0 ? found : [{ part: 0, label: null, file }]
    return Arr.map(held, (record) => ({ row, record }))
  })
  const rows = Arr.map(parts, ({ row, record }, order): RecordRow => ({
    rowNumber: row.rowNumber,
    part: record.part,
    label: record.part === 0 ? null : record.label,
    id: rowId({ rowNumber: row.rowNumber, part: record.part }),
    order,
    file: record.file
  }))
  // Counted once per field and text, so evidence for 5,000 rows is not 5,000 passes over the file.
  const tallies = Rec.fromEntries(
    Arr.map(fields, (field) => [field, Arr.groupBy(rows, (row) => `v:${row.file[field]}`)] as const)
  )
  const countOf = (field: Field, text: string): number =>
    Option.getOrElse(
      Option.map(
        Option.flatMap(Rec.get(tallies, field), (tally) => Rec.get(tally, `v:${text}`)),
        (group) => group.length
      ),
      () => 0
    )
  const readings = Arr.map(rows, (row) => dateReadings(row.file.date))
  const dateOrder = {
    dayFirst: Arr.filter(readings, (r) => Option.isSome(r.dayFirst) && Option.isNone(r.monthFirst)).length,
    monthFirst: Arr.filter(readings, (r) => Option.isNone(r.dayFirst) && Option.isSome(r.monthFirst)).length
  }
  const pointDecimals = Arr.filter(rows, (row) => /^\d+\.\d+$/.test(Str.trim(row.file.quantity))).length
  const used = keepSome(mapping, (match) => Option.fromNullishOr(match.column))
  const stored = HashSet.fromIterable(input.storedCodeKeys)
  return {
    mapping,
    rows,
    fileRows: fileRows.length,
    isStored: (key) => HashSet.has(stored, key),
    countOf,
    dateOrder,
    pointDecimals,
    totals: Arr.filter(input.table.rows, (row) => Arr.contains(totalNumbers, row.rowNumber)),
    unusedColumns: Arr.filter(input.table.columns, (column) => !Arr.contains(used, column.index))
  }
}

const quoted = (text: string): string => (text === "" ? "An empty cell" : `"${text}"`)

type Proposed = Omit<Proposal, "kind">

const proposal = (fields: Omit<Proposed, "by" | "alternatives"> & { readonly alternatives?: ReadonlyArray<string> }) =>
  ({ ...fields, by: "rule", alternatives: fields.alternatives ?? [] }) satisfies Proposed

/**
 * The one proposal for a field of a row, or none. Every `basis` is counted from the file's rows at the moment it is
 * asked for. A value with two readings is a question (confidence low, the other reading in `alternatives`), unless
 * the file's own rows settle it, and then the whole column is one proposal with that evidence.
 */
const proposeFor = (ctx: Context, row: RecordRow, field: Field): Option.Option<Proposed> => {
  const text = row.file[field]
  const rows = plural(ctx.countOf(field, text), "row", "rows")
  const rule = ruleFor({ field, text })
  if (Option.isSome(rule)) {
    const { to, lossless } = rule.value
    const basis =
      field === "code" || field === "name"
        ? `${quoted(text)} has spaces around it on ${rows}; the text itself is kept.`
        : field === "date"
          ? `${quoted(Str.trim(text))} on ${rows} is ${to} written another way.`
          : `${quoted(Str.trim(text))} on ${rows} is ${rule.value.rule}; ${plural(ctx.countOf(field, to), "row already says", "rows already say")} ${to}.`
    return Option.some(
      proposal({
        field,
        to,
        lossless,
        confidence: lossless ? "high" : "medium",
        basis,
        group: field === "date" ? "date:one-reading" : `${field}:${to}:${lossless ? "safe" : "rule"}`
      })
    )
  }
  if (field === "date" && Option.isNone(readDate(text))) {
    const { dayFirst, monthFirst } = dateReadings(text)
    if (Option.isSome(dayFirst) && Option.isSome(monthFirst)) {
      const { dayFirst: byDay, monthFirst: byMonth } = ctx.dateOrder
      // The file's own rows settle the order only when they all point one way.
      if (byDay > 0 && byMonth === 0) {
        return Option.some(
          proposal({
            field,
            to: dayFirst.value,
            lossless: false,
            confidence: "medium",
            basis: `${plural(byDay, "date in this file can", "dates in this file can")} only be day first (as 13/04), and none can only be month first.`,
            group: "date:day-first"
          })
        )
      }
      if (byMonth > 0 && byDay === 0) {
        return Option.some(
          proposal({
            field,
            to: monthFirst.value,
            lossless: false,
            confidence: "medium",
            basis: `${plural(byMonth, "date in this file can", "dates in this file can")} only be month first (as 04/13), and none can only be day first.`,
            group: "date:month-first"
          })
        )
      }
      return Option.some(
        proposal({
          field,
          to: dayFirst.value,
          lossless: false,
          confidence: "low",
          basis: `"${Str.trim(text)}" is ${dayFirst.value} with the day first or ${monthFirst.value} with the month first, and the file's other dates do not say which.`,
          alternatives: [monthFirst.value],
          group: `date:ask:${Str.trim(text)}`
        })
      )
    }
  }
  if (field === "quantity") {
    const trimmed = Str.trim(text)
    if (thousandsComma.test(trimmed)) {
      const digits = Str.replaceAll(",", "")(trimmed)
      const once = Str.split(",")(trimmed).length === 2 && !Str.includes(".")(trimmed)
      // "1,250" may also be one and a quarter with a decimal comma; a point elsewhere in the column says it is not.
      const asDecimal = Str.replace(",", ".")(trimmed)
      return Option.some(
        once && ctx.pointDecimals === 0
          ? proposal({
              field,
              to: digits,
              lossless: false,
              confidence: "low",
              basis: `"${trimmed}" is ${digits} with a comma between thousands or ${asDecimal} with a decimal comma, and no quantity in this file writes a point.`,
              alternatives: [asDecimal],
              group: `quantity:ask:${trimmed}`
            })
          : proposal({
              field,
              to: digits,
              lossless: false,
              confidence: "medium",
              basis: `"${trimmed}" reads as ${digits} with a comma between thousands; ${plural(ctx.pointDecimals, "quantity", "quantities")} in this file write a point for decimals.`,
              group: "quantity:thousands"
            })
      )
    }
    if (decimalComma.test(trimmed)) {
      const asDecimal = Str.replace(",", ".")(trimmed)
      return Option.some(
        proposal({
          field,
          to: asDecimal,
          lossless: false,
          confidence: "medium",
          basis: `"${trimmed}" reads as ${asDecimal} with a decimal comma: a comma between thousands is followed by three digits.`,
          group: "quantity:decimal-comma"
        })
      )
    }
  }
  return Option.none()
}

/** What is wrong with one value, with no proposal attached yet. Undefined when it reads as the system stores it. */
const fault = (
  ctx: Context,
  field: Field,
  text: string
): { readonly kind: ProblemKindId; readonly message: string; readonly ask: string | null } | undefined => {
  const label = fieldLabels[field]
  const hasColumn = Arr.some(ctx.mapping, (match) => match.field === field && match.column !== null)
  const empty = Str.trim(text) === ""
  if (!hasColumn && Arr.contains(requiredFields, field) && empty) {
    return { kind: "column", message: `The file has no column for ${label}.`, ask: `Type ${Str.toLowerCase(label)}` }
  }
  if (empty) {
    return Arr.contains(requiredFields, field)
      ? { kind: "missing", message: `${label} is empty.`, ask: `Type ${Str.toLowerCase(label)}` }
      : undefined
  }
  if (field === "code" || field === "name") {
    return text !== Str.trim(text)
      ? { kind: "spaces", message: `${label} "${text}" has spaces around it.`, ask: null }
      : undefined
  }
  if (field === "unit") {
    return isUnit(text)
      ? undefined
      : { kind: "unit", message: `Unit "${text}" is not one of the ${units.length} units.`, ask: "Type a unit" }
  }
  if (field === "quantity") {
    return Option.isSome(readQuantity(text))
      ? undefined
      : { kind: "number", message: `Quantity "${text}" is not a number written as digits.`, ask: "Type the quantity" }
  }
  if (field === "date") {
    return Option.isSome(readDate(text))
      ? undefined
      : { kind: "date", message: `Date "${text}" is not written as year-month-day.`, ask: "Type the date" }
  }
  if (field === "price") {
    if (Option.isSome(readCents(text))) return undefined
    return {
      kind: "price",
      message: /^\$?[\d,]+\.\d{3,}$/.test(Str.trim(text))
        ? `${label} "${text}" has more than two decimals.`
        : `${label} "${text}" is not an amount in dollars.`,
      ask: "Type the price"
    }
  }
  return undefined
}

/** The proposal for a field of a row, tagged with the kind of problem the file's value has. */
const proposalFor = (ctx: Context, row: RecordRow, field: Field): Option.Option<Proposal> =>
  Option.map(proposeFor(ctx, row, field), (proposed) => ({
    ...proposed,
    kind: fault(ctx, field, row.file[field])?.kind ?? "missing"
  }))

const emptyDecision: RowDecision = {}

/** Whether a proposal is in force for a row: the person accepted it, or it is a lossless rule fix nobody undid. */
const inForce = (proposed: Proposal, decision: RowDecision): boolean =>
  Arr.contains(decision.accepted ?? [], proposed.field) ||
  (proposed.lossless && !Arr.contains(decision.reverted ?? [], proposed.field))

const typedValue = (decision: RowDecision, field: Field): Option.Option<string> =>
  decision.edits === undefined ? Option.none() : Rec.get(decision.edits, field)

type Rival = { readonly id: string; readonly place: string; readonly same: boolean }

const sameValues = (a: Readonly<Record<Field, string>>, b: Readonly<Record<Field, string>>): boolean =>
  Arr.every(fields, (field) => Str.trim(a[field]) === Str.trim(b[field]))

/**
 * The problems of one row given the values it would be imported with. A value that still reads as the file has it
 * carries its proposal; a value the person typed does not. Real decisions come first, lossless fixes after them,
 * the repeated code last, so the screen asks for the thing only the person knows before the one-click fixes.
 */
const problemsOf = (
  ctx: Context,
  row: RecordRow,
  values: Readonly<Record<Field, string>>,
  rivals: ReadonlyArray<Rival>
): ReadonlyArray<Problem> => {
  const found = keepSome(fields, (field): Option.Option<Problem> => {
    const text = values[field]
    const wrong = fault(ctx, field, text)
    if (wrong === undefined) return Option.none()
    const proposed = text === row.file[field] ? Option.getOrNull(proposalFor(ctx, row, field)) : null
    return Option.some({ ...wrong, field, note: null, proposal: proposed, rivals: [] })
  })
  const key = codeKey({ code: values.code })
  const stored: ReadonlyArray<Problem> =
    key !== "" && ctx.isStored(key) && codeKey({ code: row.file.code }) !== key
      ? [
          {
            kind: "stored",
            field: "code",
            message: `Code ${Str.trim(values.code)} is already there: a record your organization has uses it.`,
            ask: "Type another code",
            note: null,
            proposal: null,
            rivals: []
          }
        ]
      : []
  const ids = Arr.map(rivals, (rival) => rival.id)
  const where = Arr.join(
    Arr.map(rivals, (rival) => rival.place),
    ", "
  )
  // Rows that agree in every field are copies; rows that share only the code are two records clashing over it.
  const copies = Arr.every(rivals, (rival) => rival.same)
  const twice: ReadonlyArray<Problem> =
    rivals.length === 0
      ? []
      : [
          {
            kind: copies ? "duplicate" : "clash",
            field: "code",
            message: copies
              ? `This row is a copy of row ${where}.`
              : `Code ${Str.trim(values.code)} is also on row ${where} with different values.`,
            ask: "Type another code",
            note: `${copies ? "copy of" : "also"} row ${where}`,
            proposal: null,
            rivals: ids
          }
        ]
  const safe = (problem: Problem): boolean => problem.proposal !== null && problem.proposal.lossless
  return [...Arr.filter(found, (p) => !safe(p)), ...stored, ...twice, ...Arr.filter(found, safe)]
}

const toRecord = (values: Readonly<Record<Field, string>>): RecordFields | null => {
  const unit = Arr.findFirst(units, (candidate) => candidate === values.unit)
  const quantity = readQuantity(values.quantity)
  const price = readCents(values.price)
  const date = readDate(values.date)
  if (
    Str.trim(values.code) === "" ||
    Str.trim(values.name) === "" ||
    Option.isNone(quantity) ||
    Option.isNone(unit) ||
    Option.isNone(price) ||
    Option.isNone(date)
  ) {
    return null
  }
  return {
    code: values.code,
    name: values.name,
    quantity: quantity.value,
    unit: unit.value,
    priceCents: price.value,
    date: date.value,
    note: Str.trim(values.note) === "" ? null : Str.trim(values.note)
  }
}

/**
 * Reviews the file. Every record row lands in exactly one of four places and the counts add up to the record rows.
 * A row is ready only when each required value reads exactly as a record stores it, through the file's own text or
 * a decision the person made. Two rows with one code are both held until the person keeps one. A code that is
 * already stored is skipped, never updated.
 */
export const review = (input: {
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
  readonly decisions: SavedDecisions
  readonly storedCodeKeys: ReadonlyArray<string>
  /**
   * The ids (`rowId`) of records an earlier confirm of this same import created. They are already there, whatever
   * their code.
   */
  readonly createdIds?: ReadonlyArray<string>
  /** How a row becomes records; `recordsOfRow` when not given. */
  readonly recordsOf?: RecordsOfRow
}): Review => {
  const ctx = makeContext(input)
  const created = HashSet.fromIterable(input.createdIds ?? [])
  const decisionOf = (row: RecordRow): RowDecision =>
    Option.getOrElse(Rec.get(input.decisions, rowId(row)), () => emptyDecision)

  const first = Arr.map(ctx.rows, (row) => {
    const decision = decisionOf(row)
    const proposals = keepSome(fields, (field) => proposalFor(ctx, row, field))
    const changes: Array<Change> = []
    const values = Rec.fromEntries(
      Arr.map(fields, (field) => {
        const typed = typedValue(decision, field)
        const proposed = Arr.findFirst(proposals, (p) => p.field === field)
        const text = row.file[field]
        if (Option.isSome(typed)) {
          const to = canonical(field, typed.value)
          if (to !== text) {
            changes.push({
              field,
              from: text,
              to,
              source: "person",
              decidedBy: "person",
              how: "typed or chose a value",
              basis: null,
              confidence: null
            })
          }
          return [field, to] as const
        }
        if (Option.isSome(proposed) && inForce(proposed.value, decision)) {
          const p = proposed.value
          const accepted = Arr.contains(decision.accepted ?? [], field)
          changes.push({
            field,
            from: text,
            to: p.to,
            source: p.by,
            decidedBy: accepted ? "person" : "rule",
            how: accepted ? "accepted a proposal" : "applied by a rule",
            basis: p.basis,
            confidence: p.confidence
          })
          return [field, p.to] as const
        }
        return [field, text] as const
      })
    ) as Record<Field, string>
    const key = codeKey({ code: values.code })
    // Already there: this import created the row earlier (it was opened again), or the file's own code is stored.
    // Compared by key, so a code whose spaces were trimmed is still the file's code.
    const mine = HashSet.has(created, row.id)
    const already = mine || (key !== "" && ctx.isStored(key) && codeKey({ code: row.file.code }) === key)
    return { row, decision, proposals, values, changes, key, already, mine, out: decision.out === true }
  })

  // One record per code: rows that share a key are rivals, whatever the person has done to them so far.
  const groups = Arr.groupBy(
    Arr.filter(first, (entry) => entry.key !== "" && !entry.already),
    (entry) => `code:${entry.key}`
  )
  const rows = Arr.map(first, (entry): ReviewedRow => {
    const twins = Arr.filter(
      Option.getOrElse(Rec.get(groups, `code:${entry.key}`), () => []),
      (other) => other.row.id !== entry.row.id
    )
    const live = Arr.filter(twins, (other) => !other.out)
    // Kept wins over a twin still in the file only for the first row the person kept.
    const keptFirst =
      entry.decision.kept === true &&
      !Arr.some(live, (other) => other.decision.kept === true && other.row.order < entry.row.order)
    const all = problemsOf(
      ctx,
      entry.row,
      entry.values,
      entry.already
        ? []
        : Arr.map(twins, (other) => ({
            id: other.row.id,
            place: rowPlace(other.row),
            same: sameValues(entry.values, other.values)
          }))
    )
    const twice = (problem: Problem): boolean => problem.kind === "duplicate" || problem.kind === "clash"
    const problems = Arr.filter(all, (problem) => !twice(problem) || !(live.length === 0 || keptFirst))
    const status: RowStatus = entry.out ? "out" : entry.already ? "already" : problems.length > 0 ? "needs" : "ready"
    const record = status === "ready" ? toRecord(entry.values) : null
    const head = problems[0]
    const reason =
      status === "out"
        ? "You left this row out."
        : status === "already"
          ? entry.mine
            ? "This row was imported from this file earlier."
            : `Code ${Str.trim(entry.values.code)} is already there. It is skipped, not updated.`
          : head !== undefined
            ? head.message
            : record === null
              ? "A value could not be read."
              : null
    return {
      rowNumber: entry.row.rowNumber,
      ...(entry.row.part === 0 ? {} : { part: entry.row.part }),
      ...(entry.row.label === null ? {} : { partLabel: entry.row.label }),
      id: entry.row.id,
      file: entry.row.file,
      values: entry.values,
      proposals: entry.proposals,
      problems: status === "needs" ? problems : [],
      status: status === "ready" && record === null ? "needs" : status,
      kept: entry.decision.kept === true,
      changes: entry.changes,
      record,
      reason
    }
  })

  const count = (status: RowStatus): number => Arr.filter(rows, (row) => row.status === status).length
  const priceOf = (list: ReadonlyArray<ReviewedRow>): number =>
    Arr.reduce(list, 0, (total, row) => total + (Option.getOrNull(readCents(row.values.price)) ?? 0))
  const totalRowPrice = (): number | null => {
    const match = Arr.findFirst(ctx.mapping, (m) => m.field === "price")
    const column = Option.isSome(match) ? match.value.column : null
    const totalRow = ctx.totals[0]
    if (column === null || totalRow === undefined) return null
    return Option.getOrNull(Option.map(readCents(cellText("price", totalRow.cells[column])), (cents) => cents ?? 0))
  }
  const ready = Arr.filter(rows, (row) => row.status === "ready")
  const readyRecords = keepSome(ready, (row) => Option.fromNullishOr(row.record))
  const readyQuantities = keepSome(units, (unit): Option.Option<UnitTotal> => {
    const inUnit = Arr.filter(readyRecords, (record) => record.unit === unit)
    return inUnit.length === 0
      ? Option.none()
      : Option.some({ unit, quantity: Arr.reduce(inUnit, 0, (total, record) => total + record.quantity) })
  })

  return {
    mapping: ctx.mapping,
    unusedColumns: ctx.unusedColumns,
    rows,
    totalRows: Arr.map(ctx.totals, (row) => row.rowNumber),
    counts: {
      rows: rows.length,
      fileRows: ctx.fileRows,
      ready: count("ready"),
      needs: count("needs"),
      out: count("out"),
      already: count("already")
    },
    sums: {
      filePriceCents: priceOf(rows),
      totalRowPriceCents: totalRowPrice(),
      readyPriceCents: priceOf(ready),
      readyQuantities
    }
  }
}

/**
 * The first open problem of a row for the values on screen, with its proposal when the value is still the file's.
 * The review screen calls this after the person types a value, so the next thing wrong with the row shows at once.
 * It sees one row: a code typed to match another row's is caught by `review` on the next pass and by the commit.
 */
export const recheckRow = (input: {
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
  readonly storedCodeKeys: ReadonlyArray<string>
  readonly recordsOf?: RecordsOfRow
}): ((row: { readonly id: string; readonly values: Readonly<Record<string, string>> }) => Problem | undefined) => {
  const ctx = makeContext(input)
  const byId = Rec.fromEntries(Arr.map(ctx.rows, (row) => [row.id, row] as const))
  const byKey = Arr.groupBy(
    Arr.filter(ctx.rows, (row) => codeKey({ code: row.file.code }) !== ""),
    (row) => `code:${codeKey({ code: row.file.code })}`
  )
  return (row) => {
    const known = Rec.get(byId, row.id)
    if (Option.isNone(known)) return undefined
    const values = Rec.fromEntries(
      Arr.map(fields, (field) => {
        const text = Option.getOrElse(Rec.get(row.values, field), () => "")
        return [field, text === known.value.file[field] ? text : canonical(field, text)] as const
      })
    ) as Record<Field, string>
    const rivals = Arr.map(
      Arr.filter(
        Option.getOrElse(Rec.get(byKey, `code:${codeKey({ code: values.code })}`), () => []),
        (other) => other.id !== row.id
      ),
      (other) => ({ id: other.id, place: rowPlace(other), same: sameValues(values, other.file) })
    )
    return problemsOf(ctx, known.value, values, rivals)[0]
  }
}

/**
 * The draft a new import starts with. With `ruleFixes` "propose" every lossless rule fix is held back, so nothing
 * from the file is changed until the person takes it; with "apply" the draft is empty and the fixes are in force.
 *
 * @example
 * // A file whose row 24 has a lossless rule fix for its unit ("kg"): the fix is held back for the person.
 * firstDecisions({ table, choices: [], mode: "propose" }) // { "row-24": { reverted: ["unit"] } }
 * firstDecisions({ table, choices: [], mode: "apply" }) // {}
 */
export const firstDecisions = (input: {
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
  readonly mode: "propose" | "apply"
  readonly recordsOf?: RecordsOfRow
}): SavedDecisions => {
  if (input.mode === "apply") return {}
  const current = review({ ...input, decisions: {}, storedCodeKeys: [] })
  return Rec.fromEntries(
    keepSome(current.rows, (row) => {
      const safe = Arr.map(
        Arr.filter(row.proposals, (proposal) => proposal.lossless),
        (proposal) => proposal.field
      )
      return safe.length === 0 ? Option.none() : Option.some([row.id, { reverted: safe }] as const)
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
  readonly recordsOf?: RecordsOfRow
}): SavedDecisions => {
  const fresh = firstDecisions(input)
  const kept = input.decisions
  const merged = Arr.map(Arr.dedupe([...Rec.keys(fresh), ...Rec.keys(kept)]), (id) => {
    const before = Option.getOrElse(Rec.get(kept, id), () => emptyDecision)
    const held = Option.getOrElse(Rec.get(fresh, id), () => emptyDecision).reverted ?? []
    const accepted = before.accepted ?? []
    const reverted = Arr.dedupe([
      ...(before.reverted ?? []),
      ...Arr.filter(held, (field) => !Arr.contains(accepted, field))
    ])
    return [id, { ...before, ...(reverted.length === 0 ? {} : { reverted }) }] as const
  })
  return Rec.fromEntries(merged)
}

/**
 * Takes back acceptances that no longer mean what the person agreed to. An accept is stored as the field's name,
 * so when the proposal behind a field can change (its column was matched again) the accept must go, or a different
 * value would arrive as "accepted". Returns only the rows whose decision changed.
 *
 * @example
 * // Row 24's unit proposal came from a column that was just matched again: the accept of it goes.
 * dropAccepted({ decisions: { "row-24": { accepted: ["unit"], out: false } }, rows, drop: (p) => p.field === "unit" })
 * // { "row-24": { out: false } }
 */
export const dropAccepted = (input: {
  readonly decisions: SavedDecisions
  readonly rows: ReadonlyArray<ReviewedRow>
  readonly drop: (proposal: Proposal) => boolean
}): SavedDecisions =>
  Rec.fromEntries(
    keepSome(input.rows, (row) => {
      const decision = Rec.get(input.decisions, row.id)
      if (Option.isNone(decision)) return Option.none()
      const accepted = decision.value.accepted ?? []
      const kept = Arr.filter(accepted, (field) =>
        Arr.some(row.proposals, (proposal) => proposal.field === field && !input.drop(proposal))
      )
      if (kept.length === accepted.length) return Option.none()
      const { accepted: _accepted, ...rest } = decision.value
      return Option.some([row.id, kept.length === 0 ? rest : { ...rest, accepted: kept }] as const)
    })
  )

const csvCell = (cell: string): string => (/[",\r\n]/.test(cell) ? `"${Str.replaceAll('"', '""')(cell)}"` : cell)

/**
 * The records that are not in the system, with the reason for each, as a CSV the person can open: the file's own
 * columns as the file has them, then Excel's row number (with the record's word when its row holds several,
 * "8 · Feb") and why. Rows whose code is already stored are not in it:
 * they are records, counted on screen as "Already there".
 *
 * @example
 * notImportedCsv({ table, rows: [{ rowNumber: 9, reason: "No name" }] })
 * // "Code,Name,Row,Why it was not imported\r\nZ-3,,9,No name"
 */
export const notImportedCsv = (input: {
  readonly table: StagedTable
  readonly rows: ReadonlyArray<{ readonly rowNumber: number; readonly label?: string; readonly reason: string }>
}): string => {
  const head = [...Arr.map(input.table.columns, (column) => column.label), "Row", "Why it was not imported"]
  const byNumber = Rec.fromEntries(Arr.map(input.table.rows, (row) => [`${row.rowNumber}`, row] as const))
  const body = keepSome(input.rows, (held) =>
    Option.map(Rec.get(byNumber, `${held.rowNumber}`), (row) => [
      ...Arr.map(input.table.columns, (column) => shownText(row.cells[column.index])),
      rowPlace(held),
      held.reason
    ])
  )
  return Arr.join(
    Arr.map([head, ...body], (cells) => Arr.join(Arr.map(cells, csvCell), ",")),
    "\r\n"
  )
}

/**
 * Formats whole cents as dollars ("$874.07"), with thousands separators.
 *
 * @example
 * dollars({ cents: 87407 }) // "$874.07"
 * dollars({ cents: 123456789 }) // "$1,234,567.89"
 */
export const dollars = (input: { readonly cents: number }): string => {
  const whole = Math.trunc(input.cents / 100)
  const cents = Str.padStart(2, "0")(`${Math.abs(input.cents % 100)}`)
  const grouped = Str.replace(/\B(?=(\d{3})+(?!\d))/g, ",")(`${whole}`)
  return `$${grouped}.${cents}`
}
