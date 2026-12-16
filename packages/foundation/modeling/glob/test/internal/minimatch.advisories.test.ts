import { assert, describe, it } from "@effect/vitest"
import { assertInstanceOf } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Str from "effect/String"

import { escape } from "../../src/internal/escape.ts"
import { GuardExceeded, MAX_SPLIT_CELLS } from "../../src/internal/limits.ts"
import type { EngineOptionsInput } from "../../src/internal/minimatch.ts"
import { Minimatch, braceExpand } from "../../src/internal/minimatch.ts"
import { thrownBy } from "../support/thrown.ts"

const matchesWith: {
  (pattern: string, path: string, options: EngineOptionsInput): boolean
  (path: string, options: EngineOptionsInput): (pattern: string) => boolean
} = dual(3, (pattern: string, path: string, options: EngineOptionsInput): boolean =>
  new Minimatch(pattern, options).match(path)
)

const matches: {
  (pattern: string, path: string): boolean
  (path: string): (pattern: string) => boolean
} = dual(2, (pattern: string, path: string): boolean => matchesWith(pattern, path, {}))

const windowsMagicalBraces: EngineOptionsInput = { windowsPathsNoEscape: true, magicalBraces: true }

describe("minimatch 11.0.8 advisory parity", () => {
  it.effect("GHSA-c859: an escaped backslash before an escaped star stays literal through a brace group", () =>
    Effect.sync(() => {
      const pattern = `${escape("x\\*")}.{js,ts}`
      assert.isFalse(matches(pattern, "x\\ZZZ.js"))
      assert.isTrue(matches(pattern, "x\\*.js"))
      assert.isTrue(matches(pattern, "x\\*.ts"))
    })
  )

  it.effect("GHSA-c859: an escaped empty brace group keeps the escaped star literal", () =>
    Effect.sync(() => {
      const pattern = escape("x\\*{,}")
      assert.isFalse(matches(pattern, "x\\anything"))
      assert.isTrue(matches(pattern, "x\\*"))
    })
  )

  it.effect("GHSA-c859: the same escaped star without a brace group is already literal", () =>
    Effect.sync(() => {
      const pattern = escape("x\\*")
      assert.isFalse(matches(pattern, "x\\ZZZ"))
      assert.isTrue(matches(pattern, "x\\*"))
    })
  )

  it.effect("GHSA-c859: windows bracketed braces with magicalBraces match only the literal braces", () =>
    Effect.sync(() => {
      const pattern = escape("x{a,b}", windowsMagicalBraces)
      assert.strictEqual(pattern, "x[{]a,b[}]")
      assert.deepStrictEqual(braceExpand(pattern, windowsMagicalBraces), [pattern])
      assert.isTrue(matchesWith(pattern, "x{a,b}", windowsMagicalBraces))
      assert.isFalse(matchesWith(pattern, "xa", windowsMagicalBraces))
      assert.isFalse(matchesWith(pattern, "xb", windowsMagicalBraces))
    })
  )

  it.effect("GHSA-c859: an escaped brace before a live brace group still expands the live group", () =>
    Effect.sync(() => {
      const pattern = `${escape("\\{", { magicalBraces: true })}.{js,ts}`
      assert.isTrue(matches(pattern, "\\{.js"))
      assert.isTrue(matches(pattern, "\\{.ts"))
      assert.isFalse(matches(pattern, "{.js"))
    })
  )

  it.effect("caps the cells copied by globstar-parent splitting before the row budget is reached", () =>
    Effect.sync(() => {
      const pattern = `a/${Str.repeat(20)("**/../b/c/")}d`
      const thrown = thrownBy(() => new Minimatch(pattern, { optimizationLevel: 2 }))
      assertInstanceOf(thrown, GuardExceeded)
      assert.strictEqual(thrown.reason, "ExpansionBudgetExceeded")
      assert.strictEqual(thrown.limit, MAX_SPLIT_CELLS)
      assert.isAbove(thrown.actual, MAX_SPLIT_CELLS)
    })
  )
})
