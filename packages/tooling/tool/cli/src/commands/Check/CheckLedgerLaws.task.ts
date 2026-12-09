/**
 * `bun run beep check ledger-laws`: the laws that compare their ledger with main, one after another in this one
 * process, over one reading of the tree. A law run whole is run as `bun run beep laws <name>` runs it, through its
 * own command; a law on `ByFileLaw` is run by file when the change lets it (`LawsByFile.task.ts`): over the files
 * changed since main, against main's ledger. Each prints what it prints alone; its verdict follows under its task's
 * name with how it was run, and the run fails when any law failed. Nothing here is cached: main is no file turbo can
 * hash.
 *
 * **Details**
 *
 * One after another, not side by side: a law reads and walks the tree on the one thread a process has, so running two
 * at once would only hold both laws' syntax trees in memory together. What they share is the reading
 * (`readOnce`): git's list of the files, each file's text, and the start of the CLI, once instead of 25
 * times.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"

import { CheckFailed, RepoError } from "../../Cli.errors.ts"
import { sayEnding } from "../../Ending.rules.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { emit, err, out } from "../../Report.schema.ts"
import type { TurboCache } from "../Cache/TurboCache.service.ts"
import { lawsCommand } from "../Laws/Laws.command.ts"
import type { HostBudget } from "./HostBudget.service.ts"
import type { LedgerLawsMode } from "./LawsByFile.schema.ts"
import { FileLaw, LawRun } from "./LawsByFile.schema.ts"
import { byFileLines, changeScope, planOf } from "./LawsByFile.task.ts"
import { LawOutcome, LawVerdict, LedgerLaw, ledgerLawTask } from "./LedgerLaws.schema.ts"
import { readOnce } from "./ReadOnce.service.ts"

/**
 * The task this command is in the tooling package's `turbo.json`.
 *
 * @category constants
 */
export const ledgerLawsTask = "ledger-laws:check"

/** The tree a law is run through: `laws <name>`, as the entry runs it. A law is never asked its version. */
const lawsTree = Command.make("beep").pipe(Command.withSubcommands(A.make(lawsCommand)))

/** How long a law took, as its verdict says it. */
const seconds = (took: Duration.Duration): string => `${Duration.toSeconds(took).toFixed(1)} s`

/** How a law was run, as its verdict says it. */
const ranWords = LawRun.match({
  Whole: ({ why }) => `whole: ${why}`,
  ByFile: ({ base, changed }) =>
    `by file: ${changed.length} ${changed.length === 1 ? "path" : "paths"} changed since ${Str.slice(0, 9)(base)}, against its ledger there`
})

/**
 * The line a law's verdict prints, under its task's name, with how it was run.
 *
 * @category formatting
 */
export const verdictLine = (verdict: LawVerdict): Line =>
  LawOutcome.is.Passed(verdict.outcome)
    ? out(`${ledgerLawTask(verdict.law)} passed in ${seconds(verdict.took)}, ${ranWords(verdict.ran)}`)
    : err(`${ledgerLawTask(verdict.law)} FAILED in ${seconds(verdict.took)}, ${ranWords(verdict.ran)}`)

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

/** Runs one law as `run` says, whole through its own command or by file, and says its verdict. */
const lawVerdict = ({ law, run }: { readonly law: LedgerLaw; readonly run: LawRun }) =>
  (LawRun.guards.ByFile(run) && S.is(FileLaw)(law)
    ? Effect.flatMap(
        byFileLines({ law, changed: run.changed }),
        emit((line: Line) => line)
      )
    : Command.runWith(lawsTree, { version: "0.0.0" })(["laws", law])
  ).pipe(
    Effect.exit,
    Effect.timed,
    Effect.tap(([, exit]) => (Exit.isFailure(exit) ? sayEnding(exit.cause) : Effect.void)),
    Effect.map(([took, exit]) =>
      LawVerdict.make({ law, outcome: Exit.isSuccess(exit) ? "Passed" : "Failed", took, ran: run })
    ),
    Effect.tap((verdict) => {
      const line = verdictLine(verdict)
      return line.to === "Out" ? Console.log(line.text) : Console.error(line.text)
    })
  )

/**
 * Runs the laws that compare their ledger with main (`laws`, every one when none is named), one after another over
 * one reading of the tree, each by file or whole as `mode` says, writes their verdicts to `verdictsTo` when it names a
 * file, and fails with `CheckFailed` when any of them failed.
 *
 * @category programs
 */
export const ledgerLaws = Effect.fn("CheckLedgerLaws.ledgerLaws")(
  function* (options: {
    readonly laws: O.Option<ReadonlyArray<LedgerLaw>>
    readonly mode: LedgerLawsMode
    readonly verdictsTo: O.Option<string>
  }): Effect.fn.Return<
    number,
    RepoError | CheckFailed,
    Repo | HostBudget | TurboCache | Scope.Scope | Command.Environment
  > {
    const repo = yield* Repo
    const laws = O.getOrElse(options.laws, () => LedgerLaw.literals)
    // The change is read once, and only when a law could be run by file.
    const scope = yield* Effect.cached(changeScope())
    const verdicts = yield* Effect.forEach(
      laws,
      (law) => Effect.flatMap(planOf({ law, mode: options.mode, scope }), (run) => lawVerdict({ law, run })),
      { concurrency: 1 }
    )
    if (O.isSome(options.verdictsTo)) {
      const path = repo.resolve(options.verdictsTo.value)
      const text = yield* LawVerdict.Collection.FromJson.encodeEffect(verdicts).pipe(
        Effect.mapError((cause) => RepoError.make({ path, message: cause.message }))
      )
      yield* repo.write(path, text)
    }
    return yield* emit(runLine)(A.of(verdicts))
  },
  Effect.asVoid,
  Effect.provideServiceEffect(Repo, readOnce)
)
