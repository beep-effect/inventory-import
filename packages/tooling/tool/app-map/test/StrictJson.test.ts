/**
 * The strict reading of JSON text: an object that names one key twice, at any depth, is refused.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"

import { hasDuplicateKeys } from "../src/StrictJson.rules.ts"

describe("a key named twice in one object", () => {
  it("is found at the top, inside a nested object and inside an array's object", () => {
    const repeated = [
      '{"tag":"Items.create","tag":"Items.watch"}',
      '{"a":{"b":1,"b":2}}',
      '[{"a":1},{"b":1,"b":2}]',
      '{"a":[1,{"c":1}],"a":0}'
    ]
    expect(A.map(repeated, hasDuplicateKeys)).toEqual([true, true, true, true])
  })

  it("compares keys as they decode, so an escape names the same key", () => {
    expect(hasDuplicateKeys('{"a":1,"\\u0061":2}')).toBe(true)
  })

  it("is not found where equal keys sit in sibling objects, or where a value repeats a key's text", () => {
    const whole = [
      '{"a":{"b":1},"c":{"b":2}}',
      '[{"a":1},{"a":2}]',
      '{"a":"a","b":["a","a"]}',
      '{"a":"x\\"y","b":"x\\"y"}',
      '{"a":{},"b":[]}',
      "[]",
      "42"
    ]
    expect(A.map(whole, hasDuplicateKeys)).toEqual(A.map(whole, () => false))
  })

  it("is found for a key that does not decode", () => {
    expect(hasDuplicateKeys('{"\\x":1}')).toBe(true)
  })
})
