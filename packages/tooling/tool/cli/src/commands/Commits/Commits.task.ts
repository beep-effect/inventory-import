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
import { refusalsOf, reportOf, stepsOf } from "./Commits.rules.ts"
import type { MessagedCommit } from "./Commits.schema.ts"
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
