/**
 * How a failed run of the ontology's CLI ends: a gate that has said its lines adds nothing, anything else is printed
 * whole.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as CliError from "effect/cli/CliError"
import * as TestConsole from "effect/testing/TestConsole"

import { endingText, sayEnding } from "../src/Ending.rules.ts"
import { GateFailed } from "../src/Reason.service.ts"

describe("the CLI's one ending", () => {
  it("says nothing more for a gate that printed its own lines, or for an interrupt", () => {
    assertNone(GateFailed.make({ gate: "reason" }).pipe(Cause.fail, endingText))
    assertNone(Cause.interrupt().pipe(endingText))
  })

  it("prints a failure no gate worded, and a defect, whole", () => {
    const failure = Cause.fail("a file could not be written").pipe(endingText)
    const defect = Cause.die("no home folder").pipe(endingText)
    expect(O.map(failure, Str.includes("a file could not be written"))).toEqual(O.some(true))
    expect(O.map(defect, Str.includes("no home folder"))).toEqual(O.some(true))
  })

  it("prints the whole cause when a defect stands beside a failure", () => {
    const both = Cause.combine(Cause.fail("the file is unreadable"), Cause.die("the cache is missing"))
    expect(
      O.map(
        endingText(both),
        (message) => Str.includes("the file is unreadable")(message) && Str.includes("the cache is missing")(message)
      )
    ).toEqual(O.some(true))
  })

  it.effect(
    "prints one unreported failure to stderr and suppresses already reported causes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* sayEnding(Cause.fail("a file could not be written"))
      const reported = yield* TestConsole.errorLines
      expect(reported).toHaveLength(1)
      expect(reported[0]).toContain("a file could not be written")
      yield* GateFailed.make({ gate: "reason" }).pipe(Cause.fail, sayEnding)
      yield* CliError.ShowHelp.make({ commandPath: [], errors: [] }).pipe(Cause.fail, sayEnding)
      yield* CliError.UserError.make({ cause: "unreadable", userMessage: "The file is unreadable" }).pipe(
        Cause.fail,
        sayEnding
      )
      yield* sayEnding(Cause.interrupt())
      const after = yield* TestConsole.errorLines
      const logs = yield* TestConsole.logLines
      expect(after).toEqual(reported)
      expect(logs).toEqual([])
    })
  )
})
