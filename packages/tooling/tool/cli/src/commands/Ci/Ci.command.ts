/**
 * `ci`: the steps of the workflows that were inline shell or script, as commands (`docs/standards/commands-only.md`).
 * A workflow's step runs one as `bun run beep ci <step>`, with the same `env:` it gave the shell; each hands its
 * results to the runner's files, and prints them on standard output where those are not set, so each runs on a
 * workstation too.
 *
 * - `ci ledger-base` (ci.yml, `rest`): the base the bans' ledgers are compared with on a push.
 * - `ci tested-main` (ci.yml, `rest`): on a pull request, the `main` the run merged the head with, for the merge gate.
 * - `ci shared-cache` (ci.yml, five jobs): turbo's shared cache for the job, or a sentence when there is none.
 * - `ci robot-pin` (ci.yml, `reason`): the reasoner's pin, for the steps that set up Java and keep the jar.
 * - `ci staging-turn <commit>` (deploy.yml, `staging`): deploy unless a newer commit of main passed CI already.
 * - `ci release-head <branch> <tag> <commit>` (`production`): deploy only while the commit CI checked is still the
 *   head.
 * - `ci reference <commit>` (reference.yml, `move`): after a passing push run of main, the reference point moves forward
 *   to the commit it checked (docs/reference.md).
 * - `ci security <base> [<pr>]` (fallow.yml, `audit`): fallow's security candidates, in the summary and a sticky
 *   comment.
 * - `ci nightly-failed <sentence>` (proofs-nightly.yml, five jobs): the issue a failed night opens or comments on.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Layer from "effect/Layer"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"

import { example } from "../../Door.data.ts"
import { CommandsRow, CommandsRows } from "../Docs/CommandsPage.schema.ts"
import {
  ledgerBaseStep,
  nightlyFailedStep,
  referenceStep,
  releaseHeadStep,
  robotPinStep,
  securityStep,
  sharedCacheStep,
  stagingTurnStep,
  testedMainStep
} from "./Ci.task.ts"
import { CiGitHubLive } from "./CiGitHub.service.ts"
import { RunnerLive } from "./Runner.service.ts"

const commit = Argument.String("commit").pipe(Argument.withDescription("The commit CI checked, its full hash"))

/** `ci ledger-base`. */
export const ciLedgerBaseCommand = Command.make("ledger-base", {}, () => ledgerBaseStep()).pipe(
  Command.withDescription(
    "On a push: the last passing push of the branch (on main, then the push's BEFORE) that holds every ledger, or where it and HEAD meet, as the step's `ledger_base`"
  ),
  example({ does: "Writes the step's ledger_base: the last passing push that holds every ledger" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep ci ledger-base`",
      does: "`ci.yml`, job `rest`, on a push: the base the bans' ledgers are compared with, as the step's `ledger_base`. The candidates are the branch's last passing push (`gh run list`) and, on main, the push's `BEFORE`; the first that holds every ledger and that HEAD holds is taken, else where one meets HEAD when that holds them, else none, and the laws take their own base. A `gh` that fails is a `::warning::`, not a failure"
    })
  ])
)

/** `ci shared-cache`. */
export const ciSharedCacheCommand = Command.make("shared-cache", {}, () => sharedCacheStep()).pipe(
  Command.withDescription(
    "Turbo's shared cache for the job from API, TEAM, TOKEN and MODE: TURBO_API, TURBO_TEAM, TURBO_TOKEN and TURBO_CACHE for its later steps, or none when one is not given"
  ),
  example({ does: "Sets turbo's shared cache for the job's later steps, or none when a setting is missing" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep ci shared-cache`",
      does: "`ci.yml`, five jobs (`rest`, `laws`, `web`, `slow`, `model`): turbo's shared cache from `API`, `TEAM`, `TOKEN` and `MODE`, written as `TURBO_API`, `TURBO_TEAM`, `TURBO_TOKEN` and `TURBO_CACHE` for the job's later steps, or the sentence that turbo keeps its local cache when one is empty"
    })
  ])
)

/** `ci robot-pin`. */
export const ciRobotPinCommand = Command.make("robot-pin", {}, () => robotPinStep()).pipe(
  Command.withDescription(
    "The reasoner's pin (packages/ontology/robot.lock.json): XDG_CACHE_HOME for the job, and java, sha256 and folder as the step's outputs"
  ),
  example({ does: "Reads the reasoner's pin and sets its cache folder, java, sha256 and folder for the job" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep ci robot-pin`",
      does: "`ci.yml`, job `reason`: reads `packages/ontology/robot.lock.json` with a schema of its own, refuses a `release`, `sha256` or `javaMajor` that is not plain letters, digits and dots, and writes `XDG_CACHE_HOME` for the job and `java`, `sha256` and `folder` for the steps that set up Java and keep the jar"
    })
  ])
)

/** `ci tested-main`. */
export const ciTestedMainCommand = Command.make("tested-main", {}, () => testedMainStep()).pipe(
  Command.withDescription(
    "On a pull request: the main the run merged the head with (the checkout's first parent), as the step's `main`, which the next step's name shows the merge gate"
  ),
  example({ does: "Writes the step's main: the main this pull request's run merged its head with" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep ci tested-main`",
      does: "`ci.yml`, job `rest`, on a pull request: the `main` the run merged the head with, the checkout's first parent (`HEAD^1`), as the step's `main`; the next step's name, \"The main this run tested, <sha>\", is where `pr merge` reads it. A checkout with no first parent stops the job"
    })
  ])
)

/** `ci staging-turn <commit>`. */
export const ciStagingTurnCommand = Command.make("staging-turn", { commit }, (args) =>
  stagingTurnStep(args.commit)
).pipe(
  Command.withDescription(
    "Staging's guard: `deploy=true` unless a newer commit of main passed CI already, `deploy=false` when one has; exit 1 when GitHub or git cannot say"
  ),
  example({
    words: '"$GITHUB_SHA"',
    does: "Says deploy=true unless a newer commit of main passed CI already, deploy=false when one has"
  }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep ci staging-turn <commit>`",
      does: "`deploy.yml`, job `staging`: `deploy=true` when the commit is the head of main's last passing push run (`gh run list`, `GH_TOKEN`) or newer than it, `deploy=false` with a sentence when that head is a newer commit, whose own run deploys it. Main is fetched by name to compare the two. Exit 1 when GitHub lists no passing run, when `gh` or the fetch fails, or when neither commit's history holds the other"
    })
  ])
)

/** `ci release-head <branch> <tag> <commit>`. */
export const ciReleaseHeadCommand = Command.make(
  "release-head",
  {
    branch: Argument.String("branch").pipe(Argument.withDescription("The release branch CI passed on")),
    tag: Argument.String("tag").pipe(Argument.withDescription("The release's tag, as the guard named it")),
    commit
  },
  (args) => releaseHeadStep({ branch: args.branch, tag: args.tag, checked: args.commit })
).pipe(
  Command.withDescription(
    "Production's guard after the approval: exit 1 unless the commit is still the head of its branch and still carries its tag"
  ),
  example({
    words: 'release/1.2 v1.2.0 "$GITHUB_SHA"',
    does: "Exits 1 unless the commit is still the head of release/1.2 and still carries v1.2.0"
  }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep ci release-head <branch> <tag> <commit>`",
      does: "`deploy.yml`, job `production`, after the approval: exit 0 only while the commit is still the head of its release branch on origin and still carries the tag, exit 1 with a sentence otherwise, or when git cannot say"
    })
  ])
)

/** `ci reference <commit>`. */
export const ciReferenceCommand = Command.make("reference", { commit }, (args) => referenceStep(args.commit)).pipe(
  Command.withDescription(
    "After a passing push run of main: the reference point (branch `reference`) moves forward to the commit, never back and never forced; exit 1 when main's history does not hold the commit or git refuses"
  ),
  example({
    words: '"$GITHUB_SHA"',
    does: "Moves the reference branch forward to the commit main's passing run checked"
  }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep ci reference <commit>`",
      does: "`reference.yml`, after CI's push run of `main` passed: moves the reference point, the branch `reference` ([reference.md](reference.md)), forward to the commit, by a push never forced; makes it the first time; leaves it where it is when it already holds the commit (an older run that passed second); exit 1 when `main`'s history does not hold the commit, when the branch was moved off `main`'s history, or when git refuses the push"
    })
  ])
)

/** `ci security <base> [<pr>]`. */
export const ciSecurityCommand = Command.make(
  "security",
  {
    base: Argument.String("base").pipe(Argument.withDescription("The commit the changed lines are counted from")),
    pr: Argument.Int("pr").pipe(
      Argument.withDescription("The pull request whose sticky comment to write; none writes only the summary"),
      Argument.optional
    )
  },
  (args) => securityStep({ base: args.base, pr: args.pr })
).pipe(
  Command.withDescription(
    "fallow's security candidates on the lines changed since a commit, as Markdown in the run's summary and in a pull request's sticky comment. Advisory: never fails on a finding"
  ),
  example({
    words: "origin/main 812",
    does: "Writes the security candidates on the lines changed since origin/main to the summary and pull request 812's comment"
  }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep ci security <base> [<pr>]`",
      does: "`fallow.yml`, job `audit`: `fallow security --changed-since <base>` as a Markdown table in the run's summary and, with a pull request, in its sticky comment (the one that starts `<!-- fallow-security -->`, edited, or added). Advisory: a finding never fails it"
    })
  ])
)

/** `ci nightly-failed <sentence>`. */
export const ciNightlyFailedCommand = Command.make(
  "nightly-failed",
  {
    sentence: Argument.String("sentence").pipe(
      Argument.withDescription("What failed, without the run's address, which is added after a colon")
    )
  },
  (args) => nightlyFailedStep(args.sentence)
).pipe(
  Command.withDescription(
    'A nightly job failed: comment on the open issue labelled proofs-nightly, or open "The nightly proofs failed"'
  ),
  example({
    words: '"The nightly run of the model\'s proofs and search failed"',
    does: "Comments on the open proofs-nightly issue with this sentence, or opens the issue"
  }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep ci nightly-failed <sentence>`",
      does: '`proofs-nightly.yml`, each job after a failure: comments `<sentence>: <the run\'s address>` on the open issue labelled `proofs-nightly`, or opens "The nightly proofs failed" with it, through `gh api` (`GH_TOKEN`). The address is built from `GITHUB_SERVER_URL`, `GITHUB_REPOSITORY` and `GITHUB_RUN_ID`, which the runner sets; one unset is a failure that names it'
    })
  ])
)

/** The group's steps, which a test runs with a runner and a GitHub of its own. */
export const ciSteps = A.make(
  ciLedgerBaseCommand,
  ciTestedMainCommand,
  ciSharedCacheCommand,
  ciRobotPinCommand,
  ciStagingTurnCommand,
  ciReleaseHeadCommand,
  ciReferenceCommand,
  ciSecurityCommand,
  ciNightlyFailedCommand
)

/** The `ci` group, with the runner's files and GitHub through `gh`. */
export const ciCommand = Command.make("ci").pipe(
  Command.withDescription("The workflows' steps that were inline shell or script, as commands"),
  example({ words: "--help", does: "Lists the workflow steps that are commands" }),
  Command.withSubcommands(ciSteps),
  Command.provide(Layer.mergeAll(RunnerLive, CiGitHubLive)),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep ci <step>`",
      does: "The workflows' steps that were inline shell or script (`goals/commands-only`, step 6), each run by its step as one line with the `env:` it gave the shell. Each appends to the runner's `GITHUB_OUTPUT`, `GITHUB_ENV` and `GITHUB_STEP_SUMMARY`, and prints those lines on standard output where a variable is not set, so each runs on a workstation too (a secret shows as `<redacted>`). The steps are the rows below"
    })
  ])
)
