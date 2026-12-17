/**
 * The knowledge model's sources as the model Worker chooses them from its settings: a Worker given no repository
 * reads nothing and says so, a deploy that plans the Worker with only the token and organization in its environment
 * reads nothing either, and a Worker given its repository without the organization it reads for fails at start. The
 * one thing not to break: a missing setting never makes a reader answer that nothing was found.
 *
 * @packageDocumentation
 */

import { it, layer } from "@effect/vitest"
import { assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import type * as Scope from "effect/Scope"

import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { PlanSteps } from "@inventory/knowledge-domain/WorkItem/PlanSteps.port"

import { KnowledgeSourcesFromSettings } from "../src/Knowledge.host.ts"

/** The sources read from `settings` as the Worker's environment. */
const sourcesWith = (settings: Record<string, string>) =>
  KnowledgeSourcesFromSettings.pipe(Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(settings))))

layer(sourcesWith({}))("a Worker given no GitHub repository", (it) => {
  it.effect(
    "reads no goal plan",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, PlanSteps> {
      const steps = yield* PlanSteps
      const exit = yield* Effect.exit(steps.list(OrganizationId.make("org_prairie")))
      assertSuccess(
        Exit.findDefect(exit),
        Invariant.make({ message: "PlanSteps.list: the model Worker reads no goal plan" })
      )
    })
  )
})

layer(
  sourcesWith({
    KNOWLEDGE_GITHUB_TOKEN: "example",
    KNOWLEDGE_GITHUB_ORGANIZATION: ""
  })
)("a deploy planning the Worker with the token and an organization not yet set in its own environment", (it) => {
  it.effect(
    "builds and reads no goal plan",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, PlanSteps> {
      const steps = yield* PlanSteps
      const exit = yield* Effect.exit(steps.list(OrganizationId.make("org_prairie")))
      assertSuccess(
        Exit.findDefect(exit),
        Invariant.make({ message: "PlanSteps.list: the model Worker reads no goal plan" })
      )
    })
  )
})

it.effect(
  "fails at start when the Worker is given its repository but no organization",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const exit = yield* Layer.build(
      sourcesWith({
        KNOWLEDGE_GITHUB_TOKEN: "example",
        KNOWLEDGE_GITHUB_OWNER: "beep-effect",
        KNOWLEDGE_GITHUB_REPO: "inventory-import"
      })
    ).pipe(Effect.exit)
    assertTrue(exit.pipe(Exit.hasDies))
  })
)
