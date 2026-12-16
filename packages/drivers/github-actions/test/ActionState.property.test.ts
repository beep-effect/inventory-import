import { assert, describe, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
import { ActionOutputs } from "@beep/github-actions/ActionOutputs"
import { ActionState, ActionStateError, InvalidActionStateNameError } from "@beep/github-actions/ActionState"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../src/internal/identity.ts"
import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

const encodeDefect = S.encodeEffect(S.Defect())

// A cause compares in Defect's JSON wire form, which omits Error stacks and normalizes non-JSON values.
const defectWireForm = Effect.fnUntraced(function* <A extends object>(
  value: A
): Effect.fn.Return<object, S.SchemaError> {
  const fields = "name" in value ? { ...value, name: value.name } : { ...value }
  return "cause" in value ? { ...fields, cause: yield* encodeDefect(value.cause) } : fields
})

interface DefectRoundTrip<A extends object, I> {
  readonly name: string
  readonly schema: S.Codec<A, I>
}

const defectRoundTrips = <A extends object, I>({ name, schema }: DefectRoundTrip<A, I>): void => {
  const encode = S.encodeEffect(schema)
  const decode = S.decodeEffect(schema)
  it.effect.prop(
    name,
    [Arbitrary.schema(schema)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* encode(value)
      const decoded = yield* decode(encoded)
      const structural1 = yield* defectWireForm(decoded)
      const structural5 = yield* defectWireForm(value)
      assert.deepStrictEqual(
        structural1,
        structural5,
        "causes compare in Defect's JSON wire form, which omits Error stacks and normalizes non-JSON values"
      )
      const value2 = yield* encode(decoded)
      assert.deepStrictEqual(value2, encoded)
    }),
    runs
  )
}

describe("ActionState schema fidelity", () => {
  defectRoundTrips({
    name: "InvalidActionStateNameError round-trips without decode failure",
    schema: InvalidActionStateNameError
  })
  defectRoundTrips({ name: "ActionStateError round-trips without decode failure", schema: ActionStateError })
})

// A phase payload with a text and a whole count.
class StatePayload extends S.Opaque<StatePayload, { readonly brand: unique symbol }>()(
  S.Struct({ text: S.String, count: S.Int }).pipe(
    $I.annotate("StatePayload", { description: "A phase payload with a text and a whole count." })
  )
) {}

const StateJson = S.fromJsonString(StatePayload).pipe(
  withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
)

const phaseEnvironment: Record<string, string> = { GITHUB_STATE: "/state" }

it.layer(
  ActionState.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        ActionEnvironment.layerFrom(phaseEnvironment).pipe(Layer.provide(MemoryFileSystem.layer)),
        MemoryFileSystem.layer,
        ActionOutputs.layerTest()
      )
    )
  ),
  { timeout: "30 seconds" }
)((it) => {
  it.effect.prop(
    "phase-state parsing preserves values and save/read/save has stable JSON",
    [Arbitrary.schema(StatePayload)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, unknown, ActionState | FileSystem.FileSystem> {
      const state = yield* ActionState
      const fs = yield* FileSystem.FileSystem
      yield* fs.writeFileString("/state", "")
      yield* state.save("payload", value, StatePayload)
      const readFileString3 = yield* fs.readFileString("/state")
      const text = Str.split(readFileString3, "\n")[1]
      assertDefined(text)
      phaseEnvironment.STATE_payload = text
      const parsed = yield* state.get("payload", StatePayload)
      assert.isTrue(S.toEquivalence(StatePayload)(parsed, value))
      yield* fs.writeFileString("/state", "")
      yield* state.save("payload", parsed, StatePayload)
      const readFileString4 = yield* fs.readFileString("/state")
      const reformatted = Str.split(readFileString4, "\n")[1]
      assertDefined(reformatted)
      assert.strictEqual(reformatted, text)
      phaseEnvironment.STATE_payload = yield* StateJson.encodeEffect(StatePayload.make(parsed))
      const got = yield* state.get("payload", StatePayload)
      assert.deepStrictEqual(got, parsed)
    }),
    runs
  )
})
