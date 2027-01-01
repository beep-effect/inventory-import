/**
 * What the tests of the `ci` steps, of `ci census` and of `ci census-pulls` share: a stand-in for the steps' GitHub
 * that answers only what a test gives it, keeps each write when the test asks it to and dies on anything else, the
 * runs and jobs of `ci.yml` as GitHub lists them, and the pull requests the census reads.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { Conclusion } from "../../src/commands/Ci/Census.schema.ts"
import { WorkflowJob, WorkflowRun } from "../../src/commands/Ci/Census.schema.ts"
import { pullRequestRead } from "../../src/commands/Ci/CensusPulls.rules.ts"
import type { PullRequestRead } from "../../src/commands/Ci/CensusPulls.schema.ts"
import { FilesPage, PageInfo, PullRequestNode } from "../../src/commands/Ci/CensusPulls.schema.ts"
import { CoreQuota } from "../../src/commands/Ci/CensusQuota.schema.ts"
import type { CiGitHubShape } from "../../src/commands/Ci/CiGitHub.service.ts"

/** The stand-in was asked what the test gave it no answer for: a defect with a tag. */
class Unexpected extends S.TaggedError<Unexpected, { readonly brand: unique symbol }>()("Unexpected", {
  message: S.String
}) {}

/** The instant an ISO 8601 text names, in UTC. */
export const at = (iso: string): DateTime.Utc => DateTime.makeUnsafe(iso)

/** A quota with far more left than any test's census needs. */
const plentyLeft = CoreQuota.make({ limit: 5000, remaining: 5000, resetsAt: at("2026-12-02T01:00:00Z") })

/** An answer the test did not give: the call dies, naming it. */
const dies = (name: string) => () => Effect.die(Unexpected.make({ message: `${name} was not expected` }))

/**
 * A GitHub for the `ci` steps that answers only what the test gives it, with plenty of its quota left and a count
 * of no runs in any window. A write the test gives no answer for is handed to `kept` as a line, when the test keeps
 * writes, and dies otherwise; so does any read it gives none for.
 */
export const ciGitHubStandIn = (input: {
  readonly given: Partial<CiGitHubShape>
  readonly kept: O.Option<(said: string) => Effect.Effect<void>>
}): CiGitHubShape => {
  const { given, kept } = input
  const answer =
    <K extends keyof CiGitHubShape>(key: K) =>
    (otherwise: CiGitHubShape[K]): CiGitHubShape[K] =>
      O.getOrElse(O.fromUndefinedOr(given[key]), () => otherwise)
  const write = <Asked>(said: { readonly name: string; readonly line: (asked: Asked) => string }) =>
    O.match(kept, {
      onNone: () => dies(said.name),
      onSome: (keep) => (asked: Asked) => keep(said.line(asked))
    })
  const passingPushHeads: CiGitHubShape["passingPushHeads"] = answer("passingPushHeads")(dies("passingPushHeads"))
  const greenNightHead: CiGitHubShape["greenNightHead"] = answer("greenNightHead")(dies("greenNightHead"))
  const pullRequestLabels: CiGitHubShape["pullRequestLabels"] = answer("pullRequestLabels")(dies("pullRequestLabels"))
  const addLabels: CiGitHubShape["addLabels"] = answer("addLabels")(
    write({
      name: "addLabels",
      line: (change) => `add labels [${A.join(change.labels, ", ")}] to #${change.number} in ${change.repository}`
    })
  )
  const removeLabel: CiGitHubShape["removeLabel"] = answer("removeLabel")(
    write({
      name: "removeLabel",
      line: (removal) => `remove label ${removal.label} from #${removal.number} in ${removal.repository}`
    })
  )
  const comments: CiGitHubShape["comments"] = answer("comments")(dies("comments"))
  const editComment: CiGitHubShape["editComment"] = answer("editComment")(
    write({ name: "editComment", line: (edit) => `edit ${edit.id} in ${edit.repository}: ${edit.body}` })
  )
  const addComment: CiGitHubShape["addComment"] = answer("addComment")(
    write({
      name: "addComment",
      line: (comment) => `comment on #${comment.number} in ${comment.repository}: ${comment.body}`
    })
  )
  const openWithLabel: CiGitHubShape["openWithLabel"] = answer("openWithLabel")(dies("openWithLabel"))
  const closeIssue: CiGitHubShape["closeIssue"] = answer("closeIssue")(
    write({ name: "closeIssue", line: (issue) => `close #${issue.number} in ${issue.repository}` })
  )
  const openIssue: CiGitHubShape["openIssue"] = answer("openIssue")(
    write({
      name: "openIssue",
      line: (issue) => `open "${issue.title}" labelled ${issue.label} in ${issue.repository}: ${issue.body}`
    })
  )
  const repository: CiGitHubShape["repository"] = answer("repository")(dies("repository")())
  const runsIn: CiGitHubShape["runsIn"] = answer("runsIn")(dies("runsIn"))
  const pushedCommits: CiGitHubShape["pushedCommits"] = answer("pushedCommits")(() => Effect.succeed(A.empty<string>()))
  const runsCount: CiGitHubShape["runsCount"] = answer("runsCount")(() => Effect.succeed(0))
  const jobsOf: CiGitHubShape["jobsOf"] = answer("jobsOf")(dies("jobsOf"))
  const attemptJobs: CiGitHubShape["attemptJobs"] = answer("attemptJobs")(dies("attemptJobs"))
  const jobAnnotations: CiGitHubShape["jobAnnotations"] = answer("jobAnnotations")(dies("jobAnnotations"))
  const coreQuota: CiGitHubShape["coreQuota"] = answer("coreQuota")(Effect.succeed(plentyLeft))
  return {
    passingPushHeads,
    greenNightHead,
    pullRequestLabels,
    addLabels,
    removeLabel,
    comments,
    editComment,
    addComment,
    openWithLabel,
    openIssue,
    closeIssue,
    repository,
    runsIn,
    pushedCommits,
    runsCount,
    jobsOf,
    attemptJobs,
    jobAnnotations,
    coreQuota
  }
}

/** A run of `ci.yml` made at `made`, a first attempt of a pull request that passed unless the test says otherwise. */
export const runOf = (fields: {
  readonly id: number
  readonly made: string
  readonly event?: string
  readonly conclusion?: Conclusion
  readonly branch?: string
  readonly commit?: string
  readonly attempt?: number
}): WorkflowRun =>
  WorkflowRun.make({
    id: fields.id,
    event: O.getOrElse(O.fromUndefinedOr(fields.event), () => "pull_request"),
    conclusion: O.fromUndefinedOr(fields.conclusion).pipe(
      O.getOrElse((): Conclusion => "success"),
      O.some
    ),
    head_branch: O.fromUndefinedOr(fields.branch),
    head_sha: O.fromUndefinedOr(fields.commit),
    run_attempt: O.getOrElse(O.fromUndefinedOr(fields.attempt), () => 1),
    created_at: at(fields.made)
  })

/**
 * A job made, started and completed at these times, which passed unless the test says otherwise. Made when it started
 * where the test names no time it was made, and at one fixed midnight where it names neither.
 */
export const jobOf = (fields: {
  readonly name: string
  readonly made?: string
  readonly started?: string
  readonly completed?: string
  readonly conclusion?: Conclusion
  readonly begun?: boolean
}): WorkflowJob =>
  WorkflowJob.make({
    name: fields.name,
    began_step: O.fromUndefinedOr(fields.begun),
    conclusion: O.fromUndefinedOr(fields.conclusion).pipe(
      O.getOrElse((): Conclusion => "success"),
      O.some
    ),
    created_at: O.fromUndefinedOr(fields.made).pipe(
      O.orElse(() => O.fromUndefinedOr(fields.started)),
      O.getOrElse(() => "2026-12-01T00:00:00Z"),
      at
    ),
    started_at: O.map(O.fromUndefinedOr(fields.started), at),
    completed_at: O.map(O.fromUndefinedOr(fields.completed), at)
  })

/**
 * A pull request as the census reads it: on `branch` (`topic` unless the test says otherwise) into `into` (`main`), opened at `opened`
 * (the last day of November unless it says otherwise), closed and merged when the test says so, with these paths
 * (one source file unless it says otherwise) and a count of its files that is the paths' own unless the test gives one.
 * A merged one's commit is `merge-<number>`.
 */
export const pullOf = (fields: {
  readonly number: number
  readonly branch?: string
  readonly into?: string
  readonly opened?: string
  readonly closed?: string
  readonly merged?: string
  readonly paths?: ReadonlyArray<string>
  readonly fileCount?: number
}): PullRequestRead => {
  const paths = O.getOrElse(O.fromUndefinedOr(fields.paths), () => ["src/a.ts"])
  const opened = O.fromUndefinedOr(fields.opened).pipe(
    O.getOrElse(() => "2026-11-30T00:00:00Z"),
    at
  )
  const files = FilesPage.make({
    totalCount: O.getOrElse(O.fromUndefinedOr(fields.fileCount), () => paths.length),
    pageInfo: PageInfo.make({ hasNextPage: false, endCursor: O.none() }),
    nodes: A.empty()
  })
  const node = PullRequestNode.make({
    number: fields.number,
    headRefName: O.getOrElse(O.fromUndefinedOr(fields.branch), () => "topic"),
    baseRefName: O.getOrElse(O.fromUndefinedOr(fields.into), () => "main"),
    createdAt: opened,
    updatedAt: opened,
    closedAt: O.map(O.fromUndefinedOr(fields.closed), at),
    mergedAt: O.map(O.fromUndefinedOr(fields.merged), at),
    mergeCommit: O.map(O.fromUndefinedOr(fields.merged), () => ({ oid: `merge-${fields.number}` })),
    files: O.some(files)
  })
  return pullRequestRead({ node, paths })
}

/**
 * A merged pull request on `topic-<number>`, opened at midnight on the first of December and merged at `merged` (noon
 * that day unless the test says otherwise), with the paths given, all of them read unless the test gives a count.
 */
export const mergedPullOf = (fields: {
  readonly number: number
  readonly paths: ReadonlyArray<string>
  readonly into?: string
  readonly merged?: string
  readonly fileCount?: number
}): PullRequestRead => {
  const merged = O.getOrElse(O.fromUndefinedOr(fields.merged), () => "2026-12-01T12:00:00Z")
  return pullOf({ ...fields, branch: `topic-${fields.number}`, opened: "2026-12-01T00:00:00Z", closed: merged, merged })
}
