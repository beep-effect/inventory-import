/**
 * The plan service stops a refused deploy before any resource is looked at.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import type * as Scope from "effect/Scope"

import * as Alchemy from "alchemy"
import { AlchemyContext } from "alchemy/AlchemyContext"

import GitHubStack from "@beep/infra/GitHub"
import { InfraStage, NotOnThisMachine, StageNotDeployed } from "@beep/infra/InfraStage"
import InventoryStack from "@beep/infra/Inventory"
import InventoryDevStack from "@beep/infra/InventoryDev"
import { UnknownStage } from "@beep/infra/StagePlan"

const stageLayer = ({ stage, dev }: { readonly stage: string; readonly dev: boolean }) =>
  Layer.mergeAll(
    Layer.succeed(Alchemy.Stage, stage),
    Layer.mock(AlchemyContext, { dev, dotAlchemy: ".alchemy", adopt: false })
  )

const deployed = Layer.build(InfraStage.layer)

/**
 * The exit stopped with this one defect. The plan's span annotates the defect with its trace, so the defect is read
 * and not the whole cause.
 */
const assertDiesWith: {
  (defect: unknown): (exit: Exit.Exit<unknown, unknown>) => void
  (exit: Exit.Exit<unknown, unknown>, defect: unknown): void
} = dual(2, (exit: Exit.Exit<unknown, unknown>, defect: unknown): void => {
  assertTrue(Exit.isFailure(exit))
  expect(exit.cause.reasons).toHaveLength(1)
  assertSuccess(Exit.findDefect(exit), defect)
})

describe("InfraStage", () => {
  layer(stageLayer({ stage: "pr-42", dev: false }))((it) => {
    it.effect(
      "gives a stack the plan of the stage being deployed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Alchemy.Stage | AlchemyContext | Scope.Scope> {
        const context = yield* deployed
        const plan = Context.get(context, InfraStage)
        expect([plan.kind, plan.address.at, plan.seeds]).toEqual([
          "preview",
          "workersDev",
          ["organizations", "accounts"]
        ])
      })
    )
  })

  layer(stageLayer({ stage: "live_ben", dev: true }))((it) => {
    it.effect(
      "reports the unknown stage when a deploy omits --stage",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Alchemy.Stage | AlchemyContext | Scope.Scope> {
        const exit = yield* Effect.exit(deployed)
        assertDiesWith(exit, UnknownStage.make({ stage: "live_ben" }))
      })
    )

    it.effect(
      "reports the unknown stage when starting the local stack",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Alchemy.Stage | AlchemyContext | Scope.Scope> {
        const exit = yield* Effect.exit(InfraStage.personal)
        assertDiesWith(exit, UnknownStage.make({ stage: "live_ben" }))
      })
    )
  })

  layer(stageLayer({ stage: "dev_ben", dev: false }))((it) => {
    it.effect(
      "stops a deploy of a personal stage",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Alchemy.Stage | AlchemyContext | Scope.Scope> {
        const exit = yield* Effect.exit(deployed)
        assertDiesWith(exit, StageNotDeployed.make({ stage: "dev_ben" }))
      })
    )
  })

  layer(stageLayer({ stage: "dev_ben", dev: true }))((it) => {
    it.effect(
      "gives alchemy dev the local test accounts, no key and no sign-up",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Alchemy.Stage | AlchemyContext | Scope.Scope> {
        const plan = yield* InfraStage.personal
        expect([plan.kind, plan.deployed, plan.seeds, plan.modelKey.from, plan.signUp.from]).toEqual([
          "personal",
          false,
          ["organizations", "accounts"],
          "nowhere",
          "nowhere"
        ])
      })
    )
  })

  for (const [stage, dev] of [
    ["dev_ben", false],
    ["pr-42", true],
    ["staging", true],
    ["prod", true],
    ["test_ben", true]
  ] as const) {
    layer(stageLayer({ stage, dev }))((it) => {
      it.effect(
        `refuses ${stage} on the local-only stack`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Alchemy.Stage | AlchemyContext | Scope.Scope> {
          const exit = yield* Effect.exit(InfraStage.personal)
          assertDiesWith(exit, NotOnThisMachine.make({ stage }))
        })
      )
    })
  }

  it("the three stacks load from the repository alone", () => {
    expect([Effect.isEffect(InventoryStack), Effect.isEffect(GitHubStack), Effect.isEffect(InventoryDevStack)]).toEqual(
      [true, true, true]
    )
  })
})
