/**
 * The model Worker's D1 client (host-02) on a test database in workerd: `D1.layerFromClient` over Alchemy's
 * `SQL.D1Layer`, given a bare Effect of the test's binding as a Worker would give it the bound database. What it holds:
 * a statement passes its Schemas both ways, and a batch whose second statement fails writes neither row, so a port
 * written against `D1` keeps its batch all or none on this Worker too. `Drizzle` (`@beep/d1/Drizzle`) sits on the same
 * deferred client unchanged: it builds inside an execution beside a hand-written write. A batch refused by a named
 * check dies with `D1CheckRefused` naming the table and the check, writing nothing. Each run is in a scope of its own,
 * as each event of a Worker is: the client opens once per execution and is never reached outside one.
 *
 * @packageDocumentation
 */

import { describe, expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import { D1, D1Binding, NoRows } from "@beep/d1/D1"
import { CheckParts } from "@beep/d1/D1Check"
import { D1CheckRefused, D1Error } from "@beep/d1/D1Error"
import { D1Test, D1TestOptions } from "@beep/d1/D1Test"
import { Drizzle } from "@beep/d1/Drizzle"

import { boundDatabase } from "../src/Bindings.rules.ts"
import { modelD1 } from "../src/Database.layer.ts"
import { noteFixture } from "./support/note.ts"

const { Note, NoteId } = noteFixture

const TestDatabase = D1Test.layer(
  D1TestOptions.make({ migrations: new URL("./fixtures/migrations/", import.meta.url) })
)

/**
 * The Worker's client, on the test database's binding and nothing else of the test layer, with `Drizzle` over it as a
 * store moved to Drizzle will add it. The binding is read once, when the Layer is built, as a Worker reads its own at
 * its start: the client drops what its source requires, since each execution of a Worker provides only the runtime's
 * own services.
 */
const OnBinding = D1Binding.pipe(
  Effect.service,
  Effect.map((db) => Drizzle.layer.pipe(Layer.provideMerge(modelD1(boundDatabase({ DB: db }))))),
  Layer.unwrap,
  Layer.provide(TestDatabase)
)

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
      "writes neither row of a batch whose second statement fails, and dies naming a check that refused it",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        D1Error | S.SchemaError | SqlError.SqlError | readonly [readonly [], readonly []],
        D1 | SqlClient.SqlClient
      > {
        const d1 = yield* D1
        const { insert, all } = yield* statements
        const before = yield* all(undefined)
        const second = Note.make({ id: NoteId.make("two"), body: "Second", writtenAt })
        // The second statement breaks the primary key: a D1Error at execute.
        const failed = yield* d1
          .batch([insert(second), insert(Note.make({ id: NoteId.make("one"), body: "Again", writtenAt }))])
          .pipe(Effect.flip)
        expect(failed.stage).toBe("Execute")
        const afterKey = yield* all(undefined)
        expect(afterKey).toEqual(before)
        // The second statement is refused by the named check note_body_nonempty: the batch dies naming it.
        const refused = yield* d1
          .batch([insert(second), insert(Note.make({ id: NoteId.make("three"), body: "", writtenAt }))])
          .pipe(Effect.sandbox, Effect.flip)
        expect(A.map(A.filter(refused.reasons, Cause.isDieReason), (reason) => reason.defect)).toEqual([
          D1CheckRefused.make({
            table: "note",
            check: CheckParts.make({ table: "note", column: "body", rule: "nonempty" })
          })
        ])
        expect(A.filter(refused.reasons, Cause.isFailReason)).toEqual([])
        const afterCheck = yield* all(undefined)
        expect(afterCheck).toEqual(before)
        const third = Note.make({ id: NoteId.make("three"), body: "Third", writtenAt })
        yield* d1.batch([insert(second), insert(third)])
        const written = yield* all(undefined)
        expect(written).toEqual([...before, third, second])
      }, Effect.scoped)
    )

    it.effect(
      "gives Drizzle on the deferred client, beside a hand-written write, in one execution",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        D1Error | S.SchemaError | SqlError.SqlError,
        D1 | Drizzle | SqlClient.SqlClient
      > {
        const d1 = yield* D1
        yield* Drizzle
        const { insert, all } = yield* statements
        // apps/model/test may not import drizzle-orm or a table (TB-4), and Drizzle hands a read only its select
        // builders, so no Drizzle query runs here: a select built with Drizzle on this client was shown by probe (d)
        // of goals/drizzle step 4, and returns as a test with the model Worker's first table (step 13).
        const four = Note.make({ id: NoteId.make("four"), body: "Fourth", writtenAt })
        yield* d1.run(insert(four))
        const rows = yield* all(undefined)
        expect(rows).toContainEqual(four)
      }, Effect.scoped)
    )
  })
})
