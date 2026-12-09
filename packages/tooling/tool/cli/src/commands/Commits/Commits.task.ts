/**
 * `commits check`: every commit of a range, merges left out, read from `git log` with its message, its two trailers
 * and the paths it changed, its header parsed by commitlint's parser and judged by `refusalsOf`. Reads git, the
 * workspace list and the goals' plans; writes nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

import parse from "@commitlint/parse"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { readLine } from "../../Text.schema.ts"
import { Runner } from "../Ci/Runner.service.ts"
import { advancesOfBranch, changeClassesOf, preparedMessage, refusalsOf, reportOf, stepsOf } from "./Commits.rules.ts"
import type { ChangeClass, MessagedCommit } from "./Commits.schema.ts"
import { CheckPlaces, CommitHeader, GoalPlan, messagedFormat, readMessagedCommits } from "./Commits.schema.ts"

/** The header commitlint's parser reads from a message; a message it cannot read has no type and no scope. */
const parsedHeaderOf = Effect.fnUntraced(function* (commit: MessagedCommit): Effect.fn.Return<CommitHeader> {
  const subject = O.getOrElse(A.head(Str.split("\n")(commit.message)), () => "")
  const parsed = yield* Effect.tryPromise({
    try: () => parse(commit.message),
    catch: () => RepoError.make({ path: commit.commit, message: `commitlint could not read ${commit.commit}` })
  }).pipe(Effect.option)
  return CommitHeader.make({
    type: O.flatMap(parsed, (one) => O.fromNullishOr(one.type)),
    scope: O.flatMap(parsed, (one) => O.filter(O.fromNullishOr(one.scope), Str.isNonEmpty)),
    subject
  })
})

/** The names of the folders in a folder of the repository, none when it is missing. */
const foldersOf = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<ReadonlyArray<string>, never, Repo> {
  const repo = yield* Repo
  const entries = yield* repo.entries(repo.join(repo.root, dir)).pipe(Effect.orElseSucceed(() => []))
  return A.map(
    A.filter(entries, (entry) => entry.directory),
    (entry) => entry.name
  )
})

/** What a scope may name and what an `Advances` trailer may point at, read from the workspaces and the packets. */
const placesHere = Effect.fnUntraced(function* (): Effect.fn.Return<CheckPlaces, RepoError, Repo> {
  const repo = yield* Repo
  const workspaces = yield* repo.workspaces
  const names = A.getSomes(
    A.map(workspaces, (workspace) =>
      O.map(workspace.manifest.name, (name) => O.getOrElse(A.last(Str.split("/")(name)), () => name))
    )
  )
  const goalSlugs = yield* foldersOf("goals")
  const explorations = yield* foldersOf("explorations")
  const goals = yield* Effect.forEach(
    goalSlugs,
    (slug) =>
      repo.text(repo.join(repo.root, "goals", slug, "PLAN.md")).pipe(
        Effect.orElseSucceed(() => ""),
        Effect.map((plan) => GoalPlan.make({ slug, steps: stepsOf(plan) }))
      ),
    { concurrency: 8 }
  )
  return CheckPlaces.make({
    places: [...names, "scratch", "repo"],
    explorations,
    goals
  })
})

/** The lines for one commit: one that it passes, or one naming it and one for each thing wrong with it. */
const linesOf = (input: {
  readonly commit: MessagedCommit
  readonly header: CommitHeader
  readonly refusals: ReadonlyArray<string>
}): ReadonlyArray<Line> => {
  const named = `${Str.slice(0, 9)(input.commit.commit)} ${input.header.subject}`
  return A.isReadonlyArrayEmpty(input.refusals)
    ? [out(`${named}: passes`)]
    : [err(named), ...A.map(input.refusals, (refusal) => err(`  - ${refusal}`))]
}

/**
 * The check of every commit of `range` (`origin/main..HEAD`), merges left out: a line for each commit that passes,
 * and for each that does not, a line naming it and one for each thing wrong with it.
 *
 * @category programs
 */
export const check = Effect.fn("Commits.check")(function* (input: {
  readonly range: string
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const repo = yield* Repo
  const listed = yield* repo.run("git", [
    "log",
    "-z",
    "--no-merges",
    "--no-renames",
    messagedFormat,
    "--name-only",
    input.range,
    "--"
  ])
  if (listed.code !== 0) {
    const said = yield* readLine(listed.stderr)
    return yield* RepoError.make({
      path: input.range,
      message: `git could not list the commits of ${input.range}: ${said}`
    })
  }
  const commits = yield* readMessagedCommits(listed.stdout)
  const places = yield* placesHere()
  const lines = yield* Effect.forEach(
    commits,
    (commit) =>
      Effect.map(parsedHeaderOf(commit), (header) =>
        linesOf({ commit, header, refusals: refusalsOf({ commit, header, places }) })
      ),
    { concurrency: 4 }
  )
  const refused = A.length(A.filter(lines, (one) => A.some(one, (line) => line.to === "Err")))
  return [...A.flatten(lines), out(`commits check ${input.range}: ${A.length(commits)} commits, ${refused} refused`)]
})

/**
 * The check of `range`, written to the run's summary as a report, which never fails: how CI runs it on the commits a
 * pull request adds while the check reports and does not yet enforce.
 *
 * @category programs
 */
export const report = Effect.fn("Commits.report")(function* (input: {
  readonly range: string
}): Effect.fn.Return<void, RepoError, Repo | Runner> {
  const lines = yield* check(input)
  const runner = yield* Runner
  yield* runner.summary(reportOf({ range: input.range, lines }))
})

/** Commit message sources that carry an existing or generated message we leave untouched. */
const skippedSources: ReadonlyArray<string> = ["merge", "squash", "commit"]

/** The change classes of the currently staged paths, empty when git cannot list them. */
const stagedClasses = Effect.fnUntraced(function* (): Effect.fn.Return<ReadonlyArray<ChangeClass>, RepoError, Repo> {
  const repo = yield* Repo
  const staged = yield* repo.run("git", ["diff", "--cached", "--name-only", "-z"])
  const paths = staged.code === 0 ? A.filter(Str.split("\u0000")(staged.stdout), Str.isNonEmpty) : []
  return changeClassesOf(paths)
})

/** The `Advances` trailer value implied by the current branch, none on detached HEAD or non-goal branches. */
const branchAdvances = Effect.fnUntraced(function* (): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
  const repo = yield* Repo
  const branchRun = yield* repo.run("git", ["symbolic-ref", "--short", "HEAD"])
  if (branchRun.code !== 0) return O.none()
  const goalSlugs = yield* foldersOf("goals")
  return advancesOfBranch({ branch: Str.trim(branchRun.stdout), goals: goalSlugs })
})

/**
 * Pre-fills a commit message file with `Change-Class:` derived from the staged paths and `Advances:` from a goal
 * branch (`<goal>/...`), leaving any trailer already written untouched. Leaves merge, squash and amend messages
 * alone.
 *
 * @category programs
 */
export const prepare = Effect.fn("Commits.prepare")(function* (input: {
  readonly file: string
  readonly source: O.Option<string>
}): Effect.fn.Return<void, RepoError, Repo> {
  if (O.exists(input.source, (one) => A.contains(skippedSources, one))) return
  const repo = yield* Repo
  const file = repo.resolve(input.file)
  if (!(yield* repo.exists(file))) return
  const classes = yield* stagedClasses()
  const advances = yield* branchAdvances()
  if (A.isReadonlyArrayEmpty(classes) && O.isNone(advances)) return
  const current = yield* repo.text(file)
  const next = preparedMessage({ message: current, classes, advances })
  if (next !== current) yield* repo.write(file, next)
})
