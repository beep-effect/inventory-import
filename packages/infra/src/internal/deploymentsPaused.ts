/**
 * Refuses a deploy of a hosted stack while this repository makes no deployments.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { ConfiguredStack } from "alchemy/Stack"
import { StateAccess } from "alchemy/State"

import { refusalsAsConfig } from "./deployment.ts"
import { $I } from "./identity.ts"

/**
 * A deploy started while this repository makes no deployments
 *
 * **Details**
 *
 * The refusal comes before any provider, account or state store is reached.
 *
 * decision: 2026-12-24-no-deployments-until-further-notice
 *
 * @see {@link DeploymentsPaused.Encoded} for the `_tag` and `stack` fields
 * @category errors
 */
export class DeploymentsPaused extends S.TaggedError<DeploymentsPaused, { readonly brand: unique symbol }>(
  $I.id("DeploymentsPaused")
)(
  "DeploymentsPaused",
  { stack: S.String.pipe(S.annotateKey({ description: "The stack that was not deployed" })) },
  { description: "A deploy started while this repository makes no deployments" }
) {
  /** What to do about it. */
  override get message(): string {
    return `"${this.stack}" was not deployed. This repository makes no deployments until Benjamin says otherwise (decisions/2026-12-24-no-deployments-until-further-notice.md, which also says how to resume). Run the app on this machine with \`bun run dev\`. \`alchemy plan\` and \`alchemy destroy\` still run.`
  }
}

export declare namespace DeploymentsPaused {
  /**
   * The encoded form accepted by the `DeploymentsPaused` schema, with `stack`.
   *
   * @see {@link DeploymentsPaused} for the schema that checks the `_tag` and `stack` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DeploymentsPaused"
    readonly stack: string
  }
}

/**
 * The same stack, refusing to be deployed. A plan and a dry run read the state store and still run.
 *
 * **Details**
 *
 * Alchemy runs a stack's program to deploy or to plan it, and gives a run that may not write a read-only state store.
 * A destroy reads the stack's name, providers, state and secrets and never runs the program, so what is still hosted
 * can be taken down.
 *
 * @category combinators
 */
export const whileDeploymentsArePaused = <A, Req>(stack: ConfiguredStack<A, Req>): ConfiguredStack<A, Req> =>
  Object.assign(
    StateAccess.pipe(
      Effect.filterOrFail(
        (access) => access === "read-only",
        () => DeploymentsPaused.make({ stack: stack.stackName })
      ),
      refusalsAsConfig,
      Effect.andThen(stack)
    ),
    Struct.pick(stack, ["stackName", "providers", "state", "secrets"])
  )
