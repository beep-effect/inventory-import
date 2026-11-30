/**
 * `emit`, the one print path of the commands whose rules hand back findings: each line goes to the stream its rule
 * named, in order, and a rule that found a problem fails with `CheckFailed` after printing. The rules' own tests pin
 * the words; this holds the streams, for every rule at once.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"

import { CheckFailed } from "../src/Cli.errors.ts"
import type { Line } from "../src/Report.schema.ts"
import { emit, err, out } from "../src/Report.schema.ts"
import { consoleLines } from "./support/console.ts"

/** A rule whose findings are their own lines. */
const printLines = emit((line: Line) => line)

describe("emit", () => {
  it.effect(
    "prints out lines on standard output and err lines on standard error, in order, then fails",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const result = yield* Effect.result(
        printLines([out("first said"), err("first refused"), out("second said"), err("second refused")])
      )
      assertFailure(result, CheckFailed.make({}))
      const [logs, errors] = yield* consoleLines
      expect(logs).toEqual(["first said", "second said"])
      expect(errors).toEqual(["first refused", "second refused"])
    })
  )

  it.effect(
    "passes a report with only out lines, prints nothing on standard error, and answers the count",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CheckFailed> {
      const count = yield* printLines([out("one"), out("two")])
      const [logs, errors] = yield* consoleLines
      expect([count, logs, errors]).toEqual([2, ["one", "two"], []])
    })
  )

  it.effect(
    "prints nothing and passes when a rule found nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CheckFailed> {
      const count = yield* printLines([])
      const [logs, errors] = yield* consoleLines
      expect([count, logs, errors]).toEqual([0, [], []])
    })
  )
})
