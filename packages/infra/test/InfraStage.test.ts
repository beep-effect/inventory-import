/**
 * The plan service stops a refused deploy before any resource is looked at.
 *
 * @packageDocumentation
 */

import { describe, expect, layer } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as Scope from "effect/Scope"

import * as Alchemy from "alchemy"
import { AlchemyContext } from "alchemy/AlchemyContext"

import { InfraStage, NotOnThisMachine, StageNotDeployed } from "@beep/infra/InfraStage"
import { UnknownStage } from "@beep/infra/StagePlan"

import { assertFailsWith } from "./assertRefused.ts"

const stageLayer = ({ stage, dev }: { readonly stage: string; readonly dev: boolean }) =>
  Layer.mergeAll(
    Layer.succeed(Alchemy.Stage, stage),
    Layer.mock(AlchemyContext, { dev, dotAlchemy: ".alchemy", adopt: false })
  )

const deployed = Layer.build(InfraStage.layer)

describe("InfraStage", () => {
  layer(stageLayer({ stage: "pr-42", dev: false }))((it) => {
    it.effect(
      "gives a stack the plan of the stage being deployed",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        UnknownStage | StageNotDeployed,
        Alchemy.Stage | AlchemyContext | Scope.Scope
      > {
        const context = yield* deployed
        const plan = Context.get(context, InfraStage)
        expect([plan.kind, plan.address.at, plan.seeds]).toEqual([
          "Preview",
          "WorkersDev",
          ["organizations", "accounts"]
        ])
      })
    )
  })

  layer(stageLayer({ stage: "live_ben", dev: true }))((it) => {
    it.effect(
      "refuses the unknown stage when a deploy omits --stage",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Alchemy.Stage | AlchemyContext | Scope.Scope> {
        const exit = yield* Effect.exit(deployed)
        assertFailsWith(exit, UnknownStage.make({ stage: "live_ben" }))
      })
    )

    it.effect(
      "refuses the unknown stage when starting the local stack",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Alchemy.Stage | AlchemyContext | Scope.Scope> {
        const exit = yield* Effect.exit(InfraStage.personal)
        assertFailsWith(exit, UnknownStage.make({ stage: "live_ben" }))
      })
    )
  })

  layer(stageLayer({ stage: "dev_ben", dev: false }))((it) => {
    it.effect(
      "refuses a deploy of a personal stage",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Alchemy.Stage | AlchemyContext | Scope.Scope> {
        const exit = yield* Effect.exit(deployed)
        assertFailsWith(exit, StageNotDeployed.make({ stage: "dev_ben" }))
      })
    )
  })

  layer(stageLayer({ stage: "dev_ben", dev: true }))((it) => {
    it.effect(
      "gives alchemy dev the local test accounts, no key and no sign-up",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        UnknownStage | NotOnThisMachine,
        Alchemy.Stage | AlchemyContext | Scope.Scope
      > {
        const plan = yield* InfraStage.personal
        expect([plan.kind, plan.deployed, plan.seeds, plan.modelKey.from, plan.signUp.from]).toEqual([
          "Personal",
          false,
          ["organizations", "accounts"],
          "Nowhere",
          "Nowhere"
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
          assertFailsWith(exit, NotOnThisMachine.make({ stage }))
        })
      )
    })
  }
})
