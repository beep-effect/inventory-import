import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { StrictCeiling } from "../src/Repo.schema.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { JsoncText } from "../src/Text.schema.ts"
import type { StrictFinding } from "../src/commands/Quality/Strict.check.ts"
import {
  Finding,
  StrictFinding as StrictFindingSchema,
  groupFindings,
  strict
} from "../src/commands/Quality/Strict.check.ts"
import { inTree, json, printed } from "./support/tree.ts"

const finding: {
  (line: number, name: string): (file: string) => Finding
  (file: string, line: number, name: string): Finding
} = dual(3, (file: string, line: number, name: string): Finding => Finding.make({ file, line, column: 1, name }))

const plugin = (extra: Record<string, unknown>) =>
  json({ compilerOptions: { plugins: [{ name: "@effect/language-service", ...extra, overrides: [{ any: 1 }] }] } })

describe("quality strict", () => {
  it("reads a tsconfig with comments and trailing commas, and leaves strings alone", () => {
    expect(JsoncText.decodeOption('{\n  // a comment\n  "a": "// not one", /* gone */ "b": [1, 2,],\n}')).toStrictEqual(
      O.some({ a: "// not one", b: [1, 2] })
    )
  })

  it("keeps a comma and a bracket inside a string, so two plugin settings that differ there are not read alike", () => {
    expect(JsoncText.decodeOption('{ "a": "x,}", "b": ["y,]",], }')).toStrictEqual(O.some({ a: "x,}", b: ["y,]"] }))
  })

  it("groups findings by rule, most first then by name, each finding once", () => {
    const grouped = groupFindings([
      finding("a.ts", 1, "preferEffectString"),
      finding("a.ts", 2, "preferEffectArray"),
      finding("a.ts", 2, "preferEffectArray"),
      finding("b.ts", 3, "preferEffectRecord"),
      finding("b.ts", 4, "preferEffectRecord")
    ])
    expect(grouped.total).toBe(4)
    expect(A.map(grouped.rules, ([rule, found]) => `${rule} ${found.length}`)).toEqual([
      "preferEffectRecord 2",
      "preferEffectArray 1",
      "preferEffectString 1"
    ])
  })

  it.effect(
    "refuses a package whose plugin options drifted from the root's, before it counts anything",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "tsconfig.base.json": plugin({ strict: true }),
          "packages/ui/package.json": json({ name: "@x/ui" }),
          "packages/ui/tsconfig.base.json": plugin({ strict: false })
        },
        O.none().pipe(strict(false), Effect.map(render(StrictFindingSchema.strictSentence))),
        "packages/ui"
      )
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        "err: check:strict FAIL  the package's plugin options differ from the root's outside `overrides`: copy the root's block again",
        "err: check:strict FAIL  name the ceiling file: beep-cli quality strict strict-ceiling.json"
      ])
    })
  )

  it.effect("counts a duplicate once and excludes vendored and unledgered findings", () => {
    const rule = "preferEffectString"
    const ceiling = StrictCeiling.FromJson.encodeResult(
      StrictCeiling.make({
        project: "tsconfig.json",
        own: ["src/"],
        vendored: ["src/vendor/"],
        rules: [rule],
        ceiling: 0
      })
    ).pipe(Result.getOrThrow)
    return inTree(
      {
        "tsconfig.base.json": plugin({ strict: true }),
        "packages/ui/package.json": json({ name: "@x/ui" }),
        "packages/ui/tsconfig.base.json": plugin({ strict: true }),
        "packages/ui/strict-ceiling.json": ceiling,
        "node_modules/@effect/tsgo/dist/effect-tsgo.cjs": ""
      },
      Effect.gen(function* () {
        const repo = yield* Repo
        const owned = finding(repo.join(repo.cwd, "src/Owned.ts"), 2, rule)
        const diagnostics = [
          owned,
          owned,
          finding(repo.join(repo.cwd, "src/vendor/Copy.ts"), 3, rule),
          finding(repo.join(repo.cwd, "src/Other.ts"), 4, "preferEffectArray")
        ]
        yield* repo.write(
          repo.join(repo.root, "node_modules/@effect/tsgo/dist/effect-tsgo.cjs"),
          `process.stdout.write(${json(json({ diagnostics }))}); process.exitCode = 1`
        )
        const findings = yield* strict(O.some("strict-ceiling.json"), false)
        const report = render(StrictFindingSchema.strictSentence)(findings)
        expect(report.failed).toBe(true)
        expect(printed(report)).toEqual([
          "out: Stage C ledger: preferEffectString in own code (src/).",
          "out:   preferEffectString: 1",
          "out:     src/Owned.ts:2:1",
          expect.stringMatching(/^out: Total: 1, ceiling 0 \(\d+\.\d s\)\.$/),
          "err: check:strict FAIL  1 new finding(s) above the ceiling: write them the Effect way"
        ])
      }),
      "packages/ui"
    )
  })

  it.effect.each([
    {
      case: "naming what it said on standard error",
      stderr: "No files to check. Please provide an existing .ts file or a project tsconfig.json",
      said: ": No files to check. Please provide an existing .ts file or a project tsconfig.json"
    },
    { case: "cutting a long standard error short", stderr: Str.repeat(800)("x"), said: `: ${Str.repeat(500)("x")}...` }
  ])(
    "refuses a run of the diagnostics tool that printed no report, $case",
    Effect.fnUntraced(function* ({ stderr, said }): Effect.fn.Return<void, ReadonlyArray<StrictFinding> | RepoError> {
      const ceiling = StrictCeiling.FromJson.encodeResult(
        StrictCeiling.make({
          project: "tsconfig.json",
          own: ["src/"],
          vendored: [],
          rules: ["preferEffectString"],
          ceiling: 0
        })
      ).pipe(Result.getOrThrow)
      const refused = yield* inTree(
        {
          "tsconfig.base.json": plugin({ strict: true }),
          "packages/ui/package.json": json({ name: "@x/ui" }),
          "packages/ui/tsconfig.base.json": plugin({ strict: true }),
          "packages/ui/strict-ceiling.json": ceiling,
          // A setup error: nothing on standard output, the reason on standard error, exit 1.
          "node_modules/@effect/tsgo/dist/effect-tsgo.cjs": `process.stderr.write(${json(stderr)}); process.exitCode = 1`
        },
        O.some("strict-ceiling.json").pipe(strict(false), Effect.flip),
        "packages/ui"
      )
      expect(refused.path).toMatch(/node_modules\/@effect\/tsgo\/dist\/effect-tsgo\.cjs$/)
      expect(refused.message).toBe(
        `the diagnostics tool printed no report (exit 1)${said}, so the findings are not known: fix what it says and run it again`
      )
    })
  )

  it.effect(
    "says so when no tsconfig up the chain has the plugin",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "tsconfig.base.json": json({ compilerOptions: {} }),
          "packages/ui/package.json": json({ name: "@x/ui" }),
          "packages/ui/tsconfig.base.json": '{\n  // inherits\n  "extends": "../../tsconfig.base.json",\n}'
        },
        O.some("strict-ceiling.json").pipe(strict(false), Effect.map(render(StrictFindingSchema.strictSentence))),
        "packages/ui"
      )
      expect(printed(report)).toEqual([
        "err: check:strict FAIL  no @effect/language-service plugin in tsconfig.base.json"
      ])
    })
  )

  it.effect.each([
    { case: "itself", tree: { "packages/ui/tsconfig.base.json": json({ extends: "./tsconfig.base.json" }) } },
    {
      case: "another that extends it",
      tree: {
        "packages/ui/tsconfig.base.json": json({ extends: "./tsconfig.shared.json" }),
        "packages/ui/tsconfig.shared.json": json({ extends: "./tsconfig.base.json" })
      }
    }
  ])(
    "refuses a tsconfig that extends $case, naming the config the chain came back to",
    Effect.fnUntraced(function* ({ tree }): Effect.fn.Return<void, ReadonlyArray<StrictFinding> | RepoError> {
      const refused = yield* inTree(
        {
          "tsconfig.base.json": json({ compilerOptions: {} }),
          "packages/ui/package.json": json({ name: "@x/ui" }),
          ...tree
        },
        O.some("strict-ceiling.json").pipe(strict(false), Effect.flip),
        "packages/ui"
      )
      expect(refused.path).toMatch(/packages\/ui\/tsconfig\.base\.json$/)
      expect(refused.message).toBe(
        `${refused.path} extends itself, directly or through another tsconfig: break the cycle in its "extends"`
      )
    })
  )
})
