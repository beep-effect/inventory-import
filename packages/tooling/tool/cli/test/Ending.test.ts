import { describe, expect, it } from "@effect/vitest"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as CliError from "effect/cli/CliError"
import * as TestConsole from "effect/testing/TestConsole"

import { CheckFailed, HookRefused, RepoError } from "../src/Cli.errors.ts"
import { endingText, sayEnding } from "../src/Ending.rules.ts"
import { Repo } from "../src/Repo.service.ts"
import { CheckRunFailed } from "../src/commands/Check/CheckSummary.schema.ts"
import { consoleLines } from "./support/console.ts"
import { inTree } from "./support/tree.ts"

// What the CLI prints at its root when a run fails (src/Ending.rules.ts, before runMain, which prints nothing). The
// claims that would hurt most if wrong: a failure no command names ends the run with exit 1 and no word, a defect is
// printed without its stack, and a rule's findings are followed by a second report of the same failure.

/** A failure that no command of this CLI names: what a library could fail with. */
class Unnamed extends S.TaggedError<Unnamed, { readonly brand: unique symbol }>()("Unnamed", {
  message: S.String
}) {}
/** `Unnamed` as it is encoded. */
export declare namespace Unnamed {
  export interface Encoded {
    readonly _tag: "Unnamed"
    readonly message: string
  }
}

const unread = RepoError.make({ path: "beep.json", message: "beep.json could not be read: it is not JSON." })

describe("the end of a failed run", () => {
  it.effect(
    "prints a defect once, whole, with its stack",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* sayEnding(Cause.die(new DOMException("The command broke", "InvalidStateError")))
      const lines = yield* TestConsole.errorLines
      expect(lines.length).toBe(1)
      expect(lines[0]).toContain("The command broke")
      expect(lines[0]).toMatch(/\n\s+at /)
    })
  )

  // The text bin.main.ts ends with, as the person reads it: standard error only, one line, no stack.
  it.effect(
    "prints a command's own sentence once, on standard error, and nothing for a rule's findings",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* unread.pipe(Cause.fail, sayEnding)
      yield* CheckFailed.make({}).pipe(Cause.fail, sayEnding)
      const [logs, errors] = yield* consoleLines
      expect([logs, errors]).toEqual([[], ["beep.json could not be read: it is not JSON."]])
    })
  )

  it.effect(
    "prints a failure no command names as its whole cause, never an exit without a word",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const failed = yield* Effect.fail(Unnamed.make({ message: "The socket closed" })).pipe(
        Effect.sandbox,
        Effect.flip
      )
      const text = endingText(failed)
      expect(O.map(text, (text) => Str.includes("Unnamed: The socket closed")(text))).toEqual(O.some(true))
      expect(O.map(text, (text) => /\n\s+at /.test(text))).toEqual(O.some(true))
    })
  )

  it("prints a command's own sentence for what it could not do, and nothing more", () => {
    expect(endingText(Cause.fail(unread))).toEqual(O.some("beep.json could not be read: it is not JSON."))
    expect(endingText(Cause.combine(Cause.fail(unread), Cause.fail(CheckFailed.make({}))))).toEqual(
      O.some("beep.json could not be read: it is not JSON.")
    )
  })

  it("prints nothing for what was already said, or for an interrupt", () => {
    expect(endingText(Cause.fail(CheckFailed.make({})))).toEqual(O.none())
    expect(endingText(Cause.fail(HookRefused.make({})))).toEqual(O.none())
    expect(endingText(Cause.fail(CheckRunFailed.make({ code: 2 })))).toEqual(O.none())
    expect(endingText(Cause.fail(CliError.ShowHelp.make({ commandPath: ["beep"], errors: [] })))).toEqual(O.none())
    expect(endingText(Cause.interrupt())).toEqual(O.none())
  })

  it("prints the whole cause when a defect stands beside a command's own failure", () => {
    const both = unread.pipe(
      Cause.fail,
      Cause.combine(Cause.die(new DOMException("The command broke", "InvalidStateError")))
    )
    const text = endingText(both)
    expect(O.map(text, (text) => Str.includes("beep.json could not be read")(text))).toEqual(O.some(true))
    expect(O.map(text, (text) => Str.includes("The command broke")(text))).toEqual(O.some(true))
  })
})

const BIN = new URL("../src/bin.main.ts", import.meta.url).pathname

// bin.main.ts's own wiring, which no test can call (it runs on import): `Effect.tapCause(sayEnding)` says the ending,
// and `runMain({ disableErrorReporting: true })` says nothing more. Without the first a RepoError ends with no word;
// without the second its sentence is printed twice.
describe("the end of a failed run, as the binary prints it", () => {
  it.effect(
    "a command that could not do its work: its one sentence on standard error, once, nothing on standard output, exit 1",
    () =>
      inTree(
        {},
        Effect.gen(function* () {
          const repo = yield* Repo
          // `check run` with no command fails with a RepoError before it runs anything.
          const ran = yield* repo.run("bun", [BIN, "check", "run"])
          expect([ran.code, ran.stdout, ran.stderr]).toEqual([1, "", "Supply a command, for example turbo run check\n"])
        })
      ),
    { timeout: 30_000 }
  )
})
