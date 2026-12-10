import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { InvalidSpdxExpressionError } from "@beep/spdx/License"
import { SpdxExpression } from "@beep/spdx/SpdxExpression"

import { $I } from "../../src/internal/identity.ts"
import { parse } from "../../src/internal/parser.ts"
import { fcRuns } from "../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
class ExpressionText extends S.Opaque<ExpressionText, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: SPDX defines these license identifiers and operator spellings.
    left: S.Literals(["MIT", "GPL-2.0-only+", "LicenseRef-local", "DocumentRef-doc:LicenseRef-local"]),
    // literal-case: SPDX defines these license identifiers and operator spellings.
    right: S.Literals(["Apache-2.0", "BSD-3-Clause", "GPL-3.0-only WITH Classpath-exception-2.0"]),
    // literal-case: SPDX defines these license identifiers and operator spellings.
    operator: S.Literals(["AND", "OR", "and", "or"])
  }).pipe(
    $I.annotate("ExpressionText", {
      description: "Arbitrary SPDX expression pieces for parser round-trip tests."
    })
  )
) {}

describe("raw SPDX parser property floor", () => {
  it.effect.prop(
    "parse/stringify/parse fidelity and canonical format idempotence preserve precedence",
    [Arbitrary.schema(ExpressionText)],
    Effect.fnUntraced(function* ([parts]): Effect.fn.Return<void, InvalidSpdxExpressionError> {
      const input = `${parts.left} ${parts.operator} ${parts.right} AND MIT`
      const expression = yield* SpdxExpression.parse(input)
      const formatted = expression.toString()
      assert.deepStrictEqual(parse(formatted), parse(input))
      assert.strictEqual((yield* SpdxExpression.parse(formatted)).toString(), formatted)
      assert.deepStrictEqual(parse(`(${formatted})`), parse(input))
    }),
    runs
  )
})
