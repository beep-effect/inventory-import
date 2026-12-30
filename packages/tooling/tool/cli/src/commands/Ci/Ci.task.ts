/**
 * The `ci` steps' programs: what each step of a workflow ran as inline shell or script, now one command each, run from
 * the repository's root as the step was. Each reads what the step's `env:` gives it through `effect/Config`, asks git,
 * gh or fallow through the repository's tools, decides with `Ci.rules.ts` and hands its results to the runner.
 *
 * **Details**
 *
 * The one thing not to break: each prints what its step printed, on the same stream, and ends as it did. A step that
 * stopped the job (exit 1) fails with `CheckFailed` after its sentence is printed, so nothing is printed twice.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Email } from "@beep/schema/Email"

import { CheckFailed, RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { readEntries, readLine } from "../../Text.schema.ts"
import { LedgerPart, packageFolders } from "../Laws/internal/ledger.ts"
import { ghAgain } from "./Census.task.ts"
import {
  baseCandidates,
  ghWarning,
  issueToComment,
  ledgerBase,
  ledgerBaseOutput,
  mergedPulls,
  newerNightReported,
  nightRedBody,
  nightRedLabel,
  nightRedTitle,
  nightlyBody,
  nightlyLabel,
  nightlyTitle,
  pinEnv,
  pinOutput,
  pinRefused,
  plainPin,
  recoveredLabel,
  redJobNames,
  refAt,
  referenceMove,
  referenceRef,
  referenceSaid,
  releaseHead,
  rotationLabel,
  rotationTitle,
  runAddress,
  securityMarkdown,
  sharedCache,
  sharedCacheEnv,
  sharedCacheSentence,
  stagingTurn,
  stagingTurnOutput,
  stagingTurnSaid,
  stickyComment
} from "./Ci.rules.ts"
import {
  BaseCandidate,
  LedgerBase,
  ReferenceFacts,
  ReferenceMove,
  ReleaseHead,
  RobotPin,
  RunnerLine,
  SecurityReport,
  StagingFacts,
  StagingSaid
} from "./Ci.schema.ts"
import { CiGitHub, CommentEdit, IssueRef, LabelQuery, NewComment, NewIssue, RunRef } from "./CiGitHub.service.ts"
import { Runner } from "./Runner.service.ts"

/**
 * Registers deploy allowlist entries with the Actions runner before a plan or deploy can print them.
 *
 * @category programs
 */
export const maskDeployEmails = Effect.fn("Ci.maskDeployEmails")(function* (): Effect.fn.Return<
  void,
  Config.ConfigError
> {
  const actions = yield* Config.Boolean("GITHUB_ACTIONS").pipe(Config.withDefault(false))
  if (!actions) return
  const settings = yield* Config.all([
    Config.option(Config.Redacted("PREVIEW_ACCESS")),
    Config.option(Config.Redacted("SIGN_UP")),
    Config.option(Config.Redacted("SEED_OPERATOR_EMAIL"))
  ])
  const validEmail = S.decodeOption(Email)
  const addresses = A.flatMap(A.getSomes(settings), (setting) =>
    A.flatMap(setting.pipe(Redacted.value, Str.split(/[\s,]+/)), (entry) =>
      O.match(validEmail(entry), { onNone: () => [], onSome: (email) => [entry, Redacted.value(email)] })
    )
  )
  yield* Effect.forEach(
    A.dedupe(addresses),
    (address) => Console.log(`::add-mask::${Str.replaceAll("%", "%25")(address)}`),
    { concurrency: 1, discard: true }
  )
})

/**
 * Lists laws with a committed ledger at the root or in a recognized workspace. The separate marker records which
 * rules the writer used. Older commits can supply ledger data even when they predate that marker.
 */
const ledgerNames = (files: ReadonlyArray<string>): ReadonlyArray<string> => {
  const packages = packageFolders(files)
  return A.dedupe(
    A.filterMap(
      files,
      Filter.fromPredicateOption((file) =>
        pipe(
          LedgerPart.decodeOption(file),
          O.filter(
            ({ folder, name }) =>
              !Str.endsWith(".reads.json")(name) &&
              O.match(folder, { onNone: () => true, onSome: (head) => A.contains(packages, head) })
          ),
          O.map(({ name }) => name)
        )
      )
    )
  )
}

/** The paths in a commit, with a failed git lookup treated as a missing tree. */
const treeFiles = (commit: string) =>
  Repo.use((repo) => repo.run("git", ["ls-tree", "-r", "-z", "--name-only", commit])).pipe(
    Effect.flatMap((answer) => (answer.code === 0 ? readEntries(answer.stdout) : Effect.succeed(A.empty<string>())))
  )

/** The defaults law's baseline, which a base must hold beside the ledgers. */
const defaultsBaseline = "defaults-baseline.json"

/** The ontology's pin, from the root. */
const pinFile = "packages/ontology/robot.lock.json"

/** A setting the step's `env:` may leave out or leave empty: none either way, as the shell read an unset variable. */
const given = (name: string) => Config.String(name).pipe(Config.option, Config.map(O.filter(Str.isNonEmpty)))

/** A setting only GitHub's runner gives; on a workstation the step says which is missing. */
const runnerSetting = (name: string) =>
  Config.String(name).pipe(
    Effect.mapError(() =>
      RepoError.make({ path: name, message: `${name} is not set: this step reads it from GitHub Actions' runner` })
    )
  )

/** What a tool said on standard error, shown as the shell showed it. */
const showStderr = Effect.fn("Ci.showStderr")(function* (stderr: string): Effect.fn.Return<void> {
  const said = yield* readLine(stderr)
  if (Str.isNonEmpty(said)) yield* Console.error(Str.trimEnd(stderr))
})

/** Whether `git` with these arguments, run from the root, exits 0. */
const gitSays = Effect.fn("Ci.gitSays")(function* (
  args: ReadonlyArray<string>
): Effect.fn.Return<boolean, never, Repo> {
  const repo = yield* Repo
  return yield* repo.run("git", args).pipe(
    Effect.map((answer) => answer.code === 0),
    Effect.orElseSucceed(() => false)
  )
})

/** Whether a commit holds the defaults baseline and at least one part of each law's ledger. */
const holdsAll = Effect.fn("Ci.holdsAll")(function* (input: {
  readonly commit: string
  readonly laws: ReadonlyArray<string>
}): Effect.fn.Return<boolean, never, Repo> {
  const files = yield* treeFiles(input.commit).pipe(Effect.orElseSucceed(() => []))
  const names = ledgerNames(files)
  return A.contains(files, defaultsBaseline) && A.every(input.laws, (law) => A.contains(names, law))
})

/** What git answers of one candidate: whether it holds the ledgers, whether HEAD holds it, and where they meet. */
const askedOf = Effect.fn("Ci.askedOf")(function* (input: {
  readonly commit: string
  readonly head: string
  readonly laws: ReadonlyArray<string>
}): Effect.fn.Return<BaseCandidate, never, Repo> {
  const repo = yield* Repo
  if (input.commit === input.head) return BaseCandidate.cases.Missing.make({ commit: input.commit })
  const holds = yield* holdsAll(input)
  if (!holds) return BaseCandidate.cases.Missing.make({ commit: input.commit })
  const ancestor = yield* gitSays(["merge-base", "--is-ancestor", input.commit, "HEAD"])
  if (ancestor) return BaseCandidate.cases.InHistory.make({ commit: input.commit })
  const met = yield* repo.run("git", ["merge-base", input.commit, "HEAD"]).pipe(
    Effect.flatMap((answer) =>
      answer.code === 0 ? Effect.asSome(readLine(answer.stdout)) : Effect.succeed(O.none<string>())
    ),
    Effect.orElseSucceed(() => O.none<string>())
  )
  const joined =
    O.isSome(met) && met.value !== input.head && (yield* holdsAll({ commit: met.value, laws: input.laws }))
      ? met
      : O.none<string>()
  return BaseCandidate.cases.Apart.make({ commit: input.commit, joined })
})

/**
 * `ci ledger-base`: the commit the bans' ledgers are compared with on a push, handed to the runner as `ledger_base`.
 * A `gh` that fails is warned about, never fatal.
 *
 * @category programs
 */
export const ledgerBaseStep = Effect.fn("Ci.ledgerBase")(function* (): Effect.fn.Return<
  void,
  RepoError,
  Repo | Runner | CiGitHub
> {
  const runner = yield* Runner
  const github = yield* CiGitHub
  const repo = yield* Repo
  const checked = yield* repo.run("git", ["rev-parse", "--verify", "HEAD"])
  if (checked.code !== 0)
    return yield* RepoError.make({ path: "git", message: `git could not resolve HEAD: ${Str.trim(checked.stderr)}` })
  const head = yield* readLine(checked.stdout)
  const branch = yield* given("GITHUB_REF_NAME").pipe(Effect.orElseSucceed(() => O.none<string>()))
  const before = yield* given("BEFORE").pipe(Effect.orElseSucceed(() => O.none<string>()))
  // Main's push runs can finish out of order. Look past newer successes for a usable earlier run.
  const passed = yield* O.match(branch, {
    onNone: (): Effect.Effect<ReadonlyArray<string>, RepoError> => Effect.succeed([]),
    onSome: (name) => github.passingPushHeads({ branch: name, limit: name === "main" ? 20 : 1 })
  }).pipe(
    Effect.catch((error) =>
      Console.error(error.message).pipe(Effect.andThen(Console.log(ghWarning)), Effect.andThen(Effect.succeed([])))
    )
  )
  const files = yield* treeFiles("HEAD")
  const laws = ledgerNames(files)
  const candidates = yield* Effect.forEach(
    baseCandidates({ branch, passed, before }),
    (commit) => askedOf({ commit, head, laws }),
    { concurrency: 1 }
  )
  const base = ledgerBase(candidates)
  yield* runner.output(ledgerBaseOutput(base))
  yield* Console.log(LedgerBase.ledgerBaseSentence(base))
})

/**
 * `ci shared-cache`: turbo's four variables for the job's later steps, when every setting is given.
 *
 * @category programs
 */
export const sharedCacheStep = Effect.fn("Ci.sharedCache")(function* (): Effect.fn.Return<void, RepoError, Runner> {
  const runner = yield* Runner
  const settings = yield* Effect.all(
    {
      api: given("API"),
      team: given("TEAM"),
      token: Config.Redacted("TOKEN").pipe(
        Config.option,
        Config.map(O.filter((token) => !Eq.equals(token, Redacted.make(""))))
      ),
      mode: Config.String("MODE").pipe(Config.withDefault(""))
    },
    { concurrency: 1 }
  ).pipe(
    Effect.mapError((cause) =>
      RepoError.make({ path: "TOKEN", message: `The shared cache's settings: ${cause.message}` })
    )
  )
  const shared = sharedCache(settings)
  if (O.isSome(shared)) {
    const lines = sharedCacheEnv(shared.value)
    yield* runner.env(lines)
  }
  yield* shared.pipe(sharedCacheSentence, Console.log)
})

/**
 * `ci robot-pin`: the reasoner's cache folder for the job, and the pin's Java version, hash and folder for the steps
 * that set up Java and keep the jar. A value of the pin that is not plain stops the job.
 *
 * @category programs
 */
export const robotPinStep = Effect.fn("Ci.robotPin")(function* (): Effect.fn.Return<
  void,
  RepoError | CheckFailed,
  Repo | Runner
> {
  const repo = yield* Repo
  const runner = yield* Runner
  const temp = yield* runnerSetting("RUNNER_TEMP")
  yield* runner.env(pinEnv(temp))
  const pin = yield* repo.json(RobotPin)(repo.join(repo.root, pinFile))
  const plain = plainPin(pin)
  if (Result.isFailure(plain)) {
    yield* Console.error(pinRefused(plain.failure))
    return yield* CheckFailed.make({})
  }
  yield* runner.output(pinOutput(plain.success, temp))
})

/** What `git ls-remote origin <ref>` lists, from the root; what git said on standard error is shown. */
const lsRemote = Effect.fn("Ci.lsRemote")(function* (ref: string): Effect.fn.Return<string, never, Repo> {
  const repo = yield* Repo
  const answer = yield* repo
    .run("git", ["ls-remote", "origin", ref])
    .pipe(Effect.catch((error) => Effect.as(Console.error(error.message), { stdout: "", stderr: "" })))
  yield* showStderr(answer.stderr)
  return answer.stdout
})

/**
 * `ci tested-main` (ci.yml, `rest`, on a pull request): the `main` the run merged the pull request's head with, the
 * checkout's first parent, handed to the runner as `main`. The next step carries it in its name, which is where the
 * merge gate (`pr merge`) reads the `main` a run tested. A checkout with no first parent stops the job.
 *
 * @category programs
 */
export const testedMainStep = Effect.fn("Ci.testedMain")(function* (): Effect.fn.Return<
  void,
  RepoError,
  Repo | Runner
> {
  const repo = yield* Repo
  const runner = yield* Runner
  const said = yield* repo.run("git", ["rev-parse", "--verify", "HEAD^1^{commit}"])
  if (said.code !== 0)
    return yield* RepoError.make({
      path: "HEAD^1",
      message: `The checkout has no first parent, so the main this run tested is unknown: ${Str.trim(said.stderr)}`
    })
  const main = Str.trim(said.stdout)
  yield* Console.log(`ci tested-main: this run merged the head with main at ${main}`)
  yield* runner.output(A.of(RunnerLine.cases.Plain.make({ name: "main", value: main })))
})

/**
 * What GitHub and git said for one turn of staging: the head of main's last passing push run, with main fetched by
 * name so that both commits are here, and which history holds which. A `gh` or a fetch that fails stops the step.
 */
const stagingFacts = Effect.fn("Ci.stagingFacts")(function* (
  checked: string
): Effect.fn.Return<StagingFacts, RepoError, Repo | CiGitHub> {
  const repo = yield* Repo
  const github = yield* CiGitHub
  const passing = yield* github.passingPushHeads({ branch: "main", limit: 1 })
  const passed = A.head(passing)
  if (O.isNone(passed)) return StagingFacts.make({ checked, behind: false, ahead: false })
  if (passed.value === checked) return StagingFacts.make({ checked, passed, behind: true, ahead: true })
  // Fetched by name, not by hash: a server need not hand out a commit asked for by its hash, and a commit of main
  // that passed is in main's history.
  const fetched = yield* repo.run("git", ["fetch", "--quiet", "--no-tags", "origin", "refs/heads/main"])
  if (fetched.code !== 0)
    return yield* RepoError.make({ path: "origin", message: `git could not fetch main: ${Str.trim(fetched.stderr)}` })
  const behind = yield* gitSays(["merge-base", "--is-ancestor", passed.value, checked])
  const ahead = yield* gitSays(["merge-base", "--is-ancestor", checked, passed.value])
  return StagingFacts.make({ checked, passed, behind, ahead })
})

/**
 * `ci staging-turn <commit>`: whether staging deploys the commit CI checked, which it does unless a newer commit of
 * main passed CI already, handed to the runner as `deploy`. When GitHub or git cannot say, the job stops.
 *
 * @category programs
 */
export const stagingTurnStep = Effect.fn("Ci.stagingTurn")(function* (
  checked: string
): Effect.fn.Return<void, RepoError | CheckFailed, Repo | Runner | CiGitHub> {
  const runner = yield* Runner
  const facts = yield* stagingFacts(checked)
  const turn = stagingTurn(facts)
  const line = stagingTurnSaid(turn)
  if (O.isSome(line))
    yield* StagingSaid.match(line.value, {
      Says: ({ text }) => Console.log(text),
      Stops: ({ text }) => Effect.andThen(Console.error(text), Effect.fail(CheckFailed.make({})))
    })
  yield* runner.output(stagingTurnOutput(turn))
})

/**
 * `ci release-head <branch> <tag> <commit>`: after production's approval, whether the commit CI checked is still the
 * head of its release branch and still carries its tag. Anything else stops the job.
 *
 * @category programs
 */
export const releaseHeadStep = Effect.fn("Ci.releaseHead")(function* (release: {
  readonly branch: string
  readonly tag: string
  readonly checked: string
}): Effect.fn.Return<void, CheckFailed, Repo> {
  const branchSaid = yield* lsRemote(`refs/heads/${release.branch}`)
  const tagSaid = yield* lsRemote(`refs/tags/${release.tag}^{}`)
  const refusal = ReleaseHead.releaseHeadRefusal(releaseHead({ ...release, branchSaid, tagSaid }))
  if (O.isSome(refusal)) {
    yield* Console.error(refusal.value)
    return yield* CheckFailed.make({})
  }
})

/**
 * What git said of the reference point's move: where main and the point are on `origin`, both fetched, and which
 * history holds which. A fetch that fails stops the step, since the histories could not be read.
 */
const referenceFacts = Effect.fn("Ci.referenceFacts")(function* (
  checked: string
): Effect.fn.Return<ReferenceFacts, RepoError, Repo> {
  const repo = yield* Repo
  const mainSaid = yield* lsRemote("refs/heads/main")
  const referenceSaidByGit = yield* lsRemote(referenceRef)
  const main = refAt(mainSaid, "refs/heads/main")
  const reference = refAt(referenceSaidByGit, referenceRef)
  // Fetched by name, not by hash: a server need not hand out a commit asked for by its hash. A branch that moved
  // since it was listed moved forward, so the commit listed is still in what is fetched.
  const wanted = A.getSomes(A.make(O.as(main, "refs/heads/main"), O.as(reference, referenceRef)))
  if (A.isReadonlyArrayNonEmpty(wanted)) {
    const fetched = yield* repo.run("git", ["fetch", "--quiet", "--no-tags", "origin", ...wanted])
    if (fetched.code !== 0)
      return yield* RepoError.make({
        path: "origin",
        message: `git could not fetch main and the reference point: ${Str.trim(fetched.stderr)}`
      })
  }
  const holdsOf = (pair: { readonly ancestor: O.Option<string>; readonly descendant: O.Option<string> }) =>
    O.match(O.all(pair), {
      onNone: () => Effect.succeed(false),
      onSome: (pair) => gitSays(["merge-base", "--is-ancestor", pair.ancestor, pair.descendant])
    })
  const onMain = yield* holdsOf({ ancestor: O.some(checked), descendant: main })
  const behind = yield* holdsOf({ ancestor: reference, descendant: O.some(checked) })
  const holds = yield* holdsOf({ ancestor: O.some(checked), descendant: reference })
  return ReferenceFacts.make({ checked, main, reference, onMain, behind, holds })
})

/**
 * `ci reference <commit>` (reference.yml, after a passing push run of main): the reference point moves forward to the
 * commit that run checked, made the first time, kept where it is when it already holds the commit. A commit main's
 * history does not hold, histories that went apart, or a push git refuses, stops the job. The push is never forced.
 *
 * @category programs
 */
export const referenceStep = Effect.fn("Ci.reference")(function* (
  checked: string
): Effect.fn.Return<void, RepoError | CheckFailed, Repo | Runner> {
  const repo = yield* Repo
  const runner = yield* Runner
  const facts = yield* referenceFacts(checked)
  const move = referenceMove(facts)
  const said = referenceSaid(move)
  if (said.to === "Err") {
    yield* Console.error(said.text)
    return yield* CheckFailed.make({})
  }
  const target = ReferenceMove.referencePush(move)
  if (O.isSome(target)) {
    const pushed = yield* repo.run("git", ["push", "--quiet", "origin", `${target.value}:${referenceRef}`])
    if (pushed.code !== 0) {
      yield* showStderr(pushed.stderr)
      yield* Console.error(`git refused to move the reference point to ${target.value}.`)
      return yield* CheckFailed.make({})
    }
  }
  yield* Console.log(said.text)
  yield* runner.summary(`${said.text}\n`)
})

/**
 * `ci security <base> [<pr>]`: fallow's security candidates on the lines changed since `base`, as Markdown in the
 * run's summary and, given a pull request, in its sticky comment, written over the one before. Reading the comments
 * and writing over one are tried again when GitHub does not answer; adding one is not, since it could be added twice.
 *
 * @category programs
 */
export const securityStep = Effect.fn("Ci.security")(function* (input: {
  readonly base: string
  readonly pr: O.Option<number>
}): Effect.fn.Return<void, RepoError, Repo | Runner | CiGitHub> {
  const repo = yield* Repo
  const runner = yield* Runner
  const github = yield* CiGitHub
  // What fallow exits with is not read: the comment is advisory, as `|| true` made it.
  const ran = yield* repo.run("bunx", [
    "fallow",
    "security",
    // Every match of an enabled rule: without it fallow lists only those it traced to a source.
    "--candidates",
    "--changed-since",
    input.base,
    "--format",
    "json",
    "--quiet"
  ])
  yield* showStderr(ran.stderr)
  const report = yield* SecurityReport.FromJson.decodeEffect(ran.stdout).pipe(
    Effect.mapError((cause) =>
      RepoError.make({ path: "fallow", message: `fallow's security report could not be read: ${cause.message}` })
    )
  )
  const markdown = securityMarkdown(report)
  yield* runner.summary(markdown)
  if (O.isNone(input.pr)) return
  const pr = input.pr.value
  const repository = yield* runnerSetting("GITHUB_REPOSITORY")
  const comments = yield* github.comments(IssueRef.make({ repository, number: pr })).pipe(ghAgain)
  yield* O.match(stickyComment(comments), {
    onSome: (comment) =>
      github.editComment(CommentEdit.make({ repository, id: comment.id, body: markdown })).pipe(ghAgain),
    onNone: () => github.addComment(NewComment.make({ repository, number: pr, body: markdown }))
  })
})

/** The run this step is part of, from the settings GitHub's runner gives every step. */
const runOfStep = Effect.all(
  {
    server: runnerSetting("GITHUB_SERVER_URL"),
    repository: runnerSetting("GITHUB_REPOSITORY"),
    runId: runnerSetting("GITHUB_RUN_ID")
  },
  { concurrency: 1 }
)

/**
 * Comments on the open issue with the label, passing over a pull request the list holds, or opens the issue.
 *
 * @category programs
 */
export const commentOrOpen = Effect.fn("Ci.commentOrOpen")(function* (input: {
  readonly repository: string
  readonly label: string
  readonly title: string
  readonly body: string
}): Effect.fn.Return<void, RepoError, CiGitHub> {
  const github = yield* CiGitHub
  const { repository, label, title, body } = input
  const open = yield* github.openWithLabel(LabelQuery.make({ repository, label }))
  yield* O.match(issueToComment(open), {
    onSome: (issue) => github.addComment(NewComment.make({ repository, number: issue.number, body })),
    onNone: () => github.openIssue(NewIssue.make({ repository, title, body, label }))
  })
})

/** Only forced runs on the main branch own the nightly issues. */
const reportsNight = Effect.gen(function* () {
  const ref = yield* runnerSetting("GITHUB_REF")
  if (ref !== "refs/heads/main") return false
  const event = yield* runnerSetting("GITHUB_EVENT_NAME")
  return event === "schedule" || event === "workflow_dispatch"
})

/**
 * `ci nightly-failed <sentence>`: a nightly job failed, so its sentence and the run's address go on the open issue
 * labelled `proofs-nightly`, or open one when none is open. Pull requests in the list are passed over. With `rotation`
 * the issue is the one labelled `proofs-rotation`, which no green night closes.
 *
 * @category programs
 */
export const nightlyFailedStep = Effect.fn("Ci.nightlyFailed")(function* (input: {
  readonly sentence: string
  readonly rotation: boolean
}): Effect.fn.Return<void, RepoError, CiGitHub> {
  const run = yield* runOfStep
  if (!(yield* reportsNight)) return
  yield* commentOrOpen({
    repository: run.repository,
    label: input.rotation ? rotationLabel : nightlyLabel,
    title: input.rotation ? rotationTitle : nightlyTitle,
    body: nightlyBody(input.sentence, runAddress(run))
  })
})

/** The pull requests merged on `main` after a commit, read from git's first-parent subjects; none when git cannot. */
const mergedAfter = Effect.fn("Ci.mergedAfter")(function* (
  green: string
): Effect.fn.Return<O.Option<ReadonlyArray<number>>, never, Repo> {
  const repo = yield* Repo
  const said = yield* repo.run("git", ["log", "--first-parent", "--format=%s", `${green}..HEAD`]).pipe(Effect.option)
  return O.flatMap(said, (answer) =>
    answer.code === 0 ? O.some(mergedPulls(Str.split(/\r?\n/)(answer.stdout))) : O.none()
  )
})

const nightId = Config.Int("GITHUB_RUN_ID").pipe(
  Effect.mapError(() =>
    RepoError.make({
      path: "GITHUB_RUN_ID",
      message: "GITHUB_RUN_ID is not a run's id: it is read from GitHub Actions' runner"
    })
  )
)

/**
 * `ci night-red`: the nightly run of everything on `main` is red, so its red jobs and the pull requests merged since
 * the last green night go on the open issue labelled `main-nightly`, or open one when none is open. The run's jobs
 * are read from GitHub (`GITHUB_RUN_ID`), the last green night from `ci.yml`'s passing `schedule` and
 * `workflow_dispatch` runs on `main`, and the merges since it from git, which needs the whole history checked out.
 *
 * @category programs
 */
export const nightRedStep = Effect.fn("Ci.nightRed")(function* (): Effect.fn.Return<void, RepoError, CiGitHub | Repo> {
  const github = yield* CiGitHub
  const run = yield* runOfStep
  if (!(yield* reportsNight)) return
  const id = yield* nightId
  const jobs = yield* github.jobsOf(RunRef.make({ repository: run.repository, id }))
  const since = yield* github.greenNightHead("main")
  const merges = yield* O.match(since, {
    onNone: () => Effect.succeed(O.none<ReadonlyArray<number>>()),
    onSome: mergedAfter
  })
  yield* commentOrOpen({
    repository: run.repository,
    label: nightRedLabel,
    title: nightRedTitle,
    body: nightRedBody({ address: runAddress(run), red: redJobNames(jobs), since, merges })
  })
})

/**
 * Records a green night before closing its issue. A failed comment leaves the issue open.
 *
 * @category programs
 */
export const nightGreenStep = Effect.fn("Ci.nightGreen")(function* (): Effect.fn.Return<void, RepoError, CiGitHub> {
  if (!(yield* reportsNight)) return
  const workflow = yield* runnerSetting("GITHUB_WORKFLOW")
  const results = yield* runnerSetting("NIGHT_RESULTS")
  const label = recoveredLabel({ workflow, results })
  if (O.isNone(label)) return
  const github = yield* CiGitHub
  const run = yield* runOfStep
  const id = yield* nightId
  const repository = run.repository
  const open = yield* github.openWithLabel(LabelQuery.make({ repository, label: label.value }))
  // Parallel failed shards may each have opened an issue before seeing the others.
  for (const issue of open) {
    if (issue.pullRequest) continue
    const ref = IssueRef.make({ repository, number: issue.number })
    const comments = yield* github.comments(ref)
    if (
      newerNightReported({
        issue,
        comments,
        label: label.value,
        prefix: `${run.server}/${repository}/actions/runs/`,
        id
      })
    )
      continue
    yield* github.addComment(
      NewComment.make({
        repository,
        number: ref.number,
        body: `All required jobs passed on main. ${runAddress(run)}`
      })
    )
    yield* github.closeIssue(ref)
  }
})
