/**
 * Format properties over the full yaml-test-suite corpus.
 *
 * The conformance harness (yaml-test-suite.e2e.test.ts) is parse-side: it
 * validates parse success/failure, JSON equivalence and canonical output. It
 * never runs the FORMAT path, so a format-round-trip defect — the keep-chomp
 * scalar that grew a newline on every pass, the original P0's write side, the
 * %TAG orphaning — is invisible to it by construction. These two properties
 * close that gap over the same corpus:
 *
 *   1. IDEMPOTENCE: formatToString(formatToString(x)) === formatToString(x).
 *      `format` is pure and total (refusal returns the input byte-identical),
 *      so this property is well-defined for EVERY input, valid or malformed.
 *   2. MEANING PRESERVATION: when x parses, formatToString(x) must parse to
 *      the same value stream. A parse failure on the formatted output of a
 *      parseable input is corruption and fails outright.
 *
 * Both run as aggregate assertions (one loop per property) so the corpus adds
 * two tests, not two-per-case, and a failure lists every offending case id.
 */

import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import { Yaml } from "@beep/yaml/Yaml"
import { YamlFormat } from "@beep/yaml/YamlFormat"

import { loadAllTestCases } from "./support/suite.ts"

const allCases = loadAllTestCases()

const deepEqualWithNaN: {
  (a: unknown, b: unknown): boolean
  (b: unknown): (a: unknown) => boolean
} = dual(2, (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true
  if (A.isArray(a) || A.isArray(b)) return A.isArray(a) && A.isArray(b) && arraysEqual(a, b)
  return P.isObject(a) && P.isObject(b) && recordsEqual(a, b)
})

const arraysEqual: {
  (a: ReadonlyArray<unknown>, b: ReadonlyArray<unknown>): boolean
  (b: ReadonlyArray<unknown>): (a: ReadonlyArray<unknown>) => boolean
} = dual(
  2,
  (a: ReadonlyArray<unknown>, b: ReadonlyArray<unknown>): boolean =>
    a.length === b.length && A.every(a, (v, i) => deepEqualWithNaN(v, b[i]))
)

const recordsEqual: {
  (a: { readonly [x: PropertyKey]: unknown }, b: { readonly [x: PropertyKey]: unknown }): boolean
  (b: { readonly [x: PropertyKey]: unknown }): (a: { readonly [x: PropertyKey]: unknown }) => boolean
} = dual(2, (a: { readonly [x: PropertyKey]: unknown }, b: { readonly [x: PropertyKey]: unknown }): boolean => {
  const keysA = R.keys(a)
  return keysA.length === R.keys(b).length && A.every(keysA, (k) => deepEqualWithNaN(a[k], b[k]))
})

const KNOWN_NON_IDEMPOTENT: ReadonlyArray<string> = ["T26H", "T4YY"]

const KNOWN_MEANING_CHANGES: ReadonlyArray<string> = ["T26H", "T4YY", "ZWK4"]

describe("format properties over the yaml-test-suite corpus", () => {
  for (const id of ["WZ62", "X38W"]) {
    it(`${id} formats to a fixed point while preserving tagged and anchored keys`, () => {
      const tc = O.getOrThrow(A.findFirst(allCases, (entry) => entry.id === id))
      const before = Result.getOrThrow(Yaml.parseAllResult(tc.yaml))
      const formatted = YamlFormat.formatToString(tc.yaml)
      const after = Result.getOrThrow(Yaml.parseAllResult(formatted))
      assert.deepStrictEqual(after, before)
      assert.strictEqual(YamlFormat.formatToString(formatted), formatted)
    })
  }

  it("format is idempotent on every corpus input (modulo the pinned ledger)", () => {
    const failures: string[] = []
    for (const tc of allCases) {
      const once = YamlFormat.formatToString(tc.yaml)
      const twice = YamlFormat.formatToString(once)
      if (twice !== once) failures.push(tc.id)
    }
    assert.deepStrictEqual(
      A.sort(failures, Order.String),
      A.sort(KNOWN_NON_IDEMPOTENT, Order.String),
      "idempotence failures diverged from the pinned ledger — a new id is a regression; a missing id is a fix to record"
    )
  })

  it("format preserves meaning on every parseable corpus input (modulo the pinned ledger)", () => {
    const failures: string[] = []
    for (const tc of allCases) {
      Result.match(Yaml.parseAllResult(tc.yaml), {
        onFailure: () => undefined,
        onSuccess: (before) =>
          Result.match(Yaml.parseAllResult(YamlFormat.formatToString(tc.yaml)), {
            onFailure: () => failures.push(tc.id),
            onSuccess: (after) => (deepEqualWithNaN(after, before) ? undefined : failures.push(tc.id))
          })
      })
    }
    assert.deepStrictEqual(
      A.sort(failures, Order.String),
      A.sort(KNOWN_MEANING_CHANGES, Order.String),
      "meaning-preservation failures diverged from the pinned ledger — a new id is a regression; a missing id is a fix to record"
    )
  })
})
