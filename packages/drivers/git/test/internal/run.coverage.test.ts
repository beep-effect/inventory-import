/**
 * Collection of one git run under a shared scripted spawner: a completed run's streams kept apart and untrimmed, and
 * a missing executable kept as the exact spawn failure while `available` reads it as false.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertExitFailure, assertFalse, assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import type * as PlatformError from "effect/PlatformError"
import * as ChildProcess from "effect/process/ChildProcess"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { GitOptions } from "@beep/git/GitModels"

import type { OutputTooLarge } from "../../src/internal/run.ts"
import { Collected, available, runCollected } from "../../src/internal/run.ts"
import { scripted, spawnNotFound } from "../fixtures.ts"

const command = ChildProcess.make("git", ["--version"])

/** Each run here is collected under the service's default ceiling. */
const ceiling = GitOptions.make({}).maxOutputBytes

describe("git command collection coverage", () => {
  it.layer(
    scripted(() => ({ stdout: "out\nλ\n", stderr: "err\r\n", exit: 17 })),
    { timeout: "30 seconds" }
  )("completed process", (it) => {
    it.effect(
      "keeps the streams and nonzero exit code separate and untrimmed",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | OutputTooLarge,
        ChildProcessSpawner.ChildProcessSpawner
      > {
        const collected = yield* runCollected(command, ceiling)
        deepStrictEqual(collected, Collected.make({ stdout: "out\nλ\n", stderr: "err\r\n", exitCode: 17 }))
        const isAvailable = yield* available(command)
        assertTrue(isAvailable)
      })
    )
  })

  it.layer(
    scripted(() => spawnNotFound),
    { timeout: "30 seconds" }
  )("missing executable", (it) => {
    it.effect(
      "preserves the exact spawn failure while availability maps it to false",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ChildProcessSpawner.ChildProcessSpawner> {
        const exit = yield* runCollected(command, ceiling).pipe(Effect.exit)
        assertExitFailure(exit, Cause.fail(spawnNotFound))
        const isAvailable = yield* available(command)
        assertFalse(isAvailable)
      })
    )
  })
})
