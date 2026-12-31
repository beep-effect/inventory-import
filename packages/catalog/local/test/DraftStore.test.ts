/**
 * Drive the same commands as the database worker through a real engine. A partial file, stale revision,
 * lost permission or duplicate press must never replace the last acknowledged decision.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { Database, DatabaseFailure } from "@beep/pglite/Database"
import { UnknownValue } from "@beep/schema/Wire"

import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { columnLetter } from "@inventory/catalog-domain/Reading/SheetLayout.rules"
import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"
import { maxChunkChars, uploadChunks } from "@inventory/catalog-domain/Staging/Upload.rules"
import { Change, Command, Draft, Enrollment, Reply, Request, Source } from "@inventory/catalog-local/Draft"

import { execute } from "../src/internal/draftStore.ts"
import { migrations } from "../src/internal/migrations.ts"

const id = SecureRandom.uuidV4Unsafe()
const tab = SecureRandom.uuidV4Unsafe()
const owner = SecureRandom.uuidV4Unsafe()
const enrollment = Enrollment.make({ scope: Str.repeat("a", 64), grant: SecureRandom.uuidV4Unsafe() })
const start = {
  key: SecureRandom.uuidV4Unsafe(),
  head: {
    fileName: "test.csv",
    kind: "Csv",
    sheet: null,
    headerRowNumber: 1,
    columns: A.map(["Bin X7", "name", "category", "uom", "unit_cost", "quantity_on_hand"], (label, index) => ({
      index,
      label,
      letter: String.fromCharCode(65 + index)
    })),
    notes: []
  },
  rowCount: 1,
  chunkCount: 1
} satisfies Source.Encoded["start"]
const chunks = [
  {
    seq: 0,
    rows: [
      { rowNumber: 2, cells: A.map(["SHH-9574", "Oak", "packaging", "EA", "12.33", "3845"], (text) => ({ text })) }
    ]
  }
]
const read = Command.cases.Read.make({})
const request = (command: Command) => Request.make({ enrollment, tab, owner, id: SecureRandom.uuidV4Unsafe(), command })
const kept = (input: Parameters<typeof execute>[0]) =>
  execute(input).pipe(
    Effect.map(({ draft }) => draft),
    Effect.catchTag("DraftUnreadable", Effect.die)
  )
const run = (command: Command) => kept({ request: request(command), guard: Effect.void })
const edit = (revision: number) => (value: string) =>
  Command.cases.Apply.make({
    id,
    revision,
    change: Change.cases.Edit.make({
      row: RowId.make("row-2"),
      patch: Patch.cases.Edit.make({ column: "quantityOnHand", value }),
      observed: "3845"
    })
  })
const quantity = (draft: Draft) =>
  O.map(
    O.fromUndefinedOr(Draft.inputs(draft).decisions["row-2"]),
    (decision) => RowDecision.toFlags(decision).edits.quantityOnHand
  )

const reject = Effect.fn("PrivateDraft.reject")(function* (
  commands: ReadonlyArray<Command>
): Effect.fn.Return<void, never, Database> {
  for (const command of commands) {
    const failed = yield* run(command).pipe(Effect.isFailure)
    expect(failed).toBe(true)
  }
})

it.effect(
  "checks the wire version and the order and identity of every immutable piece",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const first = { seq: 0, rows: [{ rowNumber: 2, cells: [] }] }
    const second = { seq: 1, rows: [{ rowNumber: 3, cells: [] }] }
    const head = { ...start, rowCount: 2, chunkCount: 2 }
    const source = yield* Source.decodeEffect({ id, start: head, chunks: [first, second] })
    const stage = request(Command.cases.Stage.make({ source }))
    const wire = yield* Request.encodeEffect(stage)
    assertSome(Request.decodeUnknownOption(structuredClone(wire)), stage)
    assertNone(Request.decodeUnknownOption({ ...wire, version: "V2" }))
    assertNone(Request.decodeUnknownOption({ ...wire, enrollment: { ...wire.enrollment, scope: "elsewhere" } }))
    assertNone(Request.decodeUnknownOption({ ...wire, command: R.singleton("_tag", "Confirm") }))
    for (const pieces of [
      [second, first],
      [first, first],
      [first, { seq: 1, rows: first.rows }]
    ]) {
      const invalid = yield* Source.decodeEffect({ id, start: head, chunks: pieces }).pipe(Effect.isFailure)
      expect(invalid).toBe(true)
    }
    const reused = yield* Source.decodeEffect({ id: start.key, start, chunks }).pipe(Effect.isFailure)
    expect(reused).toBe(true)
  })
)

it.layer(Database.layer({ dataDir: "memory://", migrations, beforeOpen: Effect.void }))("Private CSV", (it) => {
  it.effect(
    "keeps ordered presses, cursor and values together across failures",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, DatabaseFailure | S.SchemaError, Database> {
      const initial = yield* run(read)
      assertNone(initial)
      const missing = yield* Source.decodeEffect({ id, start, chunks: [] }).pipe(Effect.isFailure)
      expect(missing).toBe(true)
      for (const head of [
        { ...start.head, headerRowNumber: 2 },
        { ...start.head, sheet: "Sheet1" }
      ]) {
        const invalid = yield* Source.decodeEffect({ id, start: { ...start, head }, chunks }).pipe(Effect.isFailure)
        expect(invalid).toBe(true)
      }
      const source = yield* Source.decodeEffect({ id, start, chunks })
      const first = yield* run(Command.cases.Stage.make({ source })).pipe(
        Effect.flatMap(Effect.fromOption),
        Effect.orDie
      )
      expect(A.map(Draft.inputs(first).missing, (match) => match.field)).toEqual(["sku"])
      yield* reject([
        Command.cases.Stage.make({ source }),
        Command.cases.Undo.make({ id, revision: 0 }),
        Command.cases.Redo.make({ id, revision: 0 }),
        Command.cases.Continue.make({ id, revision: 0 }),
        edit(0)("3846")
      ])
      const map = request(
        Command.cases.Apply.make({
          id,
          revision: 0,
          change: Change.cases.Match.make({
            choice: MappingChoice.make({ field: "sku", column: O.some(0), by: "Person", at: 1 })
          })
        })
      )
      yield* kept({ request: map, guard: Effect.void })
      yield* run(Command.cases.Continue.make({ id, revision: 1 }))
      yield* reject([
        Command.cases.Continue.make({ id, revision: 2 }),
        Command.cases.Undo.make({ id: start.key, revision: 2 })
      ])
      const press = request(edit(2)("3846"))
      const saved = yield* kept({ request: press, guard: Effect.void }).pipe(
        Effect.flatMap(Effect.fromOption),
        Effect.orDie
      )
      const reply = Reply.cases.Saved.make({ id: press.id, enrollment, owner, tab, draft: O.some(saved) })
      const wire = yield* Reply.encodeEffect(reply)
      assertSome(Reply.decodeUnknownOption(structuredClone(wire)), reply)
      expect(A.map(saved.pending, (item) => item.id)).toEqual([map.id, press.id])
      expect(A.map(saved.pending, (item) => item.after)).toEqual([O.none(), O.some(map.id)])
      assertSome(quantity(saved), "3846")
      const stale = yield* run(edit(2)("3999")).pipe(Effect.isFailure)
      expect(stale).toBe(true)
      const duplicate = yield* execute({
        request: Request.make(Struct.assign(press, { command: edit(3)("3999") })),
        guard: Effect.void
      }).pipe(Effect.isFailure)
      expect(duplicate).toBe(true)
      for (const boundary of [1, 2, 3]) {
        const checks = yield* Ref.make(0)
        const guard = Ref.updateAndGet(checks, Num.increment).pipe(
          Effect.flatMap((n) =>
            n === boundary ? Effect.fail(DatabaseFailure.make({ during: "Transaction" })) : Effect.void
          )
        )
        const refused = yield* execute({ request: request(edit(3)("3999")), guard }).pipe(Effect.isFailure)
        expect(refused).toBe(true)
        const after = yield* run(read)
        assertSome(after, saved)
      }
      const undone = yield* run(Command.cases.Undo.make({ id, revision: 3 })).pipe(
        Effect.flatMap(Effect.fromOption),
        Effect.orDie
      )
      expect(undone.pending).toEqual(A.take(saved.pending, 1))
      assertNone(quantity(undone))
      const redo = yield* run(Command.cases.Redo.make({ id, revision: 4 })).pipe(
        Effect.flatMap(Effect.fromOption),
        Effect.orDie
      )
      expect(redo.pending).toEqual(saved.pending)
      yield* run(Command.cases.Undo.make({ id, revision: 5 }))
      const branch = yield* run(edit(6)("3800")).pipe(Effect.flatMap(Effect.fromOption), Effect.orDie)
      expect(branch.redo).toEqual([])
      assertSome(quantity(branch), "3800")
      yield* reject([Command.cases.Redo.make({ id, revision: 7 })])
      yield* run(Command.cases.Undo.make({ id, revision: 7 }))
      const match = yield* run(Command.cases.Undo.make({ id, revision: 8 })).pipe(
        Effect.flatMap(Effect.fromOption),
        Effect.orDie
      )
      expect(match.reviewing).toBe(false)
      expect(match.pending).toEqual([])
      yield* run(Command.cases.Redo.make({ id, revision: 9 }))
      yield* reject([Command.cases.Redo.make({ id, revision: 10 })])
      yield* run(Command.cases.Continue.make({ id, revision: 10 }))
      const resumed = yield* run(Command.cases.Redo.make({ id, revision: 11 })).pipe(
        Effect.flatMap(Effect.fromOption),
        Effect.orDie
      )
      expect(resumed.pending).toEqual(branch.pending)
      assertSome(quantity(resumed), "3800")
    })
  )
})

it.layer(Database.layer({ dataDir: "memory://", migrations, beforeOpen: Effect.void }))(
  "A private CSV of long rows",
  (it) => {
    // Breaks when the whole stored piece, its place included, is held to the characters its rows alone may have.
    it.effect(
      "stores and reads a piece whose rows are exactly as long as the reader may cut them",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, DatabaseFailure | S.SchemaError, Database> {
        const long = Str.repeat(32_000)("a")
        const rowsWith = (last: string) => [
          {
            rowNumber: 2,
            cells: A.append(
              A.makeBy(46, () => ({ text: long })),
              { text: last }
            )
          }
        ]
        const empty = yield* UnknownValue.FromJson.encodeEffect(rowsWith(""))
        const rows = rowsWith(Str.repeat(maxChunkChars - empty.length)("a"))
        const cut = yield* uploadChunks({ rows })
        assertSome(
          O.map(cut, (pieces) => A.map(pieces, (piece) => piece.length)),
          [1]
        )
        const columns = A.makeBy(47, (index) => ({ index, label: `Column ${index + 1}`, letter: columnLetter(index) }))
        const source = yield* Source.decodeEffect({
          id,
          start: { ...start, head: { ...start.head, columns } },
          chunks: [{ seq: 0, rows }]
        })
        yield* run(Command.cases.Stage.make({ source }))
        const stored = yield* run(read)
        assertSome(
          O.map(stored, (draft) => draft.source),
          source
        )
      })
    )
  }
)
