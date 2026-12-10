import { assert } from "@effect/vitest"
import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { TomlLocalDate, TomlLocalDateTime, TomlLocalTime, TomlOffsetDateTime } from "@beep/toml/TomlDateTime"

import { classifyValueToken } from "../../src/internal/scanner.ts"

const LEAF_TAGS: ReadonlyArray<string> = [
  "string",
  "integer",
  "float",
  "bool",
  "datetime",
  "datetime-local",
  "date-local",
  "time-local"
]

interface TaggedLeaf {
  readonly type: string
  readonly value: string
}

const isTaggedLeaf = (candidate: unknown): candidate is TaggedLeaf =>
  P.isObject(candidate) &&
  R.size(candidate) === 2 &&
  P.isString(candidate.type) &&
  P.isString(candidate.value) &&
  A.contains(LEAF_TAGS, candidate.type)

type DateTimeClass = (new (...args: ReadonlyArray<never>) => object) & { readonly name: string }

const DATETIME_CLASSES: Record<"datetime" | "datetime-local" | "date-local" | "time-local", DateTimeClass> = {
  datetime: TomlOffsetDateTime,
  "datetime-local": TomlLocalDateTime,
  "date-local": TomlLocalDate,
  "time-local": TomlLocalTime
}

const INF_SPELLINGS: Record<string, number> = {
  inf: Number.POSITIVE_INFINITY,
  "+inf": Number.POSITIVE_INFINITY,
  "-inf": Number.NEGATIVE_INFINITY
}

interface Comparison<Expected> {
  readonly actual: unknown
  readonly expected: Expected
  readonly path: string
}

type LeafAsserter = (comparison: Comparison<TaggedLeaf>) => void

const assertStringLeaf: LeafAsserter = ({ actual, expected, path }) => {
  assert.strictEqual(actual, expected.value, `${path}: string mismatch`)
}

const assertIntegerLeaf: LeafAsserter = ({ actual, expected, path }) => {
  if (!P.isNumber(actual) && !P.isBigInt(actual)) {
    assert.fail(`${path}: expected an integer (number | bigint), got ${typeof actual}`)
  }
  if (P.isNumber(actual)) {
    assert.isTrue(Number.isInteger(actual), `${path}: expected an integer, got non-integral number ${actual}`)
  }
  assert.isTrue(
    BigInt(expected.value) === BigInt(actual),
    `${path}: expected integer ${expected.value}, got ${String(actual)}`
  )
}

const assertFloatLeaf: LeafAsserter = ({ actual, expected, path }) => {
  assert.isTrue(P.isNumber(actual), `${path}: expected a float (number), got ${typeof actual}`)
  O.match(R.get(INF_SPELLINGS, expected.value), {
    onNone: () => {
      if (Str.includes("nan")(expected.value)) {
        assert.isTrue(Number.isNaN(actual), `${path}: expected nan, got ${String(actual)}`)
        return
      }
      assert.isTrue(
        Object.is(actual, Number(expected.value)),
        `${path}: expected float ${expected.value}, got ${String(actual)}`
      )
    },
    onSome: (spelledInfinity) => {
      assert.strictEqual(actual, spelledInfinity, `${path}: expected ${expected.value}`)
    }
  })
}

const assertBoolLeaf: LeafAsserter = ({ actual, expected, path }) => {
  assert.strictEqual(actual, expected.value === "true", `${path}: bool mismatch`)
}

const dateTimeLeafAsserter =
  (cls: DateTimeClass): LeafAsserter =>
  ({ actual, expected, path }) => {
    assert.isTrue(actual instanceof cls, `${path}: expected a ${cls.name}`)
    const reparsed = classifyValueToken(expected.value, 0)
    assert.isTrue(
      reparsed instanceof cls,
      `${path}: corpus expected value ${expected.value} did not classify as ${cls.name}`
    )
    assert.isTrue(Eq.equals(actual, reparsed), `${path}: expected ${expected.value}, got ${String(actual)}`)
  }

const LEAF_ASSERTERS: Record<string, LeafAsserter> = {
  string: assertStringLeaf,
  integer: assertIntegerLeaf,
  float: assertFloatLeaf,
  bool: assertBoolLeaf,
  datetime: dateTimeLeafAsserter(DATETIME_CLASSES.datetime),
  "datetime-local": dateTimeLeafAsserter(DATETIME_CLASSES["datetime-local"]),
  "date-local": dateTimeLeafAsserter(DATETIME_CLASSES["date-local"]),
  "time-local": dateTimeLeafAsserter(DATETIME_CLASSES["time-local"])
}

const assertLeaf = (comparison: Comparison<TaggedLeaf>): void =>
  O.match(R.get(LEAF_ASSERTERS, comparison.expected.type), {
    onNone: () => assert.fail(`${comparison.path}: unknown toml-test tag ${comparison.expected.type}`),
    onSome: (asserter) => asserter(comparison)
  })

const assertArrayMatches = ({ actual, expected, path }: Comparison<ReadonlyArray<unknown>>): void => {
  if (!A.isArray(actual)) {
    assert.fail(`${path}: expected an array, got ${typeof actual}`)
  }
  assert.strictEqual(actual.length, expected.length, `${path}: array length mismatch`)
  A.forEach(expected, (item, i) => {
    assertMatchesTagged(A.getUnsafe(actual, i), item, `${path}[${i}]`)
  })
}

const assertTableMatches = ({ actual, expected, path }: Comparison<unknown>): void => {
  if (!P.isObject(expected)) {
    assert.fail(`${path}: corpus expectation is not an object, array or tagged leaf`)
  }
  if (!P.isObject(actual)) {
    assert.fail(`${path}: expected a table, got ${A.isArray(actual) ? "array" : typeof actual}`)
  }
  const expectedKeys = A.sort(R.keys(expected), Order.String)
  const actualKeys = A.sort(R.keys(actual), Order.String)
  assert.deepStrictEqual(actualKeys, expectedKeys, `${path}: key set mismatch`)
  for (const key of expectedKeys) {
    assertMatchesTagged(actual[key], expected[key], `${path}.${key}`)
  }
}

/**
 * Assert that `actual` (a `Toml.parse` result) matches `expected` (the parsed
 * tagged-JSON expectation). Containers recurse with exact key sets / lengths;
 * leaves dispatch on the tag. Throws assert failures carrying `path`.
 */
export function assertMatchesTagged(actual: unknown, expected: unknown, path: string): void
export function assertMatchesTagged(expected: unknown, path: string): (actual: unknown) => void
export function assertMatchesTagged(
  ...args: [actual: unknown, expected: unknown, path: string] | [expected: unknown, path: string]
): void | ((actual: unknown) => void) {
  return args.length === 3
    ? assertMatchesTaggedDual(args[0], args[1], args[2])
    : assertMatchesTaggedDual(args[0], args[1])
}

const assertMatchesTaggedDual: {
  (actual: unknown, expected: unknown, path: string): void
  (expected: unknown, path: string): (actual: unknown) => void
} = dual(3, function assertMatchesTagged(actual: unknown, expected: unknown, path: string): void {
  if (isTaggedLeaf(expected)) {
    assertLeaf({ actual, expected, path })
    return
  }
  if (A.isArray(expected)) {
    assertArrayMatches({ actual, expected, path })
    return
  }
  assertTableMatches({ actual, expected, path })
})
