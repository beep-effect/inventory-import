import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Line } from "@beep/jsonl/Line"

import { fcRuns } from "./support/fcRuns.ts"

const minimum100RunsRaisedByEnvironment = { arbitrary: fcRuns(100) }
const encoder = new TextEncoder()
const decoder = new TextDecoder()
const byteLength = (text: string): number => encoder.encode(text).length
const lossyUtf8RoundTrip = (text: string): string => decoder.decode(encoder.encode(text))
const UnknownJson = S.fromJsonString(S.Unknown)
const decodeJson = S.decodeResult(UnknownJson)
const encodeJson = S.encodeResult(UnknownJson)
const parseJson = (text: string): unknown => Result.getOrThrow(decodeJson(text))
const stringifyJson = (value: unknown): string => Result.getOrThrow(encodeJson(value))

// literal-case: JSON texts and line endings the reader is fed
const naiveSplitterBreakingPayload = S.Literals([
  '{"at":"2026-08-03T00:00:00Z","event":"mail-received","data":{}}',
  '{"note":"line1\\nline2"}',
  '{"emoji":"\u{1F600}","snow":"☃"}',
  "null",
  "42",
  '"a bare string"',
  "[1,2,3]",
  "{}"
])

// literal-case: JSON texts and line endings the reader is fed
const prefixUnparseableObjectPayload = S.Literals([
  '{"at":"2026-08-03T00:00:00Z","event":"mail-received","data":{}}',
  '{"note":"line1\\nline2"}',
  '{"emoji":"\u{1F600}","snow":"☃"}',
  "{}"
])

// literal-case: JSON texts and line endings the reader is fed
const brokenLine = S.Literals(['{"a":', "not json at all", "{", "}", '{"unterminated":"str'])

// literal-case: JSON texts and line endings the reader is fed
const terminator = S.Literals(["\n", "\r\n"])

const anyLine = S.Union([naiveSplitterBreakingPayload, brokenLine])

const journal = Arbitrary.schema(
  S.Tuple([S.Array(S.Tuple([anyLine, terminator])).check(S.isMaxLength(12)), S.UndefinedOr(anyLine)])
).pipe(
  Arbitrary.map(([lines, tail]) => {
    const body = A.join(
      A.map(lines, ([text, end]) => `${text}${end}`),
      ""
    )
    return P.isUndefined(tail) ? body : `${body}${tail}`
  })
)

const loneSurrogateCodeUnitText = S.Int.check(S.isBetween({ minimum: 0, maximum: 0xffff })).pipe(
  S.Array,
  Arbitrary.schema,
  Arbitrary.map((units) => String.fromCharCode(...units))
)

const scalarValueText = S.Int.check(
  S.isBetween({ minimum: 0, maximum: 0x10ffff }),
  S.makeFilter((codePoint) => !Num.between(codePoint, { minimum: 0xd800, maximum: 0xdfff }))
).pipe(
  S.Array,
  Arbitrary.schema,
  Arbitrary.map((codePoints) => String.fromCodePoint(...codePoints))
)

const oneOfArbitraries = <T>(choices: A.NonEmptyReadonlyArray<Arbitrary.Arbitrary<T>>): Arbitrary.Arbitrary<T> =>
  Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 0, maximum: choices.length - 1 }))).pipe(
    Arbitrary.flatMap((index) => A.getUnsafe(choices, index))
  )

const anyText = oneOfArbitraries<string>([
  journal,
  Arbitrary.schema(S.String),
  loneSurrogateCodeUnitText,
  scalarValueText,
  // literal-case: JSON texts and line endings the reader is fed
  Arbitrary.schema(S.Literals(["", "\n", "\r\n", "\n\n", "   ", "\ud800", "\ud800\n"]))
])

const cutPosition = S.Int.check(S.isBetween({ minimum: 0, maximum: 0x7fffffff }))

describe("Line properties", () => {
  it.effect.prop(
    "byteLength agrees with TextEncoder for any string",
    [loneSurrogateCodeUnitText],
    ([text]) =>
      Effect.sync(() => {
        assert.strictEqual(Line.byteLength(text), byteLength(text))
      }),
    minimum100RunsRaisedByEnvironment
  )

  it.effect.prop(
    "every slice's byte offsets address its own text in the source",
    [anyText],
    ([text]) =>
      Effect.sync(() => {
        const source = encoder.encode(text)
        for (const line of Line.split(text)) {
          const decoded = decoder.decode(source.subarray(line.offset, line.offset + line.length))
          assert.strictEqual(
            decoded,
            lossyUtf8RoundTrip(line.text),
            `offset ${line.offset} of ${stringifyJson(text)}: the oracle is the UTF-8 round trip, since a lone surrogate encodes to U+FFFD`
          )
        }
      }),
    minimum100RunsRaisedByEnvironment
  )

  it.effect.prop(
    "slices tile the source: each end is the next offset, the last is the length",
    [anyText],
    ([text]) =>
      Effect.sync(() => {
        const lines = Line.split(text)
        if (!A.isReadonlyArrayNonEmpty(lines)) {
          assert.strictEqual(byteLength(text), 0)
          return
        }
        assert.strictEqual(A.headNonEmpty(lines).offset, 0)
        for (const [line, next] of A.zip(lines, A.drop(lines, 1))) {
          assert.strictEqual(line.end, next.offset, "no gap and no overlap between lines")
        }
        assert.strictEqual(A.lastNonEmpty(lines).end, byteLength(text), "the last line ends at the end of the source")
      }),
    minimum100RunsRaisedByEnvironment
  )

  it.effect.prop(
    "no non-blank line is ever silently dropped",
    [anyText],
    ([text]) =>
      Effect.sync(() => {
        const nonBlank = A.filter(Line.split(text), (line) => !/^\s*$/u.test(line.text))
        assert.strictEqual(Line.parseAll(text).length, nonBlank.length)
      }),
    minimum100RunsRaisedByEnvironment
  )

  it.effect.prop(
    "consumedOffset never consumes an unterminated tail's bytes",
    [anyText],
    ([text]) =>
      Effect.sync(() => {
        const lines = Line.split(text)
        const consumed = Line.consumedOffset(text)
        assert.isAtLeast(consumed, 0)
        assert.isAtMost(consumed, byteLength(text))
        A.last(lines).pipe(
          O.filter((last) => !last.terminated),
          O.match({
            onNone: () => assert.strictEqual(consumed, byteLength(text)),
            onSome: (torn) => assert.strictEqual(consumed, torn.offset, "a torn tail is left for the next read")
          })
        )
      }),
    minimum100RunsRaisedByEnvironment
  )

  it.effect.prop(
    "lastValid is exactly the last success of parseAll",
    [anyText],
    ([text]) =>
      Effect.sync(() => {
        const successes = A.filter(Line.parseAll(text), Result.isSuccess)
        const last = Line.lastValid(text)
        O.match(A.last(successes), {
          onNone: () => assertNone(last),
          onSome: (lastSuccess) =>
            assertSome(
              O.map(last, (row) => row.line.offset),
              lastSuccess.success.line.offset
            )
        })
      }),
    minimum100RunsRaisedByEnvironment
  )

  it.effect.prop(
    "appending a well-formed terminated line supersedes a torn prefix and becomes the last valid line (correction by append)",
    [anyText, naiveSplitterBreakingPayload],
    ([prefix, line]) =>
      Effect.sync(() => {
        const source = `${prefix}${Str.isEmpty(prefix) || Str.endsWith("\n")(prefix) ? "" : "\n"}${line}\n`
        assertSome(
          O.map(Line.lastValid(source), (row) => row.value),
          parseJson(line)
        )
      }),
    minimum100RunsRaisedByEnvironment
  )

  it.effect.prop(
    "truncating a journal of object payloads mid-final-line walks back to the previous line (a torn scalar prefix such as 4 of 42 still parses; the envelope layer owns that hole)",
    [S.Array(prefixUnparseableObjectPayload).check(S.isBetweenLength(2, 8)), cutPosition],
    ([payloads, cut]) =>
      Effect.sync(() => {
        const head = A.join(
          A.map(A.dropRight(payloads, 1), (p) => `${p}\n`),
          ""
        )
        const tail = A.getUnsafe(payloads, payloads.length - 1)
        const keep = 1 + (cut % (tail.length - 1))
        const torn = `${head}${Str.slice(0, keep)(tail)}`
        const expected = A.getUnsafe(payloads, payloads.length - 2)
        assertSome(
          O.map(Line.lastValid(torn), (row) => row.value),
          parseJson(expected)
        )
      }),
    minimum100RunsRaisedByEnvironment
  )

  it.effect.prop(
    "is total: no input throws",
    [anyText],
    ([text]) =>
      Effect.sync(() => {
        assert.doesNotThrow(() => {
          Line.split(text)
          Line.parseAll(text)
          Line.lastValid(text)
          Line.consumedOffset(text)
          Line.byteLength(text)
        })
      }),
    minimum100RunsRaisedByEnvironment
  )
})
