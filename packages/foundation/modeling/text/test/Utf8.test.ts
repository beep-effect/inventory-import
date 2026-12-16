import * as NodeBuffer from "node:buffer"

import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as ByteSize from "effect/ByteSize"
import * as S from "effect/Schema"

import * as Utf8 from "@beep/text/Utf8"

import { fcRuns } from "./support/fcRuns.ts"

const utf16Text = S.Int.check(S.isBetween({ minimum: 0, maximum: 0xffff })).pipe(
  S.Array,
  Arbitrary.schema,
  Arbitrary.map((units) => String.fromCharCode(...units))
)

describe("Utf8", () => {
  it.each([
    ["", 0],
    ["abc", 3],
    ["é", 2],
    ["€", 3],
    ["😀", 4],
    ["e\u0301", 3],
    ["\ud800", 3],
    ["\udc00", 3],
    ["\ud800a", 4],
    ["\ud800\ud800", 6],
    ["\ud800\udfff", 4],
    ['"é\\n😀"\r\n', 12]
  ])("measures %j as %i UTF-8 bytes", (text, bytes) => {
    assert.strictEqual(Utf8.byteLength(text), bytes)
    assert.strictEqual(ByteSize.toNumberUnsafe(Utf8.size(text)), bytes)
  })

  it.prop(
    "matches Node's UTF-8 byte count for arbitrary UTF-16 strings",
    [utf16Text],
    ([text]) => {
      const bytes = NodeBuffer.Buffer.byteLength(text, "utf8")
      assert.strictEqual(Utf8.byteLength(text), bytes)
      assert.strictEqual(ByteSize.toNumberUnsafe(Utf8.size(text)), bytes)
    },
    { arbitrary: fcRuns(100) }
  )
})
