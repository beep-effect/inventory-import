/** Native Workflow retries through the same Alchemy bridge as the model Worker. */

import { URL, fileURLToPath } from "node:url"

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"

import type { Workflow } from "@cloudflare/workers-types"
import { createTestHarness } from "wrangler"

it.effect(
  "exhausts typed authorization retries, keeps that plan, and fences the next one",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const unused = fileURLToPath(new URL("./fixtures/UnusedWorkerDependency.ts", import.meta.url))
    const harness = yield* Effect.acquireRelease(
      Effect.sync(() =>
        createTestHarness({
          workers: [
            {
              config: {
                name: "sweep-worker",
                main: fileURLToPath(new URL("./fixtures/SweepWorker.ts", import.meta.url)),
                compatibility_date: "2026-11-27",
                compatibility_flags: ["nodejs_compat"],
                define: { "globalThis.__ALCHEMY_RUNTIME__": "true" },
                alias: {
                  "react-devtools-core": unused,
                  "@alchemy.run/frontend-frameworks/astro/config": unused,
                  "@vitejs/devtools/config": unused
                },
                vars: { ALCHEMY_PHASE: "runtime" },
                workflows: [{ name: "sweep", binding: "Sweep", class_name: "SweepWorkflow" }]
              }
            }
          ]
        })
      ),
      (harness) => Effect.promise(() => harness.close())
    )
    yield* Effect.promise(() => harness.listen())
    const worker = harness.getWorker<{ readonly Sweep: Workflow }>()
    const introspector = yield* Effect.promise(() => worker.introspectWorkflow("Sweep"))
    yield* Effect.promise(() => introspector.modifyAll((modifier) => modifier.disableRetryDelays()))
    const { Sweep } = yield* Effect.promise(() => worker.getEnv())
    const instance = yield* Effect.promise(() => Sweep.create({ id: "sweep-retry" }))
    const observed = yield* Effect.promise(() => worker.introspectWorkflowInstance("Sweep", instance.id))
    yield* Effect.promise(() => observed.waitForStatus("complete"))
    const output = yield* Effect.promise(() => observed.getOutput())
    expect(output).toEqual({ authorizations: 6, remaining: ["first"] })
  }, Effect.scoped)
)
