/**
 * Compare the Durable Object classes the model Worker declares on staging with the ones its deploy accepts. Staging
 * refuses a class it was not told of, and a class cannot be rolled back, so a new one is named in the pull request
 * that adds it.
 *
 * The models' layers are built once a process and declare their classes on the first stack that builds them, so this
 * file evaluates one stack.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Alchemy from "alchemy"
import { describeDataPlane } from "alchemy/Provider"

import { InfraStage } from "@beep/infra/InfraStage"
import { inventory } from "@beep/infra/Inventory"

import fleetDeployWorkflow from "../../../.github/workflows/fleet-deploy.yml?raw"
import { refusalsAsConfig } from "../src/internal/deployment.ts"
import { declarationLayer } from "./declarationLayer.ts"

/** The classes staging's Worker had when its deploy began to take a list: each keeps the namespace ID recorded for it. */
const heldBeforeTheList = ["Catalog.Domain", "Usage.Domain", "Usernames.Domain"]

/** The classes staging's deploy accepts as new, read from its command. */
const reviewed = A.map(
  A.fromIterable(Str.matchAll(/(?<=--allow-added-storage ModelWorker=)\S+/g)(fleetDeployWorkflow)),
  ([className]) => className
)

const stagingInventory = inventory.pipe(InfraStage.provided, refusalsAsConfig)

const inOrder = (names: ReadonlyArray<string>) => A.sort(A.dedupe(names), Order.String)

layer(declarationLayer({ stage: "staging", env: { STAGING_TEST_ACCOUNT_PASSWORD: "synthetic-staging-password" } }))(
  "the storage of staging's model and Git Workers",
  (it) => {
    it.effect(
      "registers the bucket without a live client and leaves unknown resource types unregistered",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const bucket = yield* describeDataPlane({ Type: Cloudflare.R2.Bucket.Type })
        const unknown = yield* describeDataPlane({ Type: "UndeclaredResource" })
        expect(bucket.kind).toBe("agnostic")
        expect(unknown.kind).toBe("unregistered")
      })
    )

    it.effect(
      "match the approved classes and claim no former names",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Effect.Error<typeof stagingInventory>,
        Effect.Services<typeof stagingInventory> | Alchemy.Stack
      > {
        yield* stagingInventory
        const stack = yield* Alchemy.Stack
        const bucket = A.findFirst(R.values(stack.resources), (resource) => resource.LogicalId === "GitObjects")
        expect(bucket).toMatchObject({ value: { Type: Cloudflare.R2.Bucket.Type, RemovalPolicy: "protect" } })
        const git = stack.bindings.GitWorker
        assertDefined(git)
        const gitClasses = A.filterMap(
          A.flatMap(git, ({ data }) => A.flatten(A.fromNullishOr(data.bindings))),
          (binding) =>
            binding.type === "durable_object_namespace" ? Result.succeed(binding.className) : Result.failVoid
        )
        expect(inOrder(gitClasses)).toEqual(["GitRegistry", "GitRepo"])
        const bound = stack.bindings.ModelWorker
        assertDefined(bound)
        const bindings = A.flatMap(bound, ({ data }) => A.flatten(A.fromNullishOr(data.bindings)))
        expect(bindings).toContainEqual(expect.objectContaining({ type: "service", name: "CATALOGUE" }))
        const namespaces = A.filterMap(
          A.flatMap(bound, ({ data }) => A.flatten(A.fromNullishOr(data.bindings))),
          (binding) => (binding.type === "durable_object_namespace" ? Result.succeed(binding) : Result.failVoid)
        )
        for (const binding of namespaces) expect(binding).not.toHaveProperty("renamedFrom")
        const declared = A.map(namespaces, (binding) => binding.className)
        expect(inOrder(declared)).toEqual(inOrder([...heldBeforeTheList, ...reviewed]))
      })
    )
  }
)
