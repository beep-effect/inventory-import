// The review of a file of records: what each kind of mess in the sample file becomes, the date and comma rules, the
// counts adding up, and the first draft holding the rules' lossless fixes back until the person takes them.
import { describe, expect, it } from "@effect/vitest"
import { Array as Arr, Effect, Option } from "effect"
import {
  firstDecisions,
  notImportedCsv,
  review,
  ruleFixes,
  type SavedDecisions,
  type StagedTable
} from "../../src/domain/RecordImport.ts"
import { sample, stage, textFile } from "../server/support/files.ts"

const head = "Code,Name,Quantity,Unit,Price,Date,Note"

const reviewOf = (table: StagedTable, decisions: SavedDecisions, storedCodeKeys: ReadonlyArray<string> = []) =>
  review({ table, choices: [], decisions, storedCodeKeys })

const statusOf = (table: StagedTable, decisions: SavedDecisions) =>
  Arr.map(reviewOf(table, decisions).rows, (row) => [row.rowNumber, row.status] as const)

const first = (table: StagedTable) => firstDecisions({ table, choices: [], mode: ruleFixes })

describe("the sample file", () => {
  it.effect("lands every kind of mess where it belongs, and the counts add up to the rows in the file", () =>
    Effect.gen(function* () {
      const table = yield* stage(sample("records.csv"))
      const result = reviewOf(table, first(table))
      const { counts } = result
      expect(counts.rows).toBe(13)
      expect(counts.ready + counts.needs + counts.out + counts.already).toBe(counts.rows)
      expect([counts.ready, counts.needs]).toEqual([5, 8])
      const problem = (rowNumber: number) =>
        Option.getOrNull(
          Option.flatMap(
            Arr.findFirst(result.rows, (row) => row.rowNumber === rowNumber),
            (row) => Arr.head(row.problems)
          )
        )
      // An empty required value: the code on row 13. Typing is the only honest fix.
      expect(problem(13)).toMatchObject({ kind: "missing", field: "code", proposal: null })
      // A unit spelled two ways: "kg" is proposed as Kilogram, one group for both rows, and held back until accepted.
      expect(problem(7)?.proposal).toMatchObject({ to: "Kilogram", lossless: true, group: "unit:Kilogram:safe" })
      expect(problem(8)?.proposal?.group).toBe(problem(7)?.proposal?.group)
      // A duplicate code: rows 3 and 11 share BRK-060 with different values, and both wait for the person.
      expect([problem(3)?.kind, problem(11)?.kind]).toEqual(["clash", "clash"])
      // An ambiguous date: 03/04/2026 has two readings and nothing in the file settles it, so it is a question.
      expect(problem(6)?.proposal).toMatchObject({
        to: "2026-04-03",
        confidence: "low",
        alternatives: ["2026-03-04"]
      })
      // A number with a comma: 1,250 reads as 1250, since other quantities in the column write a point for decimals.
      expect(problem(4)?.proposal).toMatchObject({ to: "1250", confidence: "medium", group: "quantity:thousands" })
      // What would be imported is added up per unit, never across units.
      expect(result.sums.readyQuantities).toEqual([
        { unit: "Each", quantity: 1020 },
        { unit: "Box", quantity: 24 },
        { unit: "Kilogram", quantity: 6 },
        { unit: "Hour", quantity: 7.5 }
      ])
    })
  )

  it.effect("takes the person's decisions: a group accepted, a question answered, one of two rows kept", () =>
    Effect.gen(function* () {
      const table = yield* stage(sample("records.csv"))
      const decided: SavedDecisions = {
        ...first(table),
        "row-7": { accepted: ["unit"] },
        "row-8": { accepted: ["unit"] },
        "row-4": { accepted: ["quantity"] },
        "row-6": { edits: { date: "2026-03-04" } },
        "row-3": { kept: true, accepted: ["unit"] },
        "row-11": { out: true },
        "row-13": { edits: { code: "DSC-115" } }
      }
      const result = reviewOf(table, decided)
      expect(result.counts).toMatchObject({ rows: 13, ready: 11, needs: 1, out: 1, already: 0 })
      const seven = Arr.findFirst(result.rows, (row) => row.rowNumber === 7)
      expect(Option.map(seven, (row) => [row.record?.unit, row.changes[0]?.how])).toEqual(
        Option.some(["Kilogram", "accepted a proposal"])
      )
      const four = Arr.findFirst(result.rows, (row) => row.rowNumber === 4)
      expect(Option.map(four, (row) => row.record?.quantity)).toEqual(Option.some(1250))
    })
  )
})

describe("the rules", () => {
  it.effect("a date column settled by its own rows is one proposal for every ambiguous date in it", () =>
    Effect.gen(function* () {
      const table = yield* stage(
        textFile(`${head}\nA-1,One,1,Each,,13/04/2026,\nA-2,Two,1,Each,,03/04/2026,\nA-3,Three,1,Each,,4 Mar 2026,`)
      )
      const rows = reviewOf(table, first(table)).rows
      const proposalOf = (n: number) =>
        Arr.findFirst(rows, (row) => row.rowNumber === n).pipe(
          Option.flatMap((row) => Arr.findFirst(row.proposals, (p) => p.field === "date"))
        )
      expect(Option.map(proposalOf(2), (p) => [p.to, p.lossless])).toEqual(Option.some(["2026-04-13", true]))
      expect(Option.map(proposalOf(3), (p) => [p.to, p.confidence, p.group])).toEqual(
        Option.some(["2026-04-03", "medium", "date:day-first"])
      )
      expect(Option.map(proposalOf(4), (p) => p.to)).toEqual(Option.some("2026-03-04"))
    })
  )

  it.effect("a comma with nothing in the column to settle it is a question with both readings", () =>
    Effect.gen(function* () {
      const table = yield* stage(
        textFile(`${head}\nA-1,One,"1,250",Each,,2026-03-02,\nA-2,Two,"2,5",Each,,2026-03-02,`)
      )
      const rows = reviewOf(table, {}).rows
      const quantity = (n: number) =>
        Arr.findFirst(rows, (row) => row.rowNumber === n).pipe(
          Option.flatMap((row) => Arr.findFirst(row.proposals, (p) => p.field === "quantity"))
        )
      expect(Option.map(quantity(2), (p) => [p.to, p.confidence, p.alternatives])).toEqual(
        Option.some(["1250", "low", ["1.250"]])
      )
      expect(Option.map(quantity(3), (p) => [p.to, p.confidence])).toEqual(Option.some(["2.5", "medium"]))
    })
  )

  it.effect("money is read from the digits; a code already stored is skipped, never updated", () =>
    Effect.gen(function* () {
      const table = yield* stage(
        textFile(
          `${head}\nA-1,One,1,Each,3.655,2026-03-02,\nA-2,Two,1,Each,"$1,095.00",2026-03-02,\na-3 ,Three,1,Each,,2026-03-02,`
        )
      )
      const result = reviewOf(table, first(table), ["A-3"])
      expect(statusOf(table, first(table))).toEqual([
        [2, "needs"],
        [3, "ready"],
        [4, "needs"]
      ])
      const byRow = (n: number) => Arr.findFirst(result.rows, (row) => row.rowNumber === n)
      expect(Option.map(byRow(2), (row) => row.problems[0]?.kind)).toEqual(Option.some("price"))
      expect(Option.map(byRow(3), (row) => row.record?.priceCents)).toEqual(Option.some(109500))
      expect(Option.map(byRow(4), (row) => [row.status, row.reason])).toEqual(
        Option.some(["already", "Code a-3 is already there. It is skipped, not updated."])
      )
    })
  )

  it.effect("the first draft holds every lossless fix back, so nothing from the file changes until accepted", () =>
    Effect.gen(function* () {
      const table = yield* stage(textFile(`${head}\nA-1 ,One,1,kg,,2026-03-02,`))
      expect(first(table)).toEqual({ "row-2": { reverted: ["code", "unit"] } })
      expect(statusOf(table, first(table))).toEqual([[2, "needs"]])
      // Applied (as `ruleFixes: "apply"` would), the same row is ready.
      expect(statusOf(table, {})).toEqual([[2, "ready"]])
    })
  )

  it.effect("the rows not imported download with their reasons", () =>
    Effect.gen(function* () {
      const table = yield* stage(textFile(`${head}\n,One,1,Each,,2026-03-02,`))
      expect(notImportedCsv({ table, rows: [{ rowNumber: 2, reason: "Code is empty." }] })).toBe(
        `${head},Row,Why it was not imported\r\n,One,1,Each,,2026-03-02,,2,Code is empty.`
      )
    })
  )
})
