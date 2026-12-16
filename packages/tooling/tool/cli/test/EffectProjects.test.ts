import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { SafeFixes } from "../src/commands/Fix/SafeFixes.service.ts"
import { PluginOverrides, checkEffectProjects } from "../src/commands/Laws/EffectProjects.check.ts"
import { lintFix } from "../src/commands/Lint/LintFix.task.ts"
import { noCheck } from "../src/commands/Scratch/ScratchDirectives.rules.ts"
import { diagnosticDirective } from "../src/commands/Scratch/ScratchTemplates.data.ts"
import { compilerProfileSource } from "./support/rootSources.ts"
import { inTree, json, onMain } from "./support/tree.ts"

const source = "scratchpad/experiments/redacted.ts"
const scratchConfig = "scratchpad/tsconfig.json"
const extendsProfile = "../tsconfig.base.json"
const key = `import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"
declare const key: O.Option<string>
`
const dataFirst = `${key}export const redacted = O.map(O.filter(key, Str.isNonEmpty), Redacted.make)\n`
const dataLast = `${key}export const redacted = key.pipe(O.filter(Str.isNonEmpty), O.map(Redacted.make))\n`
/** A typing that asks for the browser's library, as a dependency's does: the compiler loads it for the whole project. */
const domReference = '/// <reference lib="dom" />\nexport interface Xml {}\n'
const workerTypes = ["@cloudflare/workers-types"]

const fixture = Effect.fnUntraced(function* ({
  test,
  changeProfile = (profile) => profile
}: {
  readonly test: Effect.Effect<void, never, Repo | NodeServices.NodeServices>
  readonly changeProfile?: (profile: string) => string
}): Effect.fn.Return<void, RepoError | PlatformError.PlatformError, Repo | FileSystem.FileSystem> {
  const { root } = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const profile = yield* fs.readFileString(`${root}/${compilerProfileSource}`)
  const fixConfigs = [
    ".oxlintrc.effect-fixes.jsonc",
    ".oxlintrc.sort-imports.jsonc",
    ".oxlintrc.type-imports.jsonc",
    ".oxfmtrc.json",
    "oxfmt.scratchpad.config.ts"
  ]
  const configs = yield* Effect.forEach(
    fixConfigs,
    (path) => fs.readFileString(`${root}/${path}`).pipe(Effect.map((text) => [path, text] as const)),
    { concurrency: 1 }
  )
  return yield* inTree(
    {
      ...R.fromEntries(configs),
      [compilerProfileSource]: changeProfile(profile),
      "package.json": json({ name: "compiler-witness", type: "module", workspaces: ["packages/*"] }),
      ".gitignore": "node_modules/\n",
      "tsconfig.config.json": json({ extends: "./tsconfig.base.json", include: ["oxfmt.scratchpad.config.ts"] }),
      [scratchConfig]: json({ extends: extendsProfile, include: ["experiments"] }),
      [source]: dataLast
    },
    Effect.gen(function* () {
      const repo = yield* Repo
      yield* fs.symlink(`${root}/node_modules`, `${repo.root}/node_modules`)
      yield* onMain()
      yield* test
    })
  )
})

const inRepository = Effect.provide(
  Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provideMerge(NodeServices.layer))
)

describe("Effect project coverage", () => {
  it.effect("rejects the nested Option calls and accepts the data-last pipeline", () =>
    fixture({
      test: Effect.gen(function* () {
        const repo = yield* Repo
        const initial = yield* Effect.result(checkEffectProjects())
        expect(initial).toStrictEqual(Result.succeed(undefined))
        yield* repo.write(repo.join(repo.root, source), dataFirst).pipe(Effect.orDie)
        const rejected = yield* Effect.flip(checkEffectProjects())
        expect(rejected.message).toContain(`${source}:5:25 effect(missedPipeableOpportunity)`)
        yield* lintFix({ full: false, safeFixes: SafeFixes.layer })
        const fixed = yield* repo.text(repo.join(repo.root, source))
        expect(fixed).toContain("key.pipe(O.filter(Str.isNonEmpty), O.map(Redacted.make))")
        yield* lintFix({ full: false, safeFixes: SafeFixes.layer })
        const repeated = yield* repo.text(repo.join(repo.root, source))
        expect(repeated).toBe(fixed)
        const repaired = yield* Effect.result(checkEffectProjects())
        expect(repaired).toStrictEqual(Result.succeed(undefined))
      }).pipe(Effect.orDie)
    }).pipe(inRepository)
  )

  it.effect("reports the findings of every failing project, not only the first", () =>
    fixture({
      test: Effect.gen(function* () {
        const repo = yield* Repo
        const packagePath = "packages/second-package/src/redacted.ts"
        yield* repo.write(repo.join(repo.root, source), dataFirst)
        yield* repo.write(repo.join(repo.root, packagePath), dataFirst)
        yield* repo.write(
          repo.join(repo.root, "packages/second-package/tsconfig.json"),
          json({ extends: "../../tsconfig.base.json", include: ["src"] })
        )
        const rejected = yield* Effect.flip(checkEffectProjects())
        expect(rejected.message).toContain("2 checks of 3 Effect diagnostics projects failed")
        expect(rejected.message).toContain(`${source}:5:25 effect(missedPipeableOpportunity)`)
        expect(rejected.message).toContain(`${packagePath}:5:25 effect(missedPipeableOpportunity)`)
      }).pipe(Effect.orDie)
    }).pipe(inRepository)
  )

  it.effect("rejects an ordinary compiler error in scratchpad code", () =>
    fixture({
      test: Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.write(repo.join(repo.root, source), "export const broken = ;\n")
        const rejected = yield* Effect.flip(checkEffectProjects())
        expect(rejected.path).toBe(scratchConfig)
        expect(rejected.message).toContain("TS1109")
      }).pipe(Effect.orDie)
    }).pipe(inRepository)
  )

  it.effect("checks a newly discovered package and refuses an unowned skill source", () =>
    fixture({
      test: Effect.gen(function* () {
        const repo = yield* Repo
        const packagePath = "packages/new-package/src/redacted.ts"
        yield* repo.write(repo.join(repo.root, packagePath), dataFirst)
        yield* repo.write(
          repo.join(repo.root, "packages/new-package/tsconfig.json"),
          json({ extends: "../../tsconfig.base.json", include: ["src"] })
        )
        const diagnostic = yield* Effect.flip(checkEffectProjects())
        expect(diagnostic.message).toContain(`${packagePath}:5:25 effect(missedPipeableOpportunity)`)
        yield* repo.write(repo.join(repo.root, packagePath), dataLast)
        const unowned = ".agents/skills/new-skill/helper.mts"
        yield* repo.write(repo.join(repo.root, unowned), "export const label = 'helper'\n")
        const rejected = yield* Effect.flip(checkEffectProjects())
        expect(rejected.message).toContain(`No Effect diagnostics project checked:\n${unowned}`)
      }).pipe(Effect.orDie)
    }).pipe(inRepository)
  )

  it.effect("leaves a directive in an experiment to the diagnostics ledger, as it leaves a package's", () =>
    fixture({
      test: Effect.gen(function* () {
        const repo = yield* Repo
        const path = "scratchpad/experiments/redacted.ts"
        yield* repo.write(
          repo.join(repo.root, path),
          `// ${diagnosticDirective} missedPipeableOpportunity:off\n${dataFirst}`
        )
        const checked = yield* Effect.result(checkEffectProjects())
        expect(checked).toStrictEqual(Result.succeed(undefined))
      }).pipe(Effect.orDie)
    }).pipe(inRepository)
  )

  it.effect.each([{ directory: ".agents/skills/new-skill", directive: noCheck }])(
    "refuses source-level suppression in $directory",
    ({ directory, directive }) =>
      fixture({
        test: Effect.gen(function* () {
          const repo = yield* Repo
          const path = `${directory}/redacted.ts`
          yield* repo.write(repo.join(repo.root, path), `// ${directive}\n${dataFirst}`)
          const rejected = yield* Effect.flip(checkEffectProjects())
          expect(rejected.path).toBe(path)
          expect(rejected.message).toContain("Remove the directive suppressing Effect diagnostics")
        }).pipe(Effect.orDie)
      }).pipe(inRepository)
  )

  it.effect("refuses a Worker's project that a typing gives the DOM library, naming the typing", () =>
    fixture({
      test: Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.write(repo.join(repo.root, "packages/worker/src/xml.d.ts"), domReference)
        yield* repo.write(repo.join(repo.root, "packages/worker/src/Worker.main.ts"), dataLast)
        yield* repo.write(
          repo.join(repo.root, "packages/worker/tsconfig.json"),
          json({ extends: "../../tsconfig.base.json", include: ["src"], compilerOptions: { types: workerTypes } })
        )
        const rejected = yield* Effect.flip(checkEffectProjects())
        expect(rejected.path).toBe("packages/worker/tsconfig.json")
        expect(rejected.message).toContain("packages/worker/tsconfig.json: packages/worker/src/xml.d.ts")
        // Beside another project's finding, both are named.
        yield* repo.write(repo.join(repo.root, source), dataFirst)
        const both = yield* Effect.flip(checkEffectProjects())
        expect(both.message).toContain("packages/worker/tsconfig.json: packages/worker/src/xml.d.ts")
        expect(both.message).toContain(`${source}:5:25 effect(missedPipeableOpportunity)`)
        // Nor does a project that cannot be listed hide it.
        yield* repo.write(repo.join(repo.root, source), "export const broken: = 3\n")
        const unlisted = yield* Effect.flip(checkEffectProjects())
        expect(unlisted.message).toContain("packages/worker/tsconfig.json: packages/worker/src/xml.d.ts")
        expect(unlisted.message).toContain("Listing the project's files exited")
        expect(unlisted.message).not.toContain("lib.esnext.d.ts")
      }).pipe(Effect.orDie)
    }).pipe(inRepository)
  )

  it.effect.each([
    {
      name: "a Worker's project with no such typing",
      project: "packages/worker/tsconfig.json",
      options: { types: workerTypes },
      typing: "export interface Xml {}\n"
    },
    {
      name: "a project that declares the DOM library itself",
      project: "packages/worker/tsconfig.json",
      options: { types: workerTypes, lib: ["ESNext", "DOM"] },
      typing: domReference
    },
    {
      name: "a project that reads no Worker typings",
      project: "packages/worker/tsconfig.json",
      options: { types: ["node"] },
      typing: domReference
    },
    {
      name: "the root's own configuration files, which run in Node",
      project: "tsconfig.config.json",
      options: { types: workerTypes },
      typing: domReference
    }
  ])("accepts $name", ({ project, options, typing }) =>
    fixture({
      test: Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.write(repo.join(repo.root, "packages/worker/src/xml.d.ts"), typing)
        yield* repo.write(repo.join(repo.root, "packages/worker/src/Worker.main.ts"), dataLast)
        yield* repo.write(
          repo.join(repo.root, project),
          json({
            extends: project === "tsconfig.config.json" ? "./tsconfig.base.json" : "../../tsconfig.base.json",
            include: project === "tsconfig.config.json" ? ["*.ts", "packages/worker/src"] : ["src"],
            compilerOptions: options
          })
        )
        const checked = yield* Effect.result(checkEffectProjects())
        expect(checked).toStrictEqual(Result.succeed(undefined))
      }).pipe(Effect.orDie)
    }).pipe(inRepository)
  )

  it.effect.each([
    { name: "an empty plugin override", options: { plugins: [] }, reason: "Inherit the Effect plugin" },
    {
      name: "a local plugin",
      options: { plugins: [{ name: "@effect/language-service" }] },
      reason: "Inherit the Effect plugin"
    },
    { name: "noCheck", options: { noCheck: true }, reason: "noCheck" },
    { name: "noResolve", options: { noResolve: true }, reason: "noResolve" }
  ])("refuses a config-only change introducing $name", ({ options, reason }) =>
    fixture({
      test: Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.write(
          repo.join(repo.root, scratchConfig),
          json({ extends: extendsProfile, include: ["experiments"], compilerOptions: options })
        )
        const rejected = yield* Effect.flip(checkEffectProjects())
        expect(rejected.path).toBe(scratchConfig)
        expect(rejected.message).toContain(reason)
      }).pipe(Effect.orDie)
    }).pipe(inRepository)
  )

  it.effect.each([
    {
      name: "an omitted severity",
      patch: Str.replace('"missedPipeableOpportunity": "error",', ""),
      reason: 'missedPipeableOpportunity: expected "error", found no entry'
    },
    {
      name: "an off severity",
      patch: Str.replace('"missedPipeableOpportunity": "error"', '"missedPipeableOpportunity": "off"'),
      reason: 'missedPipeableOpportunity: expected "error", found off'
    },
    {
      name: "diagnostics turned off",
      patch: Str.replace('"diagnostics": true', '"diagnostics": false'),
      reason: "diagnostics"
    }
  ])("refuses $name in the shared profile", ({ patch, reason }) =>
    fixture({
      test: Effect.gen(function* () {
        const rejected = yield* Effect.flip(checkEffectProjects())
        expect(rejected.path).toBe(compilerProfileSource)
        expect(rejected.message).toContain(reason)
      }).pipe(Effect.orDie),
      changeProfile: patch
    }).pipe(inRepository)
  )
})

describe("the shared profile's two overrides", () => {
  const fixture = "packages/tooling/tool/app-map/src/Playwright.fixture.ts"
  const exact = { include: [fixture], options: { diagnosticSeverity: { missingPipeableSignature: "off" } } }
  const specs = {
    include: ["packages/tooling/tool/app-map/targets/specs/**/*"],
    options: { diagnosticSeverity: { asyncFunction: "off" } }
  }
  const decoded = (overrides: unknown) => Result.isSuccess(PluginOverrides.decodeStrict(overrides))

  it("passes the two entries exactly as written", () => {
    expect(decoded([exact, specs])).toBe(true)
  })

  it("refuses the specs' override widened, a missing one and a third", () => {
    expect([
      decoded([exact, { ...specs, include: ["packages/tooling/tool/app-map/**"] }]),
      decoded([exact, { ...specs, options: { diagnosticSeverity: { asyncFunction: "off", floatingEffect: "off" } } }]),
      decoded([exact]),
      decoded([specs]),
      decoded([specs, exact]),
      decoded([exact, specs, specs])
    ]).toEqual([false, false, false, false, false, false])
  })

  it("refuses a second rule turned off, an extra option key, a second include and a second override", () => {
    expect([
      decoded([
        {
          ...exact,
          options: { diagnosticSeverity: { missingPipeableSignature: "off", missedPipeableOpportunity: "off" } }
        },
        specs
      ]),
      decoded([{ ...exact, options: { ...exact.options, pipeableMinArgCount: 3 } }, specs]),
      decoded([{ ...exact, include: [fixture, "packages/tooling/tool/app-map/src/Record.command.ts"] }, specs]),
      decoded([{ ...exact, exclude: [] }, specs]),
      decoded([exact, exact]),
      decoded([])
    ]).toEqual([false, false, false, false, false, false])
  })
})
