/**
 * Checks strict writes and compatible reads for stored import records. New column moves must move a field and
 * take-backs must name distinct rows. An unreadable stored suggestion leaves the other suggestions available.
 *
 * **Details**
 *
 * decision: 2026-12-01-stored-import-records-new-writes-checked-old-read-leniently
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { StoredJsonChange } from "@inventory/catalog-contract/Import/values/Change.value"
import { ChangeRecord } from "@inventory/catalog-contract/Import/values/ChangeRecord.value"
import { ColumnMove } from "@inventory/catalog-contract/Import/values/ColumnMove.value"
import { MatchTakeBack } from "@inventory/catalog-contract/Import/values/MatchTakeBack.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { maxPart } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { UploadHead } from "@inventory/catalog-contract/Staging/values/UploadHead.value"
import type { StoredSuggestionRow } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { suggestionFromStored } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"

const head: UploadHead.Encoded = {
  fileName: "items.csv",
  kind: "Csv",
  sheet: null,
  headerRowNumber: 1,
  columns: [
    { index: 0, letter: "A", label: "SKU" },
    { index: 1, letter: "B", label: "Name" },
    { index: 27, letter: "AB", label: "Unit" }
  ],
  notes: [{ kind: "BlankRows", level: "Info", message: "Two blank rows were skipped.", rows: [4, 9] }]
}

const twoAtOnePlace = {
  ...head,
  columns: [
    { index: 0, letter: "A", label: "SKU" },
    { index: 0, letter: "A", label: "Code" }
  ]
}
const wrongLetter = {
  ...head,
  columns: [
    { index: 0, letter: "A", label: "SKU" },
    { index: 1, letter: "C", label: "Name" }
  ]
}
const letterBeforeItsPlace = { ...head, columns: [{ index: 1, letter: "A", label: "Name" }] }
const letterPastTheLast = { ...head, columns: [{ index: 0, letter: "XFE", label: "SKU" }] }
const rowTwice = {
  ...head,
  notes: [{ kind: "BlankRows", level: "Info" as const, message: "Blank rows were skipped.", rows: [4, 4] }]
}

describe("an upload's head", () => {
  it.effect(
    "is read with its columns at their places and each note naming a row once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const read = yield* UploadHead.decodeEffect(head)
      expect(read.columns.length).toBe(3)
    })
  )

  it.effect.each([
    { starts: "column B", letters: ["B", "C"] },
    { starts: "the last two columns a sheet has", letters: ["XFC", "XFD"] }
  ])(
    "is read for a table that starts in $starts, with the file's own letters",
    Effect.fnUntraced(function* ({ letters }): Effect.fn.Return<void, S.SchemaError> {
      const columns = A.map(letters, (letter, index) => ({ index, letter, label: letter }))
      const read = yield* UploadHead.decodeEffect({ ...head, columns })
      expect(read.columns).toEqual(columns)
    })
  )

  it.effect.each([
    { refused: "two columns at one place", sent: twoAtOnePlace },
    { refused: "a letter that is not its place's", sent: wrongLetter },
    { refused: "a letter before its place", sent: letterBeforeItsPlace },
    { refused: "a letter past the last column", sent: letterPastTheLast },
    { refused: "a note naming a row twice", sent: rowTwice }
  ])("refuses $refused", ({ sent }) => Effect.flip(UploadHead.decodeEffect(sent)))

  it.effect.each([
    { stored: "two columns at one place", read: twoAtOnePlace },
    { stored: "a letter that is not its place's", read: wrongLetter },
    { stored: "a note naming a row twice", read: rowTwice }
  ])("stored with $stored still reads", ({ read }) => StagedHead.decodeEffect(read))
})

const move: ColumnMove.Encoded = { field: "unitCost", at: 12, was: 5, column: 7 }

describe("a column move", () => {
  it.effect(
    "is written when it moves its field",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const read = yield* S.decodeEffect(ColumnMove.toWrite)({ ...move, knownFrom: 3 })
      expect(read.column).toStrictEqual(O.some(7))
    })
  )

  it.effect.each([
    { refused: "a move to the column the field reads", sent: { ...move, column: 5 } },
    { refused: "a move from no column to none", sent: { ...move, was: null, column: null } },
    { refused: "a move known from its own revision", sent: { ...move, knownFrom: 12 } },
    { refused: "a move known from after it", sent: { ...move, knownFrom: 13 } }
  ])("refuses $refused where a match writes it", ({ sent }) => Effect.flip(S.decodeEffect(ColumnMove.toWrite)(sent)))

  it.effect(
    "stored before the check still reads",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const read = yield* ColumnMove.decodeEffect({ ...move, column: 5, knownFrom: 13 })
      expect(read.was).toStrictEqual(read.column)
    })
  )
})

const takeBack: MatchTakeBack.Encoded = {
  revision: 9,
  by: "Marcus Oyelaran",
  field: "unitCost",
  kind: "Accept",
  count: 3,
  rows: ["row-4", "row-7"],
  saved: { "row-4": 6 }
}

describe("a match's take-back", () => {
  it.effect(
    "is written naming each row once, within its count",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const read = yield* S.decodeEffect(MatchTakeBack.toWrite)(takeBack)
      expect(read.rows.length).toBe(2)
    })
  )

  it.effect.each([
    { refused: "a row named twice", sent: { ...takeBack, rows: ["row-4", "row-4"] } },
    { refused: "more rows named than were taken back", sent: { ...takeBack, count: 1 } },
    { refused: "a saved decision for a row not named", sent: { ...takeBack, saved: { "row-9": 6 } } }
  ])("refuses $refused where a match writes it", ({ sent }) => Effect.flip(S.decodeEffect(MatchTakeBack.toWrite)(sent)))

  it.effect(
    "stored before the check still reads",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const read = yield* MatchTakeBack.decodeEffect({ ...takeBack, rows: ["row-4", "row-4"], count: 1 })
      expect(read.count).toBe(1)
    })
  )
})

const stored: StoredSuggestionRow = {
  id: SuggestionId.make("30000000-0000-4000-8000-000000000021"),
  kind: "Name",
  rowId: O.some(RowId.make("row-3")),
  rowNumber: O.some(3),
  field: "name",
  from: "",
  to: "Nylon Coil",
  column: O.none(),
  by: "Model",
  model: O.some("test/model"),
  confidence: "Medium",
  score: O.none(),
  basis: "From the description."
}

describe("a stored suggestion", () => {
  it("reads when it keeps every rule", () => {
    expect(O.map(suggestionFromStored(stored), (suggestion) => suggestion.kind)).toStrictEqual(O.some("Name"))
  })

  it.each([
    { breaking: "a model's name over 200 characters", row: { ...stored, model: O.some(Str.repeat(201)("m")) } },
    { breaking: "a score above 1", row: { ...stored, score: O.some(1.5) } },
    {
      breaking: "a column before the first",
      row: { ...stored, kind: "Column" as const, rowId: O.none(), rowNumber: O.none(), column: O.some(-1) }
    }
  ])("with $breaking is left out, not a failure", ({ row }) => {
    assertNone(suggestionFromStored(row))
  })
})

const change: ChangeRecord.Encoded = {
  importId: "6f1c8f3e-2b7a-4c1d-9e8f-0a1b2c3d4e5f",
  fileName: "items.csv",
  rowNumber: 12,
  part: 2,
  sku: "SHH-9574",
  change: {
    how: "AppliedByRule",
    field: "uom",
    from: "bx",
    to: "BX",
    basis: ProposalEvidence.cases.Legacy.make({ text: "A unit spelled in lower case." })
  },
  decidedByName: null,
  createdAt: "2026-01-05T00:00:00.000Z",
  takenBack: false
}

describe("a changed value in the activity view", () => {
  it.effect(
    "reads with a row of the file and a part of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const read = yield* ChangeRecord.decodeEffect(change)
      expect(read.rowNumber).toBe(12)
    })
  )

  it.effect.each([
    { refused: "row 0", sent: { ...change, rowNumber: 0 } },
    { refused: "part 0", sent: { ...change, part: 0 } },
    { refused: "a part past the last", sent: { ...change, part: maxPart + 1 } }
  ])("refuses $refused", ({ sent }) => Effect.flip(ChangeRecord.decodeEffect(sent)))
})

it.effect(
  "keeps a staged change’s evidence as a case and reads an old basis literally",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const evidence = ProposalEvidence.cases.TrimSpaces.make({ cell: " blue ", rows: 2 })
    const change = { how: "AppliedByRule", field: "name", from: " blue ", to: "blue" } as const
    const encoded = yield* StoredJsonChange.decodeUnknownEffect({ ...change, basis: evidence }).pipe(
      Effect.flatMap(StoredJsonChange.encodeEffect)
    )
    expect(encoded).toMatchObject({ basis: evidence })
    const text = '{"_tag":"TrimSpaces","cell":" blue ","rows":2}'
    const previous = yield* StoredJsonChange.decodeUnknownEffect({ ...change, basis: text })
    expect(previous).toMatchObject({ basis: ProposalEvidence.cases.Legacy.make({ text }) })
  })
)
