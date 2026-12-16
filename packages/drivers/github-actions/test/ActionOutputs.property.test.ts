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
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../src/internal/identity.ts"
import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

/**
 * Registers a round trip for an error that carries a `cause`: a cause compares in Defect's JSON wire form, which omits
 * Error stacks and normalizes non-JSON values, so the decoded error is compared with the original through its encoding.
 */
const roundTripsInWireForm = <A, I>({
  name,
  schema
}: {
  readonly name: string
  readonly schema: S.Codec<A, I>
}): void => {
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
  roundTripsInWireForm({
    name: "RunnerFileUnavailableError round-trips without decode failure",
    schema: RunnerFileUnavailableError
  })
  roundTripsInWireForm({
    name: "RunnerFileWriteError round-trips without decode failure",
    schema: RunnerFileWriteError
  })
  roundTripsInWireForm({
    name: "InvalidOutputNameError round-trips without decode failure",
    schema: InvalidOutputNameError
  })
  roundTripsInWireForm({ name: "OutputEncodeError round-trips without decode failure", schema: OutputEncodeError })
  roundTripsInWireForm({ name: "DetachedOutputError round-trips without decode failure", schema: DetachedOutputError })
  roundTrips({ name: "RecordedOutput", schema: RecordedOutput })
})

class OutputPayload extends S.Opaque<OutputPayload, { readonly brand: unique symbol }>()(
  S.Struct({ text: S.String, count: S.Int }).pipe(
    $I.annotate("OutputPayload", { description: "A payload with a text and a whole count." })
  )
) {}

const OutputJson = S.fromJsonString(OutputPayload).pipe(
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
)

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
      const parsed = yield* OutputJson.decodeEffect(text)
      assert.isTrue(S.toEquivalence(OutputPayload)(parsed, value))
      yield* fs.writeFileString("/output", "")
      yield* outputs.setJson("payload", parsed, OutputPayload)
      const rewritten = yield* fs.readFileString("/output")
      const reformatted = yield* valueLine(rewritten)
      assert.strictEqual(reformatted, text)
      const reparsed = yield* OutputJson.decodeEffect(reformatted)
      assert.deepStrictEqual(reparsed, parsed)
    }),
    runs
  )
})
