/**
 * Commands for checking the tree and reading turbo's last failure summary.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { RepoError } from "../../Cli.errors.ts"
import { example, examples } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { checkAffects } from "./CheckAffects.command.ts"
import { checkBaselineCommand } from "./CheckBaseline.command.ts"
import { checkChanged } from "./CheckChanged.command.ts"
import { LocalStage } from "./CheckChanged.schema.ts"
import { checkHistoryCommand } from "./CheckHistory.command.ts"
import { checkLaws, checkTier } from "./CheckLaws.command.ts"
import { checkPackages } from "./CheckPackages.command.ts"
import { checkProfile } from "./CheckProfile.command.ts"
import { ProfileJob } from "./CheckProfile.schema.ts"
import { LawShard, RunStart, RunSubject } from "./CheckRecord.schema.ts"
import { recordedAs } from "./CheckRecorder.service.ts"
import { checkReplay } from "./CheckReplay.command.ts"
import { checkRun } from "./CheckRunner.task.ts"
import { checkSentence, checkSummary } from "./CheckSummary.task.ts"
import type { RootRun } from "./CheckTier.schema.ts"
import { CheckTier, RootRun as RootRunSchema, proofsTasks } from "./CheckTier.schema.ts"
import { PartitionId } from "./CiPartition.schema.ts"
import { LedgerLawsMode } from "./LawsByFile.schema.ts"
import { LedgerLaw } from "./LedgerLaws.schema.ts"
import { checkPressureCommand } from "./Pressure.command.ts"
import { typeServerCommand } from "./TypeServer.command.ts"
import { checkVerificationCommand } from "./Verification.command.ts"

/**
 * Run a command as a tracked check, retaining its exit status even if its summary cannot be read.
 *
 * @category programs
 */
export { checkRun } from "./CheckRunner.task.ts"

/** What a check command's recording starts from: what it runs and the words it was given, in this worktree. */
const startOf = (input: { readonly subject: RunSubject; readonly args: ReadonlyArray<string> }): RunStart =>
  RunStart.make({ subject: input.subject, args: input.args, where: O.none() })

/**
 * Shows the latest turbo record without starting another check.
 *
 * @category programs
 */
export const checkSummaryCommand = Command.make("summary", {}, () =>
  checkSummary().pipe(Effect.flatMap(emit(checkSentence)))
).pipe(
  Command.withDescription("Say how turbo's last check ended, each failed task with its log, without running another"),
  example({ does: "Names the tasks the last check failed and where each one's log is" })
)
/**
 * With `--tier`, runs that tier's package tasks and every root law `turbo.json` defines, with turbo's flags after
 * `--`; without it, runs the command after `--` as it is written.
 *
 * @category programs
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
  ({ tier, args }) =>
    O.match(tier, {
      onSome: (given) =>
        checkTier({ tier: given, args }).pipe(
          recordedAs(startOf({ subject: RunSubject.cases.Tier.make({ tier: given }), args }))
        ),
      onNone: () =>
        checkRun(args).pipe(recordedAs(startOf({ subject: RunSubject.cases.Command.make({ words: args }), args })))
    })
).pipe(
  Command.withShortDescription(
    "Run a tier of the check through turbo (its package tasks and every law), or any command with turbo's failure summary"
  ),
  Command.withDescription(
    "Run a tier of the check through turbo (its package tasks and every law), or any command with turbo's failure summary. " +
      "The loop tier (`bun run check`, before every push) runs the package tasks the CLI's table gives the tier and every law, each a task of the tooling package's `turbo.json`: type-check with Effect diagnostics, lint (with the two design lints), the fast tests, the proofs of the review's model (`prove`: half a minute when they run, replayed by turbo until the model's own files or the pinned library change), and every law (the laws are listed in `docs/commands.md`). " +
      "The full tier (`bun run check:full`) is `check` plus Verify's search of the whole model (`verify`: two minutes when it runs), the property that holds the model against the review region (`fold` and `fold:second`, its files in two sets: a minute and a half), a sample of each model's mutants (`mutants:sample`, the catalog's and the usage model's, each the sample its `mutants/mutants.json` names: under a minute), the slow tests (`*.slow.test.ts`: workerd, D1, sign-in, and the stack test, which deploys the app's own stack on Alchemy's local providers and imports `items_clean.csv` over HTTP), the one test that calls a real service on the network (`*.live.test.ts`, the task `test:live`, never replayed), the reasoner on the vocabulary (`reason`, a task of `@inventory/ontology` that is never replayed: it needs Java 17 on the machine, and fetches the pinned ROBOT jar into the user's cache folder the first time) and the production build. The model's tasks are replayed by turbo until what they read changes. " +
      "The ci tier (`bun run beep check run --tier ci`) is what CI's check runs on one runner: `check:full` without the slow tests, the model's proofs, search, fold and mutants, and without the reasoner (`reason`: it needs Java and a jar no install brings, so CI runs it in the job `reason` of `ci.yml`). " +
      "CI's check is jobs that start at once, allocated by its plan job from the partition table (`bun run beep ci plan`): `laws`, its root laws, `bun run beep check laws`; `parts`, the ci tier's package tasks without the catalog's screens in two halves (`bun run beep check packages`), that package's check, lint and tests, the slow tests and the data grid, and the browser journeys; the job named \"Check, test and build\" waits for them. " +
      "CI runs the model's four in the job `model` of `ci.yml` (the proofs, the search, the fold, and the sample of mutants, the tasks of `bun run beep check proofs`, turbo's results replayed from the shared cache that merge groups and the workstation write (`goals/ci-speed`, step 9); the job named \"Proofs and search of the model\" waits for them), and every night with nothing replayed. Every mutant, and 5,000 more walks over the whole model on a new seed (`explore`), run each night too (`.github/workflows/proofs-nightly.yml`; `bun run beep check proofs --nightly` runs all of these tasks by hand with nothing replayed, with two differences: turbo starts them all at once on one machine, so the first mutants share it with the proofs, Verify's search, the fold and the walks, where a night gives each runners of its own; and every mutant runs in one task, two at a time and with every file, where the nightly deals them in parts, runs the slow one alone and judges each on its recorded evidence first: `docs/verify.md`)."
  ),
  examples([
    { words: "--tier loop", does: "The check before every push: what bun run check runs" },
    { words: "--tier full -- --filter=@beep/repo-cli", does: "The full tier, for one package's tasks and every law" }
  ])
)
/**
 * Checks the change's first stage, the laws CI's plan runs before its heavy jobs; with `--stage reached`, also the
 * changed packages and their dependents, with only the changed packages' own tests.
 *
 * @category programs
 */
export const checkChangedCommand = Command.make(
  "changed",
  {
    base: Flag.String("base").pipe(
      Flag.withDescription(
        "The commit the change is counted from, an ancestor of HEAD; by default where HEAD and origin/main meet"
      ),
      Flag.optional
    ),
    stage: Flag.Literals("stage", LocalStage.literals).pipe(
      Flag.withDescription(
        "first: the laws of the change's first stage, as CI's plan runs them before its heavy jobs; reached: also the type-check and lint of the changed packages and their dependents, and the changed packages' own tests and proofs"
      ),
      Flag.withDefault("first")
    ),
    args: Argument.String("args").pipe(Argument.withDescription("Turbo's flags, after --"), Argument.variadic())
  },
  ({ base, stage, args }) =>
    checkChanged({ base, stage, args }).pipe(
      recordedAs(startOf({ subject: RunSubject.cases.Changed.make({ base }), args }))
    )
).pipe(
  Command.withShortDescription(
    "Check the change's first stage: the laws CI's plan runs before its heavy jobs, each replayed while what it reads is unchanged"
  ),
  Command.withDescription(
    "Check the change's first stage, before every commit (`bun run check:changed`): the law partitions CI's plan allocates the change (`bun run beep ci plan`), run as `bun run beep check laws --part` runs them. Turbo replays each law while the files it reads are unchanged, and the ledger laws proven by file judge the changed files against main's ledger. The type-check, lint, tests, proofs and builds the change reaches are CI's heavy jobs'; `--stage reached` runs here as well the type-check and lint of the changed packages and their dependents and the changed packages' own tests and proofs, as the merge gate does. The change is counted from where HEAD and `origin/main` meet, or from `--base <commit>` (`bun run beep check changed --base <commit> -- <turbo flags>`)."
  ),
  examples([
    { does: "The check before every commit, counted from where HEAD and origin/main meet" },
    { words: "--base HEAD~3", does: "The same, counted from three commits back" },
    {
      words: "--stage reached",
      does: "Also the type-check, lint, tests and proofs of the packages the change reaches"
    }
  ])
)
/**
 * Says whether the change since a base reaches the named workspaces, ending with `run=true` or `run=false`.
 *
 * @category programs
 */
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
/**
 * Says what the change since a base is for one job, ending with `documents=` and `run=` lines a workflow reads.
 *
 * @category programs
 */
export const checkProfileCommand = Command.make(
  "profile",
  {
    job: Argument.String("job").pipe(
      Argument.withDescription("The CI job to ask about: rest, web, slow, prove, verify, fold, reason and the rest")
    ),
    base: Argument.String("base").pipe(Argument.withDescription("The commit the change is counted from"))
  },
  ({ job, base }) =>
    ProfileJob.decodeUnknownEffect(job).pipe(
      Effect.mapError(() =>
        RepoError.make({
          path: job,
          message: `No job is named ${job}. The jobs: ${A.join(ProfileJob.literals, ", ")}.`
        })
      ),
      Effect.flatMap((known) => checkProfile({ job: known, base }))
    )
).pipe(
  Command.withShortDescription(
    "Say whether the change since a commit is documents only and whether it reaches what a CI job runs"
  ),
  Command.withDescription(
    "Say whether the change since a commit is documents only and whether it reaches what a CI job runs: what CI asks before a job's work on a pull request (`goals/change-classification`). The jobs are `rest`, `web`, `slow`, `prove`, `verify`, `fold`, `reason`, `two-reviewers`, `preview` and `fallow`. It prints one sentence naming the first file that decided it, then `documents=true` or `false`, then `run=true` or `false`. A change it cannot read, a change to the install, to a workflow or action that asks for the plan, or to its own rule files, and a file it does not know all run the job. A workspace's manifest is a change to that workspace, read on the base's graph and the branch's together, the root's still runs every job, and `bun.lock` is a change to the workspaces whose resolved packages it changed, or to every job when that cannot be told."
  ),
  example({
    words: "web origin/main",
    does: "Whether this branch's change needs the web job, and which file decided it"
  })
)
/**
 * Runs every root law and no package task; accepts turbo's flags after `--`.
 *
 * @category programs
 */
export const checkLawsCommand = Command.make(
  "laws",
  {
    shard: Flag.Literals("shard", LawShard.literals).pipe(
      Flag.withDescription("Select all laws, the documentation ledgers, or the remaining root laws"),
      Flag.withDefault("all")
    ),
    part: Flag.Literals("part", PartitionId.literals).pipe(
      Flag.withDescription(
        "Run only the laws the partition table gives this partition of CI's laws job. Repeat for each partition a packed runner runs"
      ),
      Flag.atLeast(1),
      Flag.optional
    ),
    args: Argument.String("args").pipe(Argument.withDescription("Turbo's flags, after --"), Argument.variadic())
  },
  (flags) =>
    checkLaws({
      args: flags.args,
      shard: flags.shard,
      parts: O.getOrElse(flags.part, A.empty<PartitionId>)
    }).pipe(recordedAs(startOf({ subject: RunSubject.cases.Laws.make({ shard: flags.shard }), args: flags.args })))
).pipe(
  Command.withShortDescription("Run every law of bun run check through turbo, and no package task"),
  Command.withDescription(
    "Run every law of bun run check through turbo, and no package task: what CI runs on every change, in its `laws` job, or in the plan job when documents alone changed. With --shard, one half of them; with --part <partition>, repeated, only the laws the partition table gives those partitions, as one runner of CI's laws job runs them."
  ),
  examples([
    { does: "Every law, as CI's laws job runs them" },
    { words: "--shard root --part laws-ledgers", does: "The ledger laws, as their runner on CI runs them" }
  ])
)
/**
 * Runs the laws that compare their ledger with main on worker threads of this one process, each printing under its own
 * name.
 *
 * @category programs
 */
export const checkLedgerLawsCommand = Command.make(
  "ledger-laws",
  {
    mode: Flag.Literals("mode", LedgerLawsMode.literals).pipe(
      Flag.withDescription(
        "chosen: the laws proven by file run by file when the change lets them, the rest whole; whole: every law whole; by-file: every law with a by-file mode by file, proven or not"
      ),
      Flag.withDefault("chosen")
    ),
    law: Flag.Literals("law", LedgerLaw.literals).pipe(
      Flag.withDescription("Only this law; give the flag once for each. Every law when none is named"),
      Flag.atLeast(1),
      Flag.optional
    ),
    verdictsTo: Flag.String("verdicts-to").pipe(
      Flag.withDescription("A file to write each law's verdict to, as JSON"),
      Flag.optional
    )
  },
  ({ mode, law, verdictsTo }) =>
    Effect.flatMap(
      Effect.promise(() => import("./CheckLedgerLaws.task.ts")),
      ({ ledgerLaws }) => ledgerLaws({ laws: law, mode, verdictsTo })
    )
).pipe(
  Command.withShortDescription(
    "Run the laws that compare their ledger with main in one process, each by file or whole, and fail if any fails"
  ),
  Command.withDescription(
    "Run the 23 laws that compare their ledger with main (`ledger-laws:check`) on worker threads of one process, as many as the workers the runner gives the task (`RAYON_NUM_THREADS`, else four), one law at a time on each, each thread reading git's list of the files and each file's text once, and the CLI starts once. A law proven by file (`ByFileLaw`) judges only the files changed since main, against main's ledger, unless the change touches something else it reads (its ledger, the CLI's code or a workspace it imports, a manifest, an ignore file, a kit's manifest, `bun.lock`), or no base with main can be read; then it runs whole, and so does every other law. Each prints what it prints alone, then its verdict under its own task's name and how it was run; the run fails when any law fails. Never cached: main is no file turbo can hash. Each law still runs alone by its own name (`bun run beep laws readonly`). The laws that read nothing from main are not among them: the twenty with identical inputs share one cached task and the rest keep their own."
  ),
  examples([
    { does: "Every law that compares its ledger with main, in one process" },
    { words: "--mode whole", does: "Every one of them whole, over every file it reads" }
  ])
)
/**
 * Runs each ledger law that has a by-file mode both ways, whole and by file, on each recent merge into main, and
 * counts the merges on which its verdicts differ.
 *
 * @category programs
 */
export const checkByFileCommand = Command.make(
  "by-file",
  {
    last: Flag.Int("last").pipe(
      Flag.withDescription(
        "How many of the latest merges of pull requests into main to compare; a law joins the list on 50"
      ),
      Flag.withDefault(50)
    ),
    write: Flag.Boolean("write").pipe(
      Flag.withDescription("Keep each law's counts in packages/tooling/tool/cli/by-file-comparisons.json"),
      Flag.withDefault(false)
    )
  },
  ({ last, write }) =>
    Effect.flatMap(
      Effect.promise(() => import("./LawsByFile.task.ts")),
      ({ compareByFile }) => Effect.asVoid(compareByFile({ last, write }))
    )
).pipe(
  Command.withShortDescription(
    "Run each ledger law that has a by-file mode both ways on recent merges into main, and count differing verdicts"
  ),
  Command.withDescription(
    "The both-ways comparison a law passes before it is run by file: each of the latest merges of pull requests into main is checked out in a tree of its own (`.scratch/by-file/tree`, taken off at the end), and today's CLI runs `check ledger-laws` there twice, whole and by file, against the merge's first parent as main (`LEDGER_BASE`). One line a merge says how many laws ran by file and any verdict that differs; then each law's count. With `--write` the counts are kept in `packages/tooling/tool/cli/by-file-comparisons.json`, which the CLI's test holds `ByFileLaw` to: a law joins it on the latest 50 merges, run by file at least once where main passed it before the merge and with no verdict that differs there; a difference where main already failed the law is kept and does not count. Heavy: two runs of the laws for each merge, about four hours for 50 on the workstation guest."
  ),
  example({ words: "--write", does: "Compares the 50 latest merges and keeps the counts" })
)
/**
 * Runs every package task of `check:ci` and no root law; accepts turbo's flags after `--`.
 *
 * @category programs
 */
export const checkPackagesCommand = Command.make(
  "packages",
  {
    part: Flag.Literals("part", PartitionId.literals).pipe(
      Flag.withDescription("Run only the package tasks the published PLAN allocates to this partition"),
      Flag.optional
    ),
    args: Argument.String("args").pipe(Argument.withDescription("Turbo's flags, after --"), Argument.variadic())
  },
  ({ part, args }) =>
    checkPackages({ part, args }).pipe(recordedAs(startOf({ subject: RunSubject.cases.Packages.make({}), args })))
).pipe(
  Command.withShortDescription("Run the package tasks of check:ci through turbo, and no law"),
  Command.withDescription(
    "Run the package tasks of `bun run beep check run --tier ci` through turbo, and no root law: what CI's two package-check partitions run, without the catalog's screens. With `--part` and `PLAN` set, runs only the tasks the plan allocated to that partition. With `check laws` it is the whole of `check:ci` (`test/CheckPackages.test.ts`)."
  ),
  example({ does: "The CI tier's package tasks in every workspace, without the laws or the partition filters" })
)
/**
 * Sets today's profile beside how each job ended on every merged pull request.
 *
 * @category programs
 */
export const checkReplayCommand = Command.make(
  "replay",
  {
    last: Flag.Int("last").pipe(
      Flag.withDescription("Only the latest merged pull requests, this many; every one without it"),
      Flag.optional
    ),
    pull: Flag.Int("pull").pipe(Flag.withDescription("Only this merged pull request, by number"), Flag.optional)
  },
  ({ last, pull }) => checkReplay({ last, pull })
).pipe(
  Command.withShortDescription(
    "Set today's change profile beside how each CI job ended on merged pull requests, and count what it would skip"
  ),
  Command.withDescription(
    "Classify every commit of the merged pull requests (the latest ones with --last, or one with --pull) with the change profile of the code it runs from, and set it beside how each CI job ended on it: for each job, how many runs the profile would have skipped and which of those were red, clearing as flakes any skipped red whose job passed on a descendant commit of the same pull request with no change reaching it. For a red job it would run in part, the job's log says whether each task that failed is in the part. Each commit is placed with the workspaces it and its base held, read from git as one graph, and today's turbo inputs. One request to GitHub for each commit, about nine for each pull request, against the 5,000 an hour the tools share; run it from the branch that holds a rule before that rule skips anything."
  ),
  examples([
    { words: "--last 100", does: "Replays the latest 100 merged pull requests; about 900 requests to GitHub" },
    { words: "--pull 1341", does: "Replays one merged pull request" },
    { does: "Replays every merged pull request; more requests than an hour allows" }
  ])
)
/**
 * Type-checks every package through turbo (`check` in each); accepts turbo's flags after `--`.
 *
 * @category programs
 */
export const checkTypesCommand = Command.make(
  "types",
  { args: Argument.String("args").pipe(Argument.withDescription("Turbo's flags, after --"), Argument.variadic()) },
  ({ args }) =>
    checkRun(["turbo", "run", "check", ...args]).pipe(
      recordedAs(startOf({ subject: RunSubject.cases.Types.make({}), args }))
    )
).pipe(
  Command.withShortDescription("Type-check every package through turbo (each package's check task), and nothing else"),
  Command.withDescription(
    "Type-check every package through turbo, and nothing else: each package's `check` task (tsrs with the Effect diagnostics), replayed until what it reads changes."
  ),
  examples([
    { does: "Type-checks every package" },
    { words: "-- --filter=@beep/cli-help", does: "Type-checks one package" }
  ])
)
/**
 * The models' proofs through turbo; `--nightly` adds the walks and every mutant, nothing replayed.
 *
 * @category programs
 */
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
  ({ nightly, args }) =>
    checkRun(["turbo", "run", ...proofsTasks(nightly), ...args]).pipe(
      recordedAs(startOf({ subject: RunSubject.cases.Proofs.make({ nightly }), args }))
    )
).pipe(
  Command.withShortDescription(
    "The models' proofs, Verify's search, the fold and a sample of the mutants through turbo; --nightly adds the walks and every mutant"
  ),
  Command.withDescription(
    "The models' proofs, Verify's search, the fold and a sample of each model's mutants through turbo, replayed until what they read changes; with `--nightly`, also the walks over the whole model (`explore`) and every mutant, with nothing replayed (`docs/verify.md`)."
  ),
  examples([
    { does: "The proofs, the search, the fold and a sample of the mutants, replayed until what they read changes" },
    { words: "--nightly", does: "All of it with the walks and every mutant, nothing replayed, as the nightly" }
  ])
)
/** The words a root line hands on: turbo's flags, after `--`. */
const rootRunArgs = {
  args: Argument.String("args").pipe(Argument.withDescription("Turbo's flags, after --"), Argument.variadic())
}

/** One of the root's test, lint and build through the check's runner, its turbo flags after `--`, recorded as its own. */
const rootRunOf =
  (run: RootRun) =>
  ({ args }: { readonly args: ReadonlyArray<string> }) =>
    checkRun(["turbo", "run", ...RootRunSchema.rootRunTasks(run), ...args]).pipe(
      recordedAs(startOf({ subject: RunSubject.cases.Root.make({ run }), args }))
    )

/**
 * Runs every test through turbo and the check's runner (`bun run test`); accepts turbo's flags after `--`.
 *
 * @category programs
 */
export const checkTestsCommand = Command.make("tests", rootRunArgs, rootRunOf("tests")).pipe(
  Command.withShortDescription(
    "Every test through the check's runner, bounded by the host's budget: fast, the proofs, the search, slow and live"
  ),
  Command.withDescription(
    "Every test through turbo and the check's runner (`bun run test`): each package's fast tests, the models' proofs (`prove`), Verify's search (`verify`), the slow tests (`test:slow`) and the live test (`test:live`), as the root's line ran them. The runner gives turbo the host's widths (`--concurrency`, and `VITEST_MAX_WORKERS` for each task) and counts the run among the host's check runs. With the runner's `--continue`, a failing task no longer stops the rest: every task runs, and the failures are named at the end with their logs. The run's cache is the machine's (`bun run beep cache status` says what it does and why), and a cache token that cannot be read gives a run on the local cache, never a failure. The fold and the mutants are `check proofs`."
  ),
  examples([
    { does: "Every test, bounded by the host's budget" },
    { words: "-- --filter=@beep/cli-help", does: "One package's tests" }
  ])
)

/**
 * Runs every package's lint and the module-cycles law through turbo and the check's runner (`bun run lint`).
 *
 * @category programs
 */
export const checkLintCommand = Command.make("lint", rootRunArgs, rootRunOf("lint")).pipe(
  Command.withShortDescription(
    "Every package's lint and the module-cycles law through the check's runner, bounded by the host's budget"
  ),
  Command.withDescription(
    "Every package's lint (oxlint) and the module-cycles law through turbo and the check's runner (`bun run lint`), as the root's line ran them. The runner gives turbo the host's widths and counts the run among the host's check runs. With the runner's `--continue`, a failing task no longer stops the rest: every task runs, and the failures are named at the end with their logs. The run's cache is the machine's (`bun run beep cache status` says what it does and why), and a cache token that cannot be read gives a run on the local cache, never a failure."
  ),
  example({ does: "Every package's lint and the cycles law, bounded by the host's budget" })
)

/**
 * Runs the production build of every package through turbo and the check's runner (`bun run build`).
 *
 * @category programs
 */
export const checkBuildCommand = Command.make("build", rootRunArgs, rootRunOf("build")).pipe(
  Command.withShortDescription(
    "The production build of every package through the check's runner, bounded by the host's budget"
  ),
  Command.withDescription(
    "The production build (`build` in every package) through turbo and the check's runner (`bun run build`), as the root's line ran it. The runner gives turbo the host's widths and counts the run among the host's check runs. With the runner's `--continue`, a failing build no longer stops the rest: every task runs, and the failures are named at the end with their logs. The run's cache is the machine's (`bun run beep cache status` says what it does and why), and a cache token that cannot be read gives a run on the local cache, never a failure."
  ),
  example({ does: "The production build, bounded by the host's budget" })
)

/**
 * The commands for running a check or reading its last summary.
 *
 * @category programs
 */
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
    Command.make("shared-laws", {}, () =>
      Effect.flatMap(
        Effect.promise(() => import("./SharedLaws.task.ts")),
        ({ sharedLaws }) => sharedLaws
      )
    ).pipe(
      Command.withDescription(
        "Check the twenty laws with identical inputs in one parse per file and report each rule separately"
      ),
      example({ does: "Reports each cached source law and refuses any violation" })
    ),
    checkLedgerLawsCommand,
    checkByFileCommand,
    checkPackagesCommand,
    checkTypesCommand,
    checkProofsCommand,
    checkTestsCommand,
    checkLintCommand,
    checkBuildCommand,
    checkHistoryCommand,
    checkBaselineCommand,
    checkPressureCommand,
    typeServerCommand,
    checkVerificationCommand
  ])
)
