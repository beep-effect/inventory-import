/**
 * The switch law's repository scope and syntax diagnostics.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { switchStatements, SwitchFinding } from "../src/commands/Laws/Switch.check.ts"
import { inTree, printed } from "./support/tree.ts"

const run = Effect.fn("SwitchTest.run")(function* (): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  yield* repo.run("git", ["init", "-q"])
  const findings = yield* switchStatements()
  return printed(render(SwitchFinding.switchFindingSentence)(findings))
})

/** File and line of a statement diagnostic, with its replacement guidance checked separately. */
const places = Str.match(/^err: (.+?:\d+)  a switch statement/)

describe("laws switch", () => {
  it.effect(
    "refuses switches on external, numeric and tagged values, in vendored UI and in JSDoc examples",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "outside/src.config.mjs": 'const { id } = value\nswitch (id) { case "external/check": break }\n',
          "packages/foundation/ui-system/ui/src/hooks/example.ts": "switch (example) {}\n",
          "packages/example/test/result.test.ts": 'switch /* tag */ (value._tag) { case "Ready": break }\n',
          "packages/example/src/example.ts": A.join(
            [
              "/**",
              " * @example",
              " * switch (value) { case 1: break; default: break }",
              " */",
              "export const example = 1"
            ],
            "\n"
          )
        },
        run()
      )
      expect(Str.startsWith("err: switch:check FAIL")(A.join(report, "\n"))).toBe(true)
      const findings = A.filterMap(report, Filter.fromPredicateOption(places))
      expect(A.map(findings, (match) => match[1])).toEqual([
        "outside/src.config.mjs:2",
        "packages/example/src/example.ts:3",
        "packages/example/test/result.test.ts:1",
        "packages/foundation/ui-system/ui/src/hooks/example.ts:1"
      ])
      expect(A.some(report, Str.includes("a switch statement in a JSDoc example"))).toBe(true)
      expect(A.some(report, Str.includes("effect/Match"))).toBe(true)
      expect(A.some(report, Str.includes(".matchOrElse"))).toBe(true)
      expect(A.some(report, Str.includes("$matchOrElse"))).toBe(true)
    })
  )

  it.effect(
    "passes switch as a name, key or text, and keeps the agreed exclusions",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "outside/good.ts":
            'const controls = { switch() {} }\ncontrols.switch()\n// switch (x) {}\nexport const text = "switch (x) {}"\n',
          ".agents/example.ts": "switch (example) {}\n",
          "scratchpad/example.ts": "switch (example) {}\n"
        },
        run()
      )
      expect(report).toEqual([expect.stringContaining("out: switch:check OK")])
    })
  )
})
