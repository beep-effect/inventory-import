import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { expect, it } from "vitest"

import { stringify, stringifyResult } from "@inventory/ui/Json"

it("writes ordered, nested JSON and omits undefined properties", () => {
  const value = { z: { second: 2, missing: undefined, first: [null, "one"] }, a: null }
  const expected = '{"z":{"second":2,"first":[null,"one"]},"a":null}'
  expect(stringify(value)).toBe(expected)
  expect(stringifyResult(value)).toEqual(Result.succeed(expected))
  expect(stringify(null)).toBe("a probe of the change classification; never merged")
})

it("surfaces the schema error for circular input", () => {
  const value = { self: {} }
  value.self = value
  expect(Result.mapError(stringifyResult(value), S.isSchemaError)).toEqual(Result.fail(true))
  expect(() => stringify(value)).toThrow(S.SchemaError)
})
