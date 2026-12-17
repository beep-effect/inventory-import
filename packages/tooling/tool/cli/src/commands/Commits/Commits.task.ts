/**
 * `commits check`: every commit of a range, merges left out, read from `git log` with its message, its two trailers
 * and the paths it changed, its header parsed by commitlint's parser and judged by `refusalsOf`. Reads git, the
 * workspace list and the goals' plans; writes nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import parse from "@commitlint/parse"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { readLine } from "../../Text.schema.ts"
import { Runner } from "../Ci/Runner.service.ts"
import {
  advancesOfBranch,
  changeClassesOf,
  matchesQuery,
  mergeParentRange,
  preparedMessage,
  queriedCommitOf,
  refusalsOf,
  reportOf,
  rollupOf,
  stepsOf,
  trailerLinesOf
} from "./Commits.rules.ts"
import type { ChangeClass, MessagedCommit } from "./Commits.schema.ts"
import {
  ChangeClass as ChangeClassSchema,
  CheckPlaces,
  CommitHeader,
  CommitRecord,
  GoalPlan,
  QueriedCommit,
  QueryFilter,
  messagedFormat,
  readMessagedCommits,
  readRecordedCommits,
  recordedFormat
} from "./Commits.schema.ts"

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

/** Decodes an optional `--class` flag through `ChangeClass`, failing with `RepoError` on an unknown name. */
const decodeClassFilter = Effect.fnUntraced(function* (
  raw: O.Option<string>
): Effect.fn.Return<O.Option<ChangeClass>, RepoError> {
  if (O.isNone(raw)) return O.none()
  if (S.is(ChangeClassSchema)(raw.value)) return O.some(raw.value)
  return yield* RepoError.make({
    path: "--class",
    message: `\`${raw.value}\` is not one of ${A.join(ChangeClassSchema.literals, ", ")}`
  })
})

/** Builds the `git log` arguments for `commits query`. */
const queryLogArgs = (input: {
  readonly range: O.Option<string>
  readonly since: O.Option<string>
  readonly until: O.Option<string>
  readonly maxCount: O.Option<number>
}): ReadonlyArray<string> => [
  "log",
  "-z",
  "--no-merges",
  "--no-renames",
  recordedFormat,
  "--name-only",
  ...O.match(input.since, { onNone: () => [], onSome: (date) => [`--since=${date}`] }),
  ...O.match(input.until, { onNone: () => [], onSome: (date) => [`--until=${date}`] }),
  ...O.match(input.maxCount, { onNone: () => [], onSome: (count) => [`--max-count=${count}`] }),
  O.getOrElse(input.range, () => "HEAD"),
  "--"
]

/** Whether any post-log commit filter is active in `filter`. */
const hasQueryFilter = (filter: QueryFilter): boolean =>
  O.isSome(filter.changeClass) || O.isSome(filter.scope) || O.isSome(filter.goal) || O.isSome(filter.type)

/**
 * Queries git history and encodes each matching commit as one JSON line, reading old commits through the same alias
 * table and path-class derivation as new ones.
 *
 * @category programs
 */
export const query = Effect.fn("Commits.query")(function* (input: {
  readonly range: O.Option<string>
  readonly changeClass: O.Option<string>
  readonly scope: O.Option<string>
  readonly goal: O.Option<string>
  readonly type: O.Option<string>
  readonly since: O.Option<string>
  readonly until: O.Option<string>
  readonly limit: O.Option<number>
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const repo = yield* Repo
  const changeClass = yield* decodeClassFilter(input.changeClass)
  const filter = QueryFilter.make({ changeClass, scope: input.scope, goal: input.goal, type: input.type })
  const args = queryLogArgs({
    range: input.range,
    since: input.since,
    until: input.until,
    maxCount: hasQueryFilter(filter) ? O.none() : input.limit
  })
  const listed = yield* repo.run("git", args)
  if (listed.code !== 0) {
    const said = yield* readLine(listed.stderr)
    return yield* RepoError.make({
      path: O.getOrElse(input.range, () => "HEAD"),
      message: `git could not query commits: ${said}`
    })
  }
  const recorded = yield* readRecordedCommits(listed.stdout)
  const matched = A.filter(A.map(recorded, queriedCommitOf), (commit) => matchesQuery({ commit, filter }))
  const limited = O.match(input.limit, { onNone: () => matched, onSome: (count) => A.take(matched, count) })
  const encoded = yield* Effect.forEach(
    limited,
    (commit) =>
      QueriedCommit.FromJson.encodeEffect(commit).pipe(
        Effect.mapError((cause) => RepoError.make({ path: commit.commit, message: cause.message }))
      ),
    { concurrency: 4 }
  )
  return A.map(encoded, out)
})

/**
 * Rolls up the `Change-Class` and `Advances` trailers of every non-merge commit in `range`.
 *
 * @category programs
 */
export const rollupRange = Effect.fn("Commits.rollupRange")(function* (
  range: string
): Effect.fn.Return<CommitRecord, RepoError, Repo> {
  const repo = yield* Repo
  const listed = yield* repo.run("git", [
    "log",
    "-z",
    "--no-merges",
    "--no-renames",
    recordedFormat,
    "--name-only",
    range,
    "--"
  ])
  if (listed.code !== 0) {
    const said = yield* readLine(listed.stderr)
    return yield* RepoError.make({ path: range, message: `git could not list ${range}: ${said}` })
  }
  const recorded = yield* readRecordedCommits(listed.stdout)
  return rollupOf(recorded)
})

/** Reads the rolled-up `CommitRecord` for a single commit (two-parent merge via `p1..p2`, or single commit). */
const recordOfCommit = Effect.fnUntraced(function* (commit: string): Effect.fn.Return<CommitRecord, RepoError, Repo> {
  const repo = yield* Repo
  const parents = yield* repo.run("git", ["rev-list", "--parents", "-n", "1", commit])
  if (parents.code !== 0) {
    const said = yield* readLine(parents.stderr)
    return yield* RepoError.make({ path: commit, message: `git could not inspect ${commit}: ${said}` })
  }
  const range = mergeParentRange(parents.stdout)
  if (O.isSome(range)) return yield* rollupRange(range.value)
  const single = yield* repo.run("git", [
    "log",
    "-z",
    "-n",
    "1",
    "--no-renames",
    recordedFormat,
    "--name-only",
    commit,
    "--"
  ])
  if (single.code !== 0) {
    const said = yield* readLine(single.stderr)
    return yield* RepoError.make({ path: commit, message: `git could not read ${commit}: ${said}` })
  }
  const recorded = yield* readRecordedCommits(single.stdout)
  return rollupOf(recorded)
})

/**
 * Reads the rolled-up trailer record for a commit (default `HEAD`): for a two-parent merge commit, rolls up the
 * non-merge commits reachable from its second parent excluding its first (`p1..p2`), avoiding double-counting nested
 * merges. Prints JSON by default, or git trailer lines with `trailers: true`.
 *
 * @category programs
 */
export const record = Effect.fn("Commits.record")(function* (input: {
  readonly commit: O.Option<string>
  readonly trailers: boolean
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const target = O.getOrElse(input.commit, () => "HEAD")
  const repo = yield* Repo
  const note = yield* repo.run("git", ["notes", "--ref=commit-record", "show", "--", target])
  const stored = note.code === 0 ? CommitRecord.FromJson.decodeOption(note.stdout) : O.none()
  const rolled = O.isSome(stored) ? stored.value : yield* recordOfCommit(target)
  if (input.trailers) return A.map(trailerLinesOf(rolled), out)
  const json = yield* CommitRecord.FromJson.encodeEffect(rolled).pipe(
    Effect.mapError((cause) => RepoError.make({ path: target, message: cause.message }))
  )
  return [out(json)]
})

/** Run one notes operation, stopping before publication if Git refused it. */
const notesGit = Effect.fnUntraced(function* (args: ReadonlyArray<string>): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const result = yield* repo.run("git", args)
  if (result.code !== 0) {
    const message = yield* readLine(result.stderr)
    return yield* RepoError.make({ path: "refs/notes/commit-record", message })
  }
  return result.stdout
})

/**
 * Fill missing first-parent merge notes, oldest first. A later run catches up after skipped pushes
 * without replacing a record that was written under an earlier vocabulary.
 *
 * @category programs
 */
export const notes = Effect.fn("Commits.notes")(function* (): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const shallow = yield* notesGit(["rev-parse", "--is-shallow-repository"])
  if (Str.trim(shallow) !== "false")
    return yield* RepoError.make({ path: "HEAD", message: "Fetch full history before recording merges" })
  const listed = yield* notesGit(["notes", "--ref=commit-record", "list"])
  const merges = yield* notesGit(["rev-list", "--first-parent", "--merges", "--reverse", "HEAD"])
  const existing = HashSet.fromIterable(
    A.getSomes(A.map(Str.split("\n")(listed), (row) => A.get(Str.split(" ")(row), 1)))
  )
  const missing = A.filter(Str.split("\n")(merges), (sha) => Str.isNonEmpty(sha) && !HashSet.has(existing, sha))
  yield* Effect.forEach(
    missing,
    Effect.fnUntraced(function* (sha: string): Effect.fn.Return<void, RepoError, Repo> {
      const value = yield* recordOfCommit(sha)
      const json = yield* CommitRecord.FromJson.encodeEffect(value).pipe(
        Effect.mapError((cause) => RepoError.make({ path: sha, message: cause.message }))
      )
      yield* notesGit(["notes", "--ref=commit-record", "add", "-m", json, sha])
    }),
    { concurrency: 1, discard: true }
  )
  return [out(`Recorded ${A.length(missing)} merges in refs/notes/commit-record`)]
})
