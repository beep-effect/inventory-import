import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertInstanceOf, assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Num from "effect/Number"
import * as Ref from "effect/Ref"
import * as ChildProcess from "effect/process/ChildProcess"
import * as TestClock from "effect/testing/TestClock"

import { Retry } from "@beep/commands/Retry"
import { CommandFailedError, CommandOutput } from "@beep/commands/Run"
import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"

const command = ChildProcess.make("npm", ["publish"])

const failedWith = (stderr: string) =>
  CommandFailedError.nonZero(command, CommandOutput.make({ stdout: "", stderr, exitCode: 1 }))

describe("Retry.isTransient", () => {
  it.each(["ECONNRESET", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN", "fetch failed"])(
    "classifies network transport code %s as transient",
    (code) => {
      assertTrue(Retry.isTransient(failedWith(`npm error ${code}`)), `${code} should be transient`)
    }
  )

  it("reads stdout too, because npm routes errors there", () => {
    const error = CommandFailedError.nonZero(
      command,
      CommandOutput.make({ stdout: "npm error ECONNRESET", stderr: "", exitCode: 1 })
    )
    assertTrue(Retry.isTransient(error))
  })

  it("classifies an ordinary failure as permanent", () => {
    assertFalse(Retry.isTransient(failedWith("EPUBLISHCONFLICT: version already exists")))
  })

  it("a MISSING EXECUTABLE is never transient — retrying cannot install it", () => {
    assertFalse(Retry.isTransient(CommandFailedError.spawn(command, ScriptedSpawner.notFound("npm"))))
  })

  it("a non-NotFound spawn failure IS transient — a busy or locked binary can clear", () => {
    assertTrue(Retry.isTransient(CommandFailedError.spawn(command, ScriptedSpawner.permissionDenied("npm"))))
  })

  it("a timeout is NOT transient by default", () => {
    assertFalse(
      Retry.isTransient(CommandFailedError.timedOut(command)),
      "a hanging command would burn its whole ceiling on every attempt; callers opt in explicitly"
    )
  })

  it("matches case-insensitively", () => {
    assertTrue(Retry.isTransient(failedWith("econnreset while fetching")))
  })
})

describe("Retry.transient", () => {
  it("accepts caller-supplied extra patterns", () => {
    const policy = Retry.transient({ also: ["EBUSY"] })
    assertTrue(policy.while(failedWith("EBUSY: resource busy")))
    assertFalse(Retry.isTransient(failedWith("EBUSY: resource busy")), "the default set is unchanged")
  })

  it("defaults to three attempts", () => {
    assert.strictEqual(Retry.transient().times, 2)
  })

  it.effect(
    "retries a transient failure and eventually succeeds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailedError> {
      const attempts = yield* Ref.make(0)
      const flaky = Effect.gen(function* () {
        const n = yield* Ref.updateAndGet(attempts, Num.increment)
        if (n < 3) return yield* failedWith("npm error ECONNRESET")
        return "published"
      })
      const fiber = yield* flaky.pipe(Effect.retry(Retry.transient()), Effect.forkChild)
      yield* TestClock.adjust("1 minute")
      const join1 = yield* Fiber.join(fiber)
      assert.strictEqual(join1, "published")
      const attemptCount = yield* Ref.get(attempts)
      assert.strictEqual(attemptCount, 3)
    })
  )

  it.effect(
    "does NOT retry a permanent failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const attempts = yield* Ref.make(0)
      const doomed = Effect.gen(function* () {
        yield* Ref.update(attempts, Num.increment)
        return yield* failedWith("EPUBLISHCONFLICT")
      })
      const fiber = yield* doomed.pipe(Effect.retry(Retry.transient()), Effect.flip, Effect.forkChild)
      yield* TestClock.adjust("1 minute")
      yield* Fiber.join(fiber)
      const got2 = yield* Ref.get(attempts)
      assert.strictEqual(got2, 1, "a permanent failure must not be retried at all")
    })
  )

  it.effect(
    "gives up after the attempt budget",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const attempts = yield* Ref.make(0)
      const alwaysTransient = Effect.gen(function* () {
        yield* Ref.update(attempts, Num.increment)
        return yield* failedWith("ECONNRESET")
      })
      const fiber = yield* alwaysTransient.pipe(
        Effect.retry(Retry.transient({ times: 2 })),
        Effect.flip,
        Effect.forkChild
      )
      yield* TestClock.adjust("1 minute")
      const error = yield* Fiber.join(fiber)
      assertInstanceOf(error, CommandFailedError)
      const got3 = yield* Ref.get(attempts)
      assert.strictEqual(got3, 3, "one initial attempt plus two retries")
    })
  )
})
