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
import { SwitchFinding, switchStatements } from "../src/commands/Laws/Switch.check.ts"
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
    "refuses a switch with no blank around it, and a file or an example it cannot read that does not hold the word",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const deep = `${Str.repeat(1200)("[")}1${Str.repeat(1200)("]")}`
      const report = yield* inTree(
        {
          "packages/a/src/Broken.ts": "export const x = {\n",
          "packages/a/src/Deep.ts": `export const x = ${deep}\n`,
          "packages/a/src/DeepExample.ts": `/**\n * @example\n * const x = ${deep}\n */\nexport const y = 1\n`,
          "packages/a/src/Held.ts": "export const x = (y: number) => {;switch(y){}}\n"
        },
        run()
      )
      expect(A.drop(report, 1)).toEqual([
        expect.stringMatching(/^err: packages\/a\/src\/Broken\.ts:\d+ {2}the file could not be parsed \(/),
        expect.stringMatching(/^err: packages\/a\/src\/Deep\.ts:1 {2}the code here is nested too deep to read/),
        expect.stringMatching(/^err: packages\/a\/src\/DeepExample\.ts:3 {2}the code here is nested too deep to read/),
        expect.stringMatching(/^err: packages\/a\/src\/Held\.ts:1 {2}a switch statement/)
      ])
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
          "scratchpad/example.ts": "const example = 1\n"
        },
        run()
      )
      expect(report).toEqual([expect.stringContaining("out: switch:check OK")])
    })
  )
})
