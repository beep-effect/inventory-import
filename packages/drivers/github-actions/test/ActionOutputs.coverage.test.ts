import { assert, it } from "@effect/vitest"
import { assertExitFailure } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"

import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
import type { ActionOutputError } from "@beep/github-actions/ActionOutputs"
import {
  ActionOutputs,
  DetachedOutputError,
  InvalidOutputNameError,
  OutputEncodeError,
  RunnerFileUnavailableError,
  RunnerFileWriteError
} from "@beep/github-actions/ActionOutputs"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"

import { UnstubbedMemberError } from "../src/internal/testDouble.ts"

it.layer(ActionOutputs.layerTest(), { timeout: "30 seconds" })((it) => {
  it.effect(
    "every unstubbed output operation defects with its member and override",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ActionOutputs> {
      const outputs = yield* ActionOutputs
      const calls: ReadonlyArray<readonly [string, Effect.Effect<void, ActionOutputError>]> = [
        ["set", outputs.set("key", "value")],
        ["setJson", outputs.setJson("key", "value", S.String)],
        ["summary", outputs.summary("body")],
        ["exportVariable", outputs.exportVariable("key", "value")],
        ["addPath", outputs.addPath("/bin")],
        ["setFailed", outputs.setFailed("failed")],
        ["setSecret", outputs.setSecret("secret")]
      ]
      for (const [member, call] of calls) {
        const exit1 = yield* Effect.exit(call)
        assertExitFailure(
          exit1,
          Cause.die(
            UnstubbedMemberError.make({
              message: `ActionOutputs.makeTest: ${member}() was called but not stubbed — pass a \`${member}\` override.`
            })
          )
        )
      }
    })
  )
})

it("output failures identify the affected runner file or value", () => {
  assert.strictEqual(
    RunnerFileUnavailableError.make({ file: "GITHUB_OUTPUT" }).message,
    'Runner file "GITHUB_OUTPUT" is not available; is this running on a GitHub runner?'
  )
  assert.strictEqual(
    RunnerFileWriteError.make({ file: "GITHUB_ENV" }).message,
    'Failed to write to runner file "GITHUB_ENV"'
  )
  assert.strictEqual(
    InvalidOutputNameError.make({ outputName: "bad=name" }).message,
    '"bad=name" is not a usable output name'
  )
  assert.strictEqual(
    OutputEncodeError.make({ outputName: "packages" }).message,
    'Failed to encode the value for "packages"'
  )
  assert.strictEqual(
    DetachedOutputError.make({ file: "GITHUB_PATH" }).message,
    'Runner file "GITHUB_PATH" cannot be reached from a detached worker — it configures the parent job\'s later steps, and a worker has none and may outlive the job. Publish this from the parent process instead.'
  )
})

it.layer(
  ActionOutputs.layer.pipe(
    Layer.provide(
      Layer.mergeAll(ActionEnvironment.layerTest({ GITHUB_OUTPUT: "/missing/output" }), MemoryFileSystem.layer)
    )
  ),
  { timeout: "30 seconds" }
)((it) => {
  it.effect(
    "a failed append keeps the runner file and filesystem cause",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionOutputs> {
      const error = yield* Effect.flip((yield* ActionOutputs).set("key", "value"))
      assert.instanceOf(error, RunnerFileWriteError)
      assert.strictEqual(error.file, "GITHUB_OUTPUT")
      assert.isDefined(error.cause)
    })
  )
})
