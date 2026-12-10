import { assert, describe, it } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { parse as oracleParse, stringify as oracleStringify } from "smol-toml"

import { UnknownValue } from "@beep/schema/Wire"
import type { TomlParseError, TomlStringifyError } from "@beep/toml/Toml"
import { Toml } from "@beep/toml/Toml"
import { TomlLocalDate, TomlLocalDateTime, TomlLocalTime, TomlOffsetDateTime } from "@beep/toml/TomlDateTime"

import { readValid, readValidExpected, validCases } from "./corpus.ts"
import { assertMatchesTagged } from "./e2e/taggedJson.ts"

const MAX_SAFE_BIG = BigInt(Number.MAX_SAFE_INTEGER)

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME_RE = /^(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?$/
const DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:\d{2})?$/i

const truncateFractionToMilliseconds = (fraction: string | undefined): number =>
  O.match(O.fromUndefinedOr(fraction), {
    onNone: () => 0,
    onSome: (digits) => Number(Str.slice(0, 3)(Str.padEnd(3, "0")(digits)))
  })

const offsetToMinutes = (offset: string): number => {
  if (offset === "Z" || offset === "z") {
    return 0
  }
  const total = Number(Str.slice(1, 3)(offset)) * 60 + Number(Str.slice(4, 6)(offset))
  return Str.startsWith("-")(offset) && total !== 0 ? -total : total
}

const canonOracleDateTime = (dateTime: RegExpMatchArray): unknown => {
  const base = {
    year: Number(dateTime[1]),
    month: Number(dateTime[2]),
    day: Number(dateTime[3]),
    hour: Number(dateTime[4]),
    minute: Number(dateTime[5]),
    second: Number(dateTime[6]),
    ms: truncateFractionToMilliseconds(dateTime[7])
  }
  return O.match(O.fromUndefinedOr(dateTime[8]), {
    onNone: () => ({ $dt: "datetime-local", ...base }),
    onSome: (offset) => ({ $dt: "datetime", ...base, offset: offsetToMinutes(offset) })
  })
}

const canonOracleDate = (value: Date): unknown => {
  const iso = value.toISOString()
  return O.match(Str.match(DATETIME_RE)(iso), {
    onNone: () =>
      O.match(Str.match(DATE_RE)(iso), {
        onNone: () =>
          O.match(Str.match(TIME_RE)(iso), {
            onNone: () => ({ $dt: "unrecognized", iso }),
            onSome: (time) => ({
              $dt: "time-local",
              hour: Number(time[1]),
              minute: Number(time[2]),
              second: Number(time[3]),
              ms: truncateFractionToMilliseconds(time[4])
            })
          }),
        onSome: (date) => ({ $dt: "date-local", year: Number(date[1]), month: Number(date[2]), day: Number(date[3]) })
      }),
    onSome: canonOracleDateTime
  })
}

const truncateNanosecondsToMilliseconds = (nanosecond: number): number => Math.floor(nanosecond / 1_000_000)

const canonNonPrimitive = (value: unknown): unknown => {
  if (TomlOffsetDateTime.is(value)) {
    return {
      $dt: "datetime",
      year: value.year,
      month: value.month,
      day: value.day,
      hour: value.hour,
      minute: value.minute,
      second: value.second,
      ms: truncateNanosecondsToMilliseconds(value.nanosecond),
      offset: value.offsetMinutes === 0 ? 0 : value.offsetMinutes
    }
  }
  if (TomlLocalDateTime.is(value)) {
    return {
      $dt: "datetime-local",
      year: value.year,
      month: value.month,
      day: value.day,
      hour: value.hour,
      minute: value.minute,
      second: value.second,
      ms: truncateNanosecondsToMilliseconds(value.nanosecond)
    }
  }
  if (TomlLocalDate.is(value)) {
    return { $dt: "date-local", year: value.year, month: value.month, day: value.day }
  }
  if (TomlLocalTime.is(value)) {
    return {
      $dt: "time-local",
      hour: value.hour,
      minute: value.minute,
      second: value.second,
      ms: truncateNanosecondsToMilliseconds(value.nanosecond)
    }
  }
  return canonContainer(value)
}

const canonContainer = (value: unknown): unknown => {
  if (value instanceof Date) {
    return canonOracleDate(value)
  }
  if (A.isArray(value)) {
    return A.map(value, canon)
  }
  if (P.isObject(value)) {
    const record = value
    return R.fromEntries(A.map(R.keys(record), (key): [string, unknown] => [key, canon(record[key])]))
  }
  return value
}

const canonBigInt = (value: bigint): unknown =>
  value >= -MAX_SAFE_BIG && value <= MAX_SAFE_BIG ? Number(value) : value

const canonicalizeNaNAndNegativeZero = (value: number): unknown => {
  if (Number.isNaN(value)) {
    return { $nan: true }
  }
  return Object.is(value, -0) ? { $negativeZero: true } : value
}

const canon = (value: unknown): unknown => {
  if (P.isBigInt(value)) {
    return canonBigInt(value)
  }
  if (P.isNumber(value)) {
    return canonicalizeNaNAndNegativeZero(value)
  }
  return P.isString(value) || P.isBoolean(value) ? value : canonNonPrimitive(value)
}

const oracle = (text: string): unknown => oracleParse(text, { integersAsBigInt: true })

type Weighted<A> = readonly [weight: number, arbitrary: Arbitrary.Arbitrary<A>]

const weighted = <A>(choices: A.NonEmptyReadonlyArray<Weighted<A>>): Arbitrary.Arbitrary<A> => {
  const first = A.headNonEmpty(choices)
  const rest = A.tailNonEmpty(choices)
  const total = A.reduce(rest, first[0], (sum, [weight]) => sum + weight)
  return Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 0, maximum: total - 1 }))).pipe(
    Arbitrary.flatMap((ticket) => {
      let remaining = ticket - first[0]
      for (const [weight, arbitrary] of rest) {
        if (remaining < 0) break
        if (remaining < weight) return arbitrary
        remaining -= weight
      }
      return first[1]
    })
  )
}

const arrayOf: {
  (maxLength: number): <A>(item: Arbitrary.Arbitrary<A>) => Arbitrary.Arbitrary<Array<A>>
  <A>(item: Arbitrary.Arbitrary<A>, maxLength: number): Arbitrary.Arbitrary<Array<A>>
} = dual(2, <A>(item: Arbitrary.Arbitrary<A>, maxLength: number): Arbitrary.Arbitrary<Array<A>> =>
  Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 0, maximum: maxLength }))).pipe(
    Arbitrary.flatMap((length) => Arbitrary.all(A.makeBy(length, () => item)))
  )
)

const scalarCharArb = Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 0x20, maximum: 0x10ffff }))).pipe(
  Arbitrary.filter(P.not(Num.between({ minimum: 0xd800, maximum: 0xdfff }))),
  Arbitrary.map((codePoint) => String.fromCodePoint(codePoint))
)

const nastyCharArb = Arbitrary.schema(
  // literal-case: characters a TOML string must escape, written as the parser reads them
  S.Literals(['"', "\\", "\n", "\r", "\t", "\b", "\f", "\u0000", "\u001f", "\u007f", "'", " "])
)

const stringArb = arrayOf(
  weighted([
    [5, scalarCharArb],
    [3, nastyCharArb]
  ]),
  12
).pipe(Arbitrary.map((chars) => A.join(chars, "")))

const bareKeyArb = Arbitrary.schema(S.String.check(S.isPattern(/^[abzAZ_\-019]{1,8}$/)))

const quotedKeyArb = weighted<string>([
  // literal-case: quoted TOML keys, written as the parser reads them
  [1, Arbitrary.schema(S.Literals(["", "a.b", "a b", 'quo"te', "back\\slash", "uni é中", "\ttab", "new\nline"]))],
  [1, stringArb]
])

const keyArb = weighted([
  [3, bareKeyArb],
  [2, quotedKeyArb]
])

const integerArb = Arbitrary.schema(
  S.Union([
    S.Int.check(S.isBetween({ minimum: -(2 ** 31), maximum: 2 ** 31 - 1 })),
    S.Int.check(S.isBetween({ minimum: Number.MIN_SAFE_INTEGER, maximum: Number.MAX_SAFE_INTEGER }))
  ])
)

const INT64_MAX = 2n ** 63n - 1n

const bigintArb = Arbitrary.schema(S.BigInt.check(S.isBetweenBigInt({ minimum: -INT64_MAX, maximum: INT64_MAX })))

const infinityArb = Arbitrary.schema(S.Boolean).pipe(
  Arbitrary.map((positive) => (positive ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY))
)

const floatArb = weighted<number>([
  [9, Arbitrary.schema(S.Finite)],
  [1, infinityArb]
])

const leafArb: Arbitrary.Arbitrary<unknown> = weighted<unknown>([
  [3, stringArb],
  [2, integerArb],
  [2, floatArb],
  [1, bigintArb],
  [1, Arbitrary.schema(S.Boolean)]
])

function valueArb(depth: number): Arbitrary.Arbitrary<unknown> {
  if (depth <= 0) {
    return leafArb
  }
  return weighted<unknown>([
    [4, leafArb],
    [2, arrayOf(valueArb(depth - 1), 5)],
    [2, tableArb(depth - 1)]
  ])
}

function tableArb(depth: number): Arbitrary.Arbitrary<Record<string, unknown>> {
  return arrayOf(Arbitrary.all([keyArb, valueArb(depth)]), 5).pipe(Arbitrary.map((entries) => R.fromEntries(entries)))
}

const documentBoundedAtFourNestedTablesAndWidthFive = tableArb(3)

const REPRODUCIBLE_ORACLE_CHECK_OPTIONS: Arbitrary.CheckOptions = { runs: 250, seed: 20260710 }

describe("smol-toml differential oracle", () => {
  it.effect.prop(
    "our stringify parses identically under both parsers",
    [documentBoundedAtFourNestedTablesAndWidthFive],
    Effect.fnUntraced(function* ([document]): Effect.fn.Return<void, TomlParseError | TomlStringifyError> {
      const text = yield* Toml.stringify(document)
      const ours = yield* Toml.parse(text)
      assert.deepStrictEqual(canon(ours), canon(oracle(text)), text)
    }),
    { arbitrary: REPRODUCIBLE_ORACLE_CHECK_OPTIONS }
  )

  it.effect.prop(
    "the oracle's stringify parses identically under both parsers",
    [documentBoundedAtFourNestedTablesAndWidthFive],
    Effect.fnUntraced(function* ([document]): Effect.fn.Return<void, TomlParseError> {
      const text = oracleStringify(document)
      const ours = yield* Toml.parse(text)
      assert.deepStrictEqual(canon(ours), canon(oracle(text)), text)
    }),
    { arbitrary: REPRODUCIBLE_ORACLE_CHECK_OPTIONS }
  )

  it.effect(
    "NaN round-trips through our stringify into NaN under both parsers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TomlParseError | TomlStringifyError> {
      const text = yield* Toml.stringify({ x: Number.NaN })
      const ours = yield* Toml.parse(text)
      const theirs = oracle(text)
      if (!P.isObject(ours) || !P.isObject(theirs)) {
        assert.fail("expected both parsers to yield tables")
      }
      assert.isTrue(Number.isNaN(ours.x), "our parse must yield NaN")
      assert.isTrue(Number.isNaN(theirs.x), "the oracle's parse must yield NaN")
    })
  )
})

const README_VALID_COUNT = 214

const EXPECTED_ORACLE_DIVERGENCES: ReadonlyArray<string> = []

interface Divergence {
  readonly detail: string
  readonly file: string
}

describe("corpus differential", () => {
  const divergences: Array<Divergence> = []

  it("discovers the full valid corpus", () => {
    assert.isAtLeast(validCases.length, README_VALID_COUNT, "valid corpus walk came up short")
  })

  for (const relPath of validCases) {
    it.effect(
      relPath,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, TomlParseError> {
        const source = readValid(relPath)
        const ours = yield* Toml.parse(source)
        Result.match(
          Result.try(() => oracle(source)),
          {
            onFailure: (failure) => {
              divergences.push({
                file: relPath,
                detail: `oracle rejected: ${A.headNonEmpty(Str.split("\n")(String(failure)))}`
              })
              assertOursAgainstCorpus(ours, relPath)
            },
            onSuccess: (theirs) => {
              if (Eq.equals(canon(ours), canon(theirs))) {
                return
              }
              divergences.push({ file: relPath, detail: "oracle parse disagrees with ours" })
              assertOursAgainstCorpus(ours, relPath)
            }
          }
        )
      })
    )
  }

  it("pins the oracle divergence log after all per-file cases have accumulated", () => {
    assert.deepStrictEqual(
      A.sort(
        A.map(divergences, (divergence) => `${divergence.file}: ${divergence.detail}`),
        Order.String
      ),
      EXPECTED_ORACLE_DIVERGENCES
    )
  })
})

const assertOursAgainstCorpus: {
  (relPath: string): (ours: unknown) => void
  (ours: unknown, relPath: string): void
} = dual(2, (ours: unknown, relPath: string): void => {
  assertSuccess(
    Result.map(UnknownValue.FromJson.decodeUnknownResult(readValidExpected(relPath)), (expected) =>
      assertMatchesTagged(ours, expected, "$")
    ),
    undefined
  )
})
