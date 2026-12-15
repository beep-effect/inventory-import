// A file whose rows can hold two records: a row per item, its January quantity in Quantity and its February one in a
// column of its own, "Feb". Each month is its own record with its own code. A row with no February quantity is one
// record, as every row of the starter's own file is.
import { String as Str } from "effect"
import type { RecordsOfRow } from "../../../src/domain/RecordImport.ts"

/** The headings of such a file: the record's own, then the February quantity. */
export const monthsHead = "Code,Name,Quantity,Unit,Price,Date,Note,Feb"

/** Where the February quantity is in such a file. */
const febColumn = 7

/** A row with a February quantity becomes two records, "Jan" and "Feb"; one without stays one record. */
export const byMonth: RecordsOfRow = ({ row, file }) => {
  const feb = Str.trim(row.cells[febColumn]?.text ?? "")
  const code = Str.trim(file.code)
  return feb === ""
    ? [{ part: 0, label: null, file }]
    : [
        { part: 1, label: "Jan", file: { ...file, code: `${code}-JAN` } },
        { part: 2, label: "Feb", file: { ...file, code: `${code}-FEB`, quantity: feb } }
      ]
}

/** The same split keeping the row's code on both records: two records of one row that clash over it. */
export const byMonthOneCode: RecordsOfRow = (input) =>
  byMonth(input).map((record) =>
    record.part === 0 ? record : { ...record, file: { ...record.file, code: input.file.code } }
  )
