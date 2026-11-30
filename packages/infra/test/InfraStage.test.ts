/**
 * The one service the stacks ask: it hands over the plan of the stage being deployed, and stops a deploy whose
 * stage is none of this app's before any resource is looked at. Also that both stacks load from the repository alone.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import type { Scope } from "effect/Scope"

import * as Alchemy from "alchemy"
import { AlchemyContext } from "alchemy/AlchemyContext"

import GitHubStack from "@beep/infra/GitHub"
import { InfraStage, NotOnThisMachine, StageNotDeployed } from "@beep/infra/InfraStage"
import InventoryStack from "@beep/infra/Inventory"
import InventoryDevStack from "@beep/infra/InventoryDev"
import { UnknownStage } from "@beep/infra/StagePlan"

/** What building the service gives for a stage of this name: its plan, or how the deploy stops. */
const built = (stage: string) =>
  InfraStage.layer.pipe(Layer.provide(Layer.succeed(Alchemy.Stage, stage)), Layer.build, Effect.exit)

/** What the local stack's plan is for a stage of this name, started by `alchemy dev` or by another command. */
const local: {
  (dev: boolean): (stage: string) => Effect.Effect<Exit.Exit<Effect.Success<typeof InfraStage.personal>>>
  (stage: string, dev: boolean): Effect.Effect<Exit.Exit<Effect.Success<typeof InfraStage.personal>>>
} = dual(2, (stage: string, dev: boolean) =>
  InfraStage.personal.pipe(
    Effect.provideService(Alchemy.Stage, stage),
    Effect.provideService(AlchemyContext, { dotAlchemy: ".alchemy", dev, adopt: false }),
    Effect.exit
  )
)

const notOnThisMachine = S.is(NotOnThisMachine)

const stoppedBy = <A, E>(exit: Exit.Exit<A, E>): unknown => {
  assertTrue(Exit.isFailure(exit), "Expected exit to be a failure")
  return Cause.squash(exit.cause)
}

describe("InfraStage", () => {
  it.effect(
    "gives a stack the plan of the stage being deployed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope> {
      const exit = yield* built("pr-42")
      assertTrue(Exit.isSuccess(exit), "Expected exit to be a success")
      const plan = Context.get(exit.value, InfraStage)
      expect([plan.kind, plan.address.at, plan.seeds]).toEqual(["preview", "workersDev", ["organizations", "accounts"]])
    })
  )

  it.effect(
    "stops a deploy with no --stage, which Alchemy names live_<user>",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope> {
      const exit = yield* built("live_ben")
      const stopped = stoppedBy(exit)
      assertTrue(S.is(UnknownStage)(stopped))
      expect(stopped.message).toContain("Name one with --stage")
    })
  )

  it.effect(
    "stops a deploy of a personal stage, which only ever runs on a person's machine",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope> {
      const exit = yield* built("dev_ben")
      expect(S.is(StageNotDeployed)(stoppedBy(exit))).toBe(true)
    })
  )

  it.effect(
    "gives the local stack a personal stage's plan under `alchemy dev`: the test accounts, no key, no sign-up",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const exit = yield* local("dev_ben", true)
      assertTrue(Exit.isSuccess(exit), "Expected exit to be a success")
      const plan = exit.value
      expect([plan.kind, plan.deployed, plan.seeds, plan.modelKey.from, plan.signUp.from]).toEqual([
        "personal",
        false,
        ["organizations", "accounts"],
        "nowhere",
        "nowhere"
      ])
    })
  )

  it.effect(
    "stops the local stack for a deploy, a plan or a destroy, and for every stage that is deployed: its state is in memory",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const stopped = yield* Effect.forEach(
        [
          ["dev_ben", false],
          ["pr-42", true],
          ["staging", true],
          ["prod", true],
          ["test_ben", true]
        ] as const,
        ([stage, dev]) => local(stage, dev).pipe(Effect.map(stoppedBy), Effect.map(notOnThisMachine)),
        { concurrency: 1 }
      )
      expect(stopped).toEqual([true, true, true, true, true])
      const unknown = yield* local("live_ben", true)
      expect(S.is(UnknownStage)(stoppedBy(unknown))).toBe(true)
    })
  )

  it("the three stacks load from the repository alone: no account, no login, no network", () => {
    expect([Effect.isEffect(InventoryStack), Effect.isEffect(GitHubStack), Effect.isEffect(InventoryDevStack)]).toEqual(
      [true, true, true]
    )
  })
})
