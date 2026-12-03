/**
 * Commands for checking the tree and reading turbo's last failure summary.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { RepoError } from "../../Cli.errors.ts"
import { example, examples } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { CommandsRow, CommandsRows } from "../Docs/CommandsPage.schema.ts"
import { checkAffects } from "./CheckAffects.command.ts"
import { checkChanged } from "./CheckChanged.command.ts"
import { checkLaws, checkTier } from "./CheckLaws.command.ts"
import { checkPackages } from "./CheckPackages.command.ts"
import { checkProfile } from "./CheckProfile.command.ts"
import { ProfileJob } from "./CheckProfile.schema.ts"
import { checkReplay } from "./CheckReplay.command.ts"
import { checkRun } from "./CheckRunner.task.ts"
import { checkSentence, checkSummary } from "./CheckSummary.task.ts"
import { CheckTier, proofsTasks } from "./CheckTier.schema.ts"

export { checkRun } from "./CheckRunner.task.ts"

/** Shows the latest turbo record without starting another check. */
export const checkSummaryCommand = Command.make("summary", {}, () =>
  checkSummary().pipe(Effect.flatMap(emit(checkSentence)))
).pipe(
  Command.withDescription("Say how turbo's last check ended, each failed task with its log, without running another"),
  example({ does: "Names the tasks the last check failed and where each one's log is" })
)
/**
 * With `--tier`, runs that tier's package tasks and every root law `turbo.json` defines, with turbo's flags after
 * `--`; without it, runs the command after `--` as it is written.
 */
export const checkRunCommand = Command.make(
  "run",
  {
    tier: Flag.Literals("tier", CheckTier.literals).pipe(
      Flag.withDescription("The tier of the check: loop (bun run check), ci (check:ci) or full (check:full)"),
      Flag.optional
    ),
    args: Argument.String("args").pipe(
      Argument.withDescription("With --tier, turbo's flags after --; without it, the command to run and its words"),
      Argument.variadic()
    )
  },
  ({ tier, args }) => (O.isSome(tier) ? checkTier({ tier: tier.value, args }) : checkRun(args))
).pipe(
  Command.withDescription(
    "Run a tier of the check through turbo (its package tasks and every law), or any command with turbo's failure summary"
  ),
  examples([
    { words: "--tier loop", does: "The check before every push: what bun run check runs" },
    { words: "--tier full -- --filter=@beep/repo-cli", does: "The full tier, for one package's tasks and every law" }
  ]),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run check`",
      does: "The loop check through turbo (`beep check run --tier loop`: the package tasks the CLI's table gives the tier, and every law, each a task of the tooling package's `turbo.json`): type-check with Effect diagnostics, lint (with the two design lints), the fast tests, the proofs of the review's model (`prove`: half a minute when they run, replayed by turbo until the model's own files or the pinned library change), and every law, each a row of the table of laws below. Before every push"
    }),
    CommandsRow.make({
      table: "root",
      command: "`bun run check:full`",
      does: "`check` plus Verify's search of the whole model (`verify`: two minutes when it runs), the property that holds the model against the review region (`fold`: a minute and a half), a sample of each model's mutants (`mutants:sample`, the catalog's and the usage model's, each the sample its `mutants/mutants.json` names: under a minute), the slow tests (`*.slow.test.ts`: workerd, D1, sign-in, and the stack test, which deploys the app's own stack on Alchemy's local providers and imports `items_clean.csv` over HTTP), the one test that calls a real service on the network (`*.live.test.ts`, the task `test:live`, never replayed), the reasoner on the vocabulary (`reason`, a task of `@inventory/ontology` that is never replayed: it needs Java 17 on the machine, and fetches the pinned ROBOT jar into the user's cache folder the first time) and the production build. The model's tasks are replayed by turbo until what they read changes"
    }),
    CommandsRow.make({
      table: "root",
      command: "`bun run check:ci`",
      does: "What CI's check runs on one runner: `check:full` without the slow tests, the model's proofs, search, fold and mutants, and without the reasoner (`reason`: it needs Java and a jar no install brings, so CI runs it in the job `reason` of `ci.yml`). CI's check is jobs that start at once (`rest`, this script's package tasks without the catalog's screens, `bun run beep check packages`; `laws`, its root laws, `bun run beep check laws`; `web`, that package's check, lint and tests; `slow`, the slow tests and the data grid), and the job named \"Check, test and build\" waits for them. CI runs the model's four in three jobs of their own (`model` in `ci.yml`: the proofs, the search, and the fold beside the sample of mutants, the tasks of `bun run proofs`, turbo's results replayed from the shared cache that `main` and the workstation write (`goals/ci-speed`, step 9); the job named \"Proofs and search of the model\" waits for them), and every night with nothing replayed and every mutant (`.github/workflows/proofs-nightly.yml`; with them, 5,000 more walks over the whole model on a new seed each night (`explore`); `bun run proofs:nightly` runs the same five tasks by hand with nothing replayed, with two differences: turbo starts the five at once on one machine, so the first mutants share it with the proofs, Verify's search, the fold and the walks, where the nightly runs the first three in one job and the walks and the mutants on runners of their own; and every mutant runs in one task, two at a time, with `row-open` given 50 minutes beside another mutant where the nightly runs it alone with 100: `docs/verify.md`)"
    })
  ])
)
/** Checks changed packages and their dependents, with only the changed packages' own tests. */
export const checkChangedCommand = Command.make(
  "changed",
  {
    base: Flag.String("base").pipe(
      Flag.withDescription(
        "The commit the change is counted from, an ancestor of HEAD; by default where HEAD and origin/main meet"
      ),
      Flag.optional
    ),
    args: Argument.String("args").pipe(Argument.withDescription("Turbo's flags, after --"), Argument.variadic())
  },
  ({ base, args }) => checkChanged({ base, args })
).pipe(
  Command.withDescription(
    "Check what the change reaches: every law, the changed packages and their dependents, and the changed packages' tests"
  ),
  examples([
    { does: "The check before every commit, counted from where HEAD and origin/main meet" },
    { words: "--base HEAD~3", does: "The same, counted from three commits back" }
  ]),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run check:changed`",
      does: "Before every commit: all root laws, changed packages and dependents' type-check and lint, changed packages' own tests and proofs. The change is counted from where HEAD and `origin/main` meet, or from `--base <commit>` (`bun run beep check changed --base <commit> -- <turbo flags>`), which the merge gate gives it."
    })
  ])
)
/** Says whether the change since a base reaches the named workspaces, ending with `run=true` or `run=false`. */
export const checkAffectsCommand = Command.make(
  "affects",
  {
    base: Argument.String("base").pipe(Argument.withDescription("The commit the change is counted from")),
    subjects: Argument.String("subjects").pipe(
      Argument.withDescription("The workspaces to ask about, by name or folder"),
      Argument.variadic({ min: 1 })
    )
  },
  ({ base, subjects }) => checkAffects({ base, subjects })
).pipe(
  Command.withDescription(
    "Say whether the change since a commit reaches the named workspaces, ending with run=true or run=false"
  ),
  example({ words: "origin/main @beep/repo-cli", does: "Whether this branch's change reaches the tooling package" })
)
/** Says what the change since a base is for one job, ending with `documents=` and `run=` lines a workflow reads. */
export const checkProfileCommand = Command.make(
  "profile",
  {
    job: Argument.String("job").pipe(
      Argument.withDescription("The CI job to ask about: rest, web, slow, prove, verify, fold, reason and the rest")
    ),
    base: Argument.String("base").pipe(Argument.withDescription("The commit the change is counted from"))
  },
  ({ job, base }) =>
    S.decodeUnknownEffect(ProfileJob)(job).pipe(
      Effect.mapError(() =>
        RepoError.make({
          path: job,
          message: `No job is named ${job}. The jobs: ${A.join(ProfileJob.literals, ", ")}.`
        })
      ),
      Effect.flatMap((known) => checkProfile({ job: known, base }))
    )
).pipe(
  Command.withDescription(
    "Say whether the change since a commit is documents only and whether it reaches what a CI job runs"
  ),
  example({
    words: "web origin/main",
    does: "Whether this branch's change needs the web job, and which file decided it"
  }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep check profile <job> <base>`",
      does: "What CI asks before a job's work on a pull request (`goals/change-classification`): whether the change since `<base>` is documents only, and whether it reaches what `<job>` runs (`rest`, `web`, `slow`, `prove`, `verify`, `fold`, `reason`, `two-reviewers`, `preview`, `fallow`). It prints one sentence naming the first file that decided it, then `documents=true` or `false`, then `run=true` or `false`. A change it cannot read, a change to the install, to a workflow or to its own rules, and a file it does not know all run the job"
    })
  ])
)
/** Runs every root law and no package task; accepts turbo's flags after `--`. */
export const checkLawsCommand = Command.make(
  "laws",
  { args: Argument.String("args").pipe(Argument.withDescription("Turbo's flags, after --"), Argument.variadic()) },
  ({ args }) => checkLaws(args)
).pipe(
  Command.withDescription("Run every law of bun run check through turbo, and no package task"),
  example({ does: "Every law, as CI's laws job runs them" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep check laws`",
      does: "The root laws of `bun run check` and no package task: what CI's `laws` job runs on every change, documents included"
    })
  ])
)
/** Runs every package task of `check:ci` and no root law; accepts turbo's flags after `--`. */
export const checkPackagesCommand = Command.make(
  "packages",
  { args: Argument.String("args").pipe(Argument.withDescription("Turbo's flags, after --"), Argument.variadic()) },
  ({ args }) => checkPackages(args)
).pipe(
  Command.withDescription("Run the package tasks of check:ci through turbo, and no law"),
  example({ does: "The package tasks, as CI's rest job runs them" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep check packages`",
      does: "The package tasks of `bun run check:ci` and no root law: what CI's `rest` job runs, without the catalog's screens. With `check laws` it is the whole of `check:ci` (`test/CheckPackages.test.ts`)"
    })
  ])
)
/** Sets today's profile beside how each job ended on every merged pull request. */
export const checkReplayCommand = Command.make("replay", {}, () => checkReplay()).pipe(
  Command.withDescription(
    "Set today's change profile beside how each CI job ended on every merged pull request, and count what it would skip"
  ),
  example({ does: "Replays every merged pull request; about 2,000 requests to GitHub" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep check replay`",
      does: "Every commit of every merged pull request, classified and set beside how each job ended on it: for each job, how many runs the profile would have skipped and which of those were red. About 2,000 requests to GitHub; run it before a rule that skips is changed"
    })
  ])
)
/** Type-checks every package through turbo (`check` in each); accepts turbo's flags after `--`. */
export const checkTypesCommand = Command.make(
  "types",
  { args: Argument.String("args").pipe(Argument.withDescription("Turbo's flags, after --"), Argument.variadic()) },
  ({ args }) => checkRun(["turbo", "run", "check", ...args])
).pipe(
  Command.withDescription("Type-check every package through turbo (each package's check task), and nothing else"),
  examples([
    { does: "Type-checks every package" },
    { words: "-- --filter=@beep/cli-help", does: "Type-checks one package" }
  ]),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep check types`",
      does: "The type-check alone, through turbo: each package's `check` task (tsrs with the Effect diagnostics), replayed until what it reads changes"
    })
  ])
)
/** The models' proofs through turbo; `--nightly` adds the walks and every mutant, nothing replayed. */
export const checkProofsCommand = Command.make(
  "proofs",
  {
    nightly: Flag.Boolean("nightly").pipe(
      Flag.withDescription(
        "Also the walks over the whole model and every mutant, with nothing replayed, as the nightly"
      ),
      Flag.withDefault(false)
    ),
    args: Argument.String("args").pipe(Argument.withDescription("Turbo's flags, after --"), Argument.variadic())
  },
  ({ nightly, args }) => checkRun(["turbo", "run", ...proofsTasks(nightly), ...args])
).pipe(
  Command.withDescription(
    "The models' proofs, Verify's search, the fold and a sample of the mutants through turbo; --nightly adds the walks and every mutant"
  ),
  examples([
    { does: "The proofs, the search, the fold and a sample of the mutants, replayed until what they read changes" },
    { words: "--nightly", does: "All of it with the walks and every mutant, nothing replayed, as the nightly" }
  ]),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep check proofs`",
      does: "The models' proofs, Verify's search, the fold and a sample of each model's mutants through turbo, replayed until what they read changes; with `--nightly`, also the walks over the whole model (`explore`) and every mutant, with nothing replayed (`docs/verify.md`)"
    })
  ])
)
/** The commands for running a check or reading its last summary. */
export const checkCommand = Command.make("check").pipe(
  Command.withDescription("Run the check, a tier or a part of it, through turbo, or read how the last one ended"),
  example({ words: "--help", does: "Lists the ways to run the check" }),
  Command.withSubcommands([
    checkSummaryCommand,
    checkRunCommand,
    checkChangedCommand,
    checkAffectsCommand,
    checkProfileCommand,
    checkReplayCommand,
    checkLawsCommand,
    checkPackagesCommand,
    checkTypesCommand,
    checkProofsCommand
  ])
)
