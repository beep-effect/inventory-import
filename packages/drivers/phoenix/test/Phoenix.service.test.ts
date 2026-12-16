/**
 * The Phoenix service's test double and failures: a stubbed member answers, an unstubbed one dies naming itself, and two
 * failures are the same when their operation, reason and words are. No test calls Phoenix.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import type { PhoenixShape } from "@beep/phoenix/Phoenix"
import { Phoenix } from "@beep/phoenix/Phoenix"
import { PhoenixConfigInput } from "@beep/phoenix/PhoenixConfig"
import { PhoenixError } from "@beep/phoenix/PhoenixError"
import { PhoenixExperimentInfoResult, PhoenixPromptByName, PhoenixPromptReadResult } from "@beep/phoenix/PhoenixModels"

/** An experiment record the double answers with. */
const experiment = PhoenixExperimentInfoResult.make({
  experimentId: "experiment-id",
  datasetId: "dataset-id",
  datasetVersionId: "dataset-version-id",
  repetitions: 1,
  exampleCount: 3,
  successfulRunCount: 0,
  failedRunCount: 0,
  missingRunCount: 3
})

/** The service the test layer provides. */
const phoenix = Effect.fnUntraced(function* (): Effect.fn.Return<PhoenixShape, never, Phoenix> {
  return yield* Phoenix
})

describe("Phoenix.layerTest", () => {
  it.effect(
    "answers a stubbed member with its stub",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PhoenixError> {
      const service = yield* phoenix().pipe(
        Effect.provide(Phoenix.layerTest({ getExperimentInfo: () => Effect.succeed(experiment) }))
      )
      const read = yield* service.getExperimentInfo("experiment-id")

      deepStrictEqual(read, experiment)
    })
  )

  it.effect(
    "dies when an unstubbed member is used",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const service = yield* phoenix().pipe(
        Effect.provide(Phoenix.layerTest({ getExperimentInfo: () => Effect.succeed(experiment) }))
      )
      const exit = yield* Effect.exit(service.getPrompt(PhoenixPromptByName.make({ name: "review-evaluator" })))

      assertTrue(Exit.hasDies(exit))
    })
  )

  it.effect(
    "lets a stub fail with a driver failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const offline = PhoenixError.make({ operation: "Doctor", reason: "Transport", message: "offline" })
      const service = Phoenix.makeTest({ doctor: Effect.fail(offline) })
      const exit = yield* Effect.exit(service.doctor)

      deepStrictEqual(Exit.findErrorOption(exit), O.some(offline))
    })
  )

  it.effect(
    "answers a prompt read with no version found",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PhoenixError> {
      const service = Phoenix.makeTest({
        getPrompt: () => Effect.succeed(PhoenixPromptReadResult.make({ promptVersionId: O.none() }))
      })
      const read = yield* service.getPrompt(PhoenixPromptByName.make({ name: "missing" }))

      deepStrictEqual(read.promptVersionId, O.none())
    })
  )
})

describe("Phoenix.makeLayer", () => {
  it("is a layer for a held configuration", () => {
    assertTrue(Layer.isLayer(Phoenix.makeLayer(PhoenixConfigInput.make({}))))
  })
})

describe("PhoenixError", () => {
  it("is the same failure when its operation, reason and words are", () => {
    const failure = PhoenixError.make({ operation: "Doctor", reason: "Transport", message: "offline" })

    assertTrue(
      PhoenixError.equivalence(
        failure,
        PhoenixError.make({ operation: "Doctor", reason: "Transport", message: "offline" })
      )
    )
    assertFalse(
      PhoenixError.equivalence(
        failure,
        PhoenixError.make({ operation: "Init", reason: "Transport", message: "offline" })
      )
    )
  })
})
