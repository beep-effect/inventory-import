import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"

import { ConfigCodecError } from "@beep/config-file/ConfigCodec"
import { YamlCodec } from "@beep/config-file/YamlCodec"
import { YamlStringifyError } from "@beep/yaml/Yaml"

describe("YamlCodec stringify failures", () => {
  it.effect(
    "preserves a circular-reference failure and the offending value structurally",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
      const circular: Record<string, unknown> = R.empty<string, unknown>()
      circular.self = circular
      const error = yield* Effect.flip(YamlCodec.stringify(circular))
      assert.isTrue(ConfigCodecError.is(error))
      assert.strictEqual(error.codec, "yaml")
      assert.strictEqual(error.operation, "Stringify")
      assert.isUndefined(error.path)
      const cause = error.cause
      assert.instanceOf(cause, YamlStringifyError)
      assert.strictEqual(cause.value, circular)
      assert.isTrue(A.some(cause.diagnostics, (diagnostic) => diagnostic.code === "CircularReference"))
    })
  )

  it.effect(
    "reports excessive output nesting as a typed stringify failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
      const leaf: unknown = "leaf"
      const nested = A.reduce(
        A.makeBy(1000, () => 0),
        leaf,
        (inner) => [inner]
      )
      const error = yield* Effect.flip(YamlCodec.stringify(nested))
      assert.isTrue(ConfigCodecError.is(error))
      assert.strictEqual(error.codec, "yaml")
      assert.strictEqual(error.operation, "Stringify")
      const cause = error.cause
      assert.instanceOf(cause, YamlStringifyError)
      assert.strictEqual(cause.value, nested)
      assert.isTrue(A.some(cause.diagnostics, (diagnostic) => diagnostic.code === "NestingDepthExceeded"))
    })
  )
})
