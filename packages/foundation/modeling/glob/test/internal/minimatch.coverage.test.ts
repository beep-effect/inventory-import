import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { EngineOptionsInput } from "../../src/internal/minimatch.ts"
import { GLOBSTAR, Minimatch } from "../../src/internal/minimatch.ts"
import { EngineOptions } from "../../src/internal/types.ts"
import { legacyOracle } from "../legacyOracle.ts"

const patterns = [
  "*",
  "*.*",
  ".*",
  "*.TS",
  "?",
  "??",
  "?.TS",
  "??.ts",
  "[ab]",
  "@(a|b)",
  "a",
  "a/b",
  "**",
  "**/a",
  "a/**",
  "a/**/b",
  "**/a/**/b/**",
  "a/**/b/**/c",
  "**/**",
  "{a,b}",
  "!a",
  "",
  "#comment",
  "a/../b",
  "./.",
  "./",
  "a/**/../b/c",
  "//?/C:/a/*",
  "//server/share/*",
  "C:/a/*",
  "//s*/share/*",
  "//server/s*/a",
  "//?/foo/a"
]
const candidates = [
  "",
  ".",
  "..",
  ".a",
  ".a.TS",
  "a",
  "b",
  "a.TS",
  "b.ts",
  "ab.ts",
  "ABC.TS",
  "a.b",
  "a/b",
  "a/b/",
  "a/b/c",
  "a/x/b/y/c",
  "a/.x/b",
  "a/./b",
  "a/../b",
  "a/x/b/y/z",
  "a/x/b/y/a/b/z",
  "/",
  "//",
  "a//b",
  "./",
  "C:/a/b",
  "c:/a/b",
  "D:/a/b",
  "//?/C:/a/b",
  "//server/share/a",
  "C:\\a\\b"
]
const options: Array<EngineOptionsInput> = [
  {},
  { dot: true },
  { nocase: true },
  { dot: true, nocase: true },
  { partial: true },
  { noglobstar: true },
  { optimizationLevel: 0 },
  { optimizationLevel: 2 },
  { optimizationLevel: 2, preserveMultipleSlashes: true },
  { platform: "win32", nocase: true },
  { platform: "win32", windowsNoMagicRoot: false },
  { flipNegate: true },
  { matchBase: true },
  { nocomment: true },
  { nonegate: true }
]

const regexMatches: {
  (re: RegExp | false, candidate: string): boolean
  (candidate: string): (re: RegExp | false) => boolean
} = dual(2, (re: RegExp | false, candidate: string): boolean => (re === false ? false : re.test(candidate)))

const assertRegexParity: {
  (pattern: string, re: RegExp | false, oracleRe: O.Option<RegExp>): void
  (re: RegExp | false, oracleRe: O.Option<RegExp>): (pattern: string) => void
} = dual(3, (pattern: string, re: RegExp | false, oracleRe: O.Option<RegExp>): void => {
  for (const candidate of candidates) {
    assert.strictEqual(
      regexMatches(re, candidate),
      O.match(oracleRe, {
        onNone: () => regexMatches(false, candidate),
        onSome: (oracle) => regexMatches(oracle, candidate)
      }),
      `regex ${pattern} against ${candidate}`
    )
  }
})

const sameOptions = S.toEquivalence(EngineOptions)
const sameParts = S.toEquivalence(S.Array(S.String))

const assertPatternParity: {
  (pattern: string, opts: EngineOptionsInput): void
  (opts: EngineOptionsInput): (pattern: string) => void
} = dual(2, (pattern: string, opts: EngineOptionsInput): void => {
  const actual = new Minimatch(pattern, opts)
  const reference = A.findFirst(
    legacyOracle.regexps,
    ([text, recorded]) => text === pattern && sameOptions(recorded, EngineOptions.make(opts))
  ).pipe(O.getOrThrowWith(() => new Error(`Missing independent regex reference: ${pattern}`)))
  assert.strictEqual(actual.hasMagic(), reference[4])
  assert.strictEqual(candidates.length, reference[5].length)
  for (const [candidate, [recorded, expected]] of A.zip(candidates, reference[5])) {
    assert.strictEqual(candidate, recorded)
    assert.strictEqual(actual.match(candidate), expected, `${pattern} against ${candidate}`)
  }
  const re = actual.makeRe()
  const oracleRe = O.map(reference[2], (source) => new RegExp(source, reference[3]))
  assert.strictEqual(actual.makeRe(), re)
  const partialPrefixRegexIsADeliberateNewerUpstreamFeatureOutsideParity = opts.partial === true
  if (!partialPrefixRegexIsADeliberateNewerUpstreamFeatureOutsideParity) assertRegexParity(pattern, re, oracleRe)
})

const optimizerParts: Array<Array<string>> = [
  [],
  [""],
  ["."],
  [".."],
  ["a", ".."],
  [".", "."],
  [".", ""],
  ["", "", "server", ".", "x"],
  ["a", "", ".", "b"],
  ["**", "**", "a", "**"],
  ["**", ".."],
  ["**", "..", ""],
  ["**", "..", ".", "x"],
  ["**", "..", "..", "x"],
  ["**", "..", "a", "."],
  ["**", "..", "a", ".."],
  ["**", "..", "a", ""],
  ["**", "..", "a", "b"],
  ["a", "..", "**"],
  ["C:", "..", "x"],
  ["*", "a"],
  ["a", "*"],
  ["*", "*"],
  ["", ".."],
  [".", ".."],
  ["..", ".."],
  ["**", "..", "a"]
]

type OptimizerReference = (typeof legacyOracle.optimizer)[number]

const assertSingleSegmentParity: {
  (actual: Minimatch, segments: Array<string>, reference: OptimizerReference): void
  (segments: Array<string>, reference: OptimizerReference): (actual: Minimatch) => void
} = dual(3, (actual: Minimatch, segments: Array<string>, reference: OptimizerReference): void => {
  assert.deepStrictEqual(actual.levelTwoFileOptimize([...segments]), reference[2])
  assert.deepStrictEqual(actual.levelOneOptimize([[...segments]]), reference[3])
  assert.deepStrictEqual(actual.firstPhasePreProcess([[...segments]]), reference[4])
  assert.deepStrictEqual(actual.adjascentGlobstarOptimize([[...segments]]), reference[5])
})

const assertSegmentPairParity: {
  (actual: Minimatch, segments: Array<string>, other: Array<string>, reference: OptimizerReference): void
  (segments: Array<string>, other: Array<string>, reference: OptimizerReference): (actual: Minimatch) => void
} = dual(4, (actual: Minimatch, segments: Array<string>, other: Array<string>, reference: OptimizerReference): void => {
  for (const empty of [false, true]) {
    const pair = A.findFirst(
      reference[6],
      ([recorded, capturedEmpty]) => capturedEmpty === empty && sameParts(recorded, other)
    ).pipe(O.getOrThrowWith(() => new Error("Missing independent optimizer pair reference")))
    const merged = Minimatch.partsMatch(actual, [...segments], [...other], { emptyGSMatch: empty })
    assert.deepStrictEqual(merged === false ? O.none() : O.some(merged), pair[2])
    assert.deepStrictEqual(actual.secondPhasePreProcess([[...segments], [...other]]), pair[3])
  }
})

const assertOptimizerParity = (opts: EngineOptionsInput) => {
  const actual = new Minimatch("*", opts)
  for (const segments of optimizerParts) {
    const reference = A.findFirst(
      legacyOracle.optimizer,
      ([options, parts]) => sameOptions(options, EngineOptions.make(opts)) && sameParts(parts, segments)
    ).pipe(O.getOrThrowWith(() => new Error("Missing independent optimizer reference")))
    assertSingleSegmentParity(actual, segments, reference)
    for (const other of optimizerParts) assertSegmentPairParity(actual, segments, other, reference)
  }
}

describe("minimatch dedicated coverage", () => {
  it.effect("matches optimized segments, globstar sections and Windows roots like upstream", () =>
    Effect.sync(() => {
      for (const opts of options) for (const pattern of patterns) assertPatternParity(pattern, opts)
    })
  )

  it.effect("normalizes path segments and merges compatible alternatives", () =>
    Effect.sync(() => {
      const optimizerOptions: Array<EngineOptionsInput> = [
        {},
        { dot: true },
        { preserveMultipleSlashes: true },
        { platform: "win32" }
      ]
      for (const opts of optimizerOptions) assertOptimizerParity(opts)
    })
  )

  it.effect("handles sparse segment arrays and malformed externally supplied regex metadata", () =>
    Effect.sync(() => {
      const matcher = new Minimatch("a", { optimizationLevel: 0 })
      const sparse = new Array<string>(1)
      assert.deepStrictEqual(matcher.secondPhasePreProcess([sparse, ["a"]]), [sparse, ["a"]])
      const sparseAlternatives = new Array<Array<string>>(2)
      assert.deepStrictEqual(matcher.secondPhasePreProcess(sparseAlternatives), [])
      assert.isFalse(Minimatch.partsMatch(matcher, sparse, ["a"], { emptyGSMatch: false }))
      assert.isFalse(Minimatch.partsMatch(matcher, ["a"], sparse, { emptyGSMatch: false }))
      assert.isFalse(Minimatch.matchOne(matcher, sparse, ["a"], { partial: false }))
      assert.isFalse(Minimatch.matchOne(matcher, ["a"], sparse, { partial: false }))
      assert.isFalse(
        Minimatch.matchOne(matcher, ["a", "b", ...sparse, "c"], [GLOBSTAR, "b", GLOBSTAR, "c"], { partial: false })
      )
      matcher.set = [["a", GLOBSTAR, GLOBSTAR, "b"]]
      const adjacent = matcher.makeRe()
      assert.notStrictEqual(adjacent, false)
      if (adjacent !== false) assert.isTrue(adjacent.test("a/b"))
      matcher.regexp = null
      matcher.set = [[Object.assign(/a/, { _src: "[", _glob: "a" })]]
      assert.strictEqual(matcher.makeRe(), false)
      assert.strictEqual(matcher.makeRe(), false)
    })
  )

  it.effect("rejects invalid compiled segments and handles empty and trailing path sections", () =>
    Effect.sync(() => {
      const matcher = new Minimatch("a", { optimizationLevel: 0 })
      assert.isFalse(Minimatch.matchOne(matcher, ["a"], [false], { partial: false }))
      assert.isTrue(Minimatch.matchOne(matcher, [], [], { partial: false }))
      assert.isFalse(Minimatch.matchOne(matcher, ["a", "b"], ["a"], { partial: false }))
      assert.isTrue(Minimatch.matchOne(matcher, ["a", ""], ["a"], { partial: false }))
      assert.isFalse(Minimatch.matchOne(matcher, ["a", "b"], ["a", ""], { partial: false }))
      assert.isTrue(Minimatch.matchOne(matcher, ["a"], ["a", "b"], { partial: true }))
      assert.isFalse(Minimatch.matchOne(matcher, ["a"], ["a", "b"], { partial: false }))
      assert.isFalse(Minimatch.matchOne(matcher, ["a", "x"], ["a", GLOBSTAR, false], { partial: false }))
    })
  )
})
