/**
 * `bun run beep check replay`: every commit of the pull requests merged into main, the latest ones with `--last`,
 * classified by the profile of the code it runs from, with the workspaces of each commit and its base, and set beside
 * how each job ended on it. Reads git for the changed files, the manifests and the lockfile, and GitHub for the
 * checks; writes nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cache from "effect/Cache"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { RepoError } from "../../Cli.errors.ts"
import { readPullMerges } from "../../GitAnswer.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { readEntries, readLine, readLines } from "../../Text.schema.ts"
import { gitBlob, lockAt, packagesAt } from "./CheckChange.task.ts"
import { profileFacts } from "./CheckProfile.command.ts"
import type { ProfilePackage, TaskRead } from "./CheckProfile.schema.ts"
import { ChangeRead, LockReach, lockfile, removedWorkspaces, unionPackages } from "./CheckProfile.schema.ts"
import type { CheckRun } from "./CheckReplay.schema.ts"
import {
  CheckRunsPage,
  FailedTasks,
  ReplayRow,
  commitReplayRows,
  failedTasksOf,
  isRedRow,
  passesSameTarget,
  replayLines,
  replaySentence,
  rowTargetIds
} from "./CheckReplay.schema.ts"
import type { CiPlan, PartitionId } from "./CiPartition.schema.ts"
import { bareJobName } from "./CiPartition.schema.ts"
import { partitions } from "./CiPartitions.data.ts"
import { allocates, planFor, verificationSelection } from "./CiPlan.rules.ts"
import { lockReach } from "./LockReach.rules.ts"
import type { TaskSpec } from "./TaskInputs.schema.ts"

interface EvaluatedCommit {
  readonly pull: number
  readonly commit: string
  readonly runs: ReadonlyArray<CheckRun>
  readonly plan: CiPlan
  readonly selection: ReturnType<typeof verificationSelection>
  readonly rows: ReadonlyArray<ReplayRow>
}

const runGit = Effect.fnUntraced(function* (args: ReadonlyArray<string>): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", args)
  if (answer.code !== 0) return yield* RepoError.make({ path: "git", message: answer.stderr })
  return answer.stdout
})

const readLockReach = Effect.fnUntraced(function* (input: {
  readonly changedFiles: ReadonlyArray<string>
  readonly from: string
  readonly to: string
}): Effect.fn.Return<LockReach, RepoError, Repo> {
  if (!A.contains(input.changedFiles, lockfile)) return LockReach.cases.NotRead.make({})
  const before = yield* lockAt(input.from)
  const after = yield* lockAt(input.to)
  return lockReach({ before, after })
})

const planForDiff = Effect.fnUntraced(function* (input: {
  readonly base: string
  readonly head: string
  readonly changedFiles: ReadonlyArray<string>
  readonly taskReads: ReadonlyArray<TaskRead>
  readonly taskSpecs: ReadonlyArray<TaskSpec>
  readonly blobText: (blob: string) => Effect.Effect<string, RepoError>
}): Effect.fn.Return<
  {
    readonly plan: CiPlan
    readonly packages: ReadonlyArray<ProfilePackage>
    readonly selection: ReturnType<typeof verificationSelection>
  },
  RepoError,
  Repo
> {
  const atHead = yield* packagesAt({ rev: input.head, blobText: input.blobText })
  const atBase = yield* packagesAt({ rev: input.base, blobText: input.blobText })
  const packages = unionPackages(atHead, atBase)
  const lock = yield* readLockReach({ changedFiles: input.changedFiles, from: input.base, to: input.head })
  const change = ChangeRead.cases.Read.make({
    base: input.base,
    packages,
    taskReads: input.taskReads,
    taskSpecs: input.taskSpecs,
    changedFiles: input.changedFiles,
    lock,
    removed: removedWorkspaces({ head: atHead, base: atBase })
  })
  const plan = planFor({ event: "pull_request", change, table: partitions })
  return {
    plan,
    packages,
    selection: verificationSelection({ plan, change })
  }
})

const betweenSkips = Effect.fnUntraced(function* (input: {
  readonly from: string
  readonly to: string
  readonly ids: ReadonlyArray<PartitionId>
  readonly taskReads: ReadonlyArray<TaskRead>
  readonly taskSpecs: ReadonlyArray<TaskSpec>
  readonly blobText: (blob: string) => Effect.Effect<string, RepoError>
}): Effect.fn.Return<boolean, RepoError, Repo> {
  if (!A.isReadonlyArrayNonEmpty(input.ids)) return false
  const diff = yield* runGit(["diff", "--no-renames", "--name-only", "-z", input.from, input.to, "--"])
  const changedFiles = yield* readEntries(diff)
  if (!A.isReadonlyArrayNonEmpty(changedFiles)) return true
  const { plan } = yield* planForDiff({
    base: input.from,
    head: input.to,
    changedFiles,
    taskReads: input.taskReads,
    taskSpecs: input.taskSpecs,
    blobText: input.blobText
  })
  return !A.some(input.ids, (id) => allocates({ plan, partition: id }))
})

const isAncestor = Effect.fnUntraced(function* (input: {
  readonly earlier: string
  readonly later: string
}): Effect.fn.Return<boolean, never, Repo> {
  const repo = yield* Repo
  return yield* repo.run("git", ["merge-base", "--is-ancestor", input.earlier, input.later]).pipe(
    Effect.map((answer) => answer.code === 0),
    Effect.orElseSucceed(() => false)
  )
})

const findPassingLater = Effect.fnUntraced(function* (input: {
  readonly row: ReplayRow
  readonly ids: ReadonlyArray<PartitionId>
  readonly candidates: ReadonlyArray<EvaluatedCommit>
  readonly index: number
  readonly taskReads: ReadonlyArray<TaskRead>
  readonly taskSpecs: ReadonlyArray<TaskSpec>
  readonly blobText: (blob: string) => Effect.Effect<string, RepoError>
}): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
  const later = A.get(input.candidates, input.index)
  if (O.isNone(later)) return O.none()
  const ancestor = yield* isAncestor({ earlier: input.row.commit, later: later.value.commit })
  const untouched =
    ancestor &&
    (yield* betweenSkips({
      from: input.row.commit,
      to: later.value.commit,
      ids: input.ids,
      taskReads: input.taskReads,
      taskSpecs: input.taskSpecs,
      blobText: input.blobText
    }))
  return untouched ? O.some(later.value.commit) : yield* findPassingLater({ ...input, index: input.index + 1 })
})

const resolveRow = Effect.fnUntraced(function* (input: {
  readonly row: ReplayRow
  readonly siblings: ReadonlyArray<EvaluatedCommit>
  readonly taskReads: ReadonlyArray<TaskRead>
  readonly taskSpecs: ReadonlyArray<TaskSpec>
  readonly blobText: (blob: string) => Effect.Effect<string, RepoError>
}): Effect.fn.Return<ReplayRow, RepoError, Repo> {
  const { row, siblings, taskReads, taskSpecs, blobText } = input
  if (!row.skips || !isRedRow(row)) return row
  const candidates = A.filter(
    siblings,
    (other) => other.commit !== row.commit && passesSameTarget({ row, runs: other.runs })
  )
  const resolvedBy = yield* findPassingLater({
    row,
    ids: rowTargetIds(row),
    candidates,
    index: 0,
    taskReads,
    taskSpecs,
    blobText
  })
  return O.isNone(resolvedBy)
    ? row
    : ReplayRow.make({
        pull: row.pull,
        commit: row.commit,
        job: row.job,
        check: row.check,
        skips: row.skips,
        conclusion: row.conclusion,
        resolvedBy
      })
})

const resolveFlakes = Effect.fnUntraced(function* (input: {
  readonly evaluated: ReadonlyArray<EvaluatedCommit>
  readonly taskReads: ReadonlyArray<TaskRead>
  readonly taskSpecs: ReadonlyArray<TaskSpec>
  readonly blobText: (blob: string) => Effect.Effect<string, RepoError>
}): Effect.fn.Return<ReadonlyArray<ReplayRow>, RepoError, Repo> {
  const resolved = yield* Effect.forEach(
    input.evaluated,
    Effect.fnUntraced(function* (entry): Effect.fn.Return<ReadonlyArray<ReplayRow>, RepoError, Repo> {
      const siblings = A.filter(input.evaluated, (other) => other.pull === entry.pull)
      return yield* Effect.forEach(
        entry.rows,
        (row) =>
          resolveRow({
            row,
            siblings,
            taskReads: input.taskReads,
            taskSpecs: input.taskSpecs,
            blobText: input.blobText
          }),
        { concurrency: 1 }
      )
    }),
    { concurrency: 8 }
  )
  return A.flatten(resolved)
})

/** What the log of a red check the plan keeps a part of says of its failed tasks. One log is one call to GitHub. */
const readFailed = Effect.fnUntraced(function* (input: {
  readonly plan: CiPlan
  readonly packages: ReadonlyArray<ProfilePackage>
  readonly specs: ReadonlyArray<TaskSpec>
  readonly row: ReplayRow
}): Effect.fn.Return<ReplayRow, never, Repo> {
  const { plan, packages, row, specs } = input
  if (O.isNone(row.narrowedJob)) return row
  const repo = yield* Repo
  const log = yield* repo
    .run("gh", ["api", "--allow-escape-sequences", `repos/{owner}/{repo}/actions/jobs/${row.narrowedJob.value}/logs`])
    .pipe(Effect.option)
  const failed = log.pipe(
    O.filter(({ code }) => code === 0),
    O.match({
      onNone: () => FailedTasks.cases.Unread.make({}),
      onSome: ({ stdout }) => failedTasksOf({ log: stdout, plan, packages, specs })
    })
  )
  return ReplayRow.make(Struct.assign(row, { failed }))
})

/**
 * Classifies each merged pull request, the latest `last` of them, or one named by `pull`, and prints one line a job,
 * clearing as flakes any skipped reds whose job passed on a later commit of the same pull request with no change
 * reaching it, then how many commits to look at. A red check the plan would run a part of is read from its log: it is
 * one to look at when a task that failed is not in the part, or when the log names none.
 *
 * @category programs
 */
export const checkReplay = Effect.fn("Check.replay")(function* (options: {
  readonly last: O.Option<number>
  readonly pull: O.Option<number>
}): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const log = yield* runGit(["log", "origin/main", "--first-parent", "--merges", "--format=%H %P %s"])
  const every = yield* readPullMerges(log)
  const merges = O.match(options.pull, {
    onSome: (pull) => A.filter(every, (merge) => merge.pull === pull),
    onNone: () => O.match(options.last, { onNone: () => every, onSome: (count) => A.take(every, count) })
  })
  const { taskReads, taskSpecs } = yield* profileFacts()
  // A manifest's blob is read once however many commits hold it: most commits share every manifest with the last.
  const blobs = yield* Cache.make({
    lookup: (blob: string) => gitBlob(blob).pipe(Effect.provideService(Repo, repo)),
    capacity: Number.POSITIVE_INFINITY
  })
  const blobText = (blob: string) => Cache.get(blobs, blob)
  // Every commit a pull request brought: each was a head CI ran on, and the red ones are among the earlier ones.
  const perPull = yield* Effect.forEach(
    merges,
    Effect.fnUntraced(function* ({
      pull,
      onto,
      head
    }): Effect.fn.Return<
      ReadonlyArray<{ readonly pull: number; readonly onto: string; readonly commit: string }>,
      RepoError,
      Repo
    > {
      const listed = yield* runGit(["rev-list", `${onto}..${head}`])
      const listedCommits = yield* readLines(listed)
      return A.map(listedCommits, (commit) => ({ pull, onto, commit }))
    }),
    { concurrency: 8 }
  )
  // Page by page, without `--paginate --slurp`, which an older gh does not have: until the pages hold every check.
  const checkRunsOf = Effect.fnUntraced(function* (options: {
    readonly pull: number
    readonly commit: string
    readonly page?: number
    readonly had?: ReadonlyArray<CheckRun>
  }): Effect.fn.Return<ReadonlyArray<CheckRun>, RepoError> {
    const page = options.page ?? 1
    const answer = yield* repo.run("gh", [
      "api",
      `repos/{owner}/{repo}/commits/${options.commit}/check-runs?per_page=100&page=${page}`
    ])
    if (answer.code !== 0) return yield* RepoError.make({ path: `#${options.pull}`, message: answer.stderr })
    const read = yield* CheckRunsPage.FromJson.decodeEffect(answer.stdout).pipe(
      Effect.mapError((cause) => RepoError.make({ path: `#${options.pull}`, message: cause.message }))
    )
    const runs = [...(options.had ?? []), ...read.check_runs]
    return runs.length >= read.total_count || !A.isReadonlyArrayNonEmpty(read.check_runs)
      ? runs
      : yield* checkRunsOf({ pull: options.pull, commit: options.commit, page: page + 1, had: runs })
  })
  const commits = A.flatten(perPull)
  const perCommit = yield* Effect.forEach(
    commits,
    Effect.fnUntraced(function* ({ pull, onto, commit }): Effect.fn.Return<O.Option<EvaluatedCommit>, RepoError, Repo> {
      const runs = yield* checkRunsOf({ pull, commit })
      if (!A.isReadonlyArrayNonEmpty(runs)) return O.none()
      const merge = yield* runGit(["merge-base", onto, commit])
      const base = yield* readLine(merge)
      const diff = yield* runGit(["diff", "--no-renames", "--name-only", "-z", base, commit, "--"])
      const changedFiles = yield* readEntries(diff)
      const { plan, packages, selection } = yield* planForDiff({
        base,
        head: commit,
        changedFiles,
        taskReads,
        taskSpecs,
        blobText
      })
      const rows = yield* Effect.forEach(
        commitReplayRows({ pull, commit, plan, runs }),
        (row) => readFailed({ plan, packages, row, specs: taskSpecs }),
        { concurrency: 1 }
      )
      return O.some({ pull, commit, runs, plan, rows, selection })
    }),
    { concurrency: 8 }
  )
  const evaluated = A.getSomes(perCommit)
  const rows = yield* resolveFlakes({ evaluated, taskReads, taskSpecs, blobText })
  // These suites used to share the plan job. A red job is a lead for a log review, not proof a caller failed.
  const omitted = A.filter(evaluated, (entry) => !entry.selection.savedCallers)
  const inline = A.filter(evaluated, (entry) => entry.selection.inline)
  const reds = (name: string) => (entries: ReadonlyArray<EvaluatedCommit>) =>
    A.map(
      A.filter(entries, (entry) =>
        A.some(
          entry.runs,
          (run) =>
            bareJobName(run.name) === name &&
            O.exists(run.conclusion, (result) => result === "failure" || result === "timed_out")
        )
      ),
      (entry) => `#${entry.pull}@${entry.commit}`
    )
  const planReds = reds("The plan of this run")(omitted)
  const domainReds = reds("Domain verification")(inline)
  yield* Console.log(
    `Saved callers: ${omitted.length} omitted, ${planReds.length} red plans to inspect: ${A.join(planReds, ", ")}`
  )
  yield* Console.log(
    `Domain verification: ${inline.length} moved inline, ${domainReds.length} historical failures to inspect: ${A.join(domainReds, ", ")}`
  )
  const lines = replayLines(rows)
  const span = O.match(O.all([A.last(merges), A.head(merges)]), {
    onNone: () => "",
    onSome: ([first, latest]) =>
      first.pull === latest.pull ? ` (#${first.pull})` : ` (#${first.pull} to #${latest.pull})`
  })
  yield* Console.log(
    `check:replay: ${merges.length} merged pull requests${span}, ${commits.length} commits, ${evaluated.length} with checks; classified with the workspaces of each commit and its base as one graph, and today's turbo inputs.`
  )
  yield* Effect.forEach(lines, (line) => Console.log(`  ${replaySentence(line)}`), { concurrency: 1 })
  const misses = A.dedupe(A.flatMap(lines, (line) => [...line.skippedRed, ...line.partRed, ...line.partUnread]))
  yield* Console.log(
    A.isReadonlyArrayNonEmpty(misses)
      ? `check:replay: ${misses.length} commit${misses.length === 1 ? "" : "s"} to look at: a job the profile would skip was red there, or one it would run in part, at a task left out or not read.`
      : "check:replay: no job the profile would skip was red, and each it would run in part holds the task that failed."
  )
})
