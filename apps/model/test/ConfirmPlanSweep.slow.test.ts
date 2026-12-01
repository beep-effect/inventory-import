/** Native Workflow retries through the same Alchemy bridge as the model Worker. */

import { URL, fileURLToPath } from "node:url"

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"

import type { Workflow } from "@cloudflare/workers-types"
import { createTestHarness } from "wrangler"

it.effect(
  "exhausts typed authorization retries, keeps that plan, fences the next one, and runs a step again when D1 fails in SQL",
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
                workflows: [
                  { name: "sweep", binding: "Sweep", class_name: "SweepWorkflow" },
                  { name: "sweep-d1", binding: "SweepD1", class_name: "SweepD1Workflow" }
                ]
              }
            }
          ]
        })
      ),
      (harness) => Effect.promise(() => harness.close())
    )
    yield* Effect.promise(() => harness.listen())
    const worker = harness.getWorker<{ readonly Sweep: Workflow; readonly SweepD1: Workflow }>()
    const env = yield* Effect.promise(() => worker.getEnv())
    /** Runs one instance of `binding` with no retry delays and reads what it returned. */
    const outputOf = Effect.fnUntraced(function* (binding: "Sweep" | "SweepD1"): Effect.fn.Return<unknown> {
      const introspector = yield* Effect.promise(() => worker.introspectWorkflow(binding))
      yield* Effect.promise(() => introspector.modifyAll((modifier) => modifier.disableRetryDelays()))
      const instance = yield* Effect.promise(() => env[binding].create({ id: `${binding}-retry` }))
      const observed = yield* Effect.promise(() => worker.introspectWorkflowInstance(binding, instance.id))
      yield* Effect.promise(() => observed.waitForStatus("complete"))
      return yield* Effect.promise(() => observed.getOutput())
    })
    const output = yield* outputOf("Sweep")
    expect(output).toEqual({ authorizations: 6, removals: 1, remaining: ["first"] })
    // D1 fails in SQL on the removal's first two attempts: the engine runs the step a third time, and it sweeps.
    const retried = yield* outputOf("SweepD1")
    expect(retried).toEqual({ authorizations: 8, removals: 3, remaining: ["first"] })
  }, Effect.scoped)
)
