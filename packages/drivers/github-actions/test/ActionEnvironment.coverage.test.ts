import { assert, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import { ActionEnvironment, ActionEnvironmentError } from "@beep/github-actions/ActionEnvironment"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"

it.layer(ActionEnvironment.layerFrom({ X: "", RUNNER_DEBUG: "0" }).pipe(Layer.provide(MemoryFileSystem.layer)), {
  timeout: "30 seconds"
})((it) => {
  it.effect(
    "empty values and a present non-debug flag remain absent and disabled",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionEnvironment> {
      const env = yield* ActionEnvironment
      const gotOptional = yield* env.getOptional("X")
      assertNone(gotOptional)
      const isDebug1 = yield* env.isDebug
      assert.isFalse(isDebug1)
      assert.strictEqual((yield* Effect.flip(env.get("X"))).reason, "Missing")
    })
  )
})

it("malformed environment diagnostics allow missing detail", () => {
  assert.strictEqual(
    ActionEnvironmentError.make({ reason: "Malformed", variable: "X" }).message,
    'Environment variable "X" is malformed'
  )
  assert.strictEqual(
    ActionEnvironmentError.make({ reason: "Malformed", variable: "X", detail: "bad" }).message,
    'Environment variable "X" is malformed: bad'
  )
})
