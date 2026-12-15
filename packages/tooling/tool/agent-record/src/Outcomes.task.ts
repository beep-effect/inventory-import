/**
 * Read only an enrolled clone's first-parent history. A checkpoint acknowledges a stored row.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import type * as HttpClient from "effect/http/HttpClient"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { CheckRun, CommitId, Merge } from "@beep/agent-record-model/Outcome"

import { TransferStopped } from "./AgentRecordTool.errors.ts"
import type { EnrolledRepository, LocalEnrollment } from "./LocalEnrollment.schema.ts"
import { remote } from "./Transfer.task.ts"

type ProcessServices = ChildProcessSpawner.ChildProcessSpawner
type Failure = TransferStopped | PlatformError.PlatformError | S.SchemaError
const stopped = (reason: string) => TransferStopped.make({ reason })

/**
 * Read a local command’s text output and stop the outcome reader if the command fails.
 *
 * @category programs
 */
export const runOutcomeReader = Effect.fn("outcomes.run")(function* (input: {
  readonly cwd: string
  readonly program: string
  readonly args: ReadonlyArray<string>
}): Effect.fn.Return<string, PlatformError.PlatformError | TransferStopped, ProcessServices | Scope.Scope> {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const child = yield* spawner.spawn(
    ChildProcess.make(input.program, input.args, {
      cwd: input.cwd,
      stdin: "ignore",
      stderr: "ignore"
    })
  )
  const output = yield* child.stdout.pipe(Stream.decodeText(), Stream.mkString)
  if ((yield* child.exitCode) !== 0) return yield* stopped(`${input.program} could not read the enrolled repository.`)
  return Str.trim(output)
}, Effect.scoped)

const missing = (scope: string) => [{ name: `${scope}: checks unavailable`, conclusion: "Unknown" } as const]

const gitAt =
  (cwd: string) =>
  (...args: Array<string>) =>
    runOutcomeReader({ program: "git", cwd, args })

/**
 * Fetch and pin first-parent main after verifying the enrolled origin and its complete history.
 *
 * @category programs
 */
export const mainTip = Effect.fn("outcomes.mainTip")(function* (
  enrolled: EnrolledRepository
): Effect.fn.Return<CommitId, Failure, ProcessServices> {
  const git = gitAt(enrolled.clones[0])
  const repository = enrolled.repository
  const origin = yield* git("config", "--get", "remote.origin.url")
  if (
    !A.some(
      [`https://github.com/${repository}`, `git@github.com:${repository}`, `ssh://git@github.com/${repository}`],
      (url) => Str.toLowerCase(url) === Str.toLowerCase(Str.replace(/\.git$/, "")(origin))
    )
  )
    return yield* stopped("The enrolled clone's origin does not match its GitHub repository.")
  if ((yield* git("rev-parse", "--is-shallow-repository")) !== "false")
    return yield* stopped("Use a full clone for the outcome sweep.")
  yield* git("fetch", "--no-tags", "origin", "refs/heads/main:refs/remotes/origin/main")
  return yield* git("rev-parse", "refs/remotes/origin/main").pipe(Effect.flatMap(CommitId.decodeEffect))
})

/**
 * Read the merge outcome and the check runs used by the scheduled sweep.
 *
 * @category programs
 */
export const forgeFor = (enrolled: EnrolledRepository) => {
  const cwd = enrolled.clones[0]
  const repository = enrolled.repository
  const api = ({ endpoint, query }: { readonly endpoint: string; readonly query: string }) =>
    runOutcomeReader({
      cwd,
      program: "gh",
      args: ["api", "--hostname", "github.com", "--paginate", endpoint, "--jq", `${query} | @json`]
    }).pipe(Effect.map((text) => `[${A.join(A.filter(Str.split(text, "\n"), Str.isNonEmpty), ",")}]`))
  const checks = (scope: string) => (sha: string) =>
    api({
      endpoint: `repos/${repository}/commits/${sha}/check-runs?per_page=100&filter=all`,
      query:
        '.check_runs[] | {name, conclusion: ({success:"Success", failure:"Failure", timed_out:"Failure", action_required:"Failure", startup_failure:"Failure", cancelled:"Cancelled", skipped:"Skipped"}[.conclusion // ""] // "Unknown")}'
    }).pipe(
      Effect.flatMap(CheckRun.Collection.FromJson.decodeUnknownEffect),
      Effect.map((rows) =>
        A.isReadonlyArrayNonEmpty(rows)
          ? A.map(rows, (row) => ({ name: `${scope}: ${row.name}`, conclusion: row.conclusion }))
          : missing(scope)
      ),
      Effect.orElseSucceed(() => missing(scope))
    )
  const pullRequest = Effect.fn("outcomes.pullRequest")(function* (
    merge: CommitId
  ): Effect.fn.Return<Pick<Merge.Encoded, "pullRequest" | "checks">, Failure, ProcessServices> {
    const pr = yield* api({
      endpoint: `repos/${repository}/commits/${merge}/pulls?per_page=100`,
      query: `.[] | select(.merged_at != null and .base.ref == "main" and .merge_commit_sha == "${merge}") | [.number,.head.sha]`
    }).pipe(Effect.flatMap(S.decodeUnknownEffect(S.fromJsonString(S.Array(S.Tuple([S.Int, CommitId]))))), Effect.option)
    if (O.isNone(pr) || pr.value.length > 1) return { checks: missing("PR") }
    const linked = A.head(pr.value)
    if (O.isNone(linked)) return { checks: [] }
    const [number, head] = linked.value
    const runs = yield* checks("PR")(head)
    return { pullRequest: number, checks: runs }
  })
  const observe = Effect.fn("outcomes.observe")(function* (commit: {
    readonly merge: CommitId
    readonly mergedAt: string
  }): Effect.fn.Return<Merge, Failure, ProcessServices> {
    const pull = yield* pullRequest(commit.merge)
    const main = yield* checks("main")(commit.merge)
    return yield* Merge.decodeEffect({
      kind: "Merge",
      repository,
      ...commit,
      ...pull,
      checks: [...main, ...pull.checks]
    })
  })
  return { observe, mainChecks: checks("main") }
}

/**
 * Read only main's check runs for each commit, with the same conclusions used by the sweep.
 *
 * @category programs
 */
export const mainChecks = (enrolled: EnrolledRepository) => forgeFor(enrolled).mainChecks

const pendingHistory = Effect.fn("outcomes.pendingHistory")(function* (input: {
  readonly git: ReturnType<typeof gitAt>
  readonly previous: CommitId | null
  readonly tip: CommitId
}): Effect.fn.Return<ReadonlyArray<string>, Failure, ProcessServices> {
  const { git, previous, tip } = input
  if (previous === tip) return []
  const history = yield* git(
    "log",
    "--reverse",
    "--first-parent",
    "--format=%H%x09%cI%x09%P",
    previous === null ? tip : `${previous}..${tip}`
  )
  if (Str.isEmpty(history)) return yield* stopped("The checkpoint is outside first-parent main.")
  return Str.split(history, "\n")
})

const readCommit = Effect.fn("outcomes.readCommit")(function* (input: {
  readonly line: string
  readonly previous: CommitId | null
}): Effect.fn.Return<{ readonly merge: CommitId; readonly mergedAt: string }, Failure> {
  const [sha, mergedAt, parents = ""] = Str.split(input.line, "\t")
  if (mergedAt === undefined) return yield* stopped("Git did not return a commit timestamp.")
  const first = Str.isNonEmpty(parents) ? Str.split(parents, " ")[0] : null
  if (first !== input.previous) return yield* stopped("The checkpoint is outside first-parent main.")
  const merge = yield* CommitId.decodeEffect(sha)
  return { merge, mergedAt }
})

type RebuildClient = Effect.Success<ReturnType<typeof remote>>["rebuild"]

const sweepRepository = Effect.fn("outcomes.sweepRepository")(function* (input: {
  readonly enrolled: EnrolledRepository
  readonly client: RebuildClient
}): Effect.fn.Return<number, Failure, ProcessServices | HttpClient.HttpClient> {
  const { enrolled, client } = input
  const repository = enrolled.repository
  const git = gitAt(enrolled.clones[0])
  const { observe } = forgeFor(enrolled)
  const tip = yield* mainTip(enrolled)
  const checkpoint = yield* client
    .checkpoint({ query: { repository } })
    .pipe(Effect.mapError(() => stopped("Could not read the outcome checkpoint.")))
  const pending = yield* pendingHistory({ git, previous: checkpoint, tip })
  const { written } = yield* Effect.reduce(
    pending,
    () => ({ previous: checkpoint, written: 0 }),
    Effect.fnUntraced(function* (
      { previous, written },
      line
    ): Effect.fn.Return<{ readonly previous: CommitId | null; readonly written: number }, Failure, ProcessServices> {
      const commit = yield* readCommit({ line, previous })
      const payload = yield* observe(commit)
      const created = yield* client
        .record({ query: previous === null ? {} : { previous }, payload })
        .pipe(Effect.mapError(() => stopped("Could not confirm the outcome checkpoint. Run the sweep again.")))
      return { previous: commit.merge, written: written + (created ? 1 : 0) }
    })
  )
  return written
})

/**
 * Record each first-parent merge in order, advancing only after its write is acknowledged.
 *
 * @category programs
 */
export const sweep = Effect.fn("outcomes.sweep")(function* (input: {
  readonly enrollment: LocalEnrollment
  readonly url: string
}): Effect.fn.Return<string, Failure | Config.ConfigError, HttpClient.HttpClient | ProcessServices> {
  const credential = yield* Config.Redacted("AGENT_RECORD_REBUILD")
  const client = (yield* remote({ url: input.url, credential })).rebuild
  const written = yield* Effect.reduce(
    input.enrollment.repositories,
    () => 0,
    (total, enrolled) => Effect.map(sweepRepository({ enrolled, client }), (count) => total + count)
  )
  return written === 0 ? "No new outcome records." : `Recorded ${written} new merge outcome${written === 1 ? "" : "s"}.`
})
