import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import manifest from "../package.json" with { type: "json" }
import {
  builtinsOf,
  moduleEdgesOf,
  runtimeClosure,
  runtimeEdgesOf,
  sourceModules,
  sourceOf
} from "./support/sourceGraph.ts"

const MODULES = [
  "Action.rules.ts",
  "ActionCache.service.ts",
  "ActionEnvironment.service.ts",
  "ActionInput.rules.ts",
  "ActionLogger.service.ts",
  "ActionOutputs.service.ts",
  "ActionState.service.ts",
  "ActionsIdentityToken.rules.ts",
  "ActionsProvenance.rules.ts",
  "Artifact.service.ts",
  "BlobEnvelope.rules.ts",
  "BlobStore.service.ts",
  "BlobStoreGithubCache.rules.ts",
  "BlobTransfer.errors.ts",
  "CacheKey.schema.ts",
  "ChildEnv.schema.ts",
  "DetachedProcess.schema.ts",
  "DryRun.service.ts",
  "DurationInput.schema.ts",
  "GitHubToken.schema.ts",
  "OidcTokenIssuer.service.ts",
  "PackageManagerInstaller.service.ts",
  "Secret.rules.ts",
  "ToolInstaller.service.ts",
  "internal/actionsResults.ts",
  "internal/archiveCommands.ts",
  "internal/azureBlob.ts",
  "internal/cacheService.ts",
  "internal/digest.ts",
  "internal/fsProbe.ts",
  "internal/identity.ts",
  "internal/jwt.ts",
  "internal/messageText.ts",
  "internal/pnpmExe.ts",
  "internal/runner.ts",
  "internal/runnerFile.ts",
  "internal/runnerServices.ts",
  "internal/sigv4.ts",
  "internal/spawn.ts",
  "internal/storedBlob.ts",
  "internal/testDouble.ts",
  "internal/twirp.ts"
]

const AZURE_BOUNDARY = "internal/azureBlob.ts"

const AZURE_SERVICES = ["ActionCache.service.ts", "Artifact.service.ts", "BlobStoreGithubCache.rules.ts"]

const LIGHT_MODULES = A.filter(MODULES, (module) => module !== AZURE_BOUNDARY && !A.contains(AZURE_SERVICES, module))

const names =
  (pkg: string) =>
  (specifier: string): boolean =>
    specifier === pkg || Str.startsWith(`${pkg}/`)(specifier)

const packagesOf = (entry: string): ReadonlyArray<string> => runtimeClosure(entry).packages

/** Whether a module's runtime closure loads a package (or one of its subpaths). */
const reaches: {
  (pkg: string): (entry: string) => boolean
  (entry: string, pkg: string): boolean
} = dual(2, (entry: string, pkg: string): boolean => A.some(packagesOf(entry), names(pkg)))

describe("the source scan", () => {
  it("reads every src module", () => {
    assert.deepStrictEqual(
      sourceModules,
      MODULES,
      "MODULES lists every src module, so a new module is a deliberate edit"
    )
  })

  it("counts literal builtin loads in code and not in prose", () => {
    const fixture = A.join(
      [
        '// process.getBuiltinModule("node:os") is how a comment would say it.',
        'const { createHash } = process.getBuiltinModule("node:crypto");',
        'import * as Effect from "effect/Effect";',
        'import type { Blob } from "@azure/storage-blob";'
      ],
      "\n"
    )
    assert.deepStrictEqual(builtinsOf(fixture), ["node:crypto"])
    assert.deepStrictEqual(
      runtimeEdgesOf(fixture),
      ["effect/Effect", "node:crypto"],
      "the walk follows the runtime import graph, so a type-only edge is erased and skipped"
    )
  })

  it("an unknown module reads as none, never as a thrown error", () => {
    assert.isTrue(O.isNone(sourceOf("NoSuchModule.ts")))
    assert.deepStrictEqual(moduleEdgesOf("NoSuchModule.ts"), [])
  })
})

describe("bundle reachability", () => {
  it("only the Azure boundary imports @azure/storage-blob", () => {
    assert.deepStrictEqual(
      A.filter(MODULES, (module) => A.some(moduleEdgesOf(module), names("@azure/storage-blob"))),
      [AZURE_BOUNDARY]
    )
  })

  it("the three permitted services DO reach @azure/storage-blob, through the boundary", () => {
    assert.deepStrictEqual(
      A.filter(AZURE_SERVICES, reaches("@azure/storage-blob")),
      AZURE_SERVICES,
      "the control: their protocols hand back signed Azure URLs; without it a blind walker passes every negative"
    )
    for (const entry of AZURE_SERVICES) {
      assert.include(runtimeClosure(entry).modules, AZURE_BOUNDARY)
    }
  })

  it("no other module reaches @azure/storage-blob", () => {
    assert.deepStrictEqual(
      A.filter(LIGHT_MODULES, reaches("@azure/storage-blob")),
      [],
      "a consumer importing only a light module such as ActionOutputs must be unable to link a blob storage client"
    )
  })

  it("no light module imports a heavy one directly", () => {
    for (const entry of LIGHT_MODULES) {
      const source = O.getOrThrow(sourceOf(entry))
      for (const heavy of A.append(AZURE_SERVICES, "azureBlob.ts")) {
        assert.notInclude(
          source,
          `/${heavy}"`,
          `${entry} imports ${heavy} (raw source, direct imports only: a mention in a comment alarms, never passes)`
        )
      }
    }
  })

  it("each pinned module reaches exactly the packages it is expected to", () => {
    assert.deepStrictEqual(
      R.map(EXPECTED_PACKAGES, (_, module) => packagesOf(module)),
      EXPECTED_PACKAGES,
      "exact edge sets, so a stray value import fails here rather than in a consumer's bundle"
    )
  })

  it("no module reaches the markdown engine", () => {
    assert.deepStrictEqual(
      A.filter(MODULES, reaches("@beep/markdown")),
      [],
      "the reporting suite ships as @beep/github-reporting, pinning its own markdown edges; nothing here imports it"
    )
  })

  it("the @beep/npm-spec edge is confined to the installer", () => {
    assert.deepStrictEqual(A.filter(LIGHT_MODULES, reaches("@beep/npm-spec")), ["PackageManagerInstaller.service.ts"])
  })

  it("node builtins are loaded only by the sanctioned modules", () => {
    assert.deepStrictEqual(
      A.filter(MODULES, (module) => A.some(moduleEdgesOf(module), Str.startsWith("node:"))),
      ["DetachedProcess.schema.ts", "internal/digest.ts", "internal/sigv4.ts"],
      "node:crypto backs digests and SigV4 HMAC (absent from Effect Crypto); detached children inherit native fds"
    )
  })

  it("the package declares itself side-effect free", () => {
    assert.deepStrictEqual(
      manifest.sideEffects,
      [],
      "without it a bundler keeps any module whose evaluation might matter; the scan proves only that no edge exists"
    )
  })

  it("every runtime dependency is declared", () => {
    const declared = R.keys(manifest.dependencies)
    const reached = A.dedupe(A.flatMap(MODULES, packagesOf))
    const undeclared = A.filter(
      reached,
      (specifier) => !Str.startsWith("node:")(specifier) && !A.some(declared, (pkg) => names(pkg)(specifier))
    )
    assert.deepStrictEqual(undeclared, [], "every module is an entry, so the union of their closures is what ships")
  })
})

const EXPECTED_PACKAGES: Readonly<Record<string, ReadonlyArray<string>>> = {
  "Action.rules.ts": [
    "@beep/github-commands/CommandNeutralizer",
    "@beep/github-commands/WorkflowCommand",
    "@beep/identity/Identity",
    "@beep/schema/LiteralKit",
    "@beep/schema/SchemaUtils/withStatics",
    "@beep/schema/Wire",
    "@beep/utils/Option",
    "@effect/platform-node/NodeRuntime",
    "@effect/platform-node/NodeServices",
    "effect/Array",
    "effect/Boolean",
    "effect/Cause",
    "effect/Config",
    "effect/ConfigProvider",
    "effect/Console",
    "effect/Context",
    "effect/Effect",
    "effect/Exit",
    "effect/FileSystem",
    "effect/Formatter",
    "effect/Function",
    "effect/HashMap",
    "effect/HashSet",
    "effect/Inspectable",
    "effect/Layer",
    "effect/LogLevel",
    "effect/Logger",
    "effect/MutableRef",
    "effect/Option",
    "effect/Predicate",
    "effect/Record",
    "effect/References",
    "effect/Result",
    "effect/Runtime",
    "effect/Schema",
    "effect/SchemaIssue",
    "effect/SchemaTransformation",
    "effect/String",
    "effect/Tuple",
    "effect/http/FetchHttpClient"
  ],
  "ActionLogger.service.ts": [
    "@beep/github-commands/CommandNeutralizer",
    "@beep/github-commands/WorkflowCommand",
    "@beep/identity/Identity",
    "@beep/schema/LiteralKit",
    "@beep/schema/Wire",
    "@beep/utils/Option",
    "effect/Array",
    "effect/Console",
    "effect/Context",
    "effect/Effect",
    "effect/Exit",
    "effect/FileSystem",
    "effect/Formatter",
    "effect/Function",
    "effect/Inspectable",
    "effect/Layer",
    "effect/LogLevel",
    "effect/Logger",
    "effect/MutableRef",
    "effect/Option",
    "effect/Predicate",
    "effect/Record",
    "effect/References",
    "effect/Schema",
    "effect/String"
  ],
  "ActionOutputs.service.ts": [
    "@beep/github-commands/CommandNeutralizer",
    "@beep/github-commands/WorkflowCommand",
    "@beep/identity/Identity",
    "@beep/schema/LiteralKit",
    "@beep/schema/Wire",
    "effect/Array",
    "effect/Console",
    "effect/Context",
    "effect/Effect",
    "effect/FileSystem",
    "effect/Formatter",
    "effect/Function",
    "effect/Layer",
    "effect/MutableRef",
    "effect/Option",
    "effect/Predicate",
    "effect/Record",
    "effect/Schema",
    "effect/String"
  ],
  "BlobEnvelope.rules.ts": ["@beep/identity/Identity", "effect/Function", "effect/Result", "effect/Schema"],
  "BlobStore.service.ts": [
    "@beep/github-commands/CommandNeutralizer",
    "@beep/github-commands/WorkflowCommand",
    "@beep/identity/Identity",
    "@beep/schema/LiteralKit",
    "@beep/schema/Wire",
    "@beep/utils/Option",
    "effect/Array",
    "effect/Boolean",
    "effect/Config",
    "effect/Console",
    "effect/Context",
    "effect/DateTime",
    "effect/Effect",
    "effect/FileSystem",
    "effect/Formatter",
    "effect/Function",
    "effect/Layer",
    "effect/MutableHashMap",
    "effect/MutableRef",
    "effect/Option",
    "effect/Order",
    "effect/Predicate",
    "effect/Record",
    "effect/Redacted",
    "effect/Result",
    "effect/Schema",
    "effect/SchemaTransformation",
    "effect/Stream",
    "effect/String",
    "effect/Tuple",
    "effect/encoding/Hex",
    "effect/http/HttpClient",
    "effect/http/HttpClientRequest",
    "node:crypto"
  ],
  "CacheKey.schema.ts": [
    "@beep/glob/GlobSet",
    "@beep/identity/Identity",
    "@beep/schema/FileType",
    "@beep/walker/Descend",
    "effect/Array",
    "effect/Effect",
    "effect/FileSystem",
    "effect/Function",
    "effect/HashSet",
    "effect/MutableHashSet",
    "effect/Option",
    "effect/Order",
    "effect/Path",
    "effect/Predicate",
    "effect/Result",
    "effect/Schema",
    "effect/Stream",
    "effect/String",
    "effect/encoding/Hex",
    "node:crypto"
  ],
  "ChildEnv.schema.ts": [
    "@beep/identity/Identity",
    "effect/Array",
    "effect/Function",
    "effect/Option",
    "effect/Record",
    "effect/Schema",
    "effect/String"
  ],
  "PackageManagerInstaller.service.ts": [
    "@beep/identity/Identity",
    "@beep/npm-spec/IntegrityHash",
    "@beep/npm-spec/PackageManagerPin",
    "@beep/npm-spec/RegistryKind",
    "@beep/schema/LiteralKit",
    "@beep/schema/SchemaUtils/withStatics",
    "@beep/schema/Wire",
    "@beep/utils/HostProcess",
    "@beep/utils/Option",
    "effect/Array",
    "effect/Config",
    "effect/ConfigProvider",
    "effect/Context",
    "effect/Effect",
    "effect/Exit",
    "effect/FileSystem",
    "effect/Formatter",
    "effect/Function",
    "effect/HashSet",
    "effect/Layer",
    "effect/Number",
    "effect/Option",
    "effect/Path",
    "effect/Predicate",
    "effect/Record",
    "effect/RegExp",
    "effect/Result",
    "effect/Schedule",
    "effect/Schema",
    "effect/SchemaTransformation",
    "effect/Stream",
    "effect/String",
    "effect/encoding/Base64",
    "effect/encoding/Hex",
    "effect/http/HttpClient",
    "effect/process/ChildProcess",
    "effect/process/ChildProcessSpawner",
    "node:crypto"
  ],
  "internal/actionsResults.ts": [
    "@beep/identity/Identity",
    "@beep/schema/LiteralKit",
    "@beep/schema/Wire",
    "effect/Array",
    "effect/Effect",
    "effect/Function",
    "effect/Option",
    "effect/Predicate",
    "effect/Redacted",
    "effect/Result",
    "effect/Schema",
    "effect/String",
    "effect/Tuple",
    "effect/encoding/Base64Url"
  ],
  "internal/archiveCommands.ts": [
    "@beep/identity/Identity",
    "effect/Array",
    "effect/Function",
    "effect/Number",
    "effect/Predicate",
    "effect/Schema",
    "effect/String",
    "effect/process/ChildProcess"
  ],
  "internal/cacheService.ts": [
    "@beep/identity/Identity",
    "@beep/schema/LiteralKit",
    "effect/Effect",
    "effect/Function",
    "effect/Option",
    "effect/Predicate",
    "effect/Schedule",
    "effect/Schema",
    "effect/String",
    "effect/http/HttpClient",
    "effect/http/HttpClientRequest"
  ],
  "internal/digest.ts": ["effect/Effect", "effect/Function", "effect/Stream", "effect/encoding/Hex", "node:crypto"],
  "internal/fsProbe.ts": ["effect/Effect", "effect/Function", "effect/Option", "effect/Predicate", "effect/String"],
  "internal/jwt.ts": [
    "@beep/identity/Identity",
    "@beep/schema/LiteralKit",
    "@beep/schema/Wire",
    "effect/Array",
    "effect/Function",
    "effect/Option",
    "effect/Result",
    "effect/Schema",
    "effect/String",
    "effect/Tuple",
    "effect/encoding/Base64Url"
  ],
  "internal/messageText.ts": ["@beep/identity/Identity", "effect/Effect", "effect/Predicate", "effect/Schema"],
  "internal/pnpmExe.ts": [
    "effect/Array",
    "effect/Function",
    "effect/HashSet",
    "effect/Option",
    "effect/Predicate",
    "effect/RegExp",
    "effect/Result",
    "effect/String",
    "effect/encoding/Base64",
    "effect/encoding/Hex"
  ],
  "internal/runner.ts": ["effect/Effect", "effect/Function", "effect/Option"],
  "internal/runnerFile.ts": [
    "@beep/identity/Identity",
    "@beep/schema/LiteralKit",
    "effect/Array",
    "effect/Schema",
    "effect/String"
  ],
  "internal/runnerServices.ts": [
    "@beep/identity/Identity",
    "@beep/schema/LiteralKit",
    "@beep/schema/Wire",
    "effect/Context",
    "effect/Effect",
    "effect/FileSystem",
    "effect/Formatter",
    "effect/Function",
    "effect/Layer",
    "effect/Option",
    "effect/Path",
    "effect/Predicate",
    "effect/Record",
    "effect/Schema",
    "effect/String",
    "effect/http/HttpClient",
    "effect/process/ChildProcessSpawner"
  ],
  "internal/sigv4.ts": [
    "@beep/identity/Identity",
    "@beep/utils/Option",
    "effect/Array",
    "effect/Effect",
    "effect/Function",
    "effect/Order",
    "effect/Predicate",
    "effect/Record",
    "effect/Schema",
    "effect/SchemaTransformation",
    "effect/Stream",
    "effect/String",
    "effect/encoding/Hex",
    "node:crypto"
  ],
  "internal/spawn.ts": [
    "@beep/identity/Identity",
    "effect/Effect",
    "effect/Function",
    "effect/Schema",
    "effect/Stream"
  ],
  "internal/storedBlob.ts": [
    "@beep/identity/Identity",
    "effect/Effect",
    "effect/Function",
    "effect/Option",
    "effect/Result",
    "effect/Schema"
  ],
  "internal/twirp.ts": [
    "@beep/identity/Identity",
    "@beep/schema/LiteralKit",
    "effect/Effect",
    "effect/Function",
    "effect/Predicate",
    "effect/Schedule",
    "effect/Schema",
    "effect/String",
    "effect/http/HttpClient",
    "effect/http/HttpClientRequest"
  ]
}
