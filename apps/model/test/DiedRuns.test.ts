/**
 * The log of a saga's run that died (`DiedRunsLogged`), called as the engine calls it. What it does not hold: that the
 * hosted engine calls it, which is Alchemy's.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as TestConsole from "effect/testing/TestConsole"

import { RuntimeContext } from "alchemy/RuntimeContext"
import * as Workflows from "alchemy/Workflows"

import { Invariant } from "@inventory/kernel/Invariant"

import { DiedRunsLogged } from "../src/DiedRuns.layer.ts"
import { ModelLogging } from "../src/Telemetry.layer.ts"

/** The engine's own context at a call: nothing of it is read. */
const runtime = RuntimeContext.of({
  Type: "Test",
  id: "ModelWorker",
  env: {},
  get: Effect.fn("RuntimeContext.get")(function* (): Effect.fn.Return<undefined> {
    return yield* Effect.undefined
  }),
  set: Effect.fn("RuntimeContext.set")(function* (key): Effect.fn.Return<string> {
    return yield* Effect.succeed(key)
  })
})

const logged = Layer.merge(
  DiedRunsLogged,
  ModelLogging.pipe(
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ LOG_FORMAT: "json" }))),
    Layer.provideMerge(TestConsole.layer)
  )
)

layer(logged)("a saga's stored result", (it) => {
  it.effect(
    "is one error in the log when the run died, and nothing when it completed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Workflows.OnResult | TestConsole.TestConsole> {
      const onResult = yield* Workflows.OnResult
      const tell = (status: Workflows.StoredResult["status"]) =>
        onResult({ workflow: "CreateItems", executionId: "org_prairie/press", status }).pipe(
          Effect.provideService(RuntimeContext, runtime)
        )
      yield* tell(Exit.succeed({}).pipe(Workflows.statusOf))
      const quiet = yield* TestConsole.logLines
      expect(quiet).toEqual([])
      yield* tell(Invariant.make({ message: "the plan is not there" }).pipe(Exit.die, Workflows.statusOf))
      const lines = yield* TestConsole.logLines
      expect(lines).toHaveLength(1)
      const said = A.join(A.map(lines, String), "\n")
      expect(said).toContain("ERROR")
      expect(said).toContain("CreateItems")
      expect(said).toContain("org_prairie/press")
      expect(said).toContain("Invariant")
      expect(said).not.toContain("the plan is not there")
    })
  )
})
