/**
 * `journey grid-keys` and `journey two-reviewers` run through the app's command line (`Command.runWith`, read through
 * `TestConsole`), on the real `Journey` service, for the cases step 3's proof compared that need no browser:
 * `CHROME_PATH=/nope` for each (exit 1 with the sentence, nothing typed, nothing run) and `--expect bogus` (the flag's
 * own words, and the help). A run that plays the app needs Chromium and a development server; those cases (96 `ok`
 * lines, 4 planted wrong, `--expect former` and the failing `chosen` control) are the journeys' CI jobs, not a test.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { AppShape, ToolRun } from "../src/App.service.ts"
import { CommandFailed, ToolUnstarted } from "../src/Cli.errors.ts"
import { journeyCommand } from "../src/commands/Journey/Journey.command.ts"
import { Journey } from "../src/commands/Journey/Journey.service.ts"
import { built, cliOf, ranIn } from "./support/folder.ts"

const journey = cliOf(journeyCommand)

/** Every tool the journey would start, refused: a case here must stop before any is asked, or its ending shows it. */
const noTools = Effect.fnUntraced(function* (_root: string): Effect.fn.Return<Partial<AppShape>> {
  const asked = (tool: ToolRun) =>
    Effect.fail(ToolUnstarted.make({ tool: tool.command, reason: "a case here starts no tool" }))
  const attach: AppShape["attach"] = asked
  const capture: AppShape["capture"] = asked
  const running: AppShape["running"] = asked
  return { attach, capture, running }
})

/** `journey <args>` with `CHROME_PATH` as given and the real Journey service on the app's folder. */
const played = (input: { readonly args: ReadonlyArray<string>; readonly chrome: string }) =>
  ranIn({
    tree: {},
    run: journey(["journey", ...input.args]).pipe(built(Journey.layer)),
    tools: noTools,
    env: { CHROME_PATH: input.chrome }
  })

describe("journey, run through its command line", () => {
  it.effect(
    "grid-keys with CHROME_PATH naming no file says where it looked and that nothing was typed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const ran = yield* played({ args: ["grid-keys"], chrome: "/nope" })
      expect(ran.result).toEqual(
        Result.fail(
          CommandFailed.make({
            message: "no browser at /nope: set CHROME_PATH to Chromium or Chrome. Nothing was typed."
          })
        )
      )
      expect([ran.out, ran.err]).toEqual([[], []])
    })
  )

  it.effect(
    "two-reviewers with CHROME_PATH naming no file says where it looked and that nothing was run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const ran = yield* played({ args: ["two-reviewers"], chrome: "/nope" })
      expect(ran.result).toEqual(
        Result.fail(
          CommandFailed.make({ message: "two-reviewers FAIL  no browser at /nope: set CHROME_PATH. Nothing was run." })
        )
      )
      expect([ran.out, ran.err]).toEqual([[], []])
    })
  )

  it.effect(
    "two-reviewers --expect bogus names the flag, the value and the two it takes, and runs nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const ran = yield* played({ args: ["two-reviewers", "--expect", "bogus"], chrome: "/nope" })
      expect(Result.isFailure(ran.result) && ran.result.failure._tag).toBe("ShowHelp")
      const said = A.join(ran.err, "\n")
      expect(Str.includes('Invalid value for flag --expect: "bogus". Expected: "chosen" | "former"')(said)).toBe(true)
    })
  )
})
