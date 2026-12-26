/**
 * The tests' database against Miniflare's own proxy of the same binding: each use answers the same rows and counts, or
 * fails with the same message and cause. So a test on `D1Test` cannot pass on something D1 refuses.
 *
 * @packageDocumentation
 */

import * as NodePath from "@effect/platform-node/NodePath"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import * as P from "effect/Predicate"
import * as Struct from "effect/Struct"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import type { D1Database } from "@cloudflare/workers-types"
import { getPlatformProxy } from "wrangler"

import { $I } from "../src/internal/identity.ts"
import { openLocalDatabase } from "../src/internal/localDatabase.ts"

interface BothShape {
  readonly ours: D1Database
  readonly miniflares: D1Database
}

/** One empty database each way, with the same table. */
class Both extends Context.Service<Both, BothShape>()($I.id("Both")) {
  static readonly layer = Layer.effect(
    this,
    Effect.gen(function* () {
      const path = yield* Path.Path
      const configPath = yield* path.fromFileUrl(new URL("../wrangler.d1-test.jsonc", import.meta.url))
      const ours = yield* Effect.acquireRelease(openLocalDatabase(configPath), ({ dispose }) => Effect.orDie(dispose))
      const proxy = yield* Effect.acquireRelease(
        Effect.promise(() => getPlatformProxy<{ readonly DB: D1Database }>({ configPath, persist: false })),
        (open) => Effect.promise(() => open.dispose())
      )
      return Both.of({ ours: ours.database, miniflares: proxy.env.DB })
    })
  ).pipe(Layer.provide([FetchHttpClient.layer, NodePath.layer]))
}

/** One statement's result without how long it took, which no two runs share; any other answer as it is. */
const untimed = (answer: unknown): unknown =>
  P.hasProperty(answer, "meta") && P.isObject(answer.meta)
    ? { ...answer, meta: Struct.omit(answer.meta, ["duration", "timings"]) }
    : answer

/** One use of a database, as a thunk `Effect.promise` takes. */
type Use = (db: D1Database) => ReturnType<Parameters<typeof Effect.promise<unknown>>[0]>

/** The messages of a failure and of its cause. */
const messages = (cause: unknown) => ({
  message: cause instanceof Error ? cause.message : cause,
  because: cause instanceof Error && cause.cause instanceof Error ? cause.cause.message : undefined
})

/**
 * What a use came to: D1's answer, or the messages it was refused with, and whether it threw them at once or its
 * answer failed. A caller that catches one does not catch the other.
 */
const outcome = (use: Use) => (db: D1Database) =>
  Effect.try({ try: () => use(db), catch: (cause) => ({ threw: messages(cause) }) }).pipe(
    Effect.flatMap((answer) =>
      Effect.tryPromise({ try: () => answer, catch: (cause) => ({ failed: messages(cause) }) })
    ),
    Effect.match({
      onSuccess: (answer) => ({ answer: A.isArray(answer) ? A.map(answer, untimed) : untimed(answer) }),
      onFailure: identity
    })
  )

const insert = "INSERT INTO kept (id, label, body) VALUES (?, ?, ?)"
const bound =
  (value: unknown): Use =>
  (db) =>
    db.prepare("SELECT ? AS value, typeof(?1) AS kind").bind(value).all()

/** Every use, in the order both databases are given it, so each finds the rows the ones before it left. */
const uses: ReadonlyArray<readonly [name: string, use: Use]> = [
  [
    "a table",
    (db) =>
      db
        .prepare("CREATE TABLE kept (id INTEGER PRIMARY KEY, label TEXT NOT NULL CHECK (length(label) > 0), body)")
        .run()
  ],
  ["one row written", (db) => db.prepare(insert).bind(1, "first", null).run()],
  [
    "two rows returned by a write",
    (db) => db.prepare(`${insert}, (?, ?, ?) RETURNING id`).bind(2, "b", 1, 3, "c", 2).all()
  ],
  ["rows changed", (db) => db.prepare("UPDATE kept SET body = 5 WHERE id > ?").bind(1).run()],
  ["no row changed", (db) => db.prepare("UPDATE kept SET body = 5 WHERE id > ?").bind(99).run()],
  ["text that is not SQL", (db) => db.prepare("SELEC 1").all()],
  ["an unknown table", (db) => db.prepare("SELECT * FROM absent").run()],
  ["an empty statement", (db) => db.prepare("").all()],
  ["too few values", (db) => db.prepare(insert).bind(4, "d").run()],
  ["too many values", (db) => db.prepare(insert).bind(4, "d", 1, 2).run()],
  ["no values", (db) => db.prepare(insert).bind().run()],
  ["values never bound", (db) => db.prepare(insert).run()],
  ["the same key again", (db) => db.prepare(insert).bind(1, "again", null).run()],
  ["a broken check", (db) => db.prepare(insert).bind(5, "", null).run()],
  ["a missing label", (db) => db.prepare(insert).bind(5, null, null).run()],
  ["a batch", (db) => db.batch([db.prepare(insert).bind(6, "f", null), db.prepare("SELECT count(*) AS n FROM kept")])],
  [
    "a batch refused part-way",
    (db) => db.batch([db.prepare(insert).bind(7, "g", null), db.prepare(insert).bind(1, "x", null)])
  ],
  ["the rows after it", (db) => db.prepare("SELECT * FROM kept ORDER BY id").all()],
  ["an empty batch", (db) => db.batch([])],
  ["the first row", (db) => db.prepare("SELECT * FROM kept ORDER BY id").first()],
  ["a column of the first row", (db) => db.prepare("SELECT * FROM kept ORDER BY id").first("label")],
  ["a column that is not there", (db) => db.prepare("SELECT * FROM kept").first("absent")],
  ["the first of no rows", (db) => db.prepare("SELECT * FROM kept WHERE id = 99").first()],
  ["raw rows", (db) => db.prepare("SELECT id, label FROM kept ORDER BY id").raw()],
  [
    "raw rows under their names",
    (db) => db.prepare("SELECT id, label FROM kept ORDER BY id").raw({ columnNames: true })
  ],
  ["raw rows of nothing", (db) => db.prepare("SELECT id FROM kept WHERE id = 99").raw()],
  ["a whole number", bound(9007199254740991)],
  ["a fraction", bound(1.5)],
  ["not a number", bound(Number.NaN)],
  ["text", bound("a 'quoted' line\nand é ✓ \u0000 end")],
  ["true", bound(true)],
  ["null", bound(null)],
  ["bytes", bound(new Uint8Array([0, 1, 255]))],
  ["a buffer", bound(new Uint8Array([7, 8]).buffer)],
  ["a list of bytes", bound([1, 2, 255])],
  ["a list that is not bytes", bound([1, 300])],
  ["a list of text", bound(["a"])],
  ["an empty list", bound([])],
  ["a list of number objects", bound([new globalThis.Number(5)])],
  ["fractions in a view", bound(new Float32Array([1.5, 2]))],
  ["a view with NaN in it", bound(new Float32Array([1.5, Number.NaN]))],
  ["a view with an infinity in it", bound(new Float64Array([Number.NEGATIVE_INFINITY]))],
  ["a view without elements", bound(new DataView(new ArrayBuffer(2)))],
  ["infinity", bound(Number.POSITIVE_INFINITY)],
  ["minus zero", bound(-0)],
  ["a date", bound(DateTime.toDateUtc(DateTime.makeUnsafe(0)))],
  ["a symbol", bound(Symbol("s"))],
  ["a function", bound(() => 1)],
  ["a bad value in a batch", (db) => db.batch([db.prepare("SELECT ?").bind(undefined), db.prepare("SELECT 1")])],
  ["undefined", bound(undefined)],
  ["a bigint", bound(1n)],
  ["an object", bound({ a: 1 })]
]

layer(Both.layer, { excludeTestServices: true })("the tests' D1 and Miniflare's proxy of it", (it) => {
  it.effect(
    "answers or refuses each use the same way",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Both> {
      const { ours, miniflares } = yield* Both
      const seenOn = (db: D1Database) =>
        Effect.forEach(uses, ([name, use]) => outcome(use)(db).pipe(Effect.map((came) => ({ name, came }))), {
          concurrency: 1
        })
      const seen = yield* seenOn(ours)
      const expected = yield* seenOn(miniflares)
      expect(seen).toEqual(expected)
    })
  )

  it.effect(
    "answers statements sent together in the order they were sent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Both> {
      const { ours } = yield* Both
      yield* Effect.promise(() => ours.prepare("CREATE TABLE steps (n INTEGER PRIMARY KEY)").run())
      const step = ours.prepare("INSERT INTO steps SELECT count(*) + 1 FROM steps RETURNING n")
      const seen = yield* Effect.all(
        A.makeBy(20, () => Effect.promise(() => step.first("n"))),
        { concurrency: "unbounded" }
      )
      expect(seen).toEqual(A.range(1, 20))
    })
  )

  it.effect(
    "says so when a batch is given a session's statement",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Both> {
      const { ours } = yield* Both
      const ofSession = ours.withSession().prepare("SELECT 1")
      const came = yield* outcome((db) => db.batch([ofSession]))(ours)
      expect(came).toMatchObject({ failed: { message: "A batch takes statements this database prepared" } })
    })
  )
})
