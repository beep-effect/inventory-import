import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { SafeFixes } from "../src/commands/Fix/SafeFixes.service.ts"
import { PluginOverrides, checkEffectProjects } from "../src/commands/Laws/EffectProjects.check.ts"
import { lintFix } from "../src/commands/Lint/LintFix.task.ts"
import { noCheck } from "../src/commands/Scratch/ScratchDirectives.rules.ts"
import { diagnosticDirective } from "../src/commands/Scratch/ScratchTemplates.data.ts"
import { compilerProfileSource } from "./support/rootSources.ts"
import { inTree, json, onMain, repoRunLayer } from "./support/tree.ts"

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
/** Where `dataFirst` is refused, and by which rule. */
const finding = ":5:25 effect(missedPipeableOpportunity)"
/** A package's project over one of its folders. */
const projectOver = (folder: string) => json({ extends: "../../tsconfig.base.json", include: [folder] })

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

/** The law with each of its tools' answers given by `run`. */
const checkAnsweredBy = Effect.fnUntraced(function* ({
  tests,
  run
}: {
  readonly tests: boolean
  readonly run: Parameters<typeof repoRunLayer>[0]
}): Effect.fn.Return<void, RepoError, Repo | Scope.Scope> {
  const tools = yield* Layer.build(repoRunLayer(run))
  yield* checkEffectProjects({ tests }).pipe(Effect.provideContext(tools))
}, Effect.scoped)

describe("Effect project coverage", () => {
  it.effect("rejects the nested Option calls and accepts the data-last pipeline", () =>
    fixture({
      test: Effect.gen(function* () {
        const repo = yield* Repo
        const initial = yield* Effect.result(checkEffectProjects({ tests: false }))
        expect(initial).toStrictEqual(Result.succeed(undefined))
        yield* repo.write(repo.join(repo.root, source), dataFirst).pipe(Effect.orDie)
        const rejected = yield* Effect.flip(checkEffectProjects({ tests: false }))
        expect(rejected.message).toContain(`${source}:5:25 effect(missedPipeableOpportunity)`)
        yield* lintFix({ full: false, safeFixes: SafeFixes.layer })
        const fixed = yield* repo.text(repo.join(repo.root, source))
        expect(fixed).toContain("key.pipe(O.filter(Str.isNonEmpty), O.map(Redacted.make))")
        yield* lintFix({ full: false, safeFixes: SafeFixes.layer })
        const repeated = yield* repo.text(repo.join(repo.root, source))
        expect(repeated).toBe(fixed)
        const repaired = yield* Effect.result(checkEffectProjects({ tests: false }))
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
        const rejected = yield* Effect.flip(checkEffectProjects({ tests: false }))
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
        const rejected = yield* Effect.flip(checkEffectProjects({ tests: false }))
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
        const diagnostic = yield* Effect.flip(checkEffectProjects({ tests: false }))
        expect(diagnostic.message).toContain(`${packagePath}:5:25 effect(missedPipeableOpportunity)`)
        yield* repo.write(repo.join(repo.root, packagePath), dataLast)
        const unowned = ".agents/skills/new-skill/helper.mts"
        yield* repo.write(repo.join(repo.root, unowned), "export const label = 'helper'\n")
        const rejected = yield* Effect.flip(checkEffectProjects({ tests: false }))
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
        const checked = yield* Effect.result(checkEffectProjects({ tests: false }))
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
          const rejected = yield* Effect.flip(checkEffectProjects({ tests: false }))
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
        const rejected = yield* Effect.flip(checkEffectProjects({ tests: false }))
        expect(rejected.path).toBe("packages/worker/tsconfig.json")
        expect(rejected.message).toContain("packages/worker/tsconfig.json: packages/worker/src/xml.d.ts")
        // Beside another project's finding, both are named.
        yield* repo.write(repo.join(repo.root, source), dataFirst)
        const both = yield* Effect.flip(checkEffectProjects({ tests: false }))
        expect(both.message).toContain("packages/worker/tsconfig.json: packages/worker/src/xml.d.ts")
        expect(both.message).toContain(`${source}:5:25 effect(missedPipeableOpportunity)`)
        // Nor does a project that cannot be listed hide it.
        yield* repo.write(repo.join(repo.root, source), "export const broken: = 3\n")
        const unlisted = yield* Effect.flip(checkEffectProjects({ tests: false }))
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
        const checked = yield* Effect.result(checkEffectProjects({ tests: false }))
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
        const rejected = yield* Effect.flip(checkEffectProjects({ tests: false }))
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
        const rejected = yield* Effect.flip(checkEffectProjects({ tests: false }))
        expect(rejected.path).toBe(compilerProfileSource)
        expect(rejected.message).toContain(reason)
      }).pipe(Effect.orDie),
      changeProfile: patch
    }).pipe(inRepository)
  )
})

describe("the two halves of the Effect project coverage", () => {
  it.effect("report every failing project between them, each in the half its file name says and in order", () =>
    fixture({
      test: Effect.gen(function* () {
        const repo = yield* Repo
        const write = ({ path, text }: { readonly path: string; readonly text: string }) =>
          repo.write(repo.join(repo.root, path), text)
        yield* write({ path: "packages/second-package/src/redacted.ts", text: dataFirst })
        yield* write({ path: "packages/second-package/test/redacted.ts", text: dataFirst })
        yield* write({ path: "packages/second-package/web/redacted.ts", text: dataFirst })
        yield* write({ path: "packages/second-package/tsconfig.json", text: projectOver("src") })
        yield* write({ path: "packages/second-package/tsconfig.test.json", text: projectOver("test") })
        // Its name only begins as the tests' project's does, so it stays with the others.
        yield* write({ path: "packages/second-package/tsconfig.test-web.json", text: projectOver("web") })
        const ofTests = yield* Effect.flip(checkEffectProjects({ tests: true }))
        expect(ofTests.path).toBe("packages/second-package/tsconfig.test.json")
        expect(ofTests.message).toContain(`packages/second-package/test/redacted.ts${finding}`)
        expect(ofTests.message).not.toContain("src/redacted.ts")
        expect(ofTests.message).not.toContain("web/redacted.ts")
        const others = yield* Effect.flip(checkEffectProjects({ tests: false }))
        expect(others.message).toContain("2 checks of 4 Effect diagnostics projects failed")
        expect(others.message).toContain(`packages/second-package/src/redacted.ts${finding}`)
        expect(others.message).toContain(`packages/second-package/web/redacted.ts${finding}`)
        expect(others.message).toMatch(/src\/redacted\.ts[\s\S]*web\/redacted\.ts/)
        expect(others.message).not.toContain("test/redacted.ts")
      }).pipe(Effect.orDie)
    }).pipe(inRepository)
  )

  it.effect("refuse a file that a test imports and no project names, and accept a file that only the tests name", () =>
    fixture({
      test: Effect.gen(function* () {
        const repo = yield* Repo
        const write = ({ path, text }: { readonly path: string; readonly text: string }) =>
          repo.write(repo.join(repo.root, path), text)
        yield* write({ path: "packages/second-package/tools/label.ts", text: 'export const label = "label"\n' })
        yield* write({
          path: "packages/second-package/test/label.ts",
          text: 'import { label } from "../tools/label.ts"\n\nexport const shown = label\n'
        })
        yield* write({ path: "packages/second-package/tsconfig.test.json", text: projectOver("test") })
        const ofTests = yield* Effect.result(checkEffectProjects({ tests: true }))
        expect(ofTests).toStrictEqual(Result.succeed(undefined))
        const others = yield* Effect.flip(checkEffectProjects({ tests: false }))
        expect(others.path).toBe(compilerProfileSource)
        expect(others.message).toBe("No Effect diagnostics project checked:\npackages/second-package/tools/label.ts")
      }).pipe(Effect.orDie)
    }).pipe(inRepository)
  )

  it.effect("refuse a file that a project of the tests names and the engine left out of its report", () =>
    fixture({
      test: Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.write(repo.join(repo.root, "packages/second-package/test/redacted.ts"), dataFirst)
        yield* repo.write(repo.join(repo.root, "packages/second-package/tsconfig.test.json"), projectOver("test"))
        const nothingRead = json({
          diagnostics: [],
          files: [],
          summary: { totalFiles: 0, filesChecked: 0, filesWithoutPlugin: 0 }
        })
        const rejected = yield* Effect.flip(
          checkAnsweredBy({
            tests: true,
            run: (command, args, options) =>
              A.contains(args, "--effect-cli-diagnostics")
                ? Effect.succeed(toolAnswer({ bytes: new Uint8Array(), stdout: nothingRead, stderr: "", code: 0 }))
                : repo.run(command, args, options)
          })
        )
        expect(rejected.path).toBe(compilerProfileSource)
        expect(rejected.message).toContain("checked:\npackages/second-package/test/redacted.ts")
      }).pipe(Effect.orDie)
    }).pipe(inRepository)
  )

  it.effect("refuse a Worker's project of tests that a typing gives the DOM library, in the tests' half", () =>
    fixture({
      test: Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.write(repo.join(repo.root, "packages/worker/test/xml.d.ts"), domReference)
        yield* repo.write(repo.join(repo.root, "packages/worker/test/redacted.ts"), dataLast)
        yield* repo.write(
          repo.join(repo.root, "packages/worker/tsconfig.test.json"),
          json({ extends: "../../tsconfig.base.json", include: ["test"], compilerOptions: { types: workerTypes } })
        )
        const rejected = yield* Effect.flip(checkEffectProjects({ tests: true }))
        expect(rejected.path).toBe("packages/worker/tsconfig.test.json")
        expect(rejected.message).toContain("packages/worker/tsconfig.test.json: packages/worker/test/xml.d.ts")
      }).pipe(Effect.orDie)
    }).pipe(inRepository)
  )
})

describe("the Effect diagnostics engine, called without its wrapper", () => {
  it.effect("is looked for once and answers for a project what the wrapper prints", () =>
    fixture({
      test: Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.write(repo.join(repo.root, source), dataFirst)
        const asked = yield* Ref.make<
          ReadonlyArray<{ readonly args: ReadonlyArray<string>; readonly code: number; readonly stdout: string }>
        >([])
        const rejected = yield* Effect.flip(
          checkAnsweredBy({
            tests: false,
            run: (command, args, options) =>
              repo
                .run(command, args, options)
                .pipe(Effect.tap(({ code, stdout }) => Ref.update(asked, A.append({ args, code, stdout }))))
          })
        )
        expect(rejected.message).toContain(`${source}${finding}`)
        const answers = yield* Ref.get(asked)
        expect(A.filter(answers, ({ args }) => A.contains(args, "get-exe-path"))).toHaveLength(1)
        const direct = A.filter(answers, ({ args }) => A.contains(args, "--effect-cli-diagnostics"))
        // The root's configuration files and the scratchpad.
        expect(direct).toHaveLength(2)
        const wrapper = yield* repo.run(repo.join(repo.root, "node_modules", ".bin", "effect-tsgo"), [
          "diagnostics",
          "--project",
          scratchConfig,
          "--format",
          "json",
          "--list-files"
        ])
        expect(wrapper.stdout).toContain("missedPipeableOpportunity")
        expect(A.map(direct, ({ code, stdout }) => ({ code, stdout }))).toContainEqual({
          code: wrapper.code,
          stdout: wrapper.stdout
        })
      }).pipe(Effect.orDie)
    }).pipe(inRepository)
  )

  it.effect.each([
    { name: "its wrapper fails", code: 1, stdout: "", said: 'exited 1 and named ""' },
    { name: "the file it names is not there", code: 0, stdout: "/nowhere/tsgo\n", said: 'named "/nowhere/tsgo"' }
  ])("fails the law in words when $name", ({ code, stdout, said }) =>
    fixture({
      test: Effect.gen(function* () {
        const repo = yield* Repo
        const rejected = yield* Effect.flip(
          checkAnsweredBy({
            tests: false,
            run: (command, args, options) =>
              A.contains(args, "get-exe-path")
                ? Effect.succeed(toolAnswer({ bytes: new Uint8Array(), stdout, stderr: "", code }))
                : repo.run(command, args, options)
          })
        )
        expect(rejected.path).toBe("node_modules/@effect/tsgo")
        expect(rejected.message).toContain("The Effect diagnostics engine was not found, so no project was checked")
        expect(rejected.message).toContain(said)
      }).pipe(Effect.orDie)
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
