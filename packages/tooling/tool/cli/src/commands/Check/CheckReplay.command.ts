/**
 * `bun run beep check replay`: every commit of every pull request merged into main, classified by today's profile
 * and set beside how each job ended on it. Reads git for the changed files and GitHub for the checks; writes nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { readEntries, readLine, readLines } from "../../Text.schema.ts"
import { profileFacts } from "./CheckProfile.command.ts"
import { ProfileInput, ProfileJob, changeProfile, documentsOnly } from "./CheckProfile.schema.ts"
import { CheckRunsPage, ReplayRow, lastConclusion, replayLines, replaySentence } from "./CheckReplay.schema.ts"

/** One merge of a pull request on main: its number, the commit main was at, and the pull request's head. */
interface Merged {
  readonly pull: number
  readonly onto: string
  readonly head: string
}

/** A merge commit's line, `<commit> <first parent> <second parent> Merge pull request #<n> …`, as a merge. */
const mergedOf = (line: string): O.Option<Merged> =>
  O.flatMap(O.fromNullishOr(/^\S+ (\S+) (\S+) Merge pull request #(\d+) /.exec(line)), (found) =>
    O.all({
      pull: O.map(A.get(found, 3), Number),
      onto: A.get(found, 1),
      head: A.get(found, 2)
    })
  )

/** Classifies each merged pull request and prints one line a job, then the pull requests to look at. */
export const checkReplay = Effect.fn("Check.replay")(function* (): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const git = Effect.fnUntraced(function* (args: ReadonlyArray<string>): Effect.fn.Return<string, RepoError> {
    const answer = yield* repo.run("git", args)
    if (answer.code !== 0) return yield* RepoError.make({ path: "git", message: answer.stderr })
    return answer.stdout
  })
  const log = yield* git(["log", "origin/main", "--first-parent", "--merges", "--format=%H %P %s"])
  const logLines = yield* readLines(log)
  const merges = A.flatMap(logLines, (line) => O.toArray(mergedOf(line)))
  const facts = yield* profileFacts()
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
  const commits = A.flatten(perPull)
  const perCommit = yield* Effect.forEach(
    commits,
    Effect.fnUntraced(function* ({ pull, onto, commit }): Effect.fn.Return<ReadonlyArray<ReplayRow>, RepoError> {
      const answer = yield* repo.run("gh", [
        "api",
        "--paginate",
        "--slurp",
        `repos/{owner}/{repo}/commits/${commit}/check-runs?per_page=100`
      ])
      if (answer.code !== 0) return yield* RepoError.make({ path: `#${pull}`, message: answer.stderr })
      const pages = yield* S.decodeEffect(CheckRunsPage.pipe(S.Array, S.fromJsonString))(answer.stdout).pipe(
        Effect.mapError((cause) => RepoError.make({ path: `#${pull}`, message: cause.message }))
      )
      const runs = A.flatMap(pages, (page) => page.check_runs)
      if (!A.isReadonlyArrayNonEmpty(runs)) return A.empty<ReplayRow>()
      const merge = yield* git(["merge-base", onto, commit])
      const base = yield* readLine(merge)
      const diff = yield* git(["diff", "--name-only", "-z", base, commit, "--"])
      const changedFiles = yield* readEntries(diff)
      return A.map(ProfileJob.literals, (job) => {
        const profile = changeProfile(ProfileInput.make({ job, base, ...facts, changedFiles }))
        return ReplayRow.make({
          pull,
          commit,
          job,
          skips: !profile.run || (job === "rest" && documentsOnly(profile)),
          conclusion: lastConclusion({ runs, job })
        })
      })
    }),
    { concurrency: 8 }
  )
  const rows = A.flatten(perCommit)
  const lines = replayLines(rows)
  yield* Console.log(
    `check:replay: ${merges.length} merged pull requests, ${commits.length} commits, ${A.dedupe(A.map(rows, (row) => row.commit)).length} with checks; classified with today's workspaces and turbo inputs.`
  )
  yield* Effect.forEach(lines, (line) => Console.log(`  ${replaySentence(line)}`), { concurrency: 1 })
  const misses = A.dedupe(A.flatMap(lines, (line) => line.skippedRed))
  yield* Console.log(
    A.isReadonlyArrayNonEmpty(misses)
      ? `check:replay: ${misses.length} commit${misses.length === 1 ? "" : "s"} to look at: a job the profile would skip was red there.`
      : "check:replay: no job the profile would skip was red."
  )
})
