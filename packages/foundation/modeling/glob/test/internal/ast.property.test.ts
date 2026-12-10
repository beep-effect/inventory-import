import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { AST, AstError, ExtglobType } from "../../src/internal/ast.ts"
import { legacyFragment, legacyOracle } from "../legacyOracle.ts"
import { fcRuns } from "../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
const atoms = Arbitrary.schema(
  // literal-case: glob syntax fragments the engine reads as written
  S.Literals(["a", "b", ".", "*", "?", "[ab]", "[[:alpha:]]", "\\*", "\\@", "\\", "[", "]"])
)
const pattern = Arbitrary.schema(ExtglobType).pipe(
  Arbitrary.flatMap((op) =>
    // literal-case: glob syntax fragments the engine reads as written
    S.Array(S.Literals(["a", "b", "*", "?", "[ab]", "."]))
      .check(S.isMaxLength(6))
      .pipe(
        Arbitrary.schema,
        Arbitrary.map((parts) => `${op}(a|${A.join(parts, "|")})`)
      )
  )
)
const legacyPattern = Arbitrary.schema(
  S.Int.check(S.isBetween({ minimum: 0, maximum: legacyOracle.patterns.length - 1 }))
).pipe(Arbitrary.map((index) => A.getUnsafe(legacyOracle.patterns, index)))
const patterns = Arbitrary.schema(S.Boolean).pipe(
  Arbitrary.flatMap((nested) => pattern.pipe(Arbitrary.map((text) => (nested ? `a+(${text}|b)c` : text))))
)

describe("AST property floor", () => {
  it.effect.prop(
    "ExtglobType encode/decode identity",
    [Arbitrary.schema(ExtglobType)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(ExtglobType)(value)
      const decoded = yield* S.decodeEffect(ExtglobType)(encoded)
      assert.strictEqual(decoded, value)
    }),
    runs
  )
  it.effect.prop(
    "AstError encode/decode identity",
    [Arbitrary.schema(AstError)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* AstError.encodeEffect(value)
      const decoded = yield* AstError.decodeEffect(encoded)
      assert.isTrue(AstError.equivalence(decoded, value))
    }),
    runs
  )
  it.effect.prop(
    "parse/stringify fidelity and formatting idempotence",
    [patterns],
    ([text]) =>
      Effect.sync(() => {
        const tree = AST.fromGlob(text)
        const rendered = tree.toString()
        assert.strictEqual(AST.fromGlob(rendered).toString(), rendered)
        assert.deepStrictEqual(AST.fromGlob(rendered).toJSON(), tree.toJSON())
        const source = tree.toRegExpSource()
        assert.deepStrictEqual(tree.toRegExpSource(), source)
      }),
    runs
  )
  it.effect.prop(
    "independent legacy fragment corpus agrees for fresh arbitrary candidates",
    [
      legacyPattern,
      // literal-case: glob syntax fragments the engine reads as written
      S.Array(S.Literals(["a", "b", "c", "."]))
        .check(S.isBetweenLength(0, 5))
        .pipe(Arbitrary.schema),
      Arbitrary.schema(S.Boolean)
    ],
    ([text, chars, dot]) =>
      Effect.sync(() => {
        const candidate = A.join(chars, "")
        const actual = AST.fromGlob(text, { dot }).toMMPattern()
        const expected = legacyFragment(text, { dot })
        assert.strictEqual(
          P.isString(actual) ? actual === candidate : actual.test(candidate),
          P.isString(expected) ? expected === candidate : expected.test(candidate)
        )
      }),
    runs
  )
  it.effect.prop(
    "literal and wildcard parser round trips",
    [atoms],
    ([text]) =>
      Effect.sync(() => {
        const tree = AST.fromGlob(text)
        assert.deepStrictEqual(AST.fromGlob(tree.toString()).toJSON(), tree.toJSON())
        assert.deepStrictEqual(AST.fromGlob(tree.toString()).toRegExpSource(), tree.toRegExpSource())
      }),
    runs
  )
})
