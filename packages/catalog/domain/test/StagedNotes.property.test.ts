/**
 * A workbook can make the reader write thousands of notes (one for each number format Excel shows another way), and an
 * upload sends at most `maxNotes`: so staging keeps every note when they fit, and past it the warnings first, then
 * every other information note (called layout notes here: rows above the heading, blank rows), then the number-format
 * notes, and says in one more how many it did not keep, as
 * a warning when a warning was among them, so the Review step shows it. What it stages is a table the staged schemas
 * accept and an upload may send.
 *
 * The table is generated from `StagedTable` and given to staging as the reader writes it. Its notes are drawn from the
 * reader's `NoteKind` and a message, each note told apart from every other by its message and its row, in three tiers
 * written in the reverse of the order they are kept: number-format notes, then layout notes, then warnings, the first
 * of which is a total row naming generated rows. The counts are drawn anywhere, at the file's bound with every tier
 * there or with only one, or at the warnings' bound. The oracle is the three lists, compared whole.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedNote, maxStagedNoteMessageLength } from "@inventory/catalog-contract/Staging/values/StagedNote.value"
import { UploadHead, maxNotes } from "@inventory/catalog-contract/Staging/values/UploadHead.value"
import { maxRowNumber } from "@inventory/catalog-contract/values/RowNumber.value"
import { Cell } from "@inventory/catalog-domain/Reading/values/Cell.value"
import { Column } from "@inventory/catalog-domain/Reading/values/Column.value"
import { CsvFormat } from "@inventory/catalog-domain/Reading/values/CsvFormat.value"
import { Note } from "@inventory/catalog-domain/Reading/values/Note.value"
import { NoteKind } from "@inventory/catalog-domain/Reading/values/NoteKind.value"
import { Row } from "@inventory/catalog-domain/Reading/values/Row.value"
import { stageTable } from "@inventory/catalog-domain/Staging/Staging.rules"
import { SpreadsheetTable } from "@inventory/catalog-domain/values/SpreadsheetTable.value"

const LayoutKind = NoteKind.check(
  S.makeFilter((kind: string) => kind !== "FormatNotShown", { expected: "a kind of note other than a number format's" })
)
type LayoutKind = typeof LayoutKind.Type
const LayoutKinds = S.NonEmptyArray(LayoutKind)
const Message = S.String.check(S.isMinLength(1), S.isMaxLength(200))
const Tier = S.Literals(["Warning", "Layout", "Format"])
type Tier = typeof Tier.Type
const Aim = S.Literals(["Anywhere", "AtTheFilesBound", "OneTierAtTheFilesBound", "AtTheWarningsBound"])
type Aim = typeof Aim.Type
const Count = S.Int.check(S.isBetween({ minimum: 0, maximum: 2 * maxNotes }))
const Shift = S.Int.check(S.isBetween({ minimum: -1, maximum: 1 }))

// How many notes of each tier a file has.
class Counts extends S.Opaque<Counts, { readonly brand: unique symbol }>()(
  S.Struct({ warning: Count, layout: Count, format: Count })
) {}

/** How many notes of each tier the file has, from the draw. */
const countsOf: {
  (drawn: Counts, shift: number, only: Tier): (aim: Aim) => Counts
  (aim: Aim, drawn: Counts, shift: number, only: Tier): Counts
} = dual(4, (aim: Aim, drawn: Counts, shift: number, only: Tier): Counts => {
  const bound = maxNotes + shift
  if (aim === "AtTheFilesBound") {
    const warning = Math.min(drawn.warning, bound)
    const layout = Math.min(drawn.layout, bound - warning)
    return Counts.make({ warning, layout, format: bound - warning - layout })
  }
  if (aim === "OneTierAtTheFilesBound") {
    return Counts.make({
      warning: only === "Warning" ? bound : 0,
      layout: only === "Layout" ? bound : 0,
      format: only === "Format" ? bound : 0
    })
  }
  if (aim === "AtTheWarningsBound") return Counts.make(Struct.assign(drawn, { warning: maxNotes - 1 + shift }))
  return drawn
})

/** `count` notes of one tier, each with a message and a row of its own. */
const tier: {
  (make: (n: number) => Pick<Note, "kind" | "level">, message: string): (count: number) => ReadonlyArray<Note>
  (count: number, make: (n: number) => Pick<Note, "kind" | "level">, message: string): ReadonlyArray<Note>
} = dual(3, (count: number, make: (n: number) => Pick<Note, "kind" | "level">, message: string): ReadonlyArray<Note> =>
  count === 0
    ? []
    : A.makeBy(count, (n) =>
        Note.make({
          ...make(n),
          message: `${message} ${make(n).kind} ${n}`,
          rows: [(n % maxRowNumber) + 1]
        })
      )
)

describe("a staged file's notes", () => {
  it("keeps a note at the limit and shortens longer warnings without splitting a character", () => {
    const fits = Str.repeat(maxStagedNoteMessageLength)("x")
    const prefix = Str.repeat(maxStagedNoteMessageLength - 2)("x")
    const long = Str.repeat(maxStagedNoteMessageLength - 1)("x")
    const out = stageTable({
      table: SpreadsheetTable.make({
        fileName: "items.csv",
        kind: "Csv",
        format: CsvFormat.make({ delimiter: ",", encoding: "utf-8" }),
        headerRowNumber: 1,
        columns: [Column.make({ index: 0, letter: "A", header: "SKU", label: "SKU" })],
        rows: [Row.make({ rowNumber: 2, cells: [Cell.make({ text: "BRK-040", type: "Text" })] })],
        notes: A.map([fits, `${long} exactly over`, `${prefix}📦 and more`], (message) =>
          Note.make({ kind: "DuplicateHeader", level: "Warning", message, rows: [1] })
        )
      })
    })
    expect(A.map(out.notes, (note) => note.message)).toEqual([fits, `${long}…`, `${prefix}…`])
    expect(A.map(out.notes, (note) => note.rows)).toEqual([[1], [1], [1]])
  })

  it.prop(
    "are all kept when they fit, else the warnings, the layout notes and the number-format notes in that order",
    [
      Arbitrary.schema(SpreadsheetTable),
      Arbitrary.schema(StagedTable),
      Arbitrary.schema(LayoutKinds),
      Arbitrary.schema(Message),
      // As a reader writes them: a note names each row once, and each column sits at its own place with its letter.
      Arbitrary.schema(StagedNote.fields.rows.check(S.isUnique())),
      Arbitrary.schema(Aim),
      Arbitrary.schema(Counts),
      Arbitrary.schema(Shift),
      Arbitrary.schema(Tier),
      Arbitrary.schema(UploadHead.fields.columns)
    ],
    ([table, staged, kinds, message, totalRows, aim, drawn, shift, only, columns]) => {
      const counts = countsOf(aim, drawn, shift, only)
      const kindAt = (n: number): LayoutKind => O.getOrThrow(A.get(kinds, n % kinds.length))
      const warnings: ReadonlyArray<Note> = A.map(
        tier(counts.warning, (n) => ({ kind: kindAt(n), level: "Warning" }), message),
        // The first warning is a total row, naming its rows: the review reads them.
        (note, n) => (n === 0 ? Note.make(Struct.assign(note, { kind: "TotalRow", rows: totalRows } as const)) : note)
      )
      const layouts = tier(counts.layout, (n) => ({ kind: kindAt(n), level: "Info" }), message)
      const formats = tier(counts.format, () => ({ kind: "FormatNotShown", level: "Info" }), message)
      const read = [...formats, ...layouts, ...warnings]
      const out = stageTable({
        table: SpreadsheetTable.make(
          Struct.assign(table, {
            fileName: staged.fileName,
            headerRowNumber: staged.headerRowNumber,
            columns: A.map(columns, (column) => Column.make(Struct.assign(column, { header: column.label }))),
            rows: A.map(staged.rows, (row) =>
              Row.make({
                rowNumber: row.rowNumber,
                cells: A.map(row.cells, (cell) =>
                  Cell.make({
                    text: cell.text,
                    type: "Text",
                    ...R.getSomes({ shown: cell.shown })
                  })
                )
              })
            ),
            notes: read
          })
        )
      })

      expect(S.is(StagedTable)(out)).toBe(true)
      const { rows: _rows, ...head } = out
      expect(S.is(UploadHead)(head)).toBe(true)

      if (read.length <= maxNotes) {
        expect(out.notes).toEqual(read)
        return
      }
      const room = maxNotes - 1
      const kept = A.take([...warnings, ...layouts, ...formats], room)
      expect(A.take(out.notes, room)).toEqual(kept)
      // A total row's warning is kept with every row it names.
      if (counts.warning > 0) {
        expect(A.map(A.take(out.notes, 1), (note) => [note.kind, note.rows])).toEqual([["TotalRow", totalRows]])
      }
      expect(out.notes.length).toBe(maxNotes)
      const warningsLeft = Math.max(counts.warning - room, 0)
      const summary = A.takeRight(out.notes, 1)
      expect(A.map(summary, (note) => [note.kind, note.level])).toEqual([
        ["NotesNotKept", warningsLeft > 0 ? "Warning" : "Info"]
      ])
      for (const note of summary) {
        // The two numbers it says, read out of its sentence: the notes not kept, and the warnings among them.
        const said = (pattern: RegExp) =>
          O.map(O.fromNullishOr(pattern.exec(note.message)), (found) => Number(found[1]))
        expect(said(/^(\d+) more notes/)).toEqual(O.some(read.length - room))
        expect(said(/, (\d+) of them warnings:/)).toEqual(warningsLeft > 0 ? O.some(warningsLeft) : O.none())
      }
    },
    { arbitrary: { runs: 80 } }
  )
})
