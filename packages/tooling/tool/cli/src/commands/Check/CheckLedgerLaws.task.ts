/**
 * `bun run beep check ledger-laws`: the laws that compare their ledger with main, one after another in this one
 * process, over one reading of the tree (goals/check-footprint, step 9). Each is run as `bun run beep laws <name>`
 * runs it, through its own command, and prints what it prints alone; its verdict follows under its task's name, and
 * the run fails when any law failed. Nothing here is cached: main is no file turbo can hash.
 *
 * **Details**
 *
 * One after another, not side by side: a law reads and walks the tree on the one thread a process has, so running two
 * at once would only hold both laws' syntax trees in memory together. What they share is the reading
 * (`ReadOnce.service.ts`): git's list of the files, each file's text, and the start of the CLI, once instead of 46
 * times.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Command from "effect/cli/Command"

import { sayEnding } from "../../Ending.rules.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { emit, err, out } from "../../Report.schema.ts"
import { lawsCommand } from "../Laws/Laws.command.ts"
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

/** Runs one law through its own command and says its verdict; what it could not do is said as the entry says it. */
const lawVerdict = ({ law }: { readonly law: LedgerLaw }) =>
  Command.runWith(lawsTree, { version: "0.0.0" })(["laws", law]).pipe(
    Effect.exit,
    Effect.timed,
    Effect.tap(([, exit]) => (Exit.isFailure(exit) ? sayEnding(exit.cause) : Effect.void)),
    Effect.map(([took, exit]) => LawVerdict.make({ law, outcome: Exit.isSuccess(exit) ? "Passed" : "Failed", took })),
    Effect.tap((verdict) => {
      const line = verdictLine(verdict)
      return line.to === "Out" ? Console.log(line.text) : Console.error(line.text)
    })
  )

/**
 * Runs every law that compares its ledger with main, one after another over one reading of the tree, and fails with
 * `CheckFailed` when any of them failed.
 *
 * @category programs
 */
export const ledgerLaws = Effect.forEach(LedgerLaw.literals, (law) => lawVerdict({ law }), { concurrency: 1 }).pipe(
  Effect.flatMap((verdicts) => emit(runLine)(A.of(verdicts))),
  Effect.asVoid,
  Effect.provideServiceEffect(Repo, readOnce)
)
