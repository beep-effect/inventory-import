/**
 * The model Worker's D1 client (host-02) on a test database in workerd: `D1.layerFromClient` over Alchemy's
 * `SQL.D1Layer`, given a bare Effect of the test's binding as a Worker would give it the bound database. What it holds:
 * a statement passes its Schemas both ways, and a batch whose second statement fails writes neither row, so a port
 * written against `D1` keeps its batch all or none on this Worker too. Each run is in a scope of its own, as each
 * event of a Worker is: the client opens once per execution and is never reached outside one.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"
import * as TestSchema from "effect/testing/TestSchema"

import { D1, D1Binding, NoRows } from "@beep/d1/D1"
import { D1Error } from "@beep/d1/D1Error"
import { D1Test, D1TestOptions } from "@beep/d1/D1Test"

import { boundDatabase } from "../src/Bindings.rules.ts"
import { modelD1 } from "../src/Database.layer.ts"

const TestDatabase = D1Test.layer(
  D1TestOptions.make({ migrations: new URL("./fixtures/migrations/", import.meta.url) })
)

/**
 * The Worker's client, on the test database's binding and nothing else of the test layer. The binding is read once,
 * when the Layer is built, as a Worker reads its own at its start: the client drops what its source requires, since
 * each execution of a Worker provides only the runtime's own services.
 */
const OnBinding = D1Binding.pipe(
  Effect.service,
  Effect.map((db) => modelD1(boundDatabase({ DB: db }))),
  Layer.unwrap,
  Layer.provide(TestDatabase)
)

const NoteId = S.NonEmptyString.pipe(S.brand("NoteId"))
class Note extends S.Opaque<Note, { readonly brand: unique symbol }>()(
  S.Struct({
    id: NoteId.pipe(S.annotateKey({ description: "The note's primary key" })),
    body: S.String.pipe(
      S.annotateKey({ description: "Allows empty text so the rollback test reaches the SQL constraint" })
    ),
    writtenAt: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "When the note was written, stored as ISO text" })
    )
  }).annotate({ description: "A note written to and read from the fixture database" })
) {}

const noteAsserts = new TestSchema.Asserts(Note)

it("generates valid notes", () => {
  noteAsserts.arbitrary().verifyGeneration()
})

it.effect("round-trips notes with UTC times through ISO text", () => noteAsserts.verifyRoundTripEffect())

const writtenAt = DateTime.makeUnsafe("2026-11-27T12:00:00.000Z")

const statements = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  const insert = D1.statement({
    Request: Note,
    Result: NoRows,
    execute: (note) => sql`INSERT INTO note (id, body, writtenAt) VALUES (${note.id}, ${note.body}, ${note.writtenAt})`
  })
  const all = SqlSchema.findAll({
    Request: S.Void,
    Result: Note,
    execute: () => sql`SELECT id, body, writtenAt FROM note ORDER BY id`
  })
  return { insert, all }
})

describe("the model Worker's D1 client", () => {
  layer(OnBinding)("on a test database", (it) => {
    it.effect(
      "writes a statement through its Schema and reads it back decoded",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        D1Error | S.SchemaError | SqlError.SqlError,
        D1 | SqlClient.SqlClient
      > {
        const d1 = yield* D1
        const { insert, all } = yield* statements
        yield* d1.run(insert(Note.make({ id: NoteId.make("one"), body: "First", writtenAt })))
        const rows = yield* all(undefined)
        expect(rows).toEqual([Note.make({ id: NoteId.make("one"), body: "First", writtenAt })])
      }, Effect.scoped)
    )

    it.effect(
      "writes neither row of a batch whose second statement fails",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        D1Error | S.SchemaError | SqlError.SqlError | readonly [readonly [], readonly []],
        D1 | SqlClient.SqlClient
      > {
        const d1 = yield* D1
        const { insert, all } = yield* statements
        const before = yield* all(undefined)
        const failed = yield* d1
          .batch([
            insert(Note.make({ id: NoteId.make("two"), body: "Second", writtenAt })),
            insert(Note.make({ id: NoteId.make("three"), body: "", writtenAt }))
          ])
          .pipe(Effect.flip)
        expect(failed.stage).toBe("execute")
        expect(Cause.pretty(Cause.fail(failed.cause))).toContain("note_body_nonempty")
        const after = yield* all(undefined)
        expect(after).toEqual(before)
        const second = Note.make({ id: NoteId.make("two"), body: "Second", writtenAt })
        const third = Note.make({ id: NoteId.make("three"), body: "Third", writtenAt })
        yield* d1.batch([insert(second), insert(third)])
        const written = yield* all(undefined)
        expect(written).toEqual([...before, third, second])
      }, Effect.scoped)
    )
  })
})
