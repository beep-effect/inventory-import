/**
 * `PlanSteps` on GitHub: the open numbered steps of every active goal's `PLAN.md`, read at the head of the knowledge
 * model's branch. A repository that could not be reached is a `StorageUnavailable`, never a plan with no open step.
 *
 * **Details**
 *
 * decision: 2026-12-17-the-model-worker-reads-github-for-evidence-and-plans
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as HttpClient from "effect/http/HttpClient"

import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"
import type { PlanStepsShape } from "@inventory/knowledge-domain/WorkItem/PlanSteps.port"
import { PlanSteps } from "@inventory/knowledge-domain/WorkItem/PlanSteps.port"

import { GitHubReads, GitHubReadsLive, unreadable } from "./internal/gitHubReads.ts"
import { GoalSlug, PlanStepRow, PlanTable, SpecStanding, SpecText } from "./internal/goalFiles.ts"

/**
 * `PlanSteps` over the knowledge model's GitHub repository (`KnowledgeGitHub`'s settings and an `HttpClient`).
 *
 * **Details**
 *
 * Three GitHub queries at one commit, the branch's head: the goals' folders, every goal's SPEC, and the plan of each
 * goal whose SPEC says `status: active`. A step is listed when its row of the plan's step table has a status other than
 * `done` or `dropped`, as a work item reference naming the goal and the step. A goal without a SPEC, a plan or a step
 * table lists nothing. Only the organization the repository belongs to reads it: any other organization lists no step.
 *
 * **Gotchas**
 *
 * A token missing from the settings fails the layer with a `ConfigError` at start.
 *
 * @category layers
 */
export const PlanStepsGitHub: Layer.Layer<PlanSteps, Config.ConfigError, HttpClient.HttpClient> = Layer.effect(
  PlanSteps,
  Effect.gen(function* () {
    const github = yield* GitHubReads
    const list: PlanStepsShape["list"] = Effect.fn("PlanSteps.list")(function* (organizationId): Effect.fn.Return<
      ReadonlyArray<WorkItemRef>,
      StorageUnavailable
    > {
      if (organizationId !== github.organizationId) return []
      const folders = yield* github.goalFolders
      const slugs = A.filter(folders.names, S.is(GoalSlug))
      const specs = yield* github.texts(A.map(slugs, (slug) => `${folders.commit}:goals/${slug}/SPEC.md`))
      const standings = yield* unreadable(
        Effect.forEach(specs, (spec) => spec.pipe(O.map(S.decodeEffect(SpecText)), Effect.transposeOption), {
          concurrency: 1
        })
      )
      const active = A.getSomes(
        A.zipWith(slugs, standings, (slug, standing) => standing.pipe(O.filter(SpecStanding.isActive), O.as(slug)))
      )
      const plans = yield* github.texts(A.map(active, (slug) => `${folders.commit}:goals/${slug}/PLAN.md`))
      const tables = yield* unreadable(
        Effect.forEach(plans, (plan) => plan.pipe(O.map(S.decodeEffect(PlanTable)), Effect.transposeOption), {
          concurrency: 1
        })
      )
      return A.flatten(
        A.zipWith(active, tables, (slug, table) =>
          table.pipe(
            O.toArray,
            A.flatten,
            A.filter(PlanStepRow.isOpen),
            A.map((row) => S.decodeOption(WorkItemRef)(`goals/${slug}#${row.step}`)),
            A.getSomes
          )
        )
      )
    })
    return PlanSteps.of({ list })
  })
).pipe(Layer.provide(GitHubReadsLive))
