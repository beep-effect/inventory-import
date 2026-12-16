import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
import {
  ActionOutputs,
  DetachedOutputError,
  InvalidOutputNameError,
  OutputEncodeError,
  RecordedOutput,
  RunnerFileUnavailableError,
  RunnerFileWriteError
} from "@beep/github-actions/ActionOutputs"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

/**
 * Registers a round trip for an error that carries a `cause`: a cause compares in Defect's JSON wire form, which omits
 * Error stacks and normalizes non-JSON values, so the decoded error is compared with the original through its encoding.
 */
const roundTripsInWireForm = <A, I>(name: string, schema: S.Codec<A, I>): void => {
  const encode = S.encodeEffect(schema)
  const decode = S.decodeEffect(schema)
  it.effect.prop(
    name,
    [Arbitrary.schema(schema)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* encode(value)
      const decoded = yield* decode(encoded)
      const reencoded = yield* encode(decoded)
      assert.deepStrictEqual(
        reencoded,
        encoded,
        "causes compare in Defect's JSON wire form, which omits Error stacks and normalizes non-JSON values"
      )
    }),
    runs
  )
}

describe("ActionOutputs schema fidelity", () => {
  roundTripsInWireForm("RunnerFileUnavailableError round-trips without decode failure", RunnerFileUnavailableError)
  roundTripsInWireForm("RunnerFileWriteError round-trips without decode failure", RunnerFileWriteError)
  roundTripsInWireForm("InvalidOutputNameError round-trips without decode failure", InvalidOutputNameError)
  roundTripsInWireForm("OutputEncodeError round-trips without decode failure", OutputEncodeError)
  roundTripsInWireForm("DetachedOutputError round-trips without decode failure", DetachedOutputError)
  roundTrips({ name: "RecordedOutput", schema: RecordedOutput })
})

const OutputPayload = S.Struct({ text: S.String, count: S.Int })

const OutputJson = S.fromJsonString(OutputPayload)

/** The value line of the one heredoc block the runner file holds. */
const valueLine = (written: string) => Effect.fromOption(A.get(Str.split(written, "\n"), 1))

it.layer(
  ActionOutputs.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(ActionEnvironment.layerTest({ GITHUB_OUTPUT: "/output" }), MemoryFileSystem.layer)
    )
  ),
  { timeout: "30 seconds" }
)((it) => {
  it.effect.prop(
    "JSON output formatting is stable and the runner receives the original value",
    [Arbitrary.schema(OutputPayload)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, unknown, ActionOutputs | FileSystem.FileSystem> {
      const outputs = yield* ActionOutputs
      const fs = yield* FileSystem.FileSystem
      yield* fs.writeFileString("/output", "")
      yield* outputs.setJson("payload", value, OutputPayload)
      const written = yield* fs.readFileString("/output")
      const text = yield* valueLine(written)
      const parsed = yield* S.decodeEffect(OutputJson)(text)
      assert.isTrue(S.toEquivalence(OutputPayload)(parsed, value))
      yield* fs.writeFileString("/output", "")
      yield* outputs.setJson("payload", parsed, OutputPayload)
      const rewritten = yield* fs.readFileString("/output")
      const reformatted = yield* valueLine(rewritten)
      assert.strictEqual(reformatted, text)
      const reparsed = yield* S.decodeEffect(OutputJson)(reformatted)
      assert.deepStrictEqual(reparsed, parsed)
    }),
    runs
  )
})
