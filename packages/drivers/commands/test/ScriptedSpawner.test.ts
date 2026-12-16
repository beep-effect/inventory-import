import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertInstanceOf, assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Sink from "effect/Sink"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestClock from "effect/testing/TestClock"

import { CommandFailedError, CommandFailureKind, CommandOutput, CommandOutputError, Run } from "@beep/commands/Run"
import { ScriptCompletion, ScriptResult, ScriptedSpawner, SpawnRecord } from "@beep/commands/ScriptedSpawner"
import { providedBy } from "@beep/layer-tests/ProvidedBy"

import { fcRuns } from "./support/fcRuns.ts"

const tool = ChildProcess.make("tool", [])

type RunFailure = CommandFailedError | CommandOutputError | PlatformError.PlatformError

const ExitStatus = Data.taggedEnum<ChildProcessSpawner.ExitStatus>()

describe("ScriptedSpawner.make, the fixture every unit suite and downstream spawner stub leans on", () => {
  it.effect(
    "routes by executable and argv",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunFailure> {
      const spawner = ScriptedSpawner.make(({ command, args }) =>
        command === "git" && args[0] === "rev-parse" ? { stdout: "abc123\n" } : { stdout: "other\n" }
      )
      const sha = yield* Run.text(ChildProcess.make("git", ["rev-parse", "HEAD"])).pipe(providedBy(spawner.layer))
      const other = yield* Run.text(ChildProcess.make("npm", ["--version"])).pipe(providedBy(spawner.layer))
      assert.strictEqual(sha, "abc123")
      assert.strictEqual(other, "other")
    })
  )

  it.effect(
    "an empty ScriptResult scripts a silent success",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunFailure> {
      const spawner = ScriptedSpawner.make(() => ({}))
      const output = yield* Run.collect(tool).pipe(providedBy(spawner.layer))
      assert.strictEqual(output.stdout, "")
      assert.strictEqual(output.stderr, "")
      assert.strictEqual(output.exitCode, 0)
    })
  )

  it.effect(
    "records command, args, cwd, env and extendEnv, plus the full options",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunFailure> {
      const spawner = ScriptedSpawner.make(() => ({ stdout: "ok" }))
      const command = ChildProcess.make("pnpm", ["store", "path"]).pipe(
        ChildProcess.setCwd("/repo"),
        Run.extendEnv({ CI: "1" })
      )
      yield* Run.collect(command).pipe(providedBy(spawner.layer))
      const record = spawner.spawns[0]
      assert.strictEqual(record?.command, "pnpm")
      assert.deepStrictEqual(record?.args, ["store", "path"])
      assert.strictEqual(record?.cwd, "/repo")
      assert.deepStrictEqual(record?.env, { CI: "1" })
      assert.strictEqual(record?.extendEnv, true)
      assert.strictEqual(
        record?.options.cwd,
        "/repo",
        "the conveniences are lifted from the full options, which stay readable"
      )
      assert.deepStrictEqual(record?.options.env, { CI: "1" })
    })
  )

  it.effect(
    "records spawns in call order, only when the effect actually runs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunFailure> {
      const spawner = ScriptedSpawner.make(() => ({}))
      const program = Run.collect(ChildProcess.make("first", [])).pipe(providedBy(spawner.layer))
      assert.lengthOf(spawner.spawns, 0, "constructed but not yet run: nothing may be recorded")
      yield* program
      yield* Run.collect(ChildProcess.make("second", [])).pipe(providedBy(spawner.layer))
      assert.deepStrictEqual(
        A.map(spawner.spawns, (record) => record.command),
        ["first", "second"]
      )
    })
  )

  it.effect(
    "a scripted notFound fails the spawn as kind Spawn with notFound set — and is still recorded",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandOutput> {
      const spawner = ScriptedSpawner.make(({ command }) => ScriptedSpawner.notFound(command))
      const error = yield* Effect.flip(Run.collect(ChildProcess.make("missing", [])).pipe(providedBy(spawner.layer)))
      assertInstanceOf(error, CommandFailedError)
      assert.strictEqual(error.kind, CommandFailureKind.Enum.Spawn)
      assertTrue(error.notFound, "a NotFound system error must classify as absent")
      assert.lengthOf(spawner.spawns, 1, "a failed spawn is a probe and must be recorded")
    })
  )

  it.effect(
    "a scripted permissionDenied is kind Spawn but NOT notFound",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandOutput> {
      const spawner = ScriptedSpawner.make(({ command }) => ScriptedSpawner.permissionDenied(command))
      const error = yield* Effect.flip(Run.collect(ChildProcess.make("blocked", [])).pipe(providedBy(spawner.layer)))
      assertInstanceOf(error, CommandFailedError)
      assert.strictEqual(error.kind, CommandFailureKind.Enum.Spawn)
      assertFalse(error.notFound)
    })
  )

  it.effect(
    "hang never resolves exitCode, so an opted-in timeout fires",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandOutput> {
      const spawner = ScriptedSpawner.make(() => ({ hang: true }))
      const fiber = yield* Run.collect(tool, { timeout: "30 seconds" }).pipe(
        providedBy(spawner.layer),
        Effect.flip,
        Effect.forkChild
      )
      yield* TestClock.adjust("31 seconds")
      const error = yield* Fiber.join(fiber)
      assertInstanceOf(error, CommandFailedError)
      assert.strictEqual(error.kind, CommandFailureKind.Enum.Timeout)
    })
  )

  it.effect(
    "a scripted handle reports its exit code as an Exited status",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunFailure> {
      const spawner = ScriptedSpawner.make(() => ({ exit: 3 }))
      const status = yield* Effect.scoped(
        Effect.gen(function* () {
          const service = yield* ChildProcessSpawner.ChildProcessSpawner
          const handle = yield* service.spawn(tool)
          return yield* handle.exitStatus
        })
      ).pipe(providedBy(spawner.layer))
      assert.deepStrictEqual(status, ExitStatus.Exited({ code: ChildProcessSpawner.ExitCode(3) }))
    })
  )

  it.effect(
    "unrefed flips only when the handle's unref actually RUNS",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RunFailure> {
      const spawner = ScriptedSpawner.make(() => ({}))
      yield* Run.collect(ChildProcess.make("plain", [])).pipe(providedBy(spawner.layer))
      yield* Run.detach(ChildProcess.make("daemon", [])).pipe(providedBy(spawner.layer))
      assert.strictEqual(spawner.spawns[0]?.unrefed, false, "a plain run must not report unref")
      assert.strictEqual(spawner.spawns[1]?.unrefed, true, "detach runs unref before its scope closes")
    })
  )

  it.effect(
    "a piped command dies loudly with the documented message",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandOutput> {
      const spawner = ScriptedSpawner.make(() => ({}))
      const piped = ChildProcess.pipeTo(ChildProcess.make("producer", []), ChildProcess.make("consumer", []))
      const cause = yield* Run.collect(piped).pipe(providedBy(spawner.layer), Effect.sandbox, Effect.flip)
      assertFalse(A.some(cause.reasons, Cause.isFailReason), "must be a die, never a typed failure")
      const died = Cause.hasDies(cause)
      assertTrue(died)
      const defects = A.map(A.filter(cause.reasons, Cause.isDieReason), (reason) => reason.defect)
      const [defect] = defects
      assertInstanceOf(defect, Error)
      assert.include(defect.message, "piped command")
      assert.lengthOf(spawner.spawns, 0, "a refused pipeline must not be recorded as a spawn")
    })
  )
})

it("ScriptResult retains optional fields, platform errors and the upstream numeric domain", () => {
  assertTrue(S.is(ScriptResult)({}))
  assertFalse(S.is(ScriptResult)({ stdout: undefined, stderr: undefined, exit: undefined, hang: undefined }))
  assertFalse(S.is(ScriptResult)({ stdout: "ok", exit: 1.5, hang: true }))
  assertFalse(S.is(ScriptResult)({ exit: Number.POSITIVE_INFINITY }))
  assertTrue(S.is(ScriptResult)({ stdout: "ok", exit: 42, hang: true }))
  const platformError = ScriptedSpawner.notFound("tool")
  assertTrue(S.is(ScriptResult)(platformError))
  const decode = (input: unknown) => S.decodeUnknownOption(ScriptResult)(input)
  assertNone(decode({ exit: 1.5 }))
  assertNone(decode({ exit: Number.POSITIVE_INFINITY }))
  assertSome(decode({ exit: 42 }), ScriptCompletion.make({ exit: 42 }))
  const decoded = decode(platformError)
  assertSome(decoded, platformError)
  assert.strictEqual(decoded.value, platformError)
  assertFalse(S.is(ScriptResult)({ stdout: 1 }))
  assertFalse(S.is(ScriptResult)({ hang: "true" }))
})

it("SpawnRecord retains complete options, opaque objects and writable unref state", () => {
  const options: ChildProcess.CommandOptions = {
    cwd: "/repo",
    env: R.singleton("MARKER", undefined),
    extendEnv: true,
    shell: "/bin/sh",
    detached: true,
    windowsHide: false,
    killSignal: "SIGTERM",
    forceKillAfter: { milliseconds: 50 },
    stdin: { stream: Stream.empty, endOnDone: false, encoding: "utf-8" },
    stdout: { stream: Sink.succeed(new Uint8Array()) },
    stderr: "pipe",
    additionalFds: {
      fd3: { type: "input", stream: Stream.empty },
      fd4: { type: "output", sink: Sink.succeed(new Uint8Array()) }
    }
  }
  const record = {
    command: "tool",
    args: [],
    cwd: options.cwd,
    env: options.env,
    extendEnv: options.extendEnv,
    options,
    unrefed: false
  }
  assertTrue(S.is(SpawnRecord)(record))
  const decoded = S.decodeOption(SpawnRecord)(record)
  assertSome(decoded, SpawnRecord.make(record))
  assert.strictEqual(decoded.value.options, options)
  record.unrefed = true
  assertTrue(record.unrefed)
  assertFalse(S.is(SpawnRecord)(Struct.assign(record, { options: { cwd: 1 } })))
  assertFalse(S.is(SpawnRecord)(Struct.assign(record, { options: { stdin: { stream: {} } } })))
  assertFalse(S.is(SpawnRecord)(Struct.assign(record, { options: { killSignal: "INVALID" } })))
})

it("SpawnRecord accepts numeric-template FD keys and preserves their opaque carriers", () => {
  for (const key of ["fd 3", "fd0x3"] as const) {
    for (const config of [
      { type: "input", stream: Stream.empty },
      { type: "output", sink: Sink.succeed(new Uint8Array()) }
    ] as const) {
      const options: ChildProcess.CommandOptions = { additionalFds: { [key]: config } }
      const record = {
        command: "tool",
        args: [],
        cwd: undefined,
        env: undefined,
        extendEnv: undefined,
        options,
        unrefed: false
      }
      assertTrue(S.is(SpawnRecord)(record))
      const decoded = S.decodeOption(SpawnRecord)(record)
      assertSome(decoded, SpawnRecord.make(record))
      assert.strictEqual(decoded.value.options, options)
      assert.strictEqual(decoded.value.options.additionalFds?.[key], config)
    }
  }
})

it("SpawnRecord rejects invalid stream and sink payloads under numeric-template FD keys", () => {
  for (const key of ["fd3", "fd4", "fd 3", "fd0x3"] as const) {
    for (const config of [
      { type: "input", stream: 42 },
      { type: "output", sink: 42 }
    ] as const) {
      const record = {
        command: "tool",
        args: [],
        cwd: undefined,
        env: undefined,
        extendEnv: undefined,
        options: { additionalFds: { [key]: config } },
        unrefed: false
      }
      assertFalse(S.is(SpawnRecord)(record))
      assertNone(S.decodeUnknownOption(SpawnRecord)(record))
    }
  }
})

it.effect(
  "SpawnRecord accepts whitespace in forceKillAfter and preserves the original options",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    for (const forceKillAfter of ["1  seconds", "-1  seconds"] as const) {
      const options: ChildProcess.CommandOptions = { forceKillAfter }
      const record = {
        command: "tool",
        args: [],
        cwd: undefined,
        env: undefined,
        extendEnv: undefined,
        options,
        unrefed: false
      }
      assertTrue(S.is(SpawnRecord)(record))
      const decoded = yield* S.decodeEffect(SpawnRecord)(record)
      assert.strictEqual(decoded.options, options)
      assert.strictEqual(decoded.options.forceKillAfter, forceKillAfter)
    }
  })
)

it.effect.prop(
  "ScriptResult accepts and round-trips every scripted completion",
  [Arbitrary.schema(ScriptCompletion)],
  Effect.fnUntraced(function* ([completion]): Effect.fn.Return<void, S.SchemaError> {
    assertTrue(S.is(ScriptResult)(completion))
    const encoded = yield* S.encodeEffect(ScriptResult)(completion)
    const decoded = yield* S.decodeEffect(ScriptResult)(encoded)
    assertTrue(ScriptCompletion.is(decoded))
    assertTrue(S.toEquivalence(ScriptCompletion)(decoded, completion))
  }),
  { arbitrary: fcRuns(100) }
)
