import { assert, describe, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as Str from "effect/String"

import { MAX_NESTING_DEPTH, RawExpression, parse } from "../../src/internal/parser.ts"

describe("SPDX parser rejection paths", () => {
  it.effect(
    "raw schema validates recursive parser output without changing its plain records",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      for (const input of [
        "MIT",
        "GPL-2.0+",
        "LicenseRef-local",
        "DocumentRef-doc:LicenseRef-custom",
        "MIT WITH Classpath-exception-2.0",
        "LicenseRef-local WITH Classpath-exception-2.0",
        "(MIT OR Apache-2.0) AND (GPL-2.0+ OR LicenseRef-local)",
        "(MIT AND Apache-2.0) OR (LicenseRef-local AND DocumentRef-doc:LicenseRef-custom)"
      ]) {
        const parsed = O.getOrThrow(parse(input))
        assert.strictEqual(RawExpression.is(parsed), true, input)
        const decoded = yield* RawExpression.decodeEffect(parsed)
        assert.deepStrictEqual(decoded, parsed, input)
      }
    })
  )
  it.effect(
    "raw schema requires reference keys and restricts WITH to simple operands",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      assert.strictEqual(RawExpression.is({ kind: "LicenseRef", ref: "local", documentRef: undefined }), true)
      assert.strictEqual(RawExpression.is({ kind: "LicenseRef", ref: "local" }), false)
      assert.strictEqual(RawExpression.is({ kind: "License", id: "MIT", plus: "true" }), false)
      assert.strictEqual(
        RawExpression.is({
          kind: "With",
          license: O.getOrThrow(parse("MIT AND Apache-2.0")),
          exception: "Classpath-exception-2.0"
        }),
        false
      )
      assert.strictEqual(
        RawExpression.is({ kind: "And", left: O.getOrThrow(parse("MIT")), right: { kind: "unknown" } }),
        false
      )
      assert.strictEqual(
        RawExpression.is({ kind: "Or", left: { kind: "unknown" }, right: O.getOrThrow(parse("MIT")) }),
        false
      )
    })
  )
  it.effect(
    "rejects scanner errors and malformed document and license references",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      for (const input of [
        "MIT +",
        "+",
        "MIT\tOR Apache-2.0",
        "MIT_",
        "DocumentRef-doc",
        "DocumentRef-doc:",
        "DocumentRef-doc:AND",
        "DocumentRef-doc:MIT",
        "DocumentRef-:LicenseRef-x",
        "DocumentRef-doc:LicenseRef-",
        "LicenseRef-",
        "MIT WITH",
        "MIT WITH AND",
        "MIT WITH unknown",
        "MIT AND",
        "MIT OR",
        "(MIT",
        "(MIT OR)"
      ])
        assertNone(parse(input))
    })
  )
  it("reads an operator word inside a maximal idstring run as part of the id, not as an operator", () => {
    assert.deepStrictEqual<unknown>(
      parse("GPL-2.0-or-later"),
      O.some({ kind: "License", id: "GPL-2.0-or-later", plus: false })
    )
  })
  it.effect(
    "bounds recursion at each grammar entry and recovers on a fresh parse",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      for (const operator of ["OR", "AND"])
        assertNone(parse(A.join(A.replicate("MIT", MAX_NESTING_DEPTH + 1), ` ${operator} `)))
      const paddingThatTripsTheOrAndOrAtomGuard = ["MIT OR ", "MIT AND ", ""]
      for (const padding of paddingThatTripsTheOrAndOrAtomGuard)
        assertNone(parse(`${padding + Str.repeat(85)("(")}MIT${Str.repeat(85)(")")}`))
      assert.deepStrictEqual<unknown>(parse("MIT"), O.some({ kind: "License", id: "MIT", plus: false }))
    })
  )
})
