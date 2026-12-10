/**
 * Repository CLI tasks generating, coverage-checking and drift-checking the QuickBooks Online Accounting API driver offline from its pinned upstream inputs.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Str from "effect/String"

import { UnknownValue } from "@beep/schema/Wire"

import { CheckFailed, RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import {
  compileInventory,
  diffInventories,
  parseUpstreamBundle,
  reconcileCoverage,
  renderContractManifestTs,
  renderOperationsSchemaTs,
  renderOperationsServiceTs
} from "./QuickBooksOnline.rules.ts"
import { CurationsFile, OperationInventory, QuickBooksCheckFinding } from "./QuickBooksOnline.schema.ts"

const DRIVER_REL_PATH = "packages/drivers/quickbooks-online"

interface DriverPaths {
  readonly driverDir: string
  readonly minorVersions: string
  readonly toc: string
  readonly entities: string
  readonly curations: string
  readonly inventory: string
  readonly operationsSchemaTs: string
  readonly operationsServiceTs: string
  readonly contractManifestTs: string
}

const pathsIn = (input: { readonly path: Path.Path; readonly root: string }): DriverPaths => {
  const driverDir = input.path.join(input.root, DRIVER_REL_PATH)
  const upstreamDir = input.path.join(driverDir, "spec", "upstream")
  return {
    driverDir,
    minorVersions: input.path.join(upstreamDir, "QboMinorVersions.json"),
    toc: input.path.join(upstreamDir, "TocJsonObject_v1.json"),
    entities: input.path.join(upstreamDir, "EntityJsonObject_v1.json"),
    curations: input.path.join(driverDir, "spec", "curations.json"),
    inventory: input.path.join(driverDir, "spec", "inventory.json"),
    operationsSchemaTs: input.path.join(driverDir, "src", "QuickBooksOperations.schema.ts"),
    operationsServiceTs: input.path.join(driverDir, "src", "QuickBooksOperations.service.ts"),
    contractManifestTs: input.path.join(driverDir, "test", "support", "operationsManifest.ts")
  }
}

const readText = Effect.fnUntraced(function* (input: {
  readonly fs: FileSystem.FileSystem
  readonly filePath: string
}): Effect.fn.Return<string, RepoError> {
  return yield* input.fs.readFileString(input.filePath).pipe(
    Effect.mapError(() =>
      RepoError.make({
        path: input.filePath,
        message: `Could not read ${input.filePath}`
      })
    )
  )
})

const readJsonUnknown = Effect.fnUntraced(function* (input: {
  readonly fs: FileSystem.FileSystem
  readonly filePath: string
}): Effect.fn.Return<unknown, RepoError> {
  const raw = yield* readText(input)
  return yield* UnknownValue.FromJson.decodeEffect(raw).pipe(
    Effect.mapError(() =>
      RepoError.make({
        path: input.filePath,
        message: `Invalid JSON in ${input.filePath}`
      })
    )
  )
})

const readInventoryFile = Effect.fnUntraced(function* (input: {
  readonly fs: FileSystem.FileSystem
  readonly filePath: string
}): Effect.fn.Return<OperationInventory, RepoError> {
  const raw = yield* readText(input)
  return yield* OperationInventory.FromJson.decodeEffect(raw).pipe(
    Effect.mapBoth({
      onSuccess: OperationInventory.make,
      onFailure: (cause) =>
        RepoError.make({
          path: input.filePath,
          message: `Invalid inventory JSON at ${input.filePath}: ${Formatter.format(cause)}`
        })
    })
  )
})

const buildArtifacts = Effect.fnUntraced(function* (input: {
  readonly fs: FileSystem.FileSystem
  readonly paths: DriverPaths
}): Effect.fn.Return<
  {
    readonly inventory: OperationInventory
    readonly inventoryJson: string
    readonly operationsSchemaTs: string
    readonly operationsServiceTs: string
    readonly contractManifestTs: string
  },
  RepoError
> {
  const minorVersionsJson = yield* readJsonUnknown({ fs: input.fs, filePath: input.paths.minorVersions })
  const tocJson = yield* readJsonUnknown({ fs: input.fs, filePath: input.paths.toc })
  const entitiesJson = yield* readJsonUnknown({ fs: input.fs, filePath: input.paths.entities })
  const curationsRaw = yield* readText({ fs: input.fs, filePath: input.paths.curations })
  const curations = yield* CurationsFile.FromJson.decodeEffect(curationsRaw).pipe(
    Effect.mapBoth({
      onSuccess: CurationsFile.make,
      onFailure: (cause) =>
        RepoError.make({
          path: input.paths.curations,
          message: `Invalid curations file ${input.paths.curations}: ${Formatter.format(cause)}`
        })
    })
  )
  const upstream = parseUpstreamBundle({ minorVersionsJson, tocJson, entitiesJson })
  if (O.isNone(upstream)) {
    return yield* RepoError.make({
      path: input.paths.entities,
      message: "Pinned Intuit upstream JSON files did not match expected TOC/Entity structure"
    })
  }
  const inventory = compileInventory({ upstream: upstream.value, curations })
  const encodedInventoryJson = yield* OperationInventory.FromJson.encodeEffect(inventory).pipe(
    Effect.mapError(() =>
      RepoError.make({
        path: input.paths.inventory,
        message: "Failed to encode compiled QuickBooks Online operation inventory"
      })
    )
  )
  return {
    inventory,
    inventoryJson: `${encodedInventoryJson}\n`,
    operationsSchemaTs: renderOperationsSchemaTs(inventory),
    operationsServiceTs: renderOperationsServiceTs(inventory),
    contractManifestTs: renderContractManifestTs(inventory)
  }
})

const writeArtifact = Effect.fnUntraced(function* (input: {
  readonly fs: FileSystem.FileSystem
  readonly path: Path.Path
  readonly filePath: string
  readonly content: string
}): Effect.fn.Return<void, RepoError> {
  yield* input.fs.makeDirectory(input.path.dirname(input.filePath), { recursive: true }).pipe(
    Effect.mapError(() =>
      RepoError.make({
        path: input.filePath,
        message: `Could not create directory for ${input.filePath}`
      })
    )
  )
  yield* input.fs.writeFileString(input.filePath, input.content).pipe(
    Effect.mapError(() =>
      RepoError.make({
        path: input.filePath,
        message: `Could not write ${input.filePath}`
      })
    )
  )
})

const extractExportedConstNames = (source: string): ReadonlyArray<string> =>
  A.getSomes(
    A.map(A.fromIterable(Str.matchAll(/^export const ([A-Za-z0-9_]+)\s*=/gm)(source)), (match) => A.get(match, 1))
  )

const extractContractTestIds = (source: string): ReadonlyArray<string> =>
  A.getSomes(A.map(A.fromIterable(Str.matchAll(/contractTest:\s*"([^"]+)"/g)(source)), (match) => A.get(match, 1)))

const emitFindings = Effect.fnUntraced(function* (input: {
  readonly label: string
  readonly findings: ReadonlyArray<QuickBooksCheckFinding>
}): Effect.fn.Return<void, CheckFailed> {
  if (A.isReadonlyArrayEmpty(input.findings)) return
  for (const finding of input.findings) {
    yield* Console.error(`${input.label}  ${finding.code}: ${finding.message}`)
  }
  return yield* CheckFailed.make({})
})

const runOxfmt = Effect.fnUntraced(function* (input: {
  readonly repo: Repo["Service"]
  readonly files: ReadonlyArray<string>
}): Effect.fn.Return<void, RepoError> {
  const result = yield* input.repo.run(input.repo.join(input.repo.root, "node_modules", ".bin", "oxfmt"), input.files, {
    cwd: input.repo.root
  })
  if (result.code !== 0) {
    return yield* RepoError.make({
      path: input.repo.root,
      message: `oxfmt failed while formatting generated QuickBooks Online files: ${result.stderr}`
    })
  }
})

const driverWorkspace = Effect.fnUntraced(function* (): Effect.fn.Return<
  {
    readonly repo: Repo["Service"]
    readonly fs: FileSystem.FileSystem
    readonly path: Path.Path
    readonly paths: DriverPaths
  },
  never,
  Repo | FileSystem.FileSystem | Path.Path
> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  return { repo, fs, path, paths: pathsIn({ path, root: repo.root }) }
})

/**
 * Generates the pinned `OperationInventory` JSON and the QuickBooks Online driver operation modules offline from pinned inputs.
 *
 * @category programs
 */
export const generateQuickBooksOnline = Effect.fn("QuickBooksOnline.generate")(function* (): Effect.fn.Return<
  void,
  RepoError,
  Repo | FileSystem.FileSystem | Path.Path
> {
  const { repo, fs, path, paths } = yield* driverWorkspace()
  const artifacts = yield* buildArtifacts({ fs, paths })

  yield* writeArtifact({ fs, path, filePath: paths.inventory, content: artifacts.inventoryJson })
  yield* writeArtifact({ fs, path, filePath: paths.operationsSchemaTs, content: artifacts.operationsSchemaTs })
  yield* writeArtifact({ fs, path, filePath: paths.operationsServiceTs, content: artifacts.operationsServiceTs })
  yield* writeArtifact({ fs, path, filePath: paths.contractManifestTs, content: artifacts.contractManifestTs })
  yield* runOxfmt({
    repo,
    files: [paths.inventory, paths.operationsSchemaTs, paths.operationsServiceTs, paths.contractManifestTs]
  })

  yield* Console.log(
    `quickbooks-online generate OK  ${artifacts.inventory.operationCount} operations across ${artifacts.inventory.resourceCount} resources (minorversion ${artifacts.inventory.minorVersion})`
  )
})

/**
 * Verifies that every inventory row reconciles 1-to-1 with a public operation export and wire contract test, with no duplicates or missing operations.
 *
 * @category programs
 */
export const checkQuickBooksCoverage = Effect.fn("QuickBooksOnline.checkCoverage")(function* (): Effect.fn.Return<
  void,
  RepoError | CheckFailed,
  Repo | FileSystem.FileSystem | Path.Path
> {
  const { fs, paths } = yield* driverWorkspace()
  const inventory = yield* readInventoryFile({ fs, filePath: paths.inventory })
  const serviceSource = yield* readText({ fs, filePath: paths.operationsServiceTs })
  const manifestSource = yield* readText({ fs, filePath: paths.contractManifestTs })

  const findings = reconcileCoverage({
    inventory,
    exportedNames: extractExportedConstNames(serviceSource),
    contractTestIds: extractContractTestIds(manifestSource)
  })

  yield* emitFindings({ label: "quickbooks-online check-coverage", findings })
  yield* Console.log(
    `quickbooks-online check-coverage OK  ${inventory.operationCount} operations reconciled across ${inventory.resourceCount} resources`
  )
})

const compareGeneratedFile = Effect.fnUntraced(function* (input: {
  readonly fs: FileSystem.FileSystem
  readonly label: string
  readonly filePath: string
  readonly expected: string
}): Effect.fn.Return<O.Option<QuickBooksCheckFinding>, RepoError> {
  const actual = yield* readText({ fs: input.fs, filePath: input.filePath })
  const normalize = (s: string): string => Str.replace(/\r\n/g, "\n")(s)
  return normalize(actual) === normalize(input.expected)
    ? O.none()
    : O.some(
        QuickBooksCheckFinding.make({
          code: "GeneratedFileDrift",
          message: `${input.label} differs from offline regeneration; run \`bun run beep quickbooks-online generate\``
        })
      )
})

const formatExpectedSet = Effect.fnUntraced(function* (input: {
  readonly repo: Repo["Service"]
  readonly fs: FileSystem.FileSystem
  readonly path: Path.Path
  readonly expected: {
    readonly inventoryJson: string
    readonly operationsSchemaTs: string
    readonly operationsServiceTs: string
    readonly contractManifestTs: string
  }
}): Effect.fn.Return<
  {
    readonly inventoryJson: string
    readonly operationsSchemaTs: string
    readonly operationsServiceTs: string
    readonly contractManifestTs: string
  },
  RepoError
> {
  return yield* Effect.scoped(
    Effect.gen(function* () {
      const dir = yield* input.fs.makeTempDirectoryScoped({ prefix: "beep-qbo-drift-" }).pipe(
        Effect.mapError(() =>
          RepoError.make({
            path: input.repo.root,
            message: "Could not create temporary directory for drift formatting"
          })
        )
      )
      const invPath = input.path.join(dir, "inventory.json")
      const schemaPath = input.path.join(dir, "QuickBooksOperations.schema.ts")
      const servicePath = input.path.join(dir, "QuickBooksOperations.service.ts")
      const manifestPath = input.path.join(dir, "operationsManifest.ts")
      yield* writeArtifact({ fs: input.fs, path: input.path, filePath: invPath, content: input.expected.inventoryJson })
      yield* writeArtifact({
        fs: input.fs,
        path: input.path,
        filePath: schemaPath,
        content: input.expected.operationsSchemaTs
      })
      yield* writeArtifact({
        fs: input.fs,
        path: input.path,
        filePath: servicePath,
        content: input.expected.operationsServiceTs
      })
      yield* writeArtifact({
        fs: input.fs,
        path: input.path,
        filePath: manifestPath,
        content: input.expected.contractManifestTs
      })
      yield* runOxfmt({ repo: input.repo, files: [invPath, schemaPath, servicePath, manifestPath] })
      return {
        inventoryJson: yield* readText({ fs: input.fs, filePath: invPath }),
        operationsSchemaTs: yield* readText({ fs: input.fs, filePath: schemaPath }),
        operationsServiceTs: yield* readText({ fs: input.fs, filePath: servicePath }),
        contractManifestTs: yield* readText({ fs: input.fs, filePath: manifestPath })
      }
    })
  )
})

/**
 * Regenerates from pinned upstream inputs in memory and fails if the inventory or generated files drift.
 *
 * @category programs
 */
export const checkQuickBooksDrift = Effect.fn("QuickBooksOnline.checkDrift")(function* (): Effect.fn.Return<
  void,
  RepoError | CheckFailed,
  Repo | FileSystem.FileSystem | Path.Path
> {
  const { repo, fs, path, paths } = yield* driverWorkspace()
  const expected = yield* buildArtifacts({ fs, paths })
  const formatted = yield* formatExpectedSet({ repo, fs, path, expected })
  const actualInventory = yield* readInventoryFile({ fs, filePath: paths.inventory })

  const inventoryDiffs = diffInventories({ expected: expected.inventory, actual: actualInventory })
  const fileChecks = yield* Effect.all(
    [
      compareGeneratedFile({
        fs,
        label: "spec/inventory.json",
        filePath: paths.inventory,
        expected: formatted.inventoryJson
      }),
      compareGeneratedFile({
        fs,
        label: "src/QuickBooksOperations.schema.ts",
        filePath: paths.operationsSchemaTs,
        expected: formatted.operationsSchemaTs
      }),
      compareGeneratedFile({
        fs,
        label: "src/QuickBooksOperations.service.ts",
        filePath: paths.operationsServiceTs,
        expected: formatted.operationsServiceTs
      }),
      compareGeneratedFile({
        fs,
        label: "test/support/operationsManifest.ts",
        filePath: paths.contractManifestTs,
        expected: formatted.contractManifestTs
      })
    ],
    { concurrency: 4 }
  )
  const fileFindings = A.getSomes(fileChecks)
  const findings = A.appendAll(inventoryDiffs, fileFindings)

  yield* emitFindings({ label: "quickbooks-online check-drift", findings })
  yield* Console.log(
    `quickbooks-online check-drift OK  clean diff across ${expected.inventory.operationCount} operations (minorversion ${expected.inventory.minorVersion})`
  )
})
