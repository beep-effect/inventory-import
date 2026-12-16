import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"

import {
  ActionEnvironment,
  ActionEnvironmentError,
  GitHubContext,
  RunnerContext
} from "@beep/github-actions/ActionEnvironment"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import { roundTrips } from "@beep/schema-tests/RoundTrips"
import { UnknownValue } from "@beep/schema/Wire"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("ActionEnvironment property floor", () => {
  roundTrips({ name: "ActionEnvironmentError", schema: ActionEnvironmentError })
  roundTrips({ name: "GitHubContext", schema: GitHubContext })
  roundTrips({ name: "RunnerContext", schema: RunnerContext })
})

it.layer(
  ActionEnvironment.layerFrom({ GITHUB_EVENT_PATH: "/event.json" }).pipe(Layer.provideMerge(MemoryFileSystem.layer)),
  { timeout: "30 seconds" }
)((it) => {
  const decodeJson = S.decodeUnknownEffect(S.Json)
  const sameJson = S.toEquivalence(S.Json)
  it.effect.prop(
    "webhook payload parser preserves JSON through parse/stringify/parse",
    [Arbitrary.schema(S.Json)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, unknown, ActionEnvironment | FileSystem.FileSystem> {
      const fs = yield* FileSystem.FileSystem
      const env = yield* ActionEnvironment
      const encoded = yield* UnknownValue.FromJson.encodeEffect(value)
      yield* fs.writeFileString("/event.json", encoded)
      const payload = yield* env.payload
      const parsed = yield* decodeJson(payload)
      assert.isTrue(sameJson(parsed, value))
      const formatted = yield* UnknownValue.FromJson.encodeEffect(parsed)
      yield* fs.writeFileString("/event.json", formatted)
      const repayload = yield* env.payload
      const reparsed = yield* decodeJson(repayload)
      assert.isTrue(sameJson(reparsed, parsed))
      const reformatted = yield* UnknownValue.FromJson.encodeEffect(reparsed)
      assert.strictEqual(reformatted, formatted)
    }),
    runs
  )
})
