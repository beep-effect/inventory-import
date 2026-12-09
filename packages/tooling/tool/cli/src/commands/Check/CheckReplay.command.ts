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

import { RepoError } from "../../Cli.errors.ts"
import { readPullMerges } from "../../GitAnswer.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { readEntries, readLine, readLines } from "../../Text.schema.ts"
import { gitBlob, lockAt, packagesAt } from "./CheckChange.task.ts"
import { profileFacts } from "./CheckProfile.command.ts"
import {
  LockReach,
  ProfileInput,
  ProfileJob,
  changeProfile,
  lockfile,
  skipsWork,
  unionPackages
} from "./CheckProfile.schema.ts"
import type { CheckRun } from "./CheckReplay.schema.ts"
import { CheckRunsPage, ReplayRow, lastConclusion, replayLines, replaySentence } from "./CheckReplay.schema.ts"
import { lockReach } from "./LockReach.rules.ts"

/**
 * Classifies each merged pull request, or the latest `last` of them, and prints one line a job, then the pull
 * requests to look at.
 *
 * @category programs
 */
export const checkReplay = Effect.fn("Check.replay")(function* (options: {
  readonly last: O.Option<number>
}): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const git = Effect.fnUntraced(function* (args: ReadonlyArray<string>): Effect.fn.Return<string, RepoError> {
    const answer = yield* repo.run("git", args)
    if (answer.code !== 0) return yield* RepoError.make({ path: "git", message: answer.stderr })
    return answer.stdout
  })
  const log = yield* git(["log", "origin/main", "--first-parent", "--merges", "--format=%H %P %s"])
  const every = yield* readPullMerges(log)
  const merges = O.match(options.last, { onNone: () => every, onSome: (count) => A.take(every, count) })
  const { taskReads } = yield* profileFacts()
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
      RepoError
    > {
      const listed = yield* git(["rev-list", `${onto}..${head}`])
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
    Effect.fnUntraced(function* ({ pull, onto, commit }): Effect.fn.Return<ReadonlyArray<ReplayRow>, RepoError> {
      const runs = yield* checkRunsOf({ pull, commit })
      if (!A.isReadonlyArrayNonEmpty(runs)) return A.empty<ReplayRow>()
      const merge = yield* git(["merge-base", onto, commit])
      const base = yield* readLine(merge)
      const diff = yield* git(["diff", "--name-only", "-z", base, commit, "--"])
      const changedFiles = yield* readEntries(diff)
      const atCommit = yield* packagesAt({ rev: commit, blobText }).pipe(Effect.provideService(Repo, repo))
      const atBase = yield* packagesAt({ rev: base, blobText }).pipe(Effect.provideService(Repo, repo))
      const packages = unionPackages(atCommit, atBase)
      const lockChanged = A.contains(changedFiles, lockfile)
      const before = lockChanged ? yield* lockAt(base).pipe(Effect.provideService(Repo, repo)) : O.none()
      const after = lockChanged ? yield* lockAt(commit).pipe(Effect.provideService(Repo, repo)) : O.none()
      const lock = lockChanged ? lockReach({ before, after }) : LockReach.cases.NotRead.make({})
      return A.map(ProfileJob.literals, (job) => {
        const profile = changeProfile(ProfileInput.make({ job, base, packages, taskReads, changedFiles, lock }))
        return ReplayRow.make({
          pull,
          commit,
          job,
          skips: skipsWork(profile),
          conclusion: lastConclusion({ runs, job })
        })
      })
    }),
    { concurrency: 8 }
  )
  const rows = A.flatten(perCommit)
  const lines = replayLines(rows)
  const span = O.match(O.all([A.last(merges), A.head(merges)]), {
    onNone: () => "",
    onSome: ([first, latest]) => ` (#${first.pull} to #${latest.pull})`
  })
  yield* Console.log(
    `check:replay: ${merges.length} merged pull requests${span}, ${commits.length} commits, ${A.dedupe(A.map(rows, (row) => row.commit)).length} with checks; classified with the workspaces of each commit and its base as one graph, and today's turbo inputs.`
  )
  yield* Effect.forEach(lines, (line) => Console.log(`  ${replaySentence(line)}`), { concurrency: 1 })
  const misses = A.dedupe(A.flatMap(lines, (line) => line.skippedRed))
  yield* Console.log(
    A.isReadonlyArrayNonEmpty(misses)
      ? `check:replay: ${misses.length} commit${misses.length === 1 ? "" : "s"} to look at: a job the profile would skip was red there.`
      : "check:replay: no job the profile would skip was red."
  )
})
