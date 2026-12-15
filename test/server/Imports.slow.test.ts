// An import of records through the real handlers and SQL, on a fresh D1 database: staged in chunks, decided, confirmed,
// counted back from what is stored, loaded a second time, taken back with a changed record kept, reopened and removed.
// The claims are the screens': the result's numbers add up to the rows of the file and are read from the stored rows,
// a second load creates nothing twice, and nothing the browser sends can write a row the review refused.
import { expect, layer } from "@effect/vitest"
import { Array as Arr, Effect, Option } from "effect"
import { HttpApiTest } from "effect/http-api"
import { Api } from "../../src/api/v1/Api.ts"
import { firstDecisions, ruleFixes } from "../../src/domain/RecordImport.ts"
import { sample, stage, textFile } from "./support/files.ts"
import { as, TypedApp } from "./support/app.ts"
import { upload } from "./support/upload.ts"

const head = "Code,Name,Quantity,Unit,Price,Date,Note"

// What a person decides on the sample in the review: the kg rows' group, the comma, one of the two BRK-060 rows (and
// its "ea"), the code typed on row 13 and one ambiguous date. Row 9's date is left open.
const decisions = {
  "row-7": { accepted: ["unit"] },
  "row-8": { accepted: ["unit"] },
  "row-4": { accepted: ["quantity"] },
  "row-6": { edits: { date: "2026-03-04" } },
  "row-3": { kept: true, accepted: ["unit"] },
  "row-11": { out: true },
  "row-13": { edits: { code: "DSC-115" } }
}

layer(TypedApp)("an import of records", (it) => {
  it.effect(
    "is confirmed, counted from what is stored, loaded again without creating anything twice, and taken back",
    () =>
      Effect.gen(function* () {
        const client = yield* HttpApiTest.groups(Api, ["imports", "records", "activity"])
        const table = yield* stage(sample("records.csv"))
        const marcus = as("mem_marcus")

        const staged = yield* upload({ client, table }).pipe(marcus)
        expect([staged.status, staged.progress]).toEqual(["open", { needsAtStart: 8, needs: 8, rows: 13 }])
        // The first draft holds the rules' lossless fixes back: "kg" is not Kilogram until the person says so.
        expect(staged.decisions).toEqual(firstDecisions({ table, choices: [], mode: ruleFixes }))

        yield* client.imports.decide({ params: { id: staged.id }, payload: { set: decisions, clear: [] } }).pipe(marcus)
        const confirmed = yield* client.imports
          .commit({ params: { id: staged.id }, payload: { set: {}, clear: [] } })
          .pipe(marcus)
        expect(confirmed.status).toBe("imported")
        const result = confirmed.result
        expect(result === null ? null : [result.created, result.already, result.notImported]).toEqual([11, 0, 2])
        const outcomeOf = (n: number) => Arr.findFirst(result?.rows ?? [], (row) => row.rowNumber === n)
        expect(Option.map(outcomeOf(11), (row) => [row.outcome, row.decidedBy, row.decidedByName])).toEqual(
          Option.some(["notImported", "person", "Marcus Oyelaran"])
        )
        expect(Option.map(outcomeOf(9), (row) => [row.outcome, row.decidedBy, row.reason])).toEqual(
          Option.some(["notImported", "nobody", 'Date "03/04/2026" is not written as year-month-day.'])
        )

        // What landed, as any member reads it: the values the person decided on.
        const stored = yield* client.records.list().pipe(as("mem_priya"))
        expect(stored.length).toBe(11)
        const byCode = (code: string) => Arr.findFirst(stored, (record) => record.code === code)
        expect(Option.map(byCode("HB-M8-30"), (record) => record.quantity)).toEqual(Option.some(1250))
        expect(Option.map(byCode("GRS-LT"), (record) => record.unit)).toEqual(Option.some("Kilogram"))
        expect(Option.map(byCode("PNT-GRY"), (record) => record.date)).toEqual(Option.some("2026-03-04"))
        expect(Option.map(byCode("BRK-060"), (record) => [record.name, record.unit])).toEqual(
          Option.some(["Steel bracket 60 mm", "Each"])
        )
        const trail = yield* client.activity.recent().pipe(marcus)
        expect(
          Arr.map(
            Arr.filter(trail, (row) => row.action === "Imported records"),
            (row) => row.detail
          )
        ).toEqual(["Created 11 records from records.csv"])

        // The same file again: every code it has is already there, and nothing is created twice.
        const again = yield* upload({ client, table }).pipe(marcus)
        expect(again.storedCodeKeys.length).toBe(10)
        const second = yield* client.imports
          .commit({ params: { id: again.id }, payload: { set: {}, clear: [] } })
          .pipe(marcus)
        const secondResult = second.result
        expect(
          secondResult === null ? null : [secondResult.created, secondResult.already, secondResult.notImported]
        ).toEqual([0, 11, 2])
        expect((yield* client.records.list().pipe(marcus)).length).toBe(11)

        // Someone changes one record; the take-back removes the other ten, and keeps and names the changed one.
        const grease = Option.getOrThrow(byCode("GRS-LT"))
        yield* client.records
          .edit({
            params: { id: grease.id },
            payload: {
              revision: grease.revision,
              name: "Lithium grease EP2",
              quantity: grease.quantity,
              unit: grease.unit,
              priceCents: grease.priceCents,
              date: grease.date,
              note: grease.note
            }
          })
          .pipe(marcus)
        const before = yield* client.imports.get({ params: { id: staged.id } }).pipe(marcus)
        expect([before.takeBack.removable, before.takeBack.changedCount]).toEqual([10, 1])
        expect(Arr.map(before.takeBack.changed, (record) => [record.code, record.changedBy])).toEqual([
          ["GRS-LT", "Marcus Oyelaran"]
        ])
        const taken = yield* client.imports
          .takeBack({ params: { id: staged.id }, payload: { confirms: before.takeBack.confirms } })
          .pipe(marcus)
        expect([taken.status, taken.result?.takenBack, taken.result?.created]).toEqual(["takenBack", 10, 1])
        expect(Arr.last(taken.history)).toEqual(
          Option.some(expect.objectContaining({ _tag: "TakenBack", removed: 10, kept: 1 }))
        )
        const left = yield* client.records.list().pipe(marcus)
        expect(Arr.map(left, (record) => record.code)).toEqual(["GRS-LT"])
        // A second press finds nothing in force and changes nothing.
        const twice = yield* client.imports
          .takeBack({ params: { id: staged.id }, payload: { confirms: before.takeBack.confirms } })
          .pipe(marcus)
        expect(twice.result?.takenBack).toBe(10)

        // Opened again, the kept record is already there; the import stays, since a record still points at it.
        const reopened = yield* client.imports.reopen({ params: { id: staged.id } }).pipe(marcus)
        expect([reopened.status, reopened.createdRows]).toEqual(["open", [7]])
        const kept = yield* client.imports.remove({ params: { id: staged.id } }).pipe(marcus, Effect.flip)
        expect(kept._tag).toBe("ImportKept")
      })
  )

  it.effect("removes an import nobody confirmed, and a file of 1,200 rows arrives in three pieces", () =>
    Effect.gen(function* () {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const lines = Arr.map(Arr.range(1, 1200), (n) => `L-${n},Line ${n},${n},Each,1.00,2026-03-02,`)
      const big = yield* stage(textFile(`${head}\n${Arr.join(lines, "\n")}`))
      const view = yield* upload({ client, table: big }).pipe(as("mem_marcus"))
      expect(view.progress.rows).toBe(1200)
      const rows = yield* client.imports.table({ params: { id: view.id } }).pipe(as("mem_marcus"))
      expect(rows.rows.length).toBe(1200)
      const removed = yield* client.imports.remove({ params: { id: view.id } }).pipe(as("mem_marcus"))
      expect(removed).toEqual({ removed: true })
      const gone = yield* client.imports.get({ params: { id: view.id } }).pipe(as("mem_marcus"), Effect.flip)
      expect(gone._tag).toBe("ImportNotFound")
    })
  )

  it.effect("writes only what the review says is ready, whatever the browser sends", () =>
    Effect.gen(function* () {
      const client = yield* HttpApiTest.groups(Api, ["imports", "records"])
      const table = yield* stage(textFile(`${head}\nZ-1,Thing,1,Each,,2026-03-02,`))
      const view = yield* upload({ client, table }).pipe(as("mem_marcus"))
      // A crafted decision: a unit that is not on the list. The server's own review refuses it.
      const done = yield* client.imports
        .commit({ params: { id: view.id }, payload: { set: { "row-2": { edits: { unit: "Parsec" } } }, clear: [] } })
        .pipe(as("mem_marcus"))
      expect([done.result?.created, done.result?.notImported, done.result?.rows[0]?.reason]).toEqual([
        0,
        1,
        'Unit "Parsec" is not one of the 6 units.'
      ])
      const all = yield* client.records.list().pipe(as("mem_marcus"))
      expect(Arr.some(all, (record) => record.code === "Z-1")).toBe(false)
    })
  )

  it.effect("matching a field again takes back only the accepts about it, in one write with the new revision", () =>
    Effect.gen(function* () {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const table = yield* stage(sample("records.csv"))
      const marcus = as("mem_marcus")
      const staged = yield* upload({ client, table }).pipe(marcus)
      const saved = yield* client.imports
        .decide({ params: { id: staged.id }, payload: { set: decisions, clear: [] } })
        .pipe(marcus)
      // The Unit column, chosen by a person: a proposal about the unit can change, so its accepts are taken back
      // (marked reverted, so the rule's value is not applied again unasked); the other decisions stay as they were.
      const matched = yield* client.imports
        .match({ params: { id: staged.id }, payload: { field: "unit", column: 3 } })
        .pipe(marcus)
      expect(matched.revision).toBeGreaterThan(saved.revision)
      expect(Arr.map(["row-7", "row-8", "row-3", "row-4", "row-6"], (row) => matched.decisions[row])).toEqual([
        { reverted: ["unit"] },
        { reverted: ["unit"] },
        { kept: true, reverted: ["unit"] },
        { accepted: ["quantity"] },
        { edits: { date: "2026-03-04" } }
      ])
    })
  )

  it.effect("a viewer cannot write, and another organization sees none of it", () =>
    Effect.gen(function* () {
      const client = yield* HttpApiTest.groups(Api, ["imports", "records"])
      const table = yield* stage(textFile(`${head}\nV-1,Thing,1,Each,,2026-03-02,`))
      const refused = yield* upload({ client, table }).pipe(as("mem_priya"), Effect.flip)
      expect(refused._tag).toBe("Forbidden")
      const view = yield* upload({ client, table }).pipe(as("mem_marcus"))
      const commit = yield* client.imports
        .commit({ params: { id: view.id }, payload: { set: {}, clear: [] } })
        .pipe(as("mem_priya"), Effect.flip)
      expect(commit._tag).toBe("Forbidden")
      yield* client.imports.commit({ params: { id: view.id }, payload: { set: {}, clear: [] } }).pipe(as("mem_marcus"))
      const elsewhere = yield* client.imports.get({ params: { id: view.id } }).pipe(as("mem_tom"), Effect.flip)
      expect(elsewhere._tag).toBe("ImportNotFound")
      const theirs = yield* client.records.list().pipe(as("mem_tom"))
      expect(theirs).toEqual([])
      expect((yield* client.imports.open().pipe(as("mem_tom"))).views).toEqual([])
    })
  )
})
