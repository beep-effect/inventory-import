/**
 * `bun run beep check ledger-laws`: the laws that compare their ledger with main, spread over worker threads of this
 * one process. Each is run as `bun run beep laws <name>` runs it, through its own command, and prints what it prints
 * alone; its verdict follows under its task's name, and the run fails when any law failed. Nothing here is cached:
 * main is no file turbo can hash.
 *
 * **Details**
 *
 * As many threads as `lawWidth`: the workers the runner gives the task (`RAYON_NUM_THREADS`), else four. Each thread
 * (`LedgerLaws.main.ts`) runs one law at a time over its own reading of the files it reads (`readOnce`): a law parses
 * on the one JavaScript thread it has, so laws side by side on one thread overlapped only their waits and took as long
 * as one after another. Each law's lines are held and printed whole, in the laws' order, once it and every law before
 * it are done: the output reads as it did one law after another, but for the times.
 *
 * @packageDocumentation
 */

import * as WorkerThreads from "node:worker_threads"

import * as NodeWorker from "@effect/platform-node/NodeWorker"
import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Command from "effect/cli/Command"
import * as RpcClient from "effect/rpc/RpcClient"

import { CheckFailed } from "../../Cli.errors.ts"
import { sayEnding } from "../../Ending.rules.ts"
import type { Line } from "../../Report.schema.ts"
import { emit, err, out } from "../../Report.schema.ts"
import { rayonWidth } from "../../internal/toolThreads.ts"
import { lawsCommand } from "../Laws/Laws.command.ts"
import { LawOutcome, LawRun, LawVerdict, LedgerLaw, LedgerLawRpcs, ledgerLawTask } from "./LedgerLaws.schema.ts"

/**
 * The task this command is in the tooling package's `turbo.json`.
 *
 * @category constants
 */
export const ledgerLawsTask = "ledger-laws:check"

/**
 * How many laws run at once when the runner gives the task no width of its own.
 *
 * @category constants
 */
export const defaultLawWidth = 4

/**
 * How many laws run at once: the workers the runner gives the task, else `defaultLawWidth`; at least one and never
 * more than there are laws.
 *
 * @category formatting
 */
export const lawWidth = (input: { readonly given: O.Option<number>; readonly laws: number }): number =>
  input.given.pipe(
    O.getOrElse(() => defaultLawWidth),
    Num.clamp({ minimum: 1, maximum: Num.max(input.laws, 1) })
  )

/** A console that holds what it is given, as the lines it would print, instead of printing it. */
const holdingConsole = (held: Array<Line>): Console.Console => {
  const words = (args: ReadonlyArray<unknown>) => A.join(A.map(args, String), " ")
  const toOut = (...args: ReadonlyArray<unknown>) => {
    held.push(out(words(args)))
  }
  const toErr = (...args: ReadonlyArray<unknown>) => {
    held.push(err(words(args)))
  }
  return { ...console, log: toOut, info: toOut, debug: toOut, error: toErr, warn: toErr, trace: toErr }
}

/** Prints a line where it goes. */
const say = (line: Line) => (line.to === "Out" ? Console.log(line.text) : Console.error(line.text))

/**
 * Runs `run` for each item, at most `width` at once, each with a console of its own that holds what it prints, and
 * prints what each held in the items' order as soon as it and every item before it are done. The answers come back
 * in the items' order.
 *
 * @category combinators
 */
export const sideBySide = Effect.fn("CheckLedgerLaws.sideBySide")(function* <Item, Answer, R>(input: {
  readonly items: ReadonlyArray<Item>
  readonly width: number
  readonly run: (item: Item) => Effect.Effect<Answer, never, R>
}): Effect.fn.Return<Array<Answer>, never, R> {
  const done = yield* Effect.forEach(input.items, () => Deferred.make<ReadonlyArray<Line>>(), { concurrency: 1 })
  const runAll = Effect.forEach(
    A.zip(input.items, done),
    ([item, finished]) => {
      const held: Array<Line> = []
      return input.run(item).pipe(
        Effect.provideService(Console.Console, holdingConsole(held)),
        Effect.tap(() => Deferred.succeed(finished, held))
      )
    },
    { concurrency: input.width }
  )
  const printAll = Effect.forEach(
    done,
    (finished) =>
      Deferred.await(finished).pipe(
        Effect.flatMap((lines) => Effect.forEach(lines, say, { concurrency: 1, discard: true }))
      ),
    { concurrency: 1, discard: true }
  )
  const [answers] = yield* Effect.all([runAll, printAll], { concurrency: 2 })
  return answers
})

/** The tree a law is run through: `laws <name>`, as the entry runs it. A law is never asked its version. */
const lawsTree = Command.make("beep").pipe(Command.withSubcommands(A.make(lawsCommand)))

/** How long a law took, as its verdict says it. */
const seconds = (took: Duration.Duration): string => `${Duration.toSeconds(took).toFixed(1)} s`

/**
 * The line a law's verdict prints, under its task's name.
 *
 * @category formatting
 */
export const verdictLine = (verdict: LawVerdict): Line =>
  LawOutcome.is.Passed(verdict.outcome)
    ? out(`${ledgerLawTask(verdict.law)} passed in ${seconds(verdict.took)}`)
    : err(`${ledgerLawTask(verdict.law)} FAILED in ${seconds(verdict.took)}`)

/**
 * The line the run ends with: every law passed, or which failed.
 *
 * @category formatting
 */
export const runLine = (verdicts: ReadonlyArray<LawVerdict>): Line => {
  const failed = A.filter(verdicts, (verdict) => LawOutcome.is.Failed(verdict.outcome))
  return A.isReadonlyArrayEmpty(failed)
    ? out(
        `${ledgerLawsTask} OK  the ${verdicts.length} laws that compare their ledger with main passed, in one process`
      )
    : err(
        `${ledgerLawsTask} FAIL  ${failed.length} of the ${verdicts.length} laws that compare their ledger with main failed: ${A.join(
          A.map(failed, (verdict) => ledgerLawTask(verdict.law)),
          ", "
        )}`
      )
}

/** One law run through its own command, as the entry runs `laws <name>`. A law is never asked its version. */
const runLaw = (law: LedgerLaw) => Command.runWith(lawsTree, { version: "0.0.0" })(["laws", law])

/**
 * The services a law is run with: what `bun run beep laws` is given.
 *
 * @category services
 */
export type LawServices = Effect.Services<ReturnType<typeof runLaw>>

/**
 * Runs one law through its own command on this thread, holding what it prints, and answers its `LawRun`: what a worker
 * thread (`LedgerLaws.main.ts`) answers the run. What it could not do is said as the entry says it, among its lines.
 *
 * @category programs
 */
export const heldLawRun = Effect.fn("CheckLedgerLaws.heldLawRun")(function* (
  law: LedgerLaw
): Effect.fn.Return<LawRun, never, LawServices> {
  const held: Array<Line> = []
  const [took, exit] = yield* runLaw(law).pipe(
    Effect.exit,
    Effect.tap((exit) => (Exit.isFailure(exit) ? sayEnding(exit.cause) : Effect.void)),
    Effect.timed,
    Effect.provideService(Console.Console, holdingConsole(held))
  )
  return LawRun.make({ outcome: Exit.isSuccess(exit) ? "Passed" : "Failed", took, lines: held })
})

/** The worker threads, as many as the width, each running one law at a time (`LedgerLaws.main.ts`). */
const lawThreads = (width: number) =>
  RpcClient.layerProtocolWorker({ size: width, concurrency: 1 }).pipe(
    Layer.provide(NodeWorker.layer(() => new WorkerThreads.Worker(new URL("./LedgerLaws.main.ts", import.meta.url))))
  )

/**
 * Runs every law that compares its ledger with main on `lawWidth` worker threads, one law at a time on each, each
 * thread over one reading of the files it reads, and fails with `CheckFailed` when any of them failed. Each law's
 * lines are printed whole, in the laws' order; a law whose thread could not answer is said as the entry says it, and
 * failed.
 *
 * @category programs
 */
export const ledgerLawsOnThreads = Effect.fn("CheckLedgerLaws.ledgerLawsOnThreads")(function* (): Effect.fn.Return<
  void,
  CheckFailed,
  Scope.Scope
> {
  const width = lawWidth({ given: yield* rayonWidth, laws: LedgerLaw.literals.length })
  // A pool that cannot start is said as the entry says it, and the run fails.
  const threads = yield* Layer.build(lawThreads(width)).pipe(
    Effect.catchCause((cause) => sayEnding(cause).pipe(Effect.andThen(Effect.fail(CheckFailed.make({})))))
  )
  const client = yield* RpcClient.make(LedgerLawRpcs).pipe(Effect.provideContext(threads))
  const verdicts = yield* sideBySide({
    items: LedgerLaw.literals,
    width,
    run: (law) =>
      client.RunLaw({ law }).pipe(
        Effect.catchCause((cause) =>
          sayEnding(cause).pipe(Effect.as(LawRun.make({ outcome: "Failed", took: Duration.zero, lines: [] })))
        ),
        Effect.tap((run) => Effect.forEach(run.lines, say, { concurrency: 1, discard: true })),
        Effect.map((run) => LawVerdict.make({ law, outcome: run.outcome, took: run.took })),
        Effect.tap((verdict) => say(verdictLine(verdict)))
      )
  })
  yield* emit(runLine)(A.of(verdicts))
})

/**
 * `bun run beep check ledger-laws`: every law that compares its ledger with main, on `lawWidth` worker threads.
 *
 * @category programs
 */
export const ledgerLaws = Effect.scoped(ledgerLawsOnThreads())
