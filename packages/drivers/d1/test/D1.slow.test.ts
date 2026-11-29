/**
 * The rules the driver protects: a statement's values pass through its request Schema and its rows through its
 * result Schema, a write that answers rows when none were expected fails, a batch lands whole or not at all, and each
 * answer of a batch is the rows of its own statement decoded by that statement's own result Schema.
 *
 * @packageDocumentation
 */
import { LiteralKit } from "@beep/schema/LiteralKit"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Arbitrary from "effect/Arbitrary"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as Str from "effect/String"
import * as SqlSchema from "effect/sql/SqlSchema"
import { D1, D1Binding, NoRows } from "@beep/d1/D1"
import { D1Error } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"
import { D1Test, D1TestOptions } from "@beep/d1/D1Test"

import { $D1Id } from "../src/internal/identity.ts"

const $I = $D1Id.create("D1TestFixtures")

const fixtures = new URL("./fixtures/", import.meta.url)
const Database = D1Test.layer(
  D1TestOptions.make({
    migrations: new URL("note migrations", fixtures),
    seeds: [
      new URL("seeds/notes.sql", fixtures),
      new URL("seeds/empty.sql", fixtures),
      new URL("seeds/after notes.sql", fixtures)
    ]
  })
)

const NoteId = S.String.check(S.isMinLength(1)).pipe(
  S.brand("NoteId"),
  $I.annoteSchema("NoteId", { description: "The nonempty identifier of a fixture note" })
)
const Body = S.String.check(S.isMaxLength(200)).pipe(
  $I.annoteSchema("Body", { description: "The note text bound to a statement, limited to 200 characters" })
)
class Note extends S.Opaque<Note, { readonly brand: unique symbol }>()(
  S.Struct({
    id: NoteId.pipe(S.annotateKey({ description: "The note identifier" })),
    body: S.String.pipe(S.annotateKey({ description: "The stored note text" })),
    tag: S.String.pipe(S.annotateKey({ description: "The tag used to select a group of notes" }))
  }).pipe($I.annoteSchema("Note", { description: "A note read from the test database" }))
) {}

/**
 * What a statement of a drawn batch does: a write that answers nothing, a write that answers the id it wrote, or a read
 * of how many of the batch's notes there are so far. Each answers through a result Schema of its own.
 */
const Step = LiteralKit(["write", "returning", "count"]).pipe(
  $I.annoteSchema("Step", { description: "The kind of statement to run at one position in a drawn batch" })
)
type Step = typeof Step.Type

/** The tag the drawn batches write with, so a count reads only their notes, and each run can clear them. */
const batched = "batched"

const sql = SqlClient.SqlClient

const insert = Effect.map(sql, (client) =>
  D1.statement({
    Request: S.Struct({
      id: Note.fields.id,
      body: Body.pipe(S.annotateKey({ description: "The note text to bind, limited to 200 characters" }))
    }),
    Result: NoRows,
    execute: (r) => client`INSERT INTO note (id, body) VALUES (${r.id}, ${r.body})`
  })
)
const insertReturning = Effect.map(sql, (client) =>
  D1.statement({
    Request: S.Struct({ id: Note.fields.id, body: Note.fields.body }),
    Result: NoRows,
    execute: (r) => client`INSERT INTO note (id, body) VALUES (${r.id}, ${r.body}) RETURNING id`
  })
)
const all = Effect.map(sql, (client) =>
  SqlSchema.findAll({
    Request: S.Void,
    Result: Note,
    execute: () => client`SELECT id, body, tag FROM note ORDER BY id`
  })
)

layer(Database, { buildPerTest: true })("D1 migrations and seeds", (it) => {
  it.effect("applies migrations in file-name order, then the seeds", () =>
    Effect.gen(function* () {
      const rows = yield* (yield* all)(undefined)
      expect(rows).toEqual([{ id: "seeded", body: "Updated by the second seed", tag: "seed" }])
    })
  )

  it.effect("rolls back a standalone seed file whose second statement fails", () =>
    Effect.gen(function* () {
      const db = yield* D1Binding
      const seed = D1Test.seed(new URL("failures/rollback.sql", fixtures)).pipe(
        Layer.provide(Layer.succeedContext(Context.make(D1Binding, db)))
      )
      const error = yield* Layer.build(seed).pipe(Effect.scoped, Effect.flip)
      expect(S.is(D1Error)(error)).toBe(true)
      expect(error).toMatchObject({ stage: "execute", statement: 0 })
      const rows = yield* (yield* all)(undefined)
      expect(rows).toHaveLength(1)
      expect(A.some(rows, (row) => row.id === "rolled-back")).toBe(false)
    })
  )
})

layer(Database)("D1 run and batch", (it) => {
  it.effect("writes one note and answers with no rows", () =>
    Effect.gen(function* () {
      const d1 = yield* D1
      const make = yield* insert
      const answer = yield* d1.run(make({ id: NoteId.make("one"), body: "First" }))
      expect(answer).toEqual([])
      const rows = yield* (yield* all)(undefined)
      expect(rows).toContainEqual({ id: "one", body: "First", tag: "none" })
    })
  )

  it.effect("stores the encoded UTC text and decodes a returned instant", () =>
    Effect.gen(function* () {
      const d1 = yield* D1
      const client = yield* sql
      const momentField = D1Instant.pipe(S.annotateKey({ description: "The note timestamp as a UTC instant" }))
      const store = D1.statement({
        Request: S.Struct({ moment: momentField }),
        Result: S.Array(
          S.Struct({ moment: momentField }).pipe(
            S.annotateKey({ description: "The row returned by the instant insert" })
          )
        ),
        execute: ({ moment }) =>
          client`INSERT INTO note (id, body) VALUES ('instant', ${moment}) RETURNING body AS moment`
      })
      const moment = DateTime.makeUnsafe("2026-11-22T12:00:00.123+02:00")
      const answer = yield* d1.run(store({ moment }))
      const rows = yield* (yield* all)(undefined)
      expect(rows).toContainEqual({ id: "instant", body: "2026-11-22T10:00:00.123Z", tag: "none" })
      expect(
        A.map(answer, ({ moment: decoded }) => ({
          utc: DateTime.isUtc(decoded),
          epoch: DateTime.toEpochMillis(decoded)
        }))
      ).toEqual([{ utc: true, epoch: 1795341600123 }])
    })
  )

  it.effect("refuses an invalid standalone request before writing", () =>
    Effect.gen(function* () {
      const d1 = yield* D1
      const make = yield* insert
      const error = yield* Effect.flip(d1.run(make({ id: NoteId.make("over-limit"), body: Str.repeat(201)("x") })))
      expect(S.is(D1Error)(error)).toBe(true)
      expect(error).toMatchObject({ stage: "encode", statement: 0 })
      const rows = yield* (yield* all)(undefined)
      expect(A.some(rows, (row) => row.id === "over-limit")).toBe(false)
    })
  )

  it.effect("returns a typed execution failure when a standalone write violates the table check", () =>
    Effect.gen(function* () {
      const d1 = yield* D1
      const make = yield* insert
      const error = yield* Effect.flip(d1.run(make({ id: NoteId.make("empty-body"), body: "" })))
      expect(S.is(D1Error)(error)).toBe(true)
      expect(error).toMatchObject({ stage: "execute", statement: 0 })
      const rows = yield* (yield* all)(undefined)
      expect(A.some(rows, (row) => row.id === "empty-body")).toBe(false)
    })
  )

  it.effect("decodes a text result into a number at its batch position", () =>
    Effect.gen(function* () {
      const d1 = yield* D1
      const client = yield* sql
      const make = yield* insert
      const readNumber = D1.statement({
        Request: S.Void,
        Result: S.Array(
          S.Struct({
            value: S.FiniteFromString.pipe(S.annotateKey({ description: "A number returned by SQL as text" }))
          }).pipe(S.annotateKey({ description: "The row returned by the numeric SELECT" }))
        ),
        execute: () => client`SELECT '42' AS value`
      })
      const [written, numbers] = yield* d1.batch([
        make({ id: NoteId.make("numeric-batch"), body: "First" }),
        readNumber(undefined)
      ])
      expect(written).toEqual([])
      expect(numbers).toEqual([{ value: 42 }])
    })
  )

  it.effect("stores the note rows encoded as JSON by a batch request", () =>
    Effect.gen(function* () {
      const d1 = yield* D1
      const client = yield* sql
      class NoteInput extends S.Opaque<NoteInput, { readonly brand: unique symbol }>()(
        S.Struct({
          id: Note.fields.id,
          body: Body.pipe(S.annotateKey({ description: "The note text to bind, limited to 200 characters" }))
        }).pipe($I.annoteSchema("NoteInput", { description: "A note to insert from the JSON input" }))
      ) {}
      class JsonBatchRequest extends S.Opaque<JsonBatchRequest, { readonly brand: unique symbol }>()(
        S.Struct({
          notes: NoteInput.pipe(
            S.annotateKey({ description: "One note to write from the JSON input" }),
            S.Array,
            S.fromJsonString,
            S.annotateKey({ description: "The notes bound as JSON" })
          )
        }).pipe($I.annoteSchema("JsonBatchRequest", { description: "The notes a batch statement writes from JSON" }))
      ) {}
      const write = D1.statement({
        Request: JsonBatchRequest,
        Result: NoRows,
        execute: ({ notes }) => client`
          INSERT INTO note (id, body, tag)
          SELECT value ->> '$.id', value ->> '$.body', 'json-batch' FROM json_each(${notes})
        `
      })
      const request = JsonBatchRequest.make({
        notes: [
          NoteInput.make({ id: NoteId.make("json-first"), body: 'A note with "quotes"' }),
          NoteInput.make({ id: NoteId.make("json-second"), body: "A note with\na line break" })
        ]
      })
      yield* d1.batch([write(request)])
      const read = SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ id: Note.fields.id, body: Note.fields.body }),
        execute: () => client`SELECT id, body FROM note WHERE tag = 'json-batch' ORDER BY id`
      })
      const stored = yield* read(undefined)
      expect(stored).toEqual(request.notes)
    })
  )

  it.effect("names the second result when it fails to decode", () =>
    Effect.gen(function* () {
      const d1 = yield* D1
      const make = yield* insert
      const returning = yield* insertReturning
      const error = yield* Effect.flip(
        d1.batch([
          make({ id: NoteId.make("batch-valid-result"), body: "First" }),
          returning({ id: NoteId.make("batch-invalid-result"), body: "Second" })
        ])
      )
      expect(S.is(D1Error)(error)).toBe(true)
      expect(error).toMatchObject({ stage: "decode", statement: 1 })
    })
  )

  it.effect("fails a write that answers rows when it was declared to answer none", () =>
    Effect.gen(function* () {
      const d1 = yield* D1
      const make = yield* insertReturning
      const error = yield* Effect.flip(d1.run(make({ id: NoteId.make("two"), body: "Second" })))
      expect(S.is(D1Error)(error)).toBe(true)
      expect(error).toMatchObject({ stage: "decode", statement: 0 })
    })
  )

  it.effect("rolls back the batch and returns a typed execution failure", () =>
    Effect.gen(function* () {
      const d1 = yield* D1
      const make = yield* insert
      const before = (yield* (yield* all)(undefined)).length
      const error = yield* Effect.flip(
        d1.batch([make({ id: NoteId.make("three"), body: "Third" }), make({ id: NoteId.make("four"), body: "" })])
      )
      expect(S.is(D1Error)(error)).toBe(true)
      expect(error).toMatchObject({ stage: "execute", statement: 0 })
      const after = yield* (yield* all)(undefined)
      expect(after.length).toBe(before)
      expect(A.some(after, (row) => row.id === "three")).toBe(false)
    })
  )

  it.effect.prop(
    "answers each statement of a batch with its own rows, decoded by its own result Schema, in order",
    [Arbitrary.array(Arbitrary.schema(Step), { minLength: 1, maxLength: 6 })],
    Effect.fnUntraced(function* ([steps]: readonly [ReadonlyArray<Step>]): Effect.fn.Return<
      void,
      D1Error | S.SchemaError | SqlError.SqlError,
      D1 | SqlClient.SqlClient
    > {
      const d1 = yield* D1
      const client = yield* sql
      yield* client`DELETE FROM note WHERE tag = ${batched}`
      const write = D1.statement({
        Request: S.Struct({ id: Note.fields.id }),
        Result: NoRows,
        execute: (r) => client`INSERT INTO note (id, body, tag) VALUES (${r.id}, 'Batched', ${batched})`
      })
      const returning = D1.statement({
        Request: S.Struct({ id: Note.fields.id }),
        Result: S.Array(
          S.Struct({ id: Note.fields.id }).pipe(S.annotateKey({ description: "The ID row returned by the insert" }))
        ),
        execute: (r) => client`INSERT INTO note (id, body, tag) VALUES (${r.id}, 'Batched', ${batched}) RETURNING id`
      })
      const count = D1.statement({
        Request: S.Void,
        Result: S.Array(
          S.Struct({ notes: S.Natural.pipe(S.annotateKey({ description: "The number of matching notes" })) }).pipe(
            S.annotateKey({ description: "The aggregate row returned by COUNT(*)" })
          )
        ),
        execute: () => client`SELECT count(*) AS notes FROM note WHERE tag = ${batched}`
      })
      const idOf = (index: number) => NoteId.make(`batched-${index}`)
      const queries = A.map(steps, (step: Step, index) =>
        Step.match(step, {
          write: () => write({ id: idOf(index) }),
          returning: () => returning({ id: idOf(index) }),
          count: () => count(undefined)
        })
      )
      const answers = yield* d1.batch(queries)
      // What each statement answers, from the steps alone: a count sees the writes before it in the batch.
      const expected = A.map(steps, (step: Step, index) =>
        Step.match(step, {
          write: () => [],
          returning: () => [{ id: idOf(index) }],
          count: () => [{ notes: A.countBy(A.take(steps, index), P.not(Step.is.count)) }]
        })
      )
      expect(answers).toEqual(expected)
      const read = SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ id: Note.fields.id }),
        execute: () => client`SELECT id FROM note WHERE tag = ${batched} ORDER BY id`
      })
      const stored = yield* read(undefined)
      const expectedIds = A.filterMap(steps, (step, index) =>
        Step.is.count(step) ? Result.failVoid : Result.succeed(idOf(index))
      )
      expect(A.map(stored, ({ id }) => id)).toEqual(expectedIds)
      yield* client`DELETE FROM note WHERE tag = ${batched}`
    }),
    // Each run is a real batch on a local D1: 30 of them cover the orders of three kinds of statement, and the
    // timeout leaves room for a machine running every package's tests at once.
    { timeout: 120_000, arbitrary: { runs: 30 } }
  )

  it.effect("refuses a request its Schema refuses before any SQL runs, naming its place in the batch", () =>
    Effect.gen(function* () {
      const d1 = yield* D1
      const make = yield* insert
      const error = yield* Effect.flip(
        d1.batch([
          make({ id: NoteId.make("five"), body: "Fifth" }),
          make({ id: NoteId.make("six"), body: Str.repeat(201)("x") })
        ])
      )
      expect(S.is(D1Error)(error)).toBe(true)
      expect(error).toMatchObject({ stage: "encode", statement: 1 })
      const after = yield* (yield* all)(undefined)
      expect(A.some(after, (row) => row.id === "five")).toBe(false)
    })
  )
})
