/**
 * `runCollected` and `available` against a scripted spawner: both streams and the exit code collected at once, the
 * byte ceiling enforced mid-stream with the child killed, and only a spawn failure read as a missing command.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertExitFailure, assertFalse, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import type * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { GitOptions } from "@beep/git/GitModels"
import { providedBy } from "@beep/layer-tests/ProvidedBy"

import { $I } from "../src/internal/identity.ts"
import { Collected, CollectedStream, OutputTooLarge, available, runCollected, streamName } from "../src/internal/run.ts"
import { handleOf, scripted, spawnNotFound } from "./fixtures.ts"

const command = ChildProcess.make("git", ["rev-parse", "--verify", "HEAD"], {})

/** The ceiling a run is collected under unless a test sets its own: the service's default. */
const defaultCeiling = GitOptions.make({}).maxOutputBytes

/** A defect the spawner dies with, which `available` must not absorb. */
class SpawnerBroke extends S.TaggedError<SpawnerBroke, { readonly brand: unique symbol }>($I.id("SpawnerBroke"))(
  "SpawnerBroke",
  { message: S.String },
  { description: "A defect a test spawner dies with." }
) {}

describe("runCollected", () => {
  it.effect(
    "returns stdout, stderr, and exitCode together, even on a non-zero exit",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError | OutputTooLarge> {
      const collected = yield* runCollected(command, defaultCeiling).pipe(
        providedBy(scripted(() => ({ stdout: "abc123\n", exit: 1 })))
      )
      deepStrictEqual(collected, Collected.make({ stdout: "abc123\n", stderr: "", exitCode: 1 }))
    })
  )

  it.effect(
    "captures stdout and stderr from the same run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError | OutputTooLarge> {
      const collected = yield* runCollected(command, defaultCeiling).pipe(
        providedBy(scripted(() => ({ stdout: "out-line\n", stderr: "err-line\n", exit: 0 })))
      )
      strictEqual(collected.stdout, "out-line\n")
      strictEqual(collected.stderr, "err-line\n")
      strictEqual(collected.exitCode, 0)
    })
  )

  it.effect(
    "fails OutputTooLarge naming the stream once a stream passes the byte ceiling, and kills the child",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Collected> {
      const killed = yield* Ref.make(0)
      const chunk = new TextEncoder().encode("eeee")
      const chunky = Layer.succeed(
        ChildProcessSpawner.ChildProcessSpawner,
        ChildProcessSpawner.make(() =>
          Effect.succeed(
            handleOf({
              exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(0)),
              isRunning: true,
              kill: Ref.update(killed, (count) => count + 1),
              stdout: Stream.make(new TextEncoder().encode("ok\n")),
              stderr: Stream.make(chunk, chunk, chunk),
              all: Stream.empty
            })
          )
        )
      )
      const failure = yield* runCollected(command, 10).pipe(providedBy(chunky), Effect.flip)
      assertTrue(OutputTooLarge.is(failure))
      assertTrue(CollectedStream.is.Stderr(failure.stream))
      strictEqual(streamName(failure.stream), "stderr")
      strictEqual(
        failure.limit,
        10,
        "three 4-byte stderr chunks cross the 10-byte ceiling mid-stream, not on a finished string"
      )
      const kills = yield* Ref.get(killed)
      strictEqual(kills, 1)
    })
  )

  it.effect(
    "collects a stream exactly at the ceiling, and the service's default ceiling is 16 MiB",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError | OutputTooLarge> {
      const exact = yield* runCollected(command, 8).pipe(
        providedBy(scripted(() => ({ stdout: Str.repeat("a", 8), exit: 0 })))
      )
      strictEqual(exact.stdout, Str.repeat("a", 8))
      strictEqual(defaultCeiling, 16 * 1024 * 1024)
      const large = yield* runCollected(command, defaultCeiling).pipe(
        providedBy(scripted(() => ({ stdout: Str.repeat("a", 100_000), exit: 0 })))
      )
      strictEqual(Str.length(large.stdout), 100_000)
    })
  )

  it.effect(
    "propagates a PlatformError from the spawner",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const exit = yield* command.pipe(
        runCollected(defaultCeiling),
        providedBy(scripted(() => spawnNotFound)),
        Effect.exit
      )
      assertExitFailure(exit, Cause.fail(spawnNotFound))
    })
  )
})

describe("available", () => {
  it.effect(
    "is true on a non-zero exit: any completed run proves existence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const result = yield* available(command).pipe(providedBy(scripted(() => ({ exit: 1 }))))
      assertTrue(result)
    })
  )

  it.effect(
    "is false when the spawner fails with a PlatformError",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const result = yield* available(command).pipe(providedBy(scripted(() => spawnNotFound)))
      assertFalse(result)
    })
  )

  it.effect(
    "lets a defect propagate: only a typed PlatformError is absorbed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const dying = Layer.succeed(
        ChildProcessSpawner.ChildProcessSpawner,
        ChildProcessSpawner.make(() => Effect.die(SpawnerBroke.make({ message: "boom" })))
      )
      const exit = yield* command.pipe(available, providedBy(dying), Effect.exit)
      assertTrue(Exit.isFailure(exit))
      assertTrue(Cause.hasDies(exit.cause))
      assertFalse(Cause.hasFails(exit.cause))
    })
  )
})
