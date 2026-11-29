/**
 * D1 failure boundaries that can be exercised without starting workerd.
 *
 * @packageDocumentation
 */
import { D1, D1Binding, NoRows } from "@beep/d1/D1"
import { D1Error } from "@beep/d1/D1Error"
import { D1Test, D1TestOptions } from "@beep/d1/D1Test"
import type { D1Database, D1PreparedStatement } from "@cloudflare/workers-types"
import { expect, it, layer } from "@effect/vitest"
import { vi } from "vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import { getPlatformProxy } from "wrangler"

vi.mock("wrangler", { spy: true })

const fixtures = new URL("./fixtures/", import.meta.url)
const migrations = new URL("note migrations", fixtures)
const prepared: D1PreparedStatement = {
  bind: vi.fn(),
  first: vi.fn(),
  run: vi.fn(),
  all: vi.fn(),
  raw: vi.fn()
}

const binding = () => ({
  prepare: vi.fn<D1Database["prepare"]>().mockReturnValue(prepared),
  batch: vi.fn<typeof D1Database.prototype.batch<never>>().mockResolvedValue([]),
  exec: vi.fn<D1Database["exec"]>(),
  withSession: vi.fn<D1Database["withSession"]>(),
  dump: vi.fn<D1Database["dump"]>()
})

const preflightBinding = binding()

layer(D1.layer({ db: preflightBinding }))((it) => {
  it.effect("reports an invalid request at index 10000 without running SQL", () =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const d1 = yield* D1
      const statement = D1.statement({
        Request: S.NonEmptyString,
        Result: NoRows,
        execute: (value) => sql`SELECT ${value}`
      })
      const valid = statement("valid")
      const first = Effect.gen(function* () {
        const span = yield* Effect.currentSpan.pipe(Effect.orDie)
        expect(span.name).toBe("D1.batch")
        expect(span.attributes.get("db.batch.size")).toBe(10_001)
        return yield* valid
      })
      const error = yield* d1.batch([first, ...A.replicate(valid, 9_999), statement("")]).pipe(Effect.flip)
      expect(S.is(D1Error)(error)).toBe(true)
      expect(error).toMatchObject({ stage: "encode", statement: 10_000 })
      expect(preflightBinding.prepare).not.toHaveBeenCalled()
      expect(preflightBinding.batch).not.toHaveBeenCalled()
    })
  )
})

it.effect("keeps the cause stack and the D1 error message", () =>
  Effect.gen(function* () {
    const cause = new Cause.UnknownError("fixture", "Fixture failed")
    const error = D1Error.at("execute", 0)(cause)
    const encoded = yield* S.encodeEffect(D1Error)(error)
    expect(error.cause).toBe(cause)
    expect(error.message).toBe("D1 statement 0 failed in SQL")
    expect(encoded.cause).toMatchObject({
      message: "Fixture failed",
      stack: expect.stringContaining("Fixture failed")
    })
  })
)

it.effect("returns a typed seed error when prepare throws", () =>
  Effect.gen(function* () {
    const db = binding()
    const cause = new Cause.UnknownError("fixture", "Preparation failed")
    db.prepare.mockImplementation(() => {
      throw cause
    })
    const seed = D1Test.seed(new URL("seeds/notes.sql", fixtures)).pipe(
      Layer.provide(Layer.succeedContext(Context.make(D1Binding, db)))
    )
    const error = yield* Layer.build(seed).pipe(Effect.scoped, Effect.flip)
    expect(S.is(D1Error)(error)).toBe(true)
    expect(error).toMatchObject({ stage: "execute", statement: 0, cause })
    expect(db.batch).not.toHaveBeenCalled()
  })
)

it.effect("skips an empty fixture, stops at the first failed file and disposes the proxy", () =>
  Effect.gen(function* () {
    const db = binding()
    db.batch.mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockRejectedValueOnce("Batch failed")
    const dispose = vi.fn<Awaited<ReturnType<typeof getPlatformProxy>>["dispose"]>().mockResolvedValue(undefined)
    vi.mocked(getPlatformProxy, { partial: true }).mockResolvedValueOnce({ env: { DB: db }, dispose })
    const layer = D1Test.layer(
      D1TestOptions.make({
        migrations,
        seeds: [
          new URL("seeds/empty.sql", fixtures),
          new URL("failures/rollback.sql", fixtures),
          new URL("seeds/notes.sql", fixtures)
        ]
      })
    )
    const error = yield* Layer.build(layer).pipe(Effect.scoped, Effect.flip)
    expect(error).toMatchObject({ stage: "execute", statement: 0, cause: "Batch failed" })
    expect(db.batch).toHaveBeenCalledTimes(3)
    expect(db.prepare).toHaveBeenCalledTimes(4)
    expect(db.prepare).toHaveBeenLastCalledWith(expect.stringContaining("'refused'"))
    expect(dispose).toHaveBeenCalledTimes(1)
  })
)

it.effect("disposes once at scope exit and reports a rejection as a cleanup defect", () =>
  Effect.gen(function* () {
    const db = binding()
    const cause = new Cause.UnknownError("fixture", "Shutdown rejected")
    const dispose = vi.fn<Awaited<ReturnType<typeof getPlatformProxy>>["dispose"]>().mockRejectedValue(cause)
    vi.mocked(getPlatformProxy, { partial: true }).mockResolvedValueOnce({ env: { DB: db }, dispose })
    const layer = D1Test.layer(D1TestOptions.make({ migrations }))
    const failure = yield* Effect.gen(function* () {
      yield* Layer.build(layer)
      expect(dispose).not.toHaveBeenCalled()
    }).pipe(Effect.scoped, Effect.sandbox, Effect.flip)
    expect(dispose).toHaveBeenCalledTimes(1)
    const reasons = A.filter(failure.reasons, Cause.isDieReason)
    expect(reasons).toMatchObject([{ defect: { message: "Failed to dispose the D1 test proxy", cause } }])
  })
)
