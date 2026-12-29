import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { minimatch } from "minimatch"

import { GlobPattern, GlobPatternError, GlobPatternOptions } from "@beep/glob/GlobPattern"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

const outside = "\u{1000d}"

// Half of the candidate's characters lie outside the basic plane, and every pattern part counts characters or is one.
// The port keeps minimatch 10.x answers for backslashes, extglobs and the candidates "." and "..", so none is drawn.
// literal-case: glob syntax, read as written by minimatch
const PatternPart = S.Literals(["?", "?", "?", "*", "[!a]", "a", ".", outside])
// literal-case: characters of a path, read as written by minimatch
const CandidateCharacter = S.Literals(["a", ".a", outside, "\u{1f600}"])

describe("GlobPattern schema and compilation laws", () => {
  it.effect.prop(
    "options encode/decode preserves every option",
    [Arbitrary.schema(GlobPatternOptions)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(GlobPatternOptions)(value)
      const decoded = yield* S.decodeEffect(GlobPatternOptions)(encoded)
      assert.deepStrictEqual(decoded, value)
    }),
    runs
  )

  it.effect.prop(
    "guard errors encode/decode preserves diagnostic fields",
    [Arbitrary.schema(GlobPatternError)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* GlobPatternError.encodeEffect(value)
      const decoded = yield* GlobPatternError.decodeEffect(encoded)
      const value1 = yield* GlobPatternError.encodeEffect(decoded)
      assert.deepStrictEqual(value1, encoded)
      assert.strictEqual(decoded.message, value.message)
    }),
    runs
  )

  it.effect.prop(
    "pattern schema round trips retain source and matching",
    [Arbitrary.schema(GlobPattern), Arbitrary.schema(S.String)],
    Effect.fnUntraced(function* ([value, candidate]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* GlobPattern.encodeEffect(value)
      const decoded = yield* GlobPattern.decodeEffect(encoded)
      assert.deepStrictEqual(decoded, value)
      assert.strictEqual(decoded.matches(candidate), value.matches(candidate))
    }),
    runs
  )

  it.effect.prop(
    "FromString preserves source, parse/stringify fidelity and compilation idempotence",
    [Arbitrary.schema(GlobPattern.FromString), Arbitrary.schema(S.String)],
    Effect.fnUntraced(function* ([value, candidate]): Effect.fn.Return<void, GlobPatternError | S.SchemaError> {
      const text = yield* GlobPattern.FromString.encodeEffect(value)
      const decoded = yield* GlobPattern.FromString.decodeEffect(text)
      assert.deepStrictEqual(decoded, value)
      const formatted = yield* GlobPattern.FromString.encodeEffect(decoded)
      assert.strictEqual(formatted, text)
      const reparsed = yield* GlobPattern.FromString.decodeEffect(formatted)
      assert.deepStrictEqual(reparsed, decoded)
      const recompiled = yield* GlobPattern.compile(reparsed.source)
      assert.strictEqual(recompiled.matches(candidate), decoded.matches(candidate))
      assert.strictEqual(decoded.matches(candidate), minimatch(candidate, text, { platform: "linux" }))
      assert.strictEqual(recompiled.enumerationPrefix, decoded.enumerationPrefix)
      assert.strictEqual(recompiled.crossesSegments, decoded.crossesSegments)
    }),
    runs
  )

  it.effect.prop(
    "counts characters outside the basic plane as the installed minimatch does",
    [
      Arbitrary.array(Arbitrary.schema(PatternPart), { minLength: 1, maxLength: 4 }),
      Arbitrary.array(Arbitrary.schema(CandidateCharacter), { minLength: 1, maxLength: 4 }),
      Arbitrary.schema(S.Boolean),
      Arbitrary.schema(S.Boolean)
    ],
    Effect.fnUntraced(function* ([parts, characters, dot, nocase]): Effect.fn.Return<void, GlobPatternError> {
      const pattern = A.join(parts, "")
      const candidate = A.join(characters, "")
      const compiled = yield* GlobPattern.compile(pattern, GlobPatternOptions.make({ dot, nocase }))
      assert.strictEqual(compiled.matches(candidate), minimatch(candidate, pattern, { dot, nocase, platform: "linux" }))
    }),
    runs
  )

  it.effect.prop(
    "escape/unescape faithfully encodes literals and canonical encoding is idempotent",
    [Arbitrary.schema(S.String)],
    Effect.fnUntraced(function* ([literal]): Effect.fn.Return<void> {
      const escaped = GlobPattern.escape(literal)
      const decoded = GlobPattern.unescape(escaped)
      assert.strictEqual(decoded, literal)
      assert.strictEqual(GlobPattern.escape(decoded), escaped)
      assert.strictEqual(GlobPattern.unescape(GlobPattern.escape(decoded)), decoded)
    }),
    runs
  )
})
