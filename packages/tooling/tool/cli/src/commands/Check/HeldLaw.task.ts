/**
 * One ledger law run with what it prints held: what a worker thread of `bun run beep check ledger-laws`
 * (`LedgerLaws.main.ts`) does for each law it is given, whole through its own command or by file, and the console that
 * holds a law's lines so the run can print them whole, in the laws' order.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"

import { sayEnding } from "../../Ending.rules.ts"
import type { Line } from "../../Report.schema.ts"
import { emit, err, out } from "../../Report.schema.ts"
import { lawsCommand } from "../Laws/Laws.command.ts"
import { FileLaw, LawRun } from "./LawsByFile.schema.ts"
import { byFileLines } from "./LawsByFile.task.ts"
import type { LedgerLaw } from "./LedgerLaws.schema.ts"
import { LawAnswer } from "./LedgerLaws.schema.ts"

/**
 * A console that holds what it is given, as the lines it would print, instead of printing it.
 *
 * @category constructors
 */
export const holdingConsole = (held: Array<Line>): Console.Console => {
  const words = (args: ReadonlyArray<unknown>) => A.join(A.map(args, String), " ")
  const toOut = (...args: ReadonlyArray<unknown>) => {
    held.push(out(words(args)))
  }
  const toErr = (...args: ReadonlyArray<unknown>) => {
    held.push(err(words(args)))
  }
  return { ...console, log: toOut, info: toOut, debug: toOut, error: toErr, warn: toErr, trace: toErr }
}

/** The tree a law is run through: `laws <name>`, as the entry runs it. A law is never asked its version. */
const lawsTree = Command.make("beep").pipe(Command.withSubcommands(A.make(lawsCommand)))

/**
 * One law run as `run` says: by file over the paths changed, or whole through its own command, as the entry runs
 * `laws <name>`. A law is never asked its version.
 */
const runLaw = ({ law, run }: { readonly law: LedgerLaw; readonly run: LawRun }) =>
  LawRun.guards.ByFile(run) && S.is(FileLaw)(law)
    ? Effect.flatMap(
        byFileLines({ law, changed: run.changed }),
        emit((line: Line) => line)
      )
    : Command.runWith(lawsTree, { version: "0.0.0" })(["laws", law])

/**
 * The services a law is run with: what `bun run beep laws` is given.
 *
 * @category services
 */
export type LawServices = Effect.Services<ReturnType<typeof runLaw>>

/**
 * Runs one law on this thread as `run` says, holding what it prints, and answers its `LawAnswer`: what a worker
 * thread (`LedgerLaws.main.ts`) answers the run. What it could not do is said as the entry says it, among its lines.
 *
 * @category programs
 */
export const heldLawRun = Effect.fn("HeldLaw.heldLawRun")(function* (input: {
  readonly law: LedgerLaw
  readonly run: LawRun
}): Effect.fn.Return<LawAnswer, never, LawServices> {
  const held: Array<Line> = []
  const [took, exit] = yield* runLaw(input).pipe(
    Effect.exit,
    Effect.tap((exit) => (Exit.isFailure(exit) ? sayEnding(exit.cause) : Effect.void)),
    Effect.timed,
    Effect.provideService(Console.Console, holdingConsole(held))
  )
  return LawAnswer.make({ outcome: Exit.isSuccess(exit) ? "Passed" : "Failed", took, lines: held })
})
