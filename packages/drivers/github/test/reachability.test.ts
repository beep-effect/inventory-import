import * as NodeServices from "@effect/platform-node/NodeServices"
import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Str from "effect/String"

import * as ImportGraph from "@beep/import-graph/ImportGraph"

import manifest from "../package.json" with { type: "json" }
import { bundleNamesOf, modulesOf, packageNameOf, readSources } from "./support/importGraph.ts"

/** The JWT signer only the App module may reach. */
const SIGNER = "universal-github-app-jwt"
const SEALED_BOX = ["tweetnacl", "@noble/hashes/blake2.js"]
const SECRET_WRITER = "RepositorySecret.service.ts"

const isInternal = Str.startsWith("internal/")

/** The `src` modules the manifest exports, each as its path relative to `src`. */
const exportedModules = A.sort(
  A.map(A.filter(R.values(manifest.exports), Str.startsWith("./src/")), Str.slice("./src/".length)),
  Str.Order
)

describe("bundle reachability: the tree-shaking invariant over the runtime import graph of src", () => {
  it("the walker does not lose imports after a /*-bearing token in prose", () => {
    const fixture = A.join(
      [
        "// Prose naming a scope like @octokit/* and a glob like src/* here.",
        'import { Octokit } from "@octokit/core";',
        "/** A real doc comment, whose close is the phantom's close. */",
        'import { sign } from "universal-github-app-jwt";',
        "export const x = [Octokit, sign];"
      ],
      "\n"
    )
    assert.deepStrictEqual(
      ImportGraph.runtimeImportsOf(fixture),
      ["@octokit/core", "universal-github-app-jwt"],
      "only a line-comment /* opens a phantom block (a block comment swallows it), so line comments are stripped first"
    )
  })

  it("the package declares itself side-effect free", () => {
    assert.deepStrictEqual(manifest.sideEffects, [], "otherwise a bundler keeps every unreferenced module")
  })

  it.layer(NodeServices.layer, { timeout: "30 seconds" })((it) => {
    it.effect(
      "the App module DOES reach the JWT signer",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
        const sources = yield* readSources()
        assertTrue(
          A.contains(ImportGraph.closure(sources, "GitHubApp.service.ts").packages, SIGNER),
          "the control proves the walker finds a real edge"
        )
      })
    )

    it.effect(
      "the secret writer DOES reach the sealed-box pair",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
        const sources = yield* readSources()
        const reached = ImportGraph.closure(sources, SECRET_WRITER).packages
        A.forEach(SEALED_BOX, (dependency) => {
          assertTrue(A.contains(reached, dependency), `${SECRET_WRITER} should reach ${dependency}`)
        })
      })
    )

    it.effect(
      "nothing but the secret writer reaches the sealed-box pair",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
        const sources = yield* readSources()
        const others = sources.pipe(
          modulesOf,
          A.filter((module) => module !== SECRET_WRITER && module !== "internal/crypto.ts")
        )
        A.forEach(others, (module) => {
          const reached = ImportGraph.closure(sources, module).packages
          A.forEach(SEALED_BOX, (dependency) => {
            assertFalse(
              A.contains(reached, dependency),
              `${module} reaches ${dependency}; the sealed box has leaked out of ${SECRET_WRITER} into every consumer`
            )
          })
        })
      })
    )

    it.effect(
      "a token-only client does NOT reach the JWT signer",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
        const sources = yield* readSources()
        const reached = ImportGraph.closure(sources, "GitHubClient.service.ts").packages
        assertFalse(
          A.contains(reached, SIGNER),
          `GitHubClient reaches ${SIGNER}; layerFromApp's dependency has leaked into the token path`
        )
        assertTrue(A.contains(reached, "@octokit/core"), "but it does reach the transport it needs")
      })
    )

    it.effect(
      "the octokit type packages are reachable only as types",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
        const sources = yield* readSources()
        assert.deepStrictEqual(
          bundleNamesOf(ImportGraph.closure(sources, "Rest.schema.ts").packages),
          ["@beep/identity/Identity", "@beep/schema/SchemaUtils/withStatics", "effect"],
          "@octokit/types and the paginate route map ship no JavaScript, so typing every endpoint is free"
        )
      })
    )

    it.effect(
      "the pure classes reach nothing but effect, the identity and the schema helpers",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
        const sources = yield* readSources()
        assert.deepStrictEqual(
          bundleNamesOf(ImportGraph.closure(sources, "Resilience.service.ts").packages),
          ["@beep/identity/Identity", "@beep/schema/LiteralKit", "@beep/schema/SchemaUtils/withStatics", "effect"],
          "Resilience.service.ts"
        )
        assert.deepStrictEqual(
          bundleNamesOf(ImportGraph.closure(sources, "GraphQL.schema.ts").packages),
          [
            "@beep/identity/Identity",
            "@beep/schema/LiteralKit",
            "@beep/schema/SchemaUtils/withStatics",
            "@beep/utils/Option",
            "effect"
          ],
          "GraphQL.schema.ts"
        )
      })
    )

    it.effect(
      "reaches no node: builtin, and a future one fails HERE rather than as a fake missing dependency",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
        const sources = yield* readSources()
        const reached = A.flatMap(modulesOf(sources), (module) => ImportGraph.closure(sources, module).packages)
        assert.deepStrictEqual(
          A.filter(reached, Str.startsWith("node:")),
          [],
          "the declared-dependency check skips builtins, so a new node: import is caught only here"
        )
      })
    )

    it.effect(
      "every public module in src/ is an export of the manifest, and every export is a module in src/",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
        const sources = yield* readSources()
        const publicModules = sources.pipe(
          modulesOf,
          A.filter((module) => !isInternal(module))
        )
        assert.deepStrictEqual(
          exportedModules,
          publicModules,
          "a module the manifest never exports is unreachable for a consumer, though its own tests import it"
        )
      })
    )

    it.effect(
      "every internal module is reachable from an exported module",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
        const sources = yield* readSources()
        const reached = A.flatMap(exportedModules, (module) => ImportGraph.closure(sources, module).modules)
        const unreachable = sources.pipe(
          modulesOf,
          A.filter((module) => isInternal(module) && !A.contains(reached, module))
        )
        assert.deepStrictEqual(unreachable, [], "internal module(s) no exported module imports")
      })
    )

    it.effect(
      "every runtime dependency is declared",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
        const sources = yield* readSources()
        const declared = R.keys(manifest.dependencies)
        const used = A.flatMap(exportedModules, (module) => ImportGraph.closure(sources, module).packages)
        A.forEach(
          A.filter(used, (specifier) => !Str.startsWith("node:")(specifier)),
          (specifier) => {
            assertTrue(
              A.contains(declared, packageNameOf(specifier)),
              `${specifier} is imported but not declared, which rots the peer closure`
            )
          }
        )
      })
    )
  })
})
