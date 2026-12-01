/**
 * `ci`: the steps of the workflows that were inline shell or script, as commands (`docs/standards/commands-only.md`).
 * A workflow's step runs one as `bun run beep ci <step>`, with the same `env:` it gave the shell; each hands its
 * results to the runner's files, and prints them on standard output where those are not set, so each runs on a
 * workstation too.
 *
 * - `ci ledger-base` (ci.yml, `rest`): the base the bans' ledgers are compared with on a push.
 * - `ci tested-main` (ci.yml, `rest`): on a pull request, the `main` the run merged the head with, for the merge gate.
 * - `ci shared-cache` (ci.yml, four jobs): turbo's shared cache for the job, or a sentence when there is none.
 * - `ci robot-pin` (ci.yml, `reason`): the reasoner's pin, for the steps that set up Java and keep the jar.
 * - `ci main-head <commit>` (deploy.yml, `staging`) and `ci release-head <branch> <tag> <commit>` (`production`):
 *   deploy only while the commit CI checked is still the head.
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

import {
  ledgerBaseStep,
  mainHeadStep,
  nightlyFailedStep,
  referenceStep,
  releaseHeadStep,
  robotPinStep,
  securityStep,
  sharedCacheStep,
  testedMainStep
} from "./Ci.task.ts"
import { CiGitHubLive } from "./CiGitHub.service.ts"
import { RunnerLive } from "./Runner.service.ts"

const commit = Argument.String("commit").pipe(Argument.withDescription("The commit CI checked, its full hash"))

/** `ci ledger-base`. */
export const ciLedgerBaseCommand = Command.make("ledger-base", {}, () => ledgerBaseStep()).pipe(
  Command.withDescription(
    "On a push: the last passing push of the branch (on main, then the push's BEFORE) that holds every ledger, or where it and HEAD meet, as the step's `ledger_base`"
  )
)

/** `ci shared-cache`. */
export const ciSharedCacheCommand = Command.make("shared-cache", {}, () => sharedCacheStep()).pipe(
  Command.withDescription(
    "Turbo's shared cache for the job from API, TEAM, TOKEN and MODE: TURBO_API, TURBO_TEAM, TURBO_TOKEN and TURBO_CACHE for its later steps, or none when one is not given"
  )
)

/** `ci robot-pin`. */
export const ciRobotPinCommand = Command.make("robot-pin", {}, () => robotPinStep()).pipe(
  Command.withDescription(
    "The reasoner's pin (packages/ontology/robot.lock.json): XDG_CACHE_HOME for the job, and java, sha256 and folder as the step's outputs"
  )
)

/** `ci tested-main`. */
export const ciTestedMainCommand = Command.make("tested-main", {}, () => testedMainStep()).pipe(
  Command.withDescription(
    "On a pull request: the main the run merged the head with (the checkout's first parent), as the step's `main`, which the next step's name shows the merge gate"
  )
)

/** `ci main-head <commit>`. */
export const ciMainHeadCommand = Command.make("main-head", { commit }, (args) => mainHeadStep(args.commit)).pipe(
  Command.withDescription(
    "Staging's guard: `deploy=true` while main is at the commit, `deploy=false` when it has moved on; exit 1 when git cannot say"
  )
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
  )
)

/** `ci reference <commit>`. */
export const ciReferenceCommand = Command.make("reference", { commit }, (args) => referenceStep(args.commit)).pipe(
  Command.withDescription(
    "After a passing push run of main: the reference point (branch `reference`) moves forward to the commit, never back and never forced; exit 1 when main's history does not hold the commit or git refuses"
  )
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
  )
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
  )
)

/** The group's steps, which a test runs with a runner and a GitHub of its own. */
export const ciSteps = A.make(
  ciLedgerBaseCommand,
  ciTestedMainCommand,
  ciSharedCacheCommand,
  ciRobotPinCommand,
  ciMainHeadCommand,
  ciReleaseHeadCommand,
  ciReferenceCommand,
  ciSecurityCommand,
  ciNightlyFailedCommand
)

/** The `ci` group, with the runner's files and GitHub through `gh`. */
export const ciCommand = Command.make("ci").pipe(
  Command.withDescription("The workflows' steps that were inline shell or script, as commands"),
  Command.withSubcommands(ciSteps),
  Command.provide(Layer.mergeAll(RunnerLive, CiGitHubLive))
)
