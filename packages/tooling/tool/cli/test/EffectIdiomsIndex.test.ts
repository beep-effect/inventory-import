/**
 * Export resolution, module extraction, table validation and generated index files.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type { Scope } from "effect/Scope"
import * as SemVer from "effect/SemVer"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { UnknownValue } from "@beep/schema/Wire"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { EffectIdiomsError } from "../src/commands/EffectIdioms/EffectIdioms.errors.ts"
import { effectModuleTableProblems } from "../src/commands/EffectIdioms/EffectIdioms.rules.ts"
import type { EffectModuleIndex } from "../src/commands/EffectIdioms/EffectIdioms.schema.ts"
import {
  EffectInstalledModule,
  EffectInstalledModules,
  EffectModuleTables,
  EffectRootManifest,
  TableProblem
} from "../src/commands/EffectIdioms/EffectIdioms.schema.ts"
import {
  classifyEffectModules,
  diffEffectModuleIndexFiles,
  generateEffectModuleIndexFiles,
  readEffectModuleIndexSlice,
  writeEffectModuleIndexFiles
} from "../src/commands/EffectIdioms/EffectIdioms.task.ts"
import {
  extractEffectModules,
  moduleDocSummary,
  resolvePackageExport
} from "../src/commands/EffectIdioms/EffectIdiomsExtract.task.ts"
import {
  EFFECT_MODULE_INDEX_DIRECTORY,
  renderEffectModuleIndexFiles
} from "../src/commands/EffectIdioms/EffectIdiomsRender.rules.ts"
import {
  BEEP_MODULE_OVERLAY,
  EFFECT_MODULE_EXCLUSIONS,
  EFFECT_MODULE_NEEDS,
  EFFECT_MODULE_TABLES
} from "../src/commands/EffectIdioms/EffectModuleNeeds.data.ts"
import type { IdiomIndexDrift } from "../src/commands/IdiomIndex/IdiomIndex.schema.ts"
import { IdiomIndexDriftChange, IdiomIndexFile } from "../src/commands/IdiomIndex/IdiomIndex.schema.ts"

const STUB_EXPORTS = {
  ".": "./dist/index.js",
  "./*": "./dist/*.js",
  "./internal/*": null,
  "./sub/internal/*": null,
  "./index": null,
  "./*/index": null,
  "./Exact": "./dist/Elsewhere.js",
  "./a*b*": "./dist/never.js"
}

const fileText = (content: unknown) =>
  P.isString(content) ? Effect.succeed(content) : UnknownValue.FromJson.encodeEffect(content)

const STUB_DIST = [
  "index.js",
  "Schedule.js",
  "Schedule.d.ts",
  "Schedule.js.map",
  "NoDoc.js",
  "TagsOnly.js",
  "NoSource.js",
  "Exact.js",
  "internal/core.js",
  "sub/index.js",
  "sub/Leaf.js",
  "sub/internal/hidden.js"
]

const STUB_SOURCES: ReadonlyArray<readonly [string, string]> = [
  [
    "Schedule",
    '/// <reference types="node" />\n/**\n * Describes policies for retrying. More detail.\n *\n * @since 2.0.0\n */\nexport {}\n'
  ],
  ["NoDoc", "export const a = 1\n"],
  ["TagsOnly", "/**\n * @since 2.0.0\n */\nexport {}\n"],
  ["sub/Leaf", "/**\n * A leaf | with a pipe.\n */\nexport {}\n"]
]

type FixtureFiles = ReadonlyArray<readonly [string, unknown]>
type FixtureError = PlatformError.PlatformError | S.SchemaError
type FixtureServices = FileSystem.FileSystem | Path.Path
type WriteFixture = Effect.Effect<void, FixtureError, FixtureServices>
const writeFiles: {
  (files: FixtureFiles): (self: string) => WriteFixture
  (self: string, files: FixtureFiles): WriteFixture
} = dual(
  2,
  Effect.fn("EffectIdiomsTest.writeFiles")(function* (
    self: string,
    files: FixtureFiles
  ): Effect.fn.Return<void, FixtureError, FixtureServices> {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    yield* Effect.forEach(
      files,
      ([file, content]) =>
        Effect.andThen(
          fs.makeDirectory(path.dirname(path.join(self, file)), { recursive: true }),
          Effect.flatMap(fileText(content), (text) => fs.writeFileString(path.join(self, file), text))
        ),
      { concurrency: 1, discard: true }
    )
  })
)

const writeStubEffect = Effect.fn(function* (root: string): Effect.fn.Return<void, FixtureError, FixtureServices> {
  yield* writeFiles(root, [
    ["node_modules/effect/package.json", { name: "effect", version: "4.1.7", exports: STUB_EXPORTS }],
    ...A.map(STUB_DIST, (file): readonly [string, string] => [`node_modules/effect/dist/${file}`, ""]),
    ...A.map(STUB_SOURCES, ([leaf, text]): readonly [string, string] => [`node_modules/effect/src/${leaf}.ts`, text])
  ])
})

const writeStubRepository = Effect.fn(function* (root: string): Effect.fn.Return<void, FixtureError, FixtureServices> {
  yield* writeStubEffect(root)
  yield* writeFiles(root, [
    [
      "node_modules/@effect/alpha/package.json",
      { name: "@effect/alpha", version: "1.2.3", description: "Alpha toolkit" }
    ],
    ["node_modules/@effect/alpha/src/index.ts", "/**\n * @since 1.0.0\n */\nexport {}\n"],
    ["node_modules/@effect/beta/package.json", { name: "@effect/beta", version: "2.0.0" }],
    ["node_modules/@effect/beta/src/index.ts", "/**\n * Beta does things. More.\n */\nexport {}\n"],
    ["node_modules/@effect/delta/package.json", { name: "@effect/delta", version: "3.0.0" }],
    // Platform binaries (a package.json naming os or cpu) differ from host to host, so none is listed, whichever
    // the machine running the test would install.
    [
      "node_modules/@effect/gamma-linux-x64/package.json",
      { name: "@effect/gamma-linux-x64", version: "1.0.0", os: ["linux"], cpu: ["x64"] }
    ],
    [
      "node_modules/@effect/gamma-darwin-arm64/package.json",
      { name: "@effect/gamma-darwin-arm64", version: "1.0.0", os: ["darwin"], cpu: ["arm64"] }
    ],
    [
      "node_modules/@effect/gamma-win32-x64/package.json",
      { name: "@effect/gamma-win32-x64", version: "1.0.0", cpu: ["x64"] }
    ]
  ])
})

const moduleView = (module: EffectInstalledModule): string =>
  `${module.specifier} ${module.packageName}@${SemVer.format(module.version)} ${O.match(module.summary, { onNone: () => "-", onSome: (text) => text })}`

const failureMessage = <A, R>(effect: Effect.Effect<A, { readonly message: string }, R>) =>
  effect.pipe(
    Effect.flip,
    Effect.map((error) => error.message)
  )

const driftView = (drift: IdiomIndexDrift): string =>
  `${drift.file} ${IdiomIndexDriftChange.idiomIndexDriftWords(drift.change)}`

const VERSION = SemVer.make({ major: 4, minor: 1, patch: 7 })

const installedOf = (specifiers: ReadonlyArray<string>): EffectInstalledModules =>
  EffectInstalledModules.make({
    effectVersion: VERSION,
    modules: A.map(specifiers, (specifier) =>
      EffectInstalledModule.make({ specifier, packageName: "effect", version: VERSION, summary: O.none() })
    )
  })

describe("effect module index helpers", () => {
  it("reads the first sentence of a module's leading documentation comment", () => {
    assertSome(
      moduleDocSummary("// lint\n/**\n * Describes policies. More text.\n *\n * @since 2.0.0\n */\nexport {}\n"),
      "Describes policies."
    )
    assertSome(moduleDocSummary("/** One line only */\n"), "One line only")
    assertNone(moduleDocSummary("/**\n * @since 2.0.0\n */\n"))
    assertNone(moduleDocSummary("export const a = 1\n/** Late doc. */\n"))
  })

  it.effect(
    "resolves exact keys, the most specific pattern and private targets",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const { exports } = yield* EffectRootManifest.decodeEffect({ version: "4.1.7", exports: STUB_EXPORTS })
      assertSome(resolvePackageExport(exports, "./Schedule"), "./dist/Schedule.js")
      assertSome(resolvePackageExport(exports, "./sub/Leaf"), "./dist/sub/Leaf.js")
      assertSome(resolvePackageExport(exports, "./Exact"), "./dist/Elsewhere.js")
      assertSome(resolvePackageExport(exports, "."), "./dist/index.js")
      assertNone(resolvePackageExport(exports, "./internal/core"))
      assertNone(resolvePackageExport(exports, "./sub/internal/hidden"))
      assertNone(resolvePackageExport(exports, "./sub/index"))
      assertNone(resolvePackageExport({ "./lib/*.js": O.some("./dist/*.js") }, "./lib"))
      assertSome(resolvePackageExport("./lib/a.js")({ "./lib/*.js": O.some("./dist/*.js") }), "./dist/a.js")
    })
  )

  it("lists every way the tables disagree with what is installed", () => {
    const tables = EffectModuleTables.make({
      needs: { "effect/A": ["time"], "effect/B": ["text"], "effect/Gone": ["text"] },
      exclusions: { "effect/B": "Doubled.", "effect/Old": "Stale." },
      overlay: { "effect/A": "@beep/a", "effect/C": "@beep/c", "effect/Gone": "@beep/gone" }
    })
    expect(
      A.map(
        effectModuleTableProblems(installedOf(["effect/A", "effect/B", "effect/C"]), tables),
        TableProblem.tableProblemSentence
      )
    ).toEqual([
      "unplaced: effect/C is in neither the needs nor the exclusion table",
      "doubled: effect/B is in both the needs and the exclusion table",
      "stale: effect/Gone is not installed",
      "stale: effect/Old is not installed",
      "stale overlay: effect/C is not a listed module",
      "stale overlay: effect/Gone is not a listed module"
    ])
    expect(effectModuleTableProblems(EFFECT_MODULE_TABLES)(installedOf(R.keys(EFFECT_MODULE_NEEDS)))).toEqual(
      A.map(R.keys(EFFECT_MODULE_EXCLUSIONS), (specifier) => TableProblem.cases.Stale.make({ specifier }))
    )
  })
})

layer(Repo.layer().pipe(Layer.provideMerge(NodeServices.layer), Layer.provide(Digest.layerWebCrypto)), {
  timeout: "120 seconds"
})((it) => {
  it.effect(
    "classifies every installed Effect module and matches the committed module index",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RepoError | EffectIdiomsError,
      Repo | FileSystem.FileSystem | Path.Path
    > {
      const repoRoot = (yield* Repo).root
      const installed = yield* extractEffectModules(repoRoot)
      const specifiers = A.map(installed.modules, (module) => module.specifier)
      expect(specifiers).toContain("effect/Schedule")
      expect(specifiers).toContain("effect/cli/Command")
      expect(specifiers).toContain("@effect/vitest")
      expect(A.some(specifiers, (specifier) => pipe(specifier, Str.includes("/internal/")))).toBe(false)
      expect(A.some(specifiers, Str.endsWith("/index"))).toBe(false)
      expect(effectModuleTableProblems(installed, EFFECT_MODULE_TABLES)).toEqual([])
      const index = yield* classifyEffectModules(installed, EFFECT_MODULE_TABLES)
      expect(A.length(index.modules) + A.length(index.excluded)).toBe(A.length(installed.modules))
      const drift = yield* diffEffectModuleIndexFiles(repoRoot, renderEffectModuleIndexFiles(index))
      expect(A.map(drift, driftView)).toEqual([])
    })
  )

  it.effect(
    "names a workspace package in every overlay row",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const workspaces = yield* (yield* Repo).workspaces
      const names = HashSet.fromIterable(
        A.filterMap(
          workspaces,
          Filter.fromPredicateOption((workspace) => workspace.manifest.name)
        )
      )
      const missing = A.filter(R.values(BEEP_MODULE_OVERLAY), (name) => !HashSet.has(names, name))
      expect(missing).toEqual([])
    })
  )

  it.effect(
    "extracts the public leaves and catalog packages of a stub install",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RepoError | EffectIdiomsError | ReadonlyArray<IdiomIndexFile> | FixtureError | EffectModuleIndex,
      Scope | FileSystem.FileSystem | Path.Path
    > {
      const fs = yield* FileSystem.FileSystem
      const root = yield* fs.makeTempDirectoryScoped()
      yield* writeStubRepository(root)
      const installed = yield* extractEffectModules(root)
      expect(SemVer.format(installed.effectVersion)).toBe("4.1.7")
      expect(A.map(installed.modules, moduleView)).toEqual([
        "@effect/alpha @effect/alpha@1.2.3 Alpha toolkit",
        "@effect/beta @effect/beta@2.0.0 Beta does things.",
        "@effect/delta @effect/delta@3.0.0 -",
        "effect/NoDoc effect@4.1.7 -",
        "effect/NoSource effect@4.1.7 -",
        "effect/Schedule effect@4.1.7 Describes policies for retrying.",
        "effect/TagsOnly effect@4.1.7 -",
        "effect/sub/Leaf effect@4.1.7 A leaf | with a pipe."
      ])
      const tables = EffectModuleTables.make({
        needs: {
          "@effect/alpha": ["ai"],
          "@effect/beta": ["network", "storage"],
          "@effect/delta": ["testing"],
          "effect/NoDoc": ["modeling"],
          "effect/NoSource": ["modeling"],
          "effect/Schedule": ["time", "resilience"],
          "effect/sub/Leaf": ["text"]
        },
        exclusions: { "effect/TagsOnly": "Only tags." },
        overlay: { "effect/Schedule": "@beep/schedule" }
      })
      const index = yield* classifyEffectModules(installed, tables)
      expect(A.map(index.excluded, (excluded) => [excluded.specifier, excluded.reason])).toEqual([
        ["effect/TagsOnly", "Only tags."]
      ])
      const schedule = O.getOrThrow(A.findFirst(index.modules, (entry) => entry.specifier === "effect/Schedule"))
      expect(schedule.needs).toEqual(["time", "resilience"])
      assertSome(schedule.overlay, "@beep/schedule")
      const unplaced = yield* failureMessage(
        classifyEffectModules(installed, EffectModuleTables.make({ needs: {}, exclusions: {}, overlay: {} }))
      )
      expect(Str.split(unplaced, "\n")).toEqual([
        "the curated module tables do not match the modules installed with effect 4.1.7; edit packages/tooling/tool/cli/src/commands/EffectIdioms/EffectModuleNeeds.data.ts:",
        ...A.map(
          installed.modules,
          (module) => `unplaced: ${module.specifier} is in neither the needs nor the exclusion table`
        )
      ])
      const generated = yield* failureMessage(generateEffectModuleIndexFiles(root))
      expect(generated).toMatch(/^the curated module tables do not match/)
    })
  )

  it.effect(
    "names what is missing when an Effect package cannot be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      EffectInstalledModules | FixtureError,
      Scope | FileSystem.FileSystem | Path.Path
    > {
      const fs = yield* FileSystem.FileSystem
      const empty = yield* fs.makeTempDirectoryScoped()
      const noEffect = yield* failureMessage(extractEffectModules(empty))
      expect(noEffect).toMatch(/^could not read the effect manifest: /)
      const manifestOnly = yield* fs.makeTempDirectoryScoped()
      yield* writeFiles(manifestOnly, [
        ["node_modules/effect/package.json", { version: "4.1.7", exports: STUB_EXPORTS }]
      ])
      const noDist = yield* failureMessage(extractEffectModules(manifestOnly))
      expect(noDist).toMatch(/^could not list effect\/dist: /)
      const brokenScope = yield* fs.makeTempDirectoryScoped()
      yield* writeStubEffect(brokenScope)
      yield* writeFiles(brokenScope, [["node_modules/@effect", "not a directory"]])
      const unreadScope = yield* failureMessage(extractEffectModules(brokenScope))
      expect(unreadScope).toMatch(/^could not list @effect: /)
      const broken = yield* fs.makeTempDirectoryScoped()
      yield* writeStubEffect(broken)
      yield* writeFiles(broken, [["node_modules/@effect/broken/package.json", "{ not json\n"]])
      const unreadPackage = yield* failureMessage(extractEffectModules(broken))
      expect(unreadPackage).toMatch(/^could not read @effect\/broken\/package\.json: /)
      const unreadSource = yield* fs.makeTempDirectoryScoped()
      yield* writeStubEffect(unreadSource)
      yield* writeFiles(unreadSource, [["node_modules/effect/src/NoSource.ts/placeholder", ""]])
      const unreadSummary = yield* failureMessage(extractEffectModules(unreadSource))
      expect(unreadSummary).toMatch(/^could not read .*NoSource\.ts: /)
    })
  )

  it.effect(
    "writes, checks and reads the slices of a module index directory",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | RepoError | PlatformError.PlatformError,
      Scope | FileSystem.FileSystem | Path.Path
    > {
      const fs = yield* FileSystem.FileSystem
      const root = yield* fs.makeTempDirectoryScoped()
      const missing = yield* failureMessage(readEffectModuleIndexSlice(root, "resilience"))
      expect(
        Str.startsWith(
          `could not read ${EFFECT_MODULE_INDEX_DIRECTORY}/resilience.md; run bun run beep effect-idioms index --write: `
        )(missing)
      ).toBe(true)
      const files = [IdiomIndexFile.make({ file: "resilience.md", entries: 0, content: "# r\n" })]
      const absent = yield* diffEffectModuleIndexFiles(root, files)
      expect(A.map(absent, driftView)).toEqual(["resilience.md missing"])
      const written = yield* writeEffectModuleIndexFiles(root, files)
      expect(A.map(written, driftView)).toEqual(["resilience.md missing"])
      const slice = yield* readEffectModuleIndexSlice(root, "resilience")
      expect(slice).toBe("# r\n")
    })
  )
})
