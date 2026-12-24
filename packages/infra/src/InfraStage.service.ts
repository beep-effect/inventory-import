/**
 * The stage being deployed, as its plan. A stack never reads the stage's name to decide anything: it asks this one
 * service, which answers with the plan `planFor` made, and a name that is not a stage of this app stops the deploy
 * before any resource is looked at. That is what keeps a deploy without `--stage` (Alchemy would call it
 * `live_<user>`) from making anything.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"

import * as Alchemy from "alchemy"
import { AlchemyContext } from "alchemy/AlchemyContext"

import { PersonalStageName, StageName, StagePlan } from "./Stage.schema.ts"
import type { UnknownStage } from "./StagePlan.rules.ts"
import { planFor } from "./StagePlan.rules.ts"
import { $I } from "./internal/identity.ts"

/**
 * A personal stage, which runs on a person's own machine and is never deployed
 *
 * **Details**
 *
 * The stage is one of this app's, but it runs on a person's own machine and is never deployed.
 *
 * @see {@link StageNotDeployed.Encoded} for the `_tag` and `stage` fields
 * @category errors
 */
export class StageNotDeployed extends S.TaggedError<StageNotDeployed, { readonly brand: unique symbol }>(
  $I.id("StageNotDeployed")
)(
  "StageNotDeployed",
  { stage: PersonalStageName.pipe(S.annotateKey({ description: "The name that was given" })) },
  {
    description: "A personal stage, which runs on a person's own machine and is never deployed"
  }
) {
  /** What to do about it. */
  override get message(): string {
    return `"${this.stage}" is a personal stage: it runs with \`bun run dev\` and is never deployed. Deploy prod, staging, auth-access, auth-integration, pr-<number> or test_<user>.`
  }
}

export declare namespace StageNotDeployed {
  /**
   * The encoded form accepted by the `StageNotDeployed` schema, with `stage`.
   *
   * @see {@link StageNotDeployed} for the schema that checks the `_tag` and `stage` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "StageNotDeployed"
    readonly stage: string
  }
}

/**
 * The personal stage's stack, started by anything but `alchemy dev` for a dev_<user> stage
 *
 * **Details**
 *
 * A personal stage's stack was started by something other than `alchemy dev` on a person's own machine: a deploy,
 * a plan or a destroy, or a stage that is not `dev_<user>`.
 *
 * @see {@link NotOnThisMachine.Encoded} for the `_tag` and `stage` fields
 * @category errors
 */
export class NotOnThisMachine extends S.TaggedError<NotOnThisMachine, { readonly brand: unique symbol }>(
  $I.id("NotOnThisMachine")
)(
  "NotOnThisMachine",
  { stage: StageName.pipe(S.annotateKey({ description: "The name that was given" })) },
  {
    description: "The personal stage's stack, started by anything but `alchemy dev` for a dev_<user> stage"
  }
) {
  /** What to do about it. */
  override get message(): string {
    return `The local stack runs only as \`bun run dev\` or \`bun run beep infra dev\`, for a dev_<user> stage, and "${this.stage}" was started another way. It keeps its state on this machine, so anything it made in an account would be lost track of. Deploy with \`bunx alchemy deploy --stage <name>\` from the root.`
  }
}

export declare namespace NotOnThisMachine {
  /**
   * The encoded form accepted by the `NotOnThisMachine` schema, with `stage`.
   *
   * @see {@link NotOnThisMachine} for the schema that checks the `_tag` and `stage` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "NotOnThisMachine"
    readonly stage: string
  }
}

/**
 * The plan of the stage being deployed.
 *
 * @category services
 */
export class InfraStage extends Context.Service<InfraStage, StagePlan>()($I.id("InfraStage")) {
  /**
   * Reads Alchemy's stage name and decides its plan. An unknown name, or a personal stage, is refused: the person
   * fixes it by the stage they name, and the refusal says how. A stack hands it to Alchemy as a `ConfigError`
   * (`refusalsAsConfig`).
   */
  static readonly plan: Effect.Effect<StagePlan, UnknownStage | StageNotDeployed, Alchemy.Stage> = Effect.gen(
    function* () {
      const stage = yield* Alchemy.Stage
      const plan = yield* Effect.fromResult(planFor(stage))
      if (StagePlan.guards.Personal(plan)) return yield* StageNotDeployed.make({ stage: plan.stage })
      return plan
    }
  ).pipe(Effect.withSpan("InfraStage.plan"))

  /**
   * The plan of a personal stage, for the trial of `alchemy dev` and nothing else: the stage is `dev_<user>` and
   * the command is `alchemy dev`, or it is refused. The reverse of `plan`, which refuses a personal stage.
   */
  static readonly personal: Effect.Effect<StagePlan, UnknownStage | NotOnThisMachine, Alchemy.Stage | AlchemyContext> =
    Effect.gen(function* () {
      const stage = yield* Alchemy.Stage
      const { dev } = yield* AlchemyContext
      const plan = yield* Effect.fromResult(planFor(stage))
      if (!StagePlan.guards.Personal(plan) || !dev) return yield* NotOnThisMachine.make({ stage: plan.stage })
      return plan
    }).pipe(Effect.withSpan("InfraStage.personal"))

  /** The plan as a layer, for a test that builds it on its own. A stack is given it with `provided`. */
  static readonly layer = Layer.effect(InfraStage, InfraStage.plan)

  /** Gives a stack's program the plan of the stage it deploys: each stack is an entry point the CLI runs. */
  static readonly provided = Effect.provideServiceEffect(InfraStage, InfraStage.plan)
}
