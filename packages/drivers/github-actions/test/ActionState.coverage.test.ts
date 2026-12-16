import { assert, it } from "@effect/vitest"
import { assertExitFailure, assertNone } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"

import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
import { ActionOutputs } from "@beep/github-actions/ActionOutputs"
import { ActionState, ActionStateError, ActionStateReason } from "@beep/github-actions/ActionState"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"

import { UnstubbedMemberError } from "../src/internal/testDouble.ts"

it.layer(ActionState.layerTest(), { timeout: "30 seconds" })((it) => {
  it.effect(
    "every unstubbed state member defects naming its override",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ActionState> {
      const state = yield* ActionState
      const calls = [
        ["save", state.save("k", "v", S.String)],
        ["get", state.get("k", S.String)],
        ["getOptional", state.getOptional("k", S.String)],
        ["saveSecret", state.saveSecret("k", "secret")]
      ] as const
      for (const [member, call] of calls) {
        const exit1 = yield* Effect.exit(call)
        assertExitFailure(
          exit1,
          Cause.die(
            UnstubbedMemberError.make({
              message: `ActionState.makeTest: ${member}() was called but not stubbed — pass a \`${member}\` override.`
            })
          )
        )
      }
    })
  )
})

it.effect("state diagnostics distinguish missing, malformed and write failures", () =>
  Effect.sync(() => {
    assert.strictEqual(
      ActionStateError.make({ reason: ActionStateReason.Enum.Missing, key: "token" }).message,
      'No action state was saved under "token"'
    )
    assert.strictEqual(
      ActionStateError.make({ reason: ActionStateReason.Enum.Malformed, key: "token" }).message,
      'Action state under "token" could not be decoded'
    )
    assert.strictEqual(
      ActionStateError.make({ reason: ActionStateReason.Enum.WriteFailed, key: "token" }).message,
      'Failed to persist action state under "token"'
    )
  })
)

it.layer(
  ActionState.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        ActionEnvironment.layerTest({ GITHUB_STATE: "/state" }),
        MemoryFileSystem.layer,
        ActionOutputs.layerTest()
      )
    )
  ),
  { timeout: "30 seconds" }
)((it) => {
  it.effect(
    "saving a value rejected by its codec fails malformed before writing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionState | FileSystem.FileSystem> {
      const error = yield* Effect.flip((yield* ActionState).save("count", 1.5, S.Int))
      assert.strictEqual(error.reason, ActionStateReason.Enum.Malformed)
      assert.strictEqual(error.key, "count")
      assert.isDefined(error.cause)
      const option2 = yield* Effect.option((yield* FileSystem.FileSystem).readFileString("/state"))
      assertNone(option2)
    })
  )
})
