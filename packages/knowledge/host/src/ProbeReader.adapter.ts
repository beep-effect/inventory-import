/**
 * `ProbeReader` on GitHub: each probe answered now from the knowledge model's repository, `Holds` or `Fails`, and
 * `NotChecked` when GitHub could not be reached or a check has not finished, so the recheck raises nothing on it.
 *
 * **Details**
 *
 * decision: 2026-12-17-the-model-worker-reads-github-for-evidence-and-plans
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as HttpClient from "effect/http/HttpClient"

import type { Conclusion } from "@inventory/knowledge-contract/values/Conclusion.value"
import { Probe } from "@inventory/knowledge-contract/values/Probe.value"
import type { ProbeAnswer } from "@inventory/knowledge-contract/values/ProbeAnswer.value"
import { ProbeResult } from "@inventory/knowledge-contract/values/ProbeResult.value"
import type { ProbeReaderShape } from "@inventory/knowledge-domain/WorkItem/ProbeReader.port"
import { ProbeReader } from "@inventory/knowledge-domain/WorkItem/ProbeReader.port"

import type { GitHubCheckRun, GitHubPullRequest } from "./internal/gitHubReads.ts"
import {
  GitHubCheckConclusion,
  GitHubCheckStatus,
  GitHubPullRequestState,
  GitHubReads,
  GitHubReadsLive,
  contentDigest,
  unreadable
} from "./internal/gitHubReads.ts"
import { Frontmatter, PlanStepRow, PlanTable, SpecStanding, SpecText } from "./internal/goalFiles.ts"

/** `Holds` when the condition held, `Fails` when it did not. */
const holdsWhen = (held: boolean): ProbeAnswer => (held ? "Holds" : "Fails")

/** A pull request's state in the probe's words: a closed one with a merge time is `Merged`. */
const stateOf = (pull: GitHubPullRequest): Probe.PullRequestState["is"] =>
  O.isSome(pull.merged_at)
    ? "Merged"
    : GitHubPullRequestState.match(pull.state, {
        open: (): Probe.PullRequestState["is"] => "Open",
        closed: (): Probe.PullRequestState["is"] => "Closed"
      })

/** A finished check run's conclusion in the probe's words, none for one the probe has no word for. */
const conclusionOf = (run: GitHubCheckRun): O.Option<Conclusion> =>
  O.flatMap(run.conclusion, (conclusion) =>
    GitHubCheckConclusion.match(conclusion, {
      success: () => O.some<Conclusion>("Success"),
      failure: () => O.some<Conclusion>("Failure"),
      cancelled: () => O.some<Conclusion>("Cancelled"),
      skipped: () => O.some<Conclusion>("Skipped"),
      neutral: () => O.none<Conclusion>(),
      timed_out: () => O.none<Conclusion>(),
      action_required: () => O.none<Conclusion>(),
      stale: () => O.none<Conclusion>(),
      startup_failure: () => O.none<Conclusion>()
    })
  )

/**
 * `ProbeReader` over the knowledge model's GitHub repository (`KnowledgeGitHub`'s settings and an `HttpClient`).
 *
 * **Details**
 *
 * - `PullRequestState`: the pull request's state now; `Fails` when the repository has no such pull request.
 * - `GoalDone`: the goal's SPEC and PLAN at the branch: `Holds` when the SPEC says `status: done`, no Acceptance box is
 *   unchecked and every step is `done` or `dropped`. GitHub alone cannot tell the goal's open pull requests or its
 *   evidence, which `bun run beep goals done` also reads.
 * - `CheckConclusion`: the latest run of the named check on the commit; `NotChecked` while it runs, `Fails` when there
 *   is none.
 * - `FileDigestAtHead`: the SHA-256 of the file's bytes at the branch; `Fails` when the file is gone.
 * - `DecisionAnswered`: `Holds` when the decision's frontmatter says `state: answered`.
 *
 * Every probe is answered, so `observe` is never none. A repository that could not be reached answers `NotChecked`
 * after one warning.
 *
 * **Gotchas**
 *
 * A token missing from the settings fails the layer with a `ConfigError` at start.
 *
 * @category layers
 */
export const ProbeReaderGitHub: Layer.Layer<ProbeReader, Config.ConfigError, HttpClient.HttpClient> = Layer.effect(
  ProbeReader,
  Effect.gen(function* () {
    const github = yield* GitHubReads
    const branch = github.branch
    const observe: ProbeReaderShape["observe"] = Effect.fn("ProbeReader.observe")(function* (probe): Effect.fn.Return<
      O.Option<ProbeResult>
    > {
      const asked = Probe.match(probe, {
        PullRequestState: (wanted) =>
          github.pullRequest(wanted.number).pipe(
            Effect.map((pull) =>
              pull.pipe(
                O.exists((found) => stateOf(found) === wanted.is),
                holdsWhen
              )
            )
          ),
        GoalDone: (wanted) =>
          github.texts([`${branch}:goals/${wanted.goal}/SPEC.md`, `${branch}:goals/${wanted.goal}/PLAN.md`]).pipe(
            Effect.flatMap((files) =>
              unreadable(
                Effect.all(
                  {
                    spec: A.get(files, 0).pipe(O.flatten, O.map(S.decodeEffect(SpecText)), Effect.transposeOption),
                    plan: A.get(files, 1).pipe(O.flatten, O.map(S.decodeEffect(PlanTable)), Effect.transposeOption)
                  },
                  { concurrency: 1 }
                )
              )
            ),
            Effect.map(({ plan, spec }) =>
              holdsWhen(
                O.exists(spec, SpecStanding.isDone) && !plan.pipe(O.toArray, A.flatten, A.some(PlanStepRow.isOpen))
              )
            )
          ),
        CheckConclusion: (wanted) =>
          github.latestCheckRuns({ commit: wanted.commit, check: wanted.check }).pipe(
            Effect.map((runs) =>
              O.match(A.head(runs), {
                onNone: (): ProbeAnswer => "Fails",
                onSome: (run): ProbeAnswer =>
                  GitHubCheckStatus.is.completed(run.status)
                    ? conclusionOf(run).pipe(O.contains(wanted.is), holdsWhen)
                    : "NotChecked"
              })
            )
          ),
        FileDigestAtHead: (wanted) =>
          github.file({ path: wanted.path, ref: branch }).pipe(
            Effect.map((bytes) =>
              bytes.pipe(
                O.exists((found) => contentDigest(found) === wanted.digest),
                holdsWhen
              )
            )
          ),
        DecisionAnswered: (wanted) =>
          github.file({ path: `${wanted.decision}.md`, ref: branch }).pipe(
            Effect.flatMap((bytes) =>
              bytes.pipe(
                O.map((found) => S.decodeEffect(Frontmatter)(new TextDecoder().decode(found))),
                Effect.transposeOption,
                unreadable
              )
            ),
            Effect.map((fields) =>
              fields.pipe(
                O.exists((found) => O.contains(R.get(found, "state"), "answered")),
                holdsWhen
              )
            )
          )
      })
      const answer = yield* asked.pipe(
        Effect.catchTag("StorageUnavailable", () => Effect.succeed<ProbeAnswer>("NotChecked"))
      )
      const at = yield* DateTime.now
      return O.some(ProbeResult.make({ probe, answer, at }))
    })
    return ProbeReader.of({ observe })
  })
).pipe(Layer.provide(GitHubReadsLive))
