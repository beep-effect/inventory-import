/**
 * D1 failure boundaries that can be exercised without starting workerd.
 *
 * @packageDocumentation
 */

import type * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import * as NodePath from "@effect/platform-node/NodePath"
import { assert, expect, it, layer } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import { constant } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"
import * as SqlClient from "effect/sql/SqlClient"

import type { D1Database, D1PreparedStatement, D1Result } from "@cloudflare/workers-types"
import { vi } from "vitest"
import { getPlatformProxy } from "wrangler"

import { D1, D1Binding, NoRows } from "@beep/d1/D1"
import { D1BatchMismatch, D1Error } from "@beep/d1/D1Error"
import { D1Test, D1TestOptions } from "@beep/d1/D1Test"
import { throwInTest } from "@beep/test-throw"

import { $D1Id } from "../src/internal/identity.ts"

vi.mock("wrangler", { spy: true })
vi.mock("@effect/platform-node/NodeFileSystem", () => ({
  get layer() {
    return nodeFileSystemLayer()
  }
}))

const loadFileSystem = vi.fn(() => vi.importActual<typeof NodeFileSystem>("@effect/platform-node/NodeFileSystem"))
const originalFileSystem = Layer.unwrap(
  Effect.tryPromise({
    try: loadFileSystem,
    catch: (cause) => new Cause.UnknownError(cause, "Failed to import @effect/platform-node/NodeFileSystem")
  }).pipe(
    Effect.map(({ layer }) => layer),
    Effect.orDie
  )
)
const nodeFileSystemLayer = vi.fn(() => originalFileSystem)

const fixtures = new URL("./fixtures/", import.meta.url)
const migrations = new URL("note migrations", fixtures)
const $I = $D1Id.create("D1Boundaries")

class PendingFailure extends S.TaggedError<PendingFailure, { readonly brand: unique symbol }>($I`PendingFailure`)(
  "PendingFailure",
  {},
  $I.annoteError<PendingFailure>("PendingFailure", { description: "A failure from a caller's pending query" })
) {}

it.prop("PendingFailure generates only valid values", [Arbitrary.schema(PendingFailure)], ([failure]) => {
  expect(S.is(PendingFailure)(failure)).toBe(true)
})

interface ResultLabelShape {
  readonly label: string
}

class ResultLabel extends Context.Service<ResultLabel, ResultLabelShape>()($I`ResultLabel`) {}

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
  it.effect(
    "reports an invalid request at index 10000 without running SQL",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      readonly [readonly [], readonly [], ...(readonly [])[], readonly []],
      D1 | SqlClient.SqlClient
    > {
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
        expect(span.attributes.get("db.operation.batch.size")).toBe(10_001)
        return yield* valid
      })
      const onError = vi.fn<(error: D1Error) => void>()
      const invalid = statement("").pipe(Effect.tapError((error) => Effect.sync(() => onError(error))))
      const error = yield* d1.batch([first, ...A.replicate(valid, 9_999), invalid]).pipe(Effect.flip)
      expect(S.is(D1Error)(error)).toBe(true)
      expect(error).toMatchObject({ stage: "Encode", statement: 10_000 })
      const observed = onError.mock.lastCall
      assertDefined(observed)
      expect(error.cause).toBe(observed[0].cause)
      expect(preflightBinding.prepare).not.toHaveBeenCalled()
      expect(preflightBinding.batch).not.toHaveBeenCalled()
    })
  )

  it.effect(
    "decodes rows with the service captured when the pending query was built",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, D1Error | S.SchemaError, SqlClient.SqlClient> {
      const sql = yield* SqlClient.SqlClient
      const labeled = S.String.pipe(
        S.decodeTo(S.String, {
          decode: SchemaGetter.transformEffect((value) => Effect.map(ResultLabel, ({ label }) => `${label}: ${value}`)),
          encode: SchemaGetter.passthrough()
        }),
        $I.annoteSchema("LabeledResult", { description: "A row value labeled by the decoding service" })
      )
      const result = S.Array(
        labeled.pipe(S.annotateKey({ description: "One SQL result value prefixed with the captured label" }))
      )
      expect(S.resolveAnnotationsKey(result.value)?.description).toBe(
        "One SQL result value prefixed with the captured label"
      )
      const statement = D1.statement({
        Request: S.Void,
        Result: result,
        execute: () => sql`SELECT 'row'`
      })
      const built = yield* statement(undefined).pipe(Effect.provideService(ResultLabel, { label: "captured" }))
      const rows = yield* built.decode(["row"]).pipe(Effect.provideService(ResultLabel, { label: "ambient" }))
      expect(rows).toEqual(["captured: row"])
    })
  )

  it.effect(
    "passes through a caller's pending failure before running SQL",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, readonly [readonly [], unknown], D1 | SqlClient.SqlClient> {
      const sql = yield* SqlClient.SqlClient
      const d1 = yield* D1
      const statement = D1.statement({ Request: S.Void, Result: NoRows, execute: () => sql`SELECT 1` })
      const failure = PendingFailure.make()
      const error = yield* d1.batch([statement(undefined), Effect.fail(failure)]).pipe(Effect.flip)
      expect(error).toBe(failure)
      expect(preflightBinding.prepare).not.toHaveBeenCalled()
      expect(preflightBinding.batch).not.toHaveBeenCalled()
    })
  )
})

it.effect(
  "defaults omitted seeds during construction and decoding and preserves the supplied order",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const seeds = [new URL("seeds/notes.sql", fixtures), new URL("seeds/after notes.sql", fixtures)]
    const decode = S.decodeUnknownEffect(D1TestOptions)
    expect(D1TestOptions.make({ migrations }).seeds).toEqual([])
    expect((yield* decode({ migrations })).seeds).toEqual([])
    expect(D1TestOptions.make({ migrations, seeds }).seeds).toEqual(seeds)
    expect((yield* decode({ migrations, seeds })).seeds).toEqual(seeds)
  })
)

it.effect(
  "keeps the cause stack and the D1 error message",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const cause = new Cause.UnknownError("fixture", "Fixture failed")
    const error = D1Error.atExecution(cause)
    const encoded = yield* S.encodeEffect(D1Error)(error)
    expect(error.cause).toBe(cause)
    expect(error.message).toBe("D1 statement 0 failed in SQL")
    expect(encoded.cause).toMatchObject({
      message: "Fixture failed",
      stack: expect.stringContaining("Fixture failed")
    })
  })
)

// Two statements sent, one answer back: the binding acknowledged only the first.
const shortBinding = binding()
const firstAnswer: D1Result<never> = {
  results: [],
  success: true,
  meta: { duration: 0, size_after: 0, rows_read: 0, rows_written: 0, last_row_id: 0, changed_db: false, changes: 0 }
}
shortBinding.batch.mockResolvedValue([firstAnswer])

layer(D1.layer({ db: shortBinding }))((it) => {
  it.effect(
    "dies naming both counts when a batch is answered for fewer statements than it sent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, D1 | SqlClient.SqlClient> {
      const sql = yield* SqlClient.SqlClient
      const d1 = yield* D1
      const statement = D1.statement({ Request: S.Void, Result: NoRows, execute: () => sql`SELECT 1` })
      const exit = yield* d1.batch([statement(undefined), statement(undefined)]).pipe(Effect.exit)
      const defects = Exit.match(exit, {
        onSuccess: () => [],
        onFailure: (cause) => A.map(A.filter(cause.reasons, Cause.isDieReason), (reason) => reason.defect)
      })
      expect(defects).toEqual([D1BatchMismatch.make({ statements: 2, answers: 1 })])
      expect(shortBinding.batch).toHaveBeenCalledTimes(1)
    })
  )
})

it.effect(
  "returns a typed seed error when prepare throws",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Context.Context<never>> {
    const db = binding()
    const cause = new Cause.UnknownError("fixture", "Preparation failed")
    db.prepare.mockImplementation(() => throwInTest(cause))
    const seed = D1Test.seed(new URL("seeds/notes.sql", fixtures)).pipe(
      Layer.provide(Layer.succeedContext(Context.make(D1Binding, db)))
    )
    const error = yield* Layer.build(seed).pipe(Effect.scoped, Effect.flip)
    expect(S.is(D1Error)(error)).toBe(true)
    expect(error).toMatchObject({ stage: "Execute", statement: 0, cause })
    expect(db.batch).not.toHaveBeenCalled()
  })
)

it.effect(
  "names the real filesystem module when loading it rejects",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Context.Context<FileSystem.FileSystem>> {
    const rejection = new Cause.UnknownError("fixture", "Module import rejected")
    loadFileSystem.mockRejectedValueOnce(rejection)
    const failure = yield* Layer.build(originalFileSystem).pipe(Effect.scoped, Effect.sandbox, Effect.flip)
    const reasons = A.filter(failure.reasons, Cause.isDieReason)
    expect(reasons).toHaveLength(1)
    const reason = reasons[0]
    assertDefined(reason)
    expect(reason.defect).toHaveProperty("message", "Failed to import @effect/platform-node/NodeFileSystem")
    assert(Cause.isUnknownError(reason.defect))
    expect(reason.defect.cause).toBe(rejection)
  })
)

it.effect(
  "returns a typed error when Wrangler proxy acquisition rejects",
  Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    Context.Context<Layer.Success<ReturnType<typeof D1Test.layer>>>
  > {
    const cause = new Cause.UnknownError("fixture", "Startup rejected")
    vi.mocked(getPlatformProxy).mockRejectedValueOnce(cause)
    const database = D1Test.layer(D1TestOptions.make({ migrations }))
    const error = yield* Layer.build(database).pipe(Effect.scoped, Effect.flip)
    expect(S.is(D1Error)(error)).toBe(true)
    expect(error).toMatchObject({ stage: "Execute", statement: 0, message: "D1 statement 0 failed in SQL" })
    expect(error.cause).toBe(cause)
  })
)

it.effect(
  "sorts a reversed migration listing and skips non-SQL entries",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, D1Error> {
    const db = binding()
    const dispose = vi.fn<Awaited<ReturnType<typeof getPlatformProxy>>["dispose"]>().mockResolvedValue(undefined)
    vi.mocked(getPlatformProxy, { partial: true }).mockResolvedValueOnce({ env: { DB: db }, dispose })
    const fileSystem = Layer.effect(
      FileSystem.FileSystem,
      Effect.map(FileSystem.FileSystem, (fs) =>
        FileSystem.FileSystem.of({
          ...fs,
          readDirectory: constant(Effect.succeed(["0002_note_tag.sql", "README.txt", "0001_note.sql"])),
          readFileString: Effect.fnUntraced(function* (
            path: string,
            encoding?: string
          ): Effect.fn.Return<string, PlatformError.PlatformError> {
            return yield* Str.endsWith("README.txt")(path)
              ? Effect.succeed("SELECT 'ignored';")
              : fs.readFileString(path, encoding)
          })
        })
      )
    ).pipe(Layer.provide(originalFileSystem))
    nodeFileSystemLayer.mockReturnValueOnce(fileSystem)
    yield* Layer.build(D1Test.layer(D1TestOptions.make({ migrations }))).pipe(Effect.scoped)
    expect(db.prepare.mock.calls).toEqual([
      [expect.stringContaining("CREATE TABLE note")],
      [expect.stringContaining("ALTER TABLE note")]
    ])
  })
)

it.effect(
  "reads one migration a folder, in name order, once the folder holds drizzle-kit's folders, and skips a stray .sql",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, D1Error> {
    const db = binding()
    const dispose = vi.fn<Awaited<ReturnType<typeof getPlatformProxy>>["dispose"]>().mockResolvedValue(undefined)
    vi.mocked(getPlatformProxy, { partial: true }).mockResolvedValueOnce({ env: { DB: db }, dispose })
    // Each folder's migration.sql is read from the flat fixture of the same migration; the stray file is not read.
    const folders = [
      ["20260102000000_note_tag/migration.sql", "0002_note_tag.sql"],
      ["20260101000000_note/migration.sql", "0001_note.sql"]
    ] as const
    const ofFolder = (path: string) => A.findFirst(folders, ([folder]) => Str.endsWith(folder)(path))
    const fileSystem = Layer.effect(
      FileSystem.FileSystem,
      Effect.map(FileSystem.FileSystem, (fs) =>
        FileSystem.FileSystem.of({
          ...fs,
          readDirectory: constant(
            Effect.succeed(["20260102000000_note_tag", "README.txt", "0003_stray.sql", "20260101000000_note", "notes"])
          ),
          exists: Effect.fnUntraced(function* (path: string): Effect.fn.Return<boolean, PlatformError.PlatformError> {
            return O.isSome(ofFolder(path))
          }),
          readFileString: Effect.fnUntraced(function* (
            path: string,
            encoding?: string
          ): Effect.fn.Return<string, PlatformError.PlatformError> {
            return yield* O.match(ofFolder(path), {
              onNone: () => Effect.succeed("SELECT 'not a migration';"),
              onSome: ([folder, flat]) => fs.readFileString(Str.replace(folder, flat)(path), encoding)
            })
          })
        })
      )
    ).pipe(Layer.provide(originalFileSystem))
    nodeFileSystemLayer.mockReturnValueOnce(fileSystem)
    yield* Layer.build(D1Test.layer(D1TestOptions.make({ migrations }))).pipe(Effect.scoped)
    expect(db.prepare.mock.calls).toEqual([
      [expect.stringContaining("CREATE TABLE note")],
      [expect.stringContaining("ALTER TABLE note")]
    ])
  })
)

layer(NodePath.layer)((it) => {
  it.effect(
    "reports a missing seed as a filesystem failure and disposes the proxy",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Context.Context<Layer.Success<ReturnType<typeof D1Test.layer>>> | PlatformError.BadArgument,
      Path.Path
    > {
      const db = binding()
      const dispose = vi.fn<Awaited<ReturnType<typeof getPlatformProxy>>["dispose"]>().mockResolvedValue(undefined)
      vi.mocked(getPlatformProxy, { partial: true }).mockResolvedValueOnce({ env: { DB: db }, dispose })
      const missing = new URL("seeds/missing seed.sql", fixtures)
      const path = yield* Path.Path
      const expectedPath = yield* path.fromFileUrl(missing)
      expect(expectedPath).toContain("missing seed.sql")
      const layer = D1Test.layer(
        D1TestOptions.make({ migrations, seeds: [missing, new URL("seeds/notes.sql", fixtures)] })
      )
      const error = yield* Layer.build(layer).pipe(Effect.scoped, Effect.flip)
      expect(S.is(D1Error)(error)).toBe(true)
      expect(error).toMatchObject({
        stage: "Execute",
        statement: 0,
        cause: { reason: { module: "FileSystem", method: "readFile", pathOrDescriptor: expectedPath } }
      })
      expect(PlatformError.isPlatformError(error.cause)).toBe(true)
      expect(error.cause).toHaveProperty("cause.code", "ENOENT")
      expect(db.prepare.mock.calls).toEqual([
        [expect.stringContaining("CREATE TABLE note")],
        [expect.stringContaining("ALTER TABLE note")]
      ])
      expect(db.batch).toHaveBeenCalledTimes(2)
      expect(dispose).toHaveBeenCalledTimes(1)
    })
  )
})

it.effect(
  "skips an empty fixture, stops at the first failed file and disposes the proxy",
  Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    Context.Context<Layer.Success<ReturnType<typeof D1Test.layer>>>
  > {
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
    expect(error).toMatchObject({ stage: "Execute", statement: 0, cause: "Batch failed" })
    expect(db.batch).toHaveBeenCalledTimes(3)
    expect(db.prepare).toHaveBeenCalledTimes(4)
    expect(db.prepare).toHaveBeenLastCalledWith(expect.stringContaining("'refused'"))
    expect(dispose).toHaveBeenCalledTimes(1)
  })
)

it.effect(
  "disposes once at scope exit and drops a rejection by name at Warn",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, D1Error> {
    const db = binding()
    const cause = new Cause.UnknownError("fixture", "Shutdown rejected")
    const dispose = vi.fn<Awaited<ReturnType<typeof getPlatformProxy>>["dispose"]>().mockRejectedValue(cause)
    vi.mocked(getPlatformProxy, { partial: true }).mockResolvedValueOnce({ env: { DB: db }, dispose })
    const log = vi.fn<(level: string, message: unknown) => void>()
    const layer = D1Test.layer(D1TestOptions.make({ migrations }))
    yield* Effect.gen(function* () {
      yield* Layer.build(layer)
      expect(dispose).not.toHaveBeenCalled()
    }).pipe(Effect.scoped, Effect.withLogger(Logger.make(({ logLevel, message }) => log(logLevel, message))))
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(log).toHaveBeenCalledWith("Warn", expect.arrayContaining(["The D1 test proxy could not be disposed"]))
  })
)
