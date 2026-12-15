import * as NodeChildProcessSpawner from "@effect/platform-node/NodeChildProcessSpawner"
import * as NodePath from "@effect/platform-node/NodePath"
import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertInstanceOf, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { CommandFailedError, CommandFailureKind, Run } from "@beep/commands/Run"
import { providedBy } from "@beep/layer-tests/ProvidedBy"

import { $I } from "../../src/internal/identity.ts"

const noopFileSystemWithoutCwd = FileSystem.layerNoop({})
const Platform = NodeChildProcessSpawner.layer.pipe(
  Layer.provide(Layer.mergeAll(NodePath.layer, noopFileSystemWithoutCwd))
)

const live = <A, E>(program: Effect.Effect<A, E, ChildProcessSpawner.ChildProcessSpawner>): Effect.Effect<A, E> =>
  program.pipe(providedBy(Platform))

const node = (script: string) => ChildProcess.make(process.execPath, ["-e", script])

/** A quarter of a second of real time, measured by a real child process rather than a timer of the test's own. */
const realDelay = live(Run.succeeds(node("setTimeout(() => {}, 250)")))

const existenceCheckSignal = 0

/** Whether a process with the id is running: signal 0 checks existence without delivering anything. */
const isAlive = (pid: number): Effect.Effect<boolean> =>
  Effect.try({ try: () => process.kill(pid, existenceCheckSignal), catch: () => "no-such-process" }).pipe(
    Effect.as(true),
    Effect.orElseSucceed(() => false)
  )

/** The payload the JSON test's child prints. */
class OkPayload extends S.Opaque<OkPayload, { readonly brand: unique symbol }>()(
  S.Struct({ ok: S.Boolean }).pipe($I.annotate("OkPayload", { description: "A child's one-flag JSON report." }))
) {}

describe("Run against real processes: pipe backpressure, ENOENT mapping and unref a scripted spawner cannot reproduce", () => {
  it.effect(
    "text captures stdout",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const output = yield* live(Run.text(node("process.stdout.write('hello')")))
      assert.strictEqual(output, "hello")
    })
  )

  it.effect(
    "a real non-zero exit fails typed with the real code",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
      const error = yield* Run.text(node("process.stderr.write('bad'); process.exit(3)")).pipe(live, Effect.flip)
      assertInstanceOf(error, CommandFailedError)
      assert.strictEqual(error.kind, CommandFailureKind.Enum.NonZero)
      assert.strictEqual(error.exitCode, 3)
      const saidBad = O.fromUndefinedOr(error.stderr).pipe(O.exists(Str.includes("bad")))
      assertTrue(saidBad)
    })
  )

  it.effect(
    "an absent executable maps to notFound",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
      const error = yield* Run.text(ChildProcess.make("effected-no-such-binary-xyz", [])).pipe(live, Effect.flip)
      assertInstanceOf(error, CommandFailedError)
      assert.strictEqual(error.kind, CommandFailureKind.Enum.Spawn)
      assertTrue(
        error.notFound,
        "ENOENT from a real spawn must classify as notFound: every availability answer rests on the Node backend's mapping"
      )
    })
  )

  it.effect(
    "succeeds answers false for an absent executable and true for a real one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const absent = yield* live(Run.succeeds(ChildProcess.make("effected-no-such-binary-xyz", [])))
      assertFalse(absent)
      const present = yield* live(Run.succeeds(node("process.exit(0)")))
      assertTrue(present)
    })
  )

  it.effect(
    "collect drains stdout and stderr concurrently under simultaneous backpressure on BOTH pipes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const script = A.join(
        [
          "const big = 'x'.repeat(1024 * 1024);",
          "process.stdout.write(big);",
          "process.stderr.write(big);",
          "process.stdout.write(big);",
          "process.stderr.write(big);"
        ],
        ""
      )
      const output = yield* live(Run.collect(node(script)))
      assert.strictEqual(
        output.stdout.length,
        2 * 1024 * 1024,
        "both pipes full at once: collecting sequentially deadlocks here, which in-memory streams cannot reproduce"
      )
      assert.strictEqual(output.stderr.length, 2 * 1024 * 1024)
      assert.strictEqual(output.exitCode, 0)
    }),
    30_000
  )

  it.effect(
    "json decodes real tool output through a schema",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const parsed = yield* live(Run.json(node("process.stdout.write(JSON.stringify({ ok: true }))"), OkPayload))
      assert.deepStrictEqual(parsed, OkPayload.make({ ok: true }))
    })
  )
})

describe("environment extension against a real spawn", () => {
  const markerAndPathProbe =
    "process.stdout.write((process.env.EFFECTED_MARKER ?? 'no-marker') + ':' + (process.env.PATH ? 'has-path' : 'no-path'))"

  it.effect(
    "Run.extendEnv gives the child the new variable WITHOUT losing the parent PATH",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const output = yield* live(Run.text(node(markerAndPathProbe).pipe(Run.extendEnv({ EFFECTED_MARKER: "x" }))))
      assert.strictEqual(output, "x:has-path")
    })
  )

  it.effect(
    "bare core setEnv strips the parent environment — the platform trap Run.extendEnv exists for",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const output = yield* live(Run.text(node(markerAndPathProbe).pipe(ChildProcess.setEnv({ EFFECTED_MARKER: "x" }))))
      assert.strictEqual(
        output,
        "x:no-path",
        "setEnv never sets extendEnv, so the child's whole environment is the one variable; node spawns by absolute path"
      )
    })
  )
})

describe("Run.detach lifecycle", () => {
  it.effect(
    "an unref'd child SURVIVES its scope closing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const pid = yield* live(Run.detach(node("setTimeout(() => {}, 60_000)")))
      yield* realDelay.pipe(
        Effect.andThen(isAlive(Number(pid))),
        Effect.tap((alive) =>
          Effect.sync(() => assertTrue(alive, "detach must leave the child running after its scope closed"))
        ),
        Effect.ensuring(
          Effect.ignore(Effect.try({ try: () => process.kill(Number(pid), "SIGKILL"), catch: () => "already-exited" }))
        )
      )
    }),
    15_000
  )

  it.effect(
    "a child spawned WITHOUT unref is killed when its scope closes — the mirror case",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const pid = yield* live(
        Effect.scopedWith(
          Effect.fnUntraced(function* (
            childScope: Scope.Scope
          ): Effect.fn.Return<
            ChildProcessSpawner.ProcessId,
            PlatformError.PlatformError,
            ChildProcessSpawner.ChildProcessSpawner
          > {
            const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
            const handle = yield* spawner.spawn(node("setTimeout(() => {}, 60_000)")).pipe(Scope.provide(childScope))
            return handle.pid
          })
        )
      )
      yield* realDelay
      const alive = yield* isAlive(Number(pid))
      assertFalse(
        alive,
        "a referenced child must not survive its scope; without this mirror, the survival test proves nothing about unref"
      )
    }),
    15_000
  )
})
