/**
 * How every command ends when it does not end well (`saysWhyItFailed`, which `bin.main.ts` closes each run with): a
 * command that could not do its work prints its one sentence and no stack, a defect prints whole, and a rule that
 * already printed its findings says nothing more. Each keeps its own end, which sets the exit code.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"

import { CheckFailed, RepoError } from "../src/Cli.errors.ts"
import { saysWhyItFailed } from "../src/Cli.task.ts"
import { consoleLines } from "./support/console.ts"

const sentence = "Cannot read docs/guide.md: no such file. Write it, then retry."
const defect = "the index was read before it was written"

describe("how a run ends", () => {
  it.effect("prints a RepoError's one sentence on standard error, with no stack, and keeps the failure", () =>
    Effect.gen(function* () {
      const failure = RepoError.make({ path: "docs/guide.md", message: sentence })
      const result = yield* Effect.fail(failure).pipe(saysWhyItFailed, Effect.result)
      assertFailure(result, failure)
      const [logs, errors] = yield* consoleLines
      expect([logs, errors]).toEqual([[], [sentence]])
    })
  )

  it.effect("prints a defect whole with Cause.pretty, and keeps the defect", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.die(defect).pipe(saysWhyItFailed, Effect.exit)
      expect(Exit.hasDies(exit)).toBe(true)
      const [logs, errors] = yield* consoleLines
      expect([logs, errors]).toEqual([[], [Cause.pretty(Cause.die(defect))]])
    })
  )

  it.effect("says nothing more for a rule that found problems: it printed them already", () =>
    Effect.gen(function* () {
      const result = yield* Effect.fail(CheckFailed.make({})).pipe(saysWhyItFailed, Effect.result)
      assertFailure(result, CheckFailed.make({}))
      const [logs, errors] = yield* consoleLines
      expect([logs, errors]).toEqual([[], []])
    })
  )
})
