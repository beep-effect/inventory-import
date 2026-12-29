import { assert, describe, it } from "@effect/vitest"
import * as Str from "effect/String"

import { minimatch as oracle } from "minimatch"

import { Minimatch } from "../src/internal/minimatch.ts"
import { unescape } from "../src/internal/unescape.ts"

const outside = "\u{1000d}"
const later = "\u{1f600}"
const highHalf = "\ud800"
const lowHalf = "\udc0d"

type Row = readonly [pattern: string, candidate: string, matches: boolean]

/** Holds each row to its written answer, and the installed minimatch to the same one. */
const assertRowsWith =
  (options: { readonly dot?: boolean; readonly nocase?: boolean }) =>
  (rows: ReadonlyArray<Row>): void => {
    for (const [pattern, candidate, matches] of rows) {
      const row = `${encodeURI(Str.toWellFormed(pattern))} against ${encodeURI(Str.toWellFormed(candidate))}`
      assert.strictEqual(new Minimatch(pattern, options).match(candidate), matches, row)
      assert.strictEqual(oracle(candidate, pattern, { ...options, platform: "linux" }), matches, `minimatch: ${row}`)
    }
  }

const assertRows = assertRowsWith({})

describe("a character outside the basic plane", () => {
  it("is one character to a question mark", () => {
    assertRows([
      ["?", outside, true],
      ["??", outside, false],
      ["??", `${outside}${later}`, true],
      ["a?", `a${outside}`, true],
      ["?a", `${outside}a`, true],
      ["?.ts", `${outside}.ts`, true],
      ["??.ts", `${outside}.ts`, false],
      ["a?b", `a${outside}b`, true],
      ["a??b", `a${outside}b`, false]
    ])
  })

  it("is one character to a question mark under nocase and dot", () => {
    for (const options of [{ nocase: true }, { dot: true }, { nocase: true, dot: true }]) {
      assertRowsWith(options)([
        ["?", outside, true],
        ["??", outside, false],
        ["?.ts", `${outside}.ts`, true],
        ["??.ts", `${outside}.ts`, false],
        ["a?", `a${outside}`, true]
      ])
    }
    assertRowsWith({ nocase: true })([["?.TS", `${outside}.ts`, true]])
    assertRowsWith({ dot: true })([["??", `.${outside}`, true]])
    assertRows([["??", `.${outside}`, false]])
  })

  it("is one character to a class, a negated class and a range", () => {
    assertRows([
      ["[!a]", outside, true],
      ["[!a][!a]", outside, false],
      [`[!${outside}]`, outside, false],
      [`[!${outside}]`, later, true],
      [`[${outside}a]`, outside, true],
      [`[${outside}a]`, highHalf, false],
      [`[${outside}-${later}]`, "\u{1f5ff}", true],
      [`[${outside}-${later}]`, "\u{1f601}", false],
      [`[a-${outside}]`, "z", true]
    ])
  })

  it("is one character inside a repeated group", () => {
    assertRows([
      [`+(${outside})`, `${outside}${outside}`, true],
      ["+(?)b", `${outside}${later}b`, true],
      ["@(?)", outside, true],
      ["@(??)", outside, false],
      [`${outside}[${outside}]+(?)`, `${outside}${outside}${outside}`, true]
    ])
  })

  it("leaves its brackets when a class of one is unescaped", () => {
    assert.strictEqual(unescape(`[${outside}]`), outside)
    assert.strictEqual(unescape(`[${outside}]`), oracle.unescape(`[${outside}]`))
  })
})

describe("half of a pair on its own", () => {
  it("is one character, as in minimatch", () => {
    assertRows([
      ["?", highHalf, true],
      ["?", lowHalf, true],
      ["??", highHalf, false],
      ["??", `${highHalf}${highHalf}`, true],
      ["??", `${lowHalf}${highHalf}`, true],
      ["[!a]", highHalf, true],
      [highHalf, outside, false],
      [`@(${highHalf})?`, outside, false]
    ])
  })

  it("does not end a whole pair when the case is folded, and does when it is kept", () => {
    assertRowsWith({ nocase: true })([
      [`*${lowHalf}`, outside, false],
      [`*${lowHalf}`, `a${lowHalf}`, true],
      [`?${lowHalf}`, `a${outside}`, false]
    ])
    assertRows([
      [`*${lowHalf}`, outside, true],
      [`?${lowHalf}`, `a${outside}`, true]
    ])
  })
})

describe("a POSIX class beside an escaped character", () => {
  it("compiles, where a needless backslash would be a syntax error", () => {
    assertRows([
      ["[[:alpha:]]-", "a-", true],
      ["[[:alpha:]],b", "a,b", true],
      ["[[:alpha:]] #", "a #", true]
    ])
  })
})
