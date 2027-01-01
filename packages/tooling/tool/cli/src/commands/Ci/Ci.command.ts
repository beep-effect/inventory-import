/**
 * The `ci` commands run individual workflow steps from the repository root.
 * A workflow's step runs one as `bun run beep ci <step>`, with the same `env:` it gave the shell; each hands its
 * results to the runner's files, and prints them on standard output where those are not set, so each runs on a
 * workstation too.
 *
 * **Details**
 *
 * - `ci ledger-base` (ci.yml, `rest`): the base the bans' ledgers are compared with on a push.
 * - `ci tested-main` (ci.yml, `rest`): on a pull request, the `main` the run merged the head with, for the merge gate.
 * - `ci shared-cache` (ci.yml, five jobs): turbo's shared cache for the job, or a sentence when there is none.
 * - `ci robot-pin` (ci.yml, `reason`): the reasoner's pin, for the steps that set up Java and keep the jar.
 * - `ci staging-turn <commit>` (deploy.yml, `staging`): deploy unless a newer commit of main passed CI already.
 * - `ci release-head <branch> <tag> <commit>` (`production`): deploy only while the commit CI checked is still the
 *   head.
 * - `ci reference <commit>` (reference.yml, `move`): after a passing push run of main, the reference point moves forward
 *   to the commit it checked.
 * - `ci security <base> [<pr>]` (ci.yml, `audit`): fallow's security candidates, in the summary and a sticky
 *   comment.
 * - `ci similar-code-scan <base> <dir>` (run by hand): fallow's similar-code discovery of a change,
 *   run again while its run limit left functions without a vector, and in halves when it reached the comparison limit.
 * - `ci similar-code-full [--part <n>] <dir>` (ci.yml, `similar-code-night`): fallow's similar-code discovery of the
 *   whole repository, or of one part of it, in slices of source files, so no run reaches fallow's comparison limit.
 * - `ci similar-code-vectors <dir>` (fallow.yml, `similar-code-vectors`): the vectors of every function, for main to
 *   save.
 * - `ci similar-code [--report] <candidates>...` (ci.yml, `similar-code-night`): complete similar-code discoveries,
 *   each of their candidates with a verdict. As a report, which the night asks for, it lists what is open and passes.
 * - `ci fallow-group <id>` (fallow.yml, `mutation`): a mutation group's folder and the name its saved answers go by.
 * - `ci fallow-mutation <id> <report>` (fallow.yml, `mutation`): the group's edits, as many as its time answers, and how
 *   many are left.
 * - `ci nightly-failed <sentence>` (proofs-nightly.yml, on main): the issue a failed night opens or comments on.
 * - `ci night-red` (ci.yml, `night`): the issue a red nightly run of everything on main opens or comments on, naming
 *   its red jobs and the merges since the last green night.
 * - `ci pre-push` and `ci preflight`: the publication check of a push, in a lease folder on disk.
 * - `ci leftovers [--remove] [--legacy-in <folder>]…`: what the publication check left, and its removal.
 * - `ci census [--since <instant>] [--until <instant>] [--json]`: a census of `ci.yml`'s runs in a window, their wait
 *   for a runner and their work.
 * - `ci census-pulls [--since <instant>] [--until <instant>] [--json]`: runs and billed job-minutes for each merged pull
 *   request, and the time from a push to both required gates by class of change.
 * - `ci plan [--github] [--verify <partition>]... <base>`: the partitions a run allocates from the partition table, and
 *   the check an allocated job runs on the plan it was given.
 * - `ci work [--force] [--short-properties] <partition>...` (ci.yml, `parts` and `model`): the turbo work of each
 *   partition a runner holds, as the partition table gives it.
 * - `ci relevance [--since <instant>] [--until <instant>] [--json]`: for each merged pull request, the billed minutes
 *   spent on jobs and tasks its change could not fail, by event and cause.
 * - `ci relevance-weekly [--within <seconds>] [--emit] [--rehearse]` (ci.yml, `relevance`): one step of the nightly
 *   relevance report, which reads what the steps before it left, and Monday's issue check.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example, examples } from "../../Door.data.ts"
import { LocalStage } from "../Check/CheckChanged.schema.ts"
import { ProcessTable } from "../Check/ProcessTable.service.ts"
import { ciCensusCommand } from "./Census.command.ts"
import { ciCensusPullsCommand } from "./CensusPulls.command.ts"
import {
  ledgerBaseStep,
  maskDeployEmails,
  nightGreenStep,
  nightRedStep,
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
import { ciPlanCommand } from "./CiPlan.command.ts"
import { ciWorkCommand } from "./CiWork.command.ts"
import { fallowGroupStep, fallowMutationStep, mutationSeconds, mutationStop } from "./FallowMutation.task.ts"
import { fallowTestsStep } from "./FallowTests.task.ts"
import { ciNotHeldCommand } from "./Hold.command.ts"
import { mirrorSource } from "./MirrorSource.task.ts"
import { prePush, preflight } from "./PrePush.task.ts"
import { PrePushLeases, ciLeftovers } from "./PrePushLeases.service.ts"
import { ciRelevanceCommand, ciRelevanceWeeklyCommand } from "./Relevance.command.ts"
import { RunnerLive } from "./Runner.service.ts"
import {
  ScanPart,
  formerVerdictsFile,
  measuredFullScan,
  scanAttempts,
  scanParts,
  similarCodeScanStep,
  similarCodeSplitStep,
  similarCodeStep,
  similarCodeVectorsStep,
  sliceFiles,
  verdictsFolder
} from "./SimilarCode.task.ts"

const commit = Argument.String("commit").pipe(Argument.withDescription("The commit CI checked, its full hash"))

const ciMirrorSourceCommand = Command.make("mirror-source", {}, () => mirrorSource()).pipe(
  Command.withDescription("Mirrors the public branches and tags to the staging Git Worker with GIT_MIRROR_TOKEN."),
  example({ does: "Refreshes the source mirror after deploying staging" })
)

const ciMaskDeployEmailsCommand = Command.make("mask-deploy-emails", {}, () => maskDeployEmails()).pipe(
  Command.withDescription("Registers the emails in PREVIEW_ACCESS and SIGN_UP as masks in the Actions deploy job."),
  example({ does: "Registers deploy allowlist emails with the Actions runner before showing a plan" })
)

/**
 * `ci ledger-base`.
 *
 * @category programs
 */
export const ciLedgerBaseCommand = Command.make("ledger-base", {}, () => ledgerBaseStep()).pipe(
  Command.withShortDescription(
    "On a push: an earlier passing push that holds every ledger, or where it and HEAD meet, as the step's `ledger_base`"
  ),
  Command.withDescription(
    "`ci.yml`, job `laws`, or `plan` when documents alone changed, on a push: the base the bans' ledgers are compared with, as the step's `ledger_base`. On main, try recent passing pushes and then the push's `BEFORE`. On release branches, try the last passing push. Take the first candidate that holds every ledger and is an ancestor of HEAD, or an earlier merge base that holds them. HEAD itself cannot be the base. If no candidate works, the laws take their own base. A failed `gh` lookup emits a warning."
  ),
  example({ does: "Writes the step's ledger_base from an earlier push that holds every ledger" })
)

/**
 * `ci shared-cache`.
 *
 * @category programs
 */
export const ciSharedCacheCommand = Command.make("shared-cache", {}, () => sharedCacheStep()).pipe(
  Command.withShortDescription(
    "Turbo's shared cache for the job from API, TEAM, TOKEN and MODE: TURBO_API, TURBO_TEAM, TURBO_TOKEN and TURBO_CACHE for its later steps, or none when one is not given"
  ),
  Command.withDescription(
    "`ci.yml`, three jobs (`laws`, `parts`, `model`): turbo's shared cache from `API`, `TEAM`, `TOKEN` and `MODE`, written as `TURBO_API`, `TURBO_TEAM`, `TURBO_TOKEN` and `TURBO_CACHE` for the job's later steps, or the sentence that turbo keeps its local cache when one is empty."
  ),
  example({ does: "Sets turbo's shared cache for the job's later steps, or none when a setting is missing" })
)

/**
 * `ci robot-pin`.
 *
 * @category programs
 */
export const ciRobotPinCommand = Command.make("robot-pin", {}, () => robotPinStep()).pipe(
  Command.withShortDescription(
    "The reasoner's pin (packages/ontology/robot.lock.json): XDG_CACHE_HOME for the job, and java, sha256 and folder as the step's outputs"
  ),
  Command.withDescription(
    "`ci.yml`, job `reason`: reads the reasoner's pin, `packages/ontology/robot.lock.json`, with a schema of its own, refuses a `release`, `sha256` or `javaMajor` that is not plain letters, digits and dots, and writes `XDG_CACHE_HOME` for the job and `java`, `sha256` and `folder` as the step's outputs, for the steps that set up Java and keep the jar."
  ),
  example({ does: "Reads the reasoner's pin and sets its cache folder, java, sha256 and folder for the job" })
)

/**
 * `ci tested-main`.
 *
 * @category programs
 */
export const ciTestedMainCommand = Command.make("tested-main", {}, () => testedMainStep()).pipe(
  Command.withShortDescription(
    "On a pull request: the main the run merged the head with (the checkout's first parent), as the step's `main`, which the next step's name shows the merge gate"
  ),
  Command.withDescription(
    "`ci.yml`, job `plan`, on a pull request: the `main` the run merged the head with, the checkout's first parent (`HEAD^1`), as the step's `main`; the next step's name, \"The main this run tested, <sha>\", is where the merge gate, `pr merge`, reads it. A checkout with no first parent stops the job."
  ),
  example({ does: "Writes the step's main: the main this pull request's run merged its head with" })
)

/**
 * `ci staging-turn <commit>`.
 *
 * @category programs
 */
export const ciStagingTurnCommand = Command.make("staging-turn", { commit }, (args) =>
  stagingTurnStep(args.commit)
).pipe(
  Command.withShortDescription(
    "Staging's guard: `deploy=true` unless a newer commit of main passed CI already, `deploy=false` when one has; exit 1 when GitHub or git cannot say"
  ),
  Command.withDescription(
    "Staging's guard (`deploy.yml`, job `staging`): `deploy=true` when the commit is the head of main's last passing push run (`gh run list`, `GH_TOKEN`) or newer than it, `deploy=false` with a sentence when that head is a newer commit, whose own run deploys it. Main is fetched by name to compare the two. Exit 1 when GitHub lists no passing run, when `gh` or the fetch fails, or when neither commit's history holds the other."
  ),
  example({
    words: '"$GITHUB_SHA"',
    does: "Says deploy=true unless a newer commit of main passed CI already, deploy=false when one has"
  })
)

/**
 * `ci release-head <branch> <tag> <commit>`.
 *
 * @category programs
 */
export const ciReleaseHeadCommand = Command.make(
  "release-head",
  {
    branch: Argument.String("branch").pipe(Argument.withDescription("The release branch CI passed on")),
    tag: Argument.String("tag").pipe(Argument.withDescription("The release's tag, as the guard named it")),
    commit
  },
  (args) => releaseHeadStep({ branch: args.branch, tag: args.tag, checked: args.commit })
).pipe(
  Command.withShortDescription(
    "Production's guard after the approval: exit 1 unless the commit is still the head of its branch and still carries its tag"
  ),
  Command.withDescription(
    "Production's guard (`deploy.yml`, job `production`), after the approval: exit 0 only while the commit is still the head of its release branch on origin and still carries its tag, exit 1 with a sentence otherwise, or when git cannot say."
  ),
  example({
    words: 'release/1.2 v1.2.0 "$GITHUB_SHA"',
    does: "Exits 1 unless the commit is still the head of release/1.2 and still carries v1.2.0"
  })
)

/**
 * `ci reference <commit>`.
 *
 * @category programs
 */
export const ciReferenceCommand = Command.make("reference", { commit }, (args) => referenceStep(args.commit)).pipe(
  Command.withShortDescription(
    "After a passing push run of main: the reference point (branch `reference`) moves forward to the commit, never back and never forced; exit 1 when main's history does not hold the commit or git refuses"
  ),
  Command.withDescription(
    "`reference.yml`, after CI's push run of `main` passed: moves the reference point, the branch `reference` (`docs/reference.md`), forward to the commit, never back, by a push never forced; makes it the first time; leaves it where it is when it already holds the commit (an older run that passed second); exit 1 when `main`'s history does not hold the commit, when the branch was moved off `main`'s history, or when git refuses the push."
  ),
  example({
    words: '"$GITHUB_SHA"',
    does: "Moves the reference branch forward to the commit main's passing run checked"
  })
)

const ciFallowTestsCommand = Command.make(
  "fallow-tests",
  { report: Argument.String("report").pipe(Argument.withDescription("The native Fallow audit JSON file")) },
  ({ report }) => fallowTestsStep(report)
).pipe(
  Command.withDescription(
    "Fails when an introduced test function exceeds a cyclomatic or cognitive limit in the native Fallow audit report. Lists each blocking function with its measured scores and limits."
  ),
  example({ words: "fallow-results.json", does: "Checks introduced test functions against the PR complexity limits" })
)

const mutationGroup = Argument.String("group").pipe(
  Argument.withDescription("The mutation group, as FallowGroups.data.ts names it")
)

/**
 * `ci fallow-group <group>`.
 *
 * @category programs
 */
export const ciFallowGroupCommand = Command.make("fallow-group", { group: mutationGroup }, ({ group }) =>
  fallowGroupStep(group)
).pipe(
  Command.withShortDescription(
    "A mutation group's folder and the name its saved answers go by: root, key and restore, as the step's outputs"
  ),
  Command.withDescription(
    "`fallow.yml`, job `mutation`: writes the group's package folder as `root`, the name its answers are saved under as `key` and the start of the name earlier ones are restored by as `restore`. The name holds what Fallow's own keys leave out: the lockfile's resolved versions, the patches and packed libraries, the shared configuration, every file of the workspaces the package depends on, the package's own files outside its code, and each file a test imports as text. While a file of the package may read another in a way the name cannot hold (the file system, `import.meta`, an import of a computed name), it says so and `restore` is empty, so no answer is reused."
  ),
  example({ words: "catalog-07", does: "Writes the folder and the saved answers' name of the group catalog-07" })
)

/**
 * `ci fallow-mutation <group> <report>`.
 *
 * @category programs
 */
export const ciFallowMutationCommand = Command.make(
  "fallow-mutation",
  {
    group: mutationGroup,
    report: Argument.String("report").pipe(Argument.withDescription("The JSON file Fallow's report is written to"))
  },
  ({ group, report }) => fallowMutationStep({ id: group, report })
).pipe(
  Command.withShortDescription(
    "Fallow's mutation testing of one group of source files, for as long as its time allows, and how many edits are left"
  ),
  Command.withDescription(
    `\`fallow.yml\`, job \`mutation\`: runs \`fallow mutation\` on the group's files with the package's "fast" tests, for ${mutationSeconds} seconds from its start, and writes its report. Says in the log and the run's summary how many edits have an answer and how many wait for a later night; a group is called complete only when Fallow says so and none waits. A command still running after ${Duration.toSeconds(mutationStop)} seconds is stopped, and the answers it had count when it left a report. Fails when Fallow ended with an error or without a report, and when it did not find a file of the group.`
  ),
  example({
    words: 'catalog-07 "$RUNNER_TEMP/mutation.json"',
    does: "Mutates the files of catalog-07 and says how many edits have an answer"
  })
)

/**
 * `ci security <base> [<pr>]`.
 *
 * @category programs
 */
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
  Command.withShortDescription(
    "fallow's security candidates on the lines changed since a commit, as Markdown in the run's summary and in a pull request's sticky comment. Advisory: never fails on a finding"
  ),
  Command.withDescription(
    "`ci.yml`, job `audit`: fallow's security candidates on the lines changed since a commit (`fallow security --candidates --changed-since <base>`), as a Markdown table in the run's summary and, with a pull request, in its sticky comment (the one that starts `<!-- fallow-security -->`, edited, or added). Advisory: a finding never fails it."
  ),
  example({
    words: "origin/main 812",
    does: "Writes the security candidates on the lines changed since origin/main to the summary and pull request 812's comment"
  })
)

/**
 * `ci similar-code-scan <base> <dir>`.
 *
 * @category programs
 */
export const ciSimilarCodeScanCommand = Command.make(
  "similar-code-scan",
  {
    base: Argument.String("base").pipe(
      Argument.withDescription("The commit the change is compared with, such as HEAD^1 in a merge commit")
    ),
    dir: Argument.String("dir").pipe(Argument.withDescription("The folder each discovery's JSON is written to"))
  },
  ({ base, dir }) => similarCodeScanStep({ base, dir })
).pipe(
  Command.withShortDescription(
    "fallow's similar-code discovery of the functions changed since <base>, run again while its run limit left functions without a vector, and in halves when it reached the comparison limit"
  ),
  Command.withDescription(
    `Run by hand on a branch, and by no job: runs \`fallow similar-code --changed-since <base> --format json\` into <dir>/slice-000.json, and runs it again, at most ${scanAttempts} times in all, while the embedding phase skipped functions for \`provider-failure\` or \`timeout\`: fallow stops embedding at 15 minutes it fixes, and each run reuses the vectors the last one cached, so the discovery does not depend on how warm the cache was. Prints, after each run, how many functions still have no vector. A change whose pairs pass the 1,000,000 comparisons fallow fixes for one run is scanned again in halves of its files, as \`similar-code-full\` does, until none reaches that limit or it is one file. \`ci similar-code <dir>\` then reviews every candidate. A run of fallow that ends with a non-zero exit code fails.`
  ),
  example({
    words: 'HEAD^1 "$RUNNER_TEMP/similar-code"',
    does: "Writes the discoveries of the functions the merge commit changed, every pair of them compared"
  })
)

/**
 * `ci similar-code-full [--part <n>] <dir>`.
 *
 * @category programs
 */
export const ciSimilarCodeFullCommand = Command.make(
  "similar-code-full",
  {
    dir: Argument.String("dir").pipe(Argument.withDescription("The folder each slice's discovery JSON is written to")),
    part: Flag.Int("part").pipe(
      Flag.withSchema(ScanPart),
      Flag.withDescription(
        `The part to scan, 1 to ${scanParts}: every ${scanParts}th slice, from this one. Without it, every slice`
      ),
      Flag.optional
    )
  },
  ({ dir, part }) => measuredFullScan({ dir, part })
).pipe(
  Command.withShortDescription("fallow's similar-code discovery of the whole repository, in slices of source files"),
  Command.withDescription(
    `\`ci.yml\`, job \`similar-code-night\`, one runner for each of ${scanParts} parts: lists every tracked TypeScript and JavaScript source file but declarations (\`sources.txt\` in <dir>), deals them in git's order, in turn, into slices of ${sliceFiles} files, so neighbouring files with many functions fall to different parts, and runs \`fallow similar-code --file <each file of the slice> --top 4096 --format json\` for each into <dir>/slice-NNN.json. fallow compares the pairs touching a slice's files, so a slice stays under the 1,000,000 comparisons fallow fixes for one run; a slice that still reaches that limit is halved until it does not, or is one file. Each run resumes, as \`similar-code-scan\` does, while functions lack a vector. A pair across two slices is listed by both. fallow reads at most 10,000 functions a run, the slice's own first and then the rest in path order, so the last files go unread; a slice among them is compared a second time with those files alone, into <dir>/last-NNN.json, under a configuration of its own that hides the others (\`.fallow/last-files-slice-NNN.json\`), so every pair of files is compared. The first slice is scanned alone, since its run makes the vectors the cache lacks, and then four at once: a run that finds its vectors works on one core. A slice that fails ends the scan and is named. The last line says what the scan cost: its CPU, the most memory its runs held side by side and the least the host had left of what it has. With --part, only every ${scanParts}th slice is scanned, from that one, under the name it has in the whole scan: the ${scanParts} parts together hold each slice once. \`<dir>/scan-record.json\` says, from before the first slice on, which slices the scan set out to compare and which it finished. \`ci similar-code <dir>\` then reviews every candidate.`
  ),
  examples([
    {
      words: '"$RUNNER_TEMP/similar-code"',
      does: "Writes one discovery for each slice of the repository's source files"
    },
    {
      words: '--part 3 "$RUNNER_TEMP/similar-code"',
      does: "Writes the discoveries of the third part's slices alone"
    }
  ])
)

/**
 * `ci similar-code-vectors <dir>`.
 *
 * @category programs
 */
export const ciSimilarCodeVectorsCommand = Command.make(
  "similar-code-vectors",
  {
    dir: Argument.String("dir").pipe(Argument.withDescription("The folder the discoveries' JSON is written to"))
  },
  ({ dir }) => similarCodeVectorsStep(dir)
).pipe(
  Command.withShortDescription(
    "fallow's vectors of every function of the repository, past its limit of 10,000 functions a run too"
  ),
  Command.withDescription(
    "`fallow.yml`, job `similar-code-vectors`, on a push to main that changed more than documents: runs of `fallow similar-code --file` over tracked source files, into <dir>, which nothing reviews. fallow reads at most 10,000 functions a run, those of the files it is asked about first and then the rest in path order. The first run asks about the last 48 files, in halves when it reaches the comparison limit, so every function it reads gets a vector, and it says how many files it did not read. The others ask about that many files before them and 48 more, 160 at once, few enough that each function is compared and gets its vector. Main saves the vectors, so neither a pull request's scan nor the night's scan of the whole repository makes them again. A run is made again while functions lack a vector, as `similar-code-scan` is."
  ),
  example({
    words: '"$RUNNER_TEMP/similar-code"',
    does: "Leaves the vectors of every function in fallow's cache"
  })
)

/**
 * `ci similar-code-split`.
 *
 * @category programs
 */
export const ciSimilarCodeSplitCommand = Command.make("similar-code-split", {}, () => similarCodeSplitStep()).pipe(
  Command.withShortDescription(
    `Moves the verdicts left in ${formerVerdictsFile} into ${verdictsFolder}, one file for each, and deletes the file`
  ),
  Command.withDescription(
    `Run on a branch after merging \`main\`, when the branch added verdicts to ${formerVerdictsFile}: writes each verdict to ${verdictsFolder}/<its candidate id's last part>.json, skips a candidate whose file is there, and deletes ${formerVerdictsFile}. Says how many it moved and how many it left. With no ${formerVerdictsFile}, it says so and changes nothing.`
  ),
  example({ does: "Moves this branch's verdicts from the former file into the folder" })
)

/**
 * `ci similar-code <candidates>...`.
 *
 * @category programs
 */
export const ciSimilarCodeCommand = Command.make(
  "similar-code",
  {
    candidates: Argument.String("candidates").pipe(
      Argument.withDescription(
        "Each JSON file `fallow similar-code --format json` wrote, one for each shard of the scan, or the folder they are in"
      ),
      Argument.atLeast(1)
    ),
    report: Flag.Boolean("report").pipe(
      Flag.withDescription("List the same in the log and the run's summary, and fail for nothing found"),
      Flag.withDefault(false)
    )
  },
  ({ candidates, report }) => similarCodeStep({ paths: candidates, report })
).pipe(
  Command.withShortDescription(
    `Each similar-code discovery is complete and each of its candidates has a verdict in ${verdictsFolder}; exit 1 with what is open`
  ),
  Command.withDescription(
    `\`ci.yml\`, job \`similar-code-night\`, with \`--report\`, which lists the same in the log and the run's summary and fails for nothing it found. Reads one or more discovery files, one for each shard of the scan, or every discovery of a folder, which fails when it holds none, and when \`scan-record.json\` there says a full scan stopped before its last slice, naming each slice it did not finish; warns, without failing, when a discovery's completion is partial (fallow fixes its run limits), naming each unfinished phase and the work it skipped, and fails when it left functions without a vector, which a run on a warmer cache would compare; and runs \`fallow similar-code review --require-verdict-for-each-candidate\` on each against the verdicts of ${verdictsFolder}, one file for each verdict named by its candidate id's last part (a file named otherwise fails), and, where that refuses, the review again without the requirement, failing on each candidate with no verdict, printing its id, review key, score and both functions, and how to record a verdict. fallow refuses a verdict for a candidate a discovery does not list, so each discovery is reviewed against the verdicts that name one of its candidates, written beside it as \`<file>.verdicts.json\`.`
  ),
  example({
    words: '"$RUNNER_TEMP/similar-code"',
    does: "Checks that each discovery is complete and that every candidate has a verdict"
  })
)

/**
 * `ci nightly-failed <sentence>`.
 *
 * @category programs
 */
export const ciNightlyFailedCommand = Command.make(
  "nightly-failed",
  {
    sentence: Argument.String("sentence").pipe(
      Argument.withDescription("What failed, without the run's address, which is added after a colon")
    ),
    rotation: Flag.Boolean("rotation").pipe(
      Flag.withDescription(
        "The job ran a turn of the mutants' rotation: use the issue labelled proofs-rotation, which no green night closes"
      ),
      Flag.withDefault(false)
    )
  },
  nightlyFailedStep
).pipe(
  Command.withShortDescription(
    'A nightly job failed: comment on the open issue labelled proofs-nightly, or open "The nightly proofs failed"'
  ),
  Command.withDescription(
    '`proofs-nightly.yml`, each job after a failure on main: comments `<sentence>: <the run\'s address>` on the open issue labelled `proofs-nightly`, or opens "The nightly proofs failed" with it, through `gh api` (`GH_TOKEN`). The address is built from `GITHUB_SERVER_URL`, `GITHUB_REPOSITORY` and `GITHUB_RUN_ID`, which the runner sets; one unset is a failure that names it. With `--rotation`, the issue is the one labelled `proofs-rotation`: the next night runs other mutants, so `ci night-green` never closes it, and a person does once the turn its log names passes (`--turn <index>/<total>`).'
  ),
  example({
    words: '"The nightly run of the usage model\'s mutants failed"',
    does: "Comments on the open proofs-nightly issue with this sentence, or opens the issue"
  })
)

/**
 * Records recovery on the nightly issue for this workflow.
 *
 * @category programs
 */
export const ciNightGreenCommand = Command.make("night-green", {}, () => nightGreenStep()).pipe(
  Command.withShortDescription("Close the nightly issue after all required jobs pass on main"),
  Command.withDescription(
    "For a scheduled or dispatched run on main, read `GITHUB_WORKFLOW` and the required job results in `NIGHT_RESULTS`. If all passed, comment with the run address and close each open `main-nightly` or `proofs-nightly` issue unless GitHub Actions reported a newer failure there."
  ),
  example({ does: "Records the passing run on the nightly issue and closes it" })
)

/**
 * `ci night-red`.
 *
 * @category programs
 */
export const ciNightRedCommand = Command.make("night-red", {}, () => nightRedStep()).pipe(
  Command.withShortDescription(
    "The nightly run of everything on main is red: comment on the open main-nightly issue, or open it"
  ),
  Command.withDescription(
    "`ci.yml`, after a red nightly run of everything on main (`schedule`, or `workflow_dispatch` when asked for again): names the run's red jobs, read from GitHub (`GITHUB_RUN_ID`), and the pull requests merged since the last green night (the commit of `ci.yml`'s last passing `schedule` or `workflow_dispatch` run on main, and the merges after it in git's first-parent history, which needs the whole history checked out), and comments it on the open issue labelled `main-nightly`, or opens \"The nightly run of everything on main is red\" with it, through `gh` (`GH_TOKEN`). A red night is main red: the merge gate (`pr merge`) reads the same run and refuses until it is mended. The run's address is built from `GITHUB_SERVER_URL`, `GITHUB_REPOSITORY` and `GITHUB_RUN_ID`; one unset is a failure that names it."
  ),
  example({ does: "Names the red night's jobs and the merges since the last green night on the main-nightly issue" })
)

/** The hook's leases, over the host's process table: the commands that check a push or list its leftovers use them. */
const leasesLive = PrePushLeases.layer.pipe(Layer.provide(ProcessTable.layer))

/** The Lefthook adapter for Git's pre-push protocol. */
const ciPrePushCommand = Command.make(
  "pre-push",
  {
    remote: Argument.String("remote").pipe(Argument.withDescription("The remote name supplied by Git")),
    location: Argument.String("location").pipe(Argument.withDescription("The actual push location supplied by Git"))
  },
  ({ location }) =>
    Stdio.Stdio.use((stdio) => stdio.stdin.pipe(Stream.decodeText(), Stream.mkString)).pipe(
      Effect.flatMap((input) => prePush({ input, remote: location }))
    )
).pipe(
  Command.provide(leasesLive),
  Command.withShortDescription("Check Git's feature-branch updates from pre-push stdin against freshly fetched main"),
  Command.withDescription(
    "Called by Lefthook with Git's pre-push arguments and standard input. Checks the prospective merge of every pushed feature-branch commit with freshly fetched main, in clones in one lease folder on disk (`~/.cache/beep/pre-push/<repository>/<lease>`, never on a tmpfs); its steps' TMPDIR is a short folder of the lease's own, `~/.cache/beep/t/<nonce>`, so a socket bound under it fits a Unix socket's path. It first removes the leases whose process is gone, and its own lease is removed when it ends."
  ),
  example({ words: "origin <push-url>", does: "Reads Git's pre-push records and checks the named branch updates" })
)

/** The same check for a ref given in the terminal. */
const ciPreflightCommand = Command.make(
  "preflight",
  {
    head: Argument.String("head").pipe(Argument.withDescription("The commit or ref to check")),
    remote: Flag.String("remote").pipe(Flag.withDescription("Where to fetch main"), Flag.withDefault("origin")),
    stage: Flag.Literals("stage", LocalStage.literals).pipe(
      Flag.withDescription(
        "reached: every step CI selects for the change, CI's heavy jobs' included; first: the plan's first stage alone, the laws, as the pre-push hook runs it"
      ),
      Flag.withDefault("reached")
    )
  },
  ({ head, remote, stage }) => preflight({ ref: head, remote, stage })
).pipe(
  Command.provide(leasesLive),
  Command.withShortDescription("Check a commit merged with freshly fetched main using the publication checks"),
  Command.withDescription(
    "Run the offline checks CI selects for the change in a clone in its lease folder on disk, to diagnose a failed run; with `--stage first`, only the plan's first stage, the laws, which is what the pre-push hook runs. Prints the leases it removed, its lease, the tested commit, base, tree, job selections, steps that require Actions or Cloudflare, how many tasks each step and the whole check replayed from the workstation's shared turbo cache, which it reads and never writes, and how many minutes it took."
  ),
  example({ words: "HEAD", does: "Checks the checked-out commit against freshly fetched origin/main" })
)

/** What the publication check left: listed, and removed with `--remove` where that is proved safe. */
const ciLeftoversCommand = Command.make(
  "leftovers",
  {
    remove: Flag.Boolean("remove").pipe(
      Flag.withDescription(
        "Remove the leases whose process is gone, and the hook's old folders and refs of this repository that no process has open and that were not touched for two hours"
      ),
      Flag.withDefault(false)
    ),
    legacyIn: Flag.String("legacy-in").pipe(
      Flag.withDescription(
        "A temporary folder to look in for the hook's old folders, besides TMPDIR and /tmp. Repeat for each folder"
      ),
      Flag.atLeast(1),
      Flag.optional
    )
  },
  ({ remove, legacyIn }) => ciLeftovers({ remove, legacyIn: O.getOrElse(legacyIn, A.empty<string>) })
).pipe(
  Command.provide(leasesLive),
  Command.withShortDescription(
    "List what the publication check left: leases live and dead, and its old folders and refs; --remove removes what is proved safe"
  ),
  Command.withDescription(
    "Lists the publication check's leases in `~/.cache/beep/pre-push/<repository>/` and under `refs/beep/pre-push/` (LIVE, DEAD, or DOUBT when the owner cannot be proved gone), names that are no lease (STRAY, never removed), the steps' TMPDIR folders in `~/.cache/beep/t/` that no lease of this repository holds (TEMP, with the lease their `.beep-lease` names, size and age; a running push of another repository shows there as LIVE), and the hook's old unmarked leftovers: `beep-pre-push-*`, `beep-base-*` and `beep-baseline-*` folders in TMPDIR, /tmp and each `--legacy-in` folder, with size and age, and `refs/beep/pre-push/beep-base-*` refs. Exits 0 whenever git can read the repository, a lease folder on a tmpfs included. With `--remove` it runs the sweep a push runs at its start, which also removes a TEMP folder whose `.beep-lease` names a lease of its own name whose owner is proved gone, then removes the old folders and refs that prove they are this repository's hook's, that no process has open, while no other pre-push hook (`pr ready` included) runs, and in which nothing was touched for two hours. Nothing is deleted without the flag, and nothing is removed where /proc or its processes cannot be read or from inside a PID namespace of its own."
  ),
  example({
    words: "--remove --legacy-in ~/.cache/agent-tmp",
    does: "Lists the leftovers, then removes the dead leases and the old ones that may go"
  })
)

/**
 * The group's steps, which a test runs with a runner and a GitHub of its own.
 *
 * @category constants
 */
export const ciSteps = A.make(
  ciLedgerBaseCommand,
  ciMaskDeployEmailsCommand,
  ciMirrorSourceCommand,
  ciNotHeldCommand,
  ciTestedMainCommand,
  ciSharedCacheCommand,
  ciRobotPinCommand,
  ciStagingTurnCommand,
  ciReleaseHeadCommand,
  ciReferenceCommand,
  ciSecurityCommand,
  ciFallowTestsCommand,
  ciSimilarCodeScanCommand,
  ciSimilarCodeFullCommand,
  ciSimilarCodeVectorsCommand,
  ciSimilarCodeSplitCommand,
  ciSimilarCodeCommand,
  ciFallowGroupCommand,
  ciFallowMutationCommand,
  ciNightlyFailedCommand,
  ciNightRedCommand,
  ciNightGreenCommand,
  ciPrePushCommand,
  ciPreflightCommand,
  ciLeftoversCommand,
  ciCensusCommand,
  ciCensusPullsCommand,
  ciPlanCommand,
  ciWorkCommand,
  ciRelevanceCommand,
  ciRelevanceWeeklyCommand
)

/**
 * The `ci` group, with the runner's files and GitHub through `gh`.
 *
 * @category programs
 */
export const ciCommand = Command.make("ci").pipe(
  Command.withShortDescription("The workflows' steps that were inline shell or script, as commands"),
  Command.withDescription(
    "The workflows' steps that were inline shell or script, as commands (`goals/commands-only`, step 6), each run by its step as one line, `bun run beep ci <step>`, with the `env:` it gave the shell. Each appends to the runner's `GITHUB_OUTPUT`, `GITHUB_ENV` and `GITHUB_STEP_SUMMARY`, and prints those lines on standard output where a variable is not set, so each runs on a workstation too (a secret shows as `<redacted>`)."
  ),
  example({ words: "--help", does: "Lists the workflow steps that are commands" }),
  Command.withSubcommands(ciSteps),
  Command.provide(Layer.mergeAll(RunnerLive, CiGitHubLive))
)
