import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import type * as PlatformError from "effect/PlatformError"
import * as Str from "effect/String"

import * as ImportGraph from "./support/importGraph.ts"

const MANAGED_SECTION_ROOT = "@beep/managed-section/src/"

const loadSources = Effect.fnUntraced(function* (): Effect.fn.Return<
  {
    readonly packageSources: HashMap.HashMap<string, string>
    readonly sources: HashMap.HashMap<string, string>
    readonly sourceModules: ReadonlyArray<string>
  },
  PlatformError.PlatformError
> {
  const packageSources = yield* ImportGraph.readTree({
    directoryUrl: new URL("../src/", import.meta.url),
    root: ""
  })
  const managedSectionSources = yield* ImportGraph.readTree({
    directoryUrl: new URL("../../managed-section/src/", import.meta.url),
    root: MANAGED_SECTION_ROOT
  })
  const sources = HashMap.union(packageSources, managedSectionSources)
  const sourceModules = packageSources.pipe(HashMap.keys, A.fromIterable, A.sort(Str.Order))
  return { packageSources, sources, sourceModules }
})

const managedSectionModule =
  (sources: HashMap.HashMap<string, string>) =>
  (specifier: string): ReadonlyArray<string> => {
    if (!Str.startsWith("@beep/managed-section/")(specifier)) {
      return []
    }
    const name = Str.slice("@beep/managed-section/".length)(specifier)
    return A.filter([`${MANAGED_SECTION_ROOT}${name}.ts`, `${MANAGED_SECTION_ROOT}${name}.schema.ts`], (candidate) =>
      HashMap.has(sources, candidate)
    )
  }

const isMarkdownEdge = (specifier: string): boolean =>
  specifier === "@beep/markdown" || Str.startsWith("@beep/markdown/")(specifier)

const MANAGED_SECTION_LEAVES = [
  "@beep/managed-section/CommentStyle",
  "@beep/managed-section/Section",
  "@beep/managed-section/SectionDialect",
  "@beep/managed-section/SectionDocument"
]

const ALLOWED_WORKSPACE_ROOTS = [
  "@beep/identity",
  "@beep/managed-section",
  "@beep/markdown",
  "@beep/schema",
  "@beep/utils"
]

const workspaceRoot = (specifier: string): string => A.join(A.take(Str.split(specifier, "/"), 2), "/")

describe("bundle reachability", () => {
  it.effect(
    "GitHubMarkdown DOES reach @beep/markdown (the control: the walker can see the edge)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { sources } = yield* loadSources()
      const { packages } = yield* ImportGraph.closure({ sources, entry: "GitHubMarkdown.ts" })
      assertTrue(A.some(packages, isMarkdownEdge))
    })
  )

  it.effect(
    "GitHubMarkdown is the only module that reaches @beep/markdown",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { sourceModules, sources } = yield* loadSources()
      const reaching = yield* Effect.filter(sourceModules, (module) =>
        Effect.map(ImportGraph.closure({ sources, entry: module }), ({ packages }) => A.some(packages, isMarkdownEdge))
      )
      assert.deepStrictEqual(reaching, ["GitHubMarkdown.ts"])
    })
  )

  it.effect(
    "the closure walk enters @beep/managed-section leaves (the control)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { sources } = yield* loadSources()
      const { packages } = yield* ImportGraph.closure({
        sources,
        entry: "ManagedDocument.schema.ts",
        enter: managedSectionModule(sources)
      })
      assert.include(
        packages,
        "effect/Equal",
        "a walker that never entered managed-section would pass the FileSystem check vacuously"
      )
    })
  )

  it.effect(
    "managed-section is reached through its pure leaves only, and effect/FileSystem never",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { sourceModules, sources } = yield* loadSources()
      for (const module of sourceModules) {
        const direct = yield* ImportGraph.closure({ sources, entry: module })
        const managedSection = A.filter(direct.packages, Str.startsWith("@beep/managed-section"))
        assertTrue(
          A.every(managedSection, (specifier) => A.contains(MANAGED_SECTION_LEAVES, specifier)),
          `${module} reaches ${A.join(managedSection, ", ")}`
        )
        const transitive = yield* ImportGraph.closure({
          sources,
          entry: module,
          enter: managedSectionModule(sources)
        })
        assert.notInclude(
          transitive.packages,
          "effect/FileSystem",
          `${module} reaches effect/FileSystem; the walk enters the managed-section leaves, so a leaf that later imports it fails here too`
        )
      }
      const managedDoc = yield* ImportGraph.closure({ sources, entry: "ManagedDocument.schema.ts" })
      assert.deepStrictEqual(
        A.filter(managedDoc.packages, Str.startsWith("@beep/managed-section")),
        MANAGED_SECTION_LEAVES
      )
    })
  )

  it.effect(
    "no src module reaches a driver or any workspace package outside its dependencies",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { sourceModules, sources } = yield* loadSources()
      for (const module of sourceModules) {
        const { packages } = yield* ImportGraph.closure({
          sources,
          entry: module,
          enter: managedSectionModule(sources)
        })
        const workspace = A.filter(packages, Str.startsWith("@beep/"))
        for (const specifier of workspace) {
          assert.include(ALLOWED_WORKSPACE_ROOTS, workspaceRoot(specifier), `${module} reaches ${specifier}`)
        }
        assertFalse(
          A.some(workspace, (specifier) => workspaceRoot(specifier) === "@beep/github"),
          "@beep/github is not a runtime dependency"
        )
      }
    })
  )

  it.effect(
    "each module reaches exactly its pinned edge set",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { sources } = yield* loadSources()
      const checkState = yield* ImportGraph.closure({ sources, entry: "CheckState.ts" })
      assert.deepStrictEqual(
        checkState.packages,
        ["@beep/identity/Identity", "@beep/schema/LiteralKit", "@beep/schema/SchemaUtils", "effect/Schema"],
        "a stray value import fails here, not in a consumer's bundle, and a blinded walker shows an empty set"
      )
      const managedDocument = yield* ImportGraph.closure({ sources, entry: "ManagedDocument.schema.ts" })
      assert.deepStrictEqual(managedDocument.packages, [
        "@beep/identity/Identity",
        ...MANAGED_SECTION_LEAVES,
        "@beep/schema/LiteralKit",
        "@beep/utils/Defect",
        "effect/Array",
        "effect/Effect",
        "effect/Function",
        "effect/MutableRef",
        "effect/Option",
        "effect/Result",
        "effect/Schema",
        "effect/String"
      ])
      const checkDocument = yield* ImportGraph.closure({ sources, entry: "CheckDocument.ts" })
      assert.deepStrictEqual(checkDocument.packages, [
        "@beep/identity/Identity",
        ...MANAGED_SECTION_LEAVES,
        "@beep/schema/LiteralKit",
        "@beep/schema/SchemaUtils",
        "@beep/utils/Defect",
        "effect/Array",
        "effect/BigInt",
        "effect/Boolean",
        "effect/Clock",
        "effect/Context",
        "effect/DateTime",
        "effect/Duration",
        "effect/Effect",
        "effect/Function",
        "effect/HashMap",
        "effect/Latch",
        "effect/Layer",
        "effect/MutableRef",
        "effect/Number",
        "effect/Option",
        "effect/Predicate",
        "effect/Record",
        "effect/Ref",
        "effect/Result",
        "effect/Schema",
        "effect/Semaphore",
        "effect/String"
      ])
      const markdown = yield* ImportGraph.closure({ sources, entry: "GitHubMarkdown.ts" })
      assert.deepStrictEqual(markdown.packages, [
        "@beep/identity/Identity",
        "@beep/markdown/Markdown",
        "@beep/markdown/MarkdownNode",
        "@beep/schema/LiteralKit",
        "@beep/utils/Defect",
        "effect/Array",
        "effect/Function",
        "effect/HashSet",
        "effect/Option",
        "effect/Predicate",
        "effect/Record",
        "effect/Result",
        "effect/Schema",
        "effect/SchemaAST",
        "effect/String"
      ])
    })
  )

  it("the comment stripper removes prose imports and keeps code", () => {
    const source = A.join(
      [
        '// import { Markdown } from "@beep/markdown"',
        "/**",
        " * Prose naming @beep/* and an example:",
        ' * import { Markdown } from "@beep/markdown/Markdown"',
        " */",
        'import * as Str from "effect/String"',
        'import type { Root } from "@beep/markdown/MarkdownNode"',
        'export { x } from "./x.ts"',
        'import "./side-effect.ts"',
        'const lazy = () => import("./lazy.ts")'
      ],
      "\n"
    )
    assert.notInclude(
      ImportGraph.stripComments(source),
      '@beep/markdown"',
      "a blinded scan is a silent false green, so the stripper gets its own discriminating test"
    )
    assert.deepStrictEqual(ImportGraph.runtimeImportsOf(source), [
      "effect/String",
      "./x.ts",
      "./side-effect.ts",
      "./lazy.ts"
    ])
  })
})
