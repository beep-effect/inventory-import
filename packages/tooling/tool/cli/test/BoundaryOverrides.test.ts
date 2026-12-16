/**
 * Unit and integration tests for deterministic generation, mtime idempotency, manifest refresh triggers, loop
 * suppression, real `oxlint` diagnostic parity, and live LSP refresh of `catalogDomainConfigFile`.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Bytes from "effect/Bytes"
import type * as Cause from "effect/Cause"
import * as Clock from "effect/Clock"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Queue from "effect/Queue"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { deniedWorkspaceNamesFor } from "../src/commands/Laws/Boundaries.check.ts"
import {
  decodeLspFrameJson,
  encodeLspMessage,
  extractLspFrames,
  fileUriOf,
  isBoundaryManifestPath,
  isBoundaryWatchEventPath,
  normalizeEventPath,
  renderCatalogDomainOxlintConfig,
  summarizeServerLspFrame
} from "../src/commands/Lint/BoundaryOverrides.rules.ts"
import {
  BoundaryConfigChange,
  BoundaryOverrideSyncOutcome,
  BoundaryRefreshResult,
  catalogDomainConfigFile,
  catalogDomainRuleMessage
} from "../src/commands/Lint/BoundaryOverrides.schema.ts"
import {
  makeBoundaryRefreshController,
  syncCatalogDomainBoundaryOverrides,
  syncCatalogDomainBoundaryOverridesIfPresent
} from "../src/commands/Lint/BoundaryOverrides.task.ts"
import { $I } from "../src/internal/identity.ts"
import { inTree, json } from "./support/tree.ts"

const catalogBeep = { family: "context", context: "catalog", layer: "domain" }
const emptyBytes = new Uint8Array(0)

const liveRepoLayer = Repo.layer().pipe(Layer.provideMerge(Layer.mergeAll(NodeServices.layer, Digest.layerWebCrypto)))

const withLiveRepo = <A, E>(
  program: Effect.Effect<A, E | PlatformError.PlatformError | RepoError, Repo | NodeServices.NodeServices | Scope.Scope>
): Effect.Effect<A, E | PlatformError.PlatformError | RepoError> =>
  Layer.build(liveRepoLayer).pipe(
    Effect.flatMap((context) => Effect.provideContext(program, context)),
    Effect.scoped
  )

class OxlintJsonDiagnostic extends S.Opaque<OxlintJsonDiagnostic, { readonly brand: unique symbol }>()(
  S.Struct({
    code: S.String,
    message: S.String,
    filename: S.String
  }).pipe(
    $I.annotate("OxlintJsonDiagnostic", {
      description: "One JSON diagnostic object emitted by oxlint --format json."
    })
  )
) {}

class OxlintJsonReport extends S.Opaque<OxlintJsonReport, { readonly brand: unique symbol }>()(
  S.Struct({
    diagnostics: S.Array(OxlintJsonDiagnostic)
  }).pipe(
    $I.annotate("OxlintJsonReport", {
      description: "Root JSON output decoded from oxlint --format json."
    })
  )
) {}

const pkgJson = (input: {
  readonly name: string
  readonly beep?: R.ReadonlyRecord<string, unknown>
  readonly description?: string
  readonly dependencies?: R.ReadonlyRecord<string, string>
}): string =>
  json({
    name: input.name,
    version: "0.0.0",
    private: true,
    ...(input.description === undefined ? {} : { description: input.description }),
    ...(input.beep === undefined ? {} : { beep: input.beep }),
    dependencies: input.dependencies === undefined ? {} : input.dependencies
  })

const sampleRepoTree = {
  "package.json": json({
    name: "root",
    workspaces: ["apps/*", "packages/*/*", "packages/*"]
  }),
  ".oxlintrc.json": json({ rules: {} }),
  "packages/kernel/package.json": pkgJson({
    name: "@inventory/kernel",
    beep: { family: "kernel" }
  }),
  "packages/schema/package.json": pkgJson({
    name: "@beep/schema",
    beep: { family: "schema" }
  }),
  "packages/infra/package.json": pkgJson({
    name: "@beep/infra",
    beep: { family: "infra" }
  }),
  "packages/ui/package.json": pkgJson({
    name: "@inventory/ui",
    beep: { family: "ui-system" }
  }),
  "packages/catalog/contract/package.json": pkgJson({
    name: "@inventory/catalog-contract",
    beep: { family: "context", context: "catalog", layer: "contract" }
  }),
  "packages/catalog/domain/package.json": pkgJson({
    name: "@inventory/catalog-domain",
    beep: catalogBeep,
    dependencies: {
      "@inventory/kernel": "workspace:*",
      "@inventory/catalog-contract": "workspace:*"
    }
  }),
  "packages/catalog/web/package.json": pkgJson({
    name: "@inventory/catalog-web",
    beep: { family: "context", context: "catalog", layer: "web" }
  }),
  "packages/usage/domain/package.json": pkgJson({
    name: "@inventory/usage-domain",
    description: "Usage tracking",
    beep: { family: "context", context: "usage", layer: "domain" }
  }),
  "apps/inventory/package.json": pkgJson({
    name: "@inventory/app"
  })
}

class LspDiagnosticText extends S.Opaque<LspDiagnosticText, { readonly brand: unique symbol }>()(
  S.Struct({
    message: S.String
  }).pipe(
    $I.annotate("LspDiagnosticText", {
      description: "Diagnostic message entry in a publishDiagnostics notification."
    })
  )
) {}

class LspPublishParams extends S.Opaque<LspPublishParams, { readonly brand: unique symbol }>()(
  S.Struct({
    uri: S.String,
    diagnostics: S.Array(LspDiagnosticText)
  }).pipe(
    $I.annotate("LspPublishParams", {
      description: "Parameters decoded from a textDocument/publishDiagnostics LSP notification."
    })
  )
) {}

class LspPublishMessage extends S.Opaque<LspPublishMessage, { readonly brand: unique symbol }>()(
  S.Struct({
    method: S.String,
    params: LspPublishParams
  }).pipe(
    $I.annotate("LspPublishMessage", {
      description: "Full JSON-RPC publishDiagnostics notification payload from oxlint --lsp."
    })
  )
) {}

const decodeLspPublishMessage = (input: unknown) =>
  S.decodeUnknownOption(LspPublishMessage)(input).pipe(
    O.filter((message) => message.method === "textDocument/publishDiagnostics")
  )

const waitForDiagnosticMatch = (input: {
  readonly diagQueue: Queue.Queue<{ readonly uri: string; readonly messages: ReadonlyArray<string> }>
  readonly targetUri: string
  readonly expectedSubstring: string
}): Effect.Effect<boolean> =>
  Stream.fromQueue(input.diagQueue).pipe(
    Stream.filter(
      (entry) =>
        entry.uri === input.targetUri &&
        A.length(entry.messages) === 1 &&
        A.some(entry.messages, Str.includes(input.expectedSubstring))
    ),
    Stream.take(1),
    Stream.runHead,
    Effect.timeoutOption("10 seconds"),
    Effect.map(O.flatten),
    Effect.map(
      O.match({
        onNone: () => false,
        onSome: () => true
      })
    )
  )

describe("BoundaryOverrides rules & generator", () => {
  it("renders deterministic sorted paths and subpath patterns matching empty and non-empty lists", () => {
    const emptyConfig = renderCatalogDomainOxlintConfig([])
    expect(emptyConfig).toContain('"paths": []')
    expect(emptyConfig).toContain('"patterns": []')

    const renderedA = renderCatalogDomainOxlintConfig(["@z/pkg", "@a/pkg", "@z/pkg"])
    const renderedB = renderCatalogDomainOxlintConfig(["@a/pkg", "@z/pkg"])
    expect(renderedA).toBe(renderedB)
    expect(renderedA).toContain('"@a/pkg", "@z/pkg"')
    expect(renderedA).toContain('"@a/pkg/**", "@z/pkg/**"')
    expect(renderedA).toContain(catalogDomainRuleMessage)
    expect(renderedA).toContain('"extends": ["../../../.oxlintrc.json"]')
    expect(renderedA).toContain('"src/**/*.{ts,tsx,mts,cts}", "test/**/*.{ts,tsx,mts,cts}"')
  })

  it("recognizes manifest and directory watch paths while ignoring source and generated config files", () => {
    expect(isBoundaryManifestPath("package.json")).toBe(true)
    expect(isBoundaryManifestPath("./packages/usage/domain/package.json")).toBe(true)
    expect(isBoundaryManifestPath("apps/inventory/package.json")).toBe(true)
    expect(isBoundaryManifestPath("packages/catalog/domain/.oxlintrc.json")).toBe(false)
    expect(isBoundaryManifestPath("packages/catalog/domain/src/index.ts")).toBe(false)
    expect(isBoundaryManifestPath("node_modules/effect/package.json")).toBe(false)

    expect(isBoundaryWatchEventPath({ relativePath: "packages/metering/domain", eventTag: "Create" })).toBe(true)
    expect(isBoundaryWatchEventPath({ relativePath: "packages/metering", eventTag: "Remove" })).toBe(true)
    expect(
      isBoundaryWatchEventPath({ relativePath: "packages/catalog/domain/.oxlintrc.json", eventTag: "Create" })
    ).toBe(false)
    expect(isBoundaryWatchEventPath({ relativePath: "packages/catalog/domain/src/probe.ts", eventTag: "Create" })).toBe(
      false
    )

    expect(
      normalizeEventPath({
        eventPath: "/repo/packages/usage/domain/package.json",
        relativeToRoot: (abs) => Str.replace("/repo/", "")(abs)
      })
    ).toEqual(O.some("packages/usage/domain/package.json"))
    expect(
      normalizeEventPath({
        eventPath: "/elsewhere/package.json",
        relativeToRoot: () => "../elsewhere/package.json"
      })
    ).toEqual(O.none())
  })

  it.live(
    "shares boundary helpers and keeps bytes and mtime untouched on repeated syncs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | PlatformError.PlatformError> {
      const result = yield* inTree(
        sampleRepoTree,
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem
          const repo = yield* Repo
          const workspaces = yield* repo.workspaces
          const catalogSource = yield* Effect.fromOption(
            A.findFirst(workspaces, (w) => w.manifest.name.pipe(O.contains("@inventory/catalog-domain")))
          ).pipe(
            Effect.mapError(() =>
              RepoError.make({ path: "packages/catalog/domain", message: "catalog-domain workspace missing" })
            )
          )
          const denied = yield* Effect.fromResult(
            deniedWorkspaceNamesFor({
              source: catalogSource,
              workspaces
            })
          ).pipe(
            Effect.mapError(() =>
              RepoError.make({ path: "packages/catalog/domain", message: "deniedWorkspaceNamesFor failed" })
            )
          )
          expect(denied).toEqual([
            "@beep/infra",
            "@inventory/app",
            "@inventory/catalog-web",
            "@inventory/ui",
            "@inventory/usage-domain"
          ])

          const first = yield* syncCatalogDomainBoundaryOverrides()
          assertTrue(BoundaryOverrideSyncOutcome.guards.Created(first))
          const target = repo.join(repo.root, catalogDomainConfigFile)
          const fixedDateTime = yield* Effect.fromOption(DateTime.make(1_700_000_000_000)).pipe(
            Effect.mapError(() => RepoError.make({ path: target, message: "invalid fixed timestamp" }))
          )
          const fixedTime = DateTime.toDate(fixedDateTime)
          yield* fs.utimes(target, fixedTime, fixedTime)
          const stat1 = yield* fs.stat(target)
          const bytes1 = yield* repo.bytes(target)

          const second = yield* syncCatalogDomainBoundaryOverrides()
          assertTrue(BoundaryOverrideSyncOutcome.guards.Unchanged(second))
          const stat2 = yield* fs.stat(target)
          const bytes2 = yield* repo.bytes(target)
          expect(bytes2).toEqual(bytes1)
          expect(O.map(stat2.mtime, (d) => d.getTime())).toEqual(O.map(stat1.mtime, (d) => d.getTime()))

          return { denied }
        })
      )
      expect(A.length(result.denied)).toBe(5)
    })
  )

  it.effect(
    "skips syncCatalogDomainBoundaryOverridesIfPresent when catalog/domain is absent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const res = yield* inTree(
        {
          "packages/kernel/package.json": pkgJson({ name: "@inventory/kernel", beep: { family: "kernel" } })
        },
        syncCatalogDomainBoundaryOverridesIfPresent()
      )
      assertNone(res)
    })
  )

  it.effect(
    "triggers LSP config notifications only on real override byte changes and recovers from unreadable JSON",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      yield* inTree(
        sampleRepoTree,
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* syncCatalogDomainBoundaryOverrides()
          const notifications: Array<BoundaryConfigChange> = []
          const controller = yield* makeBoundaryRefreshController({
            onConfigChanged: (change) =>
              Effect.sync(() => {
                notifications.push(change)
              })
          })

          // Source edit and self-generated .oxlintrc.json are ignored (no loop).
          const ignoredSource = yield* controller.handlePathChange("packages/catalog/domain/src/index.ts")
          const ignoredConfig = yield* controller.handlePathChange(catalogDomainConfigFile)
          assertTrue(BoundaryRefreshResult.guards.IgnoredPath(ignoredSource))
          assertTrue(BoundaryRefreshResult.guards.IgnoredPath(ignoredConfig))
          expect(A.length(notifications)).toBe(0)

          // Non-classification field edit (description) does not regenerate or notify LSP.
          const usageManifest = repo.join(repo.root, "packages/usage/domain/package.json")
          yield* repo.write(
            usageManifest,
            pkgJson({
              name: "@inventory/usage-domain",
              description: "Updated description only",
              beep: { family: "context", context: "usage", layer: "domain" }
            })
          )
          const unchangedMeta = yield* controller.handlePathChange(usageManifest)
          assertTrue(BoundaryRefreshResult.guards.ManifestUnchanged(unchangedMeta))
          expect(A.length(notifications)).toBe(0)

          // Transient malformed JSON does not poison snapshot or send false notifications.
          yield* repo.write(usageManifest, "{ invalid json")
          const skipped = yield* controller.handlePathChange(usageManifest)
          assertTrue(BoundaryRefreshResult.guards.SkippedUnreadable(skipped))
          expect(A.length(notifications)).toBe(0)

          // Valid package rename notifies LSP once, and repeated save triggers zero loops.
          yield* repo.write(
            usageManifest,
            pkgJson({
              name: "@inventory/metering-domain",
              beep: { family: "context", context: "metering", layer: "domain" }
            })
          )
          const renamed = yield* controller.handlePathChange(usageManifest)
          assertTrue(BoundaryRefreshResult.guards.ConfigUpdated(renamed))
          expect(A.length(notifications)).toBe(1)
          const writtenText = yield* repo.text(repo.join(repo.root, catalogDomainConfigFile))
          expect(writtenText).toContain('"@inventory/metering-domain"')
          expect(writtenText).not.toContain('"@inventory/usage-domain"')

          const duplicateEvent = yield* controller.handlePathChange(usageManifest)
          assertTrue(BoundaryRefreshResult.guards.ManifestUnchanged(duplicateEvent))
          expect(A.length(notifications)).toBe(1)

          // Removing workspace directory via WatchEvent Remove updates and removes override entry.
          yield* repo.remove(repo.join(repo.root, "packages/usage/domain"))
          const removed = yield* controller.handleWatchEvent({
            pathOrUri: repo.join(repo.root, "packages/usage/domain"),
            eventKind: "Remove"
          })
          assertTrue(BoundaryRefreshResult.guards.ConfigUpdated(removed))
          expect(A.length(notifications)).toBe(2)
          const afterRemove = yield* repo.text(repo.join(repo.root, catalogDomainConfigFile))
          expect(afterRemove).not.toContain('"@inventory/metering-domain"')
        })
      )
    })
  )

  it("frames and decodes LSP messages cleanly across partial chunks", () => {
    const payload = {
      jsonrpc: "2.0",
      method: "textDocument/didSave",
      params: { textDocument: { uri: "file:///repo/packages/usage/domain/package.json" } }
    }
    const encoded = encodeLspMessage(payload)
    const half = Math.floor(encoded.byteLength / 2)
    const first = extractLspFrames(encoded.subarray(0, half))
    expect(A.length(first.frames)).toBe(0)
    const second = extractLspFrames(new Uint8Array([...first.rest, ...encoded.subarray(half)]))
    expect(A.length(second.frames)).toBe(1)
    expect(second.rest.byteLength).toBe(0)
    const parsed = O.flatMap(A.head(second.frames), decodeLspFrameJson)
    assertSome(parsed, payload)
  })
})

describe("Live oxlint & LSP end-to-end integration", () => {
  it.live(
    "produces exact diagnostics on denied exact/subpath imports in source and test files with zero false positives",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | PlatformError.PlatformError> {
      yield* withLiveRepo(
        Effect.gen(function* () {
          const repo = yield* Repo
          const fs = yield* FileSystem.FileSystem
          const path = yield* Path.Path
          const oxlintBin = repo.join(repo.root, "node_modules", ".bin", "oxlint")
          const tmpRoot = yield* fs.makeTempDirectoryScoped({ prefix: "oxlint-boundary-" })
          const rootConfig = yield* repo.text(repo.join(repo.root, ".oxlintrc.json"))

          const pkgDir = path.join(tmpRoot, "packages", "catalog", "domain")
          yield* fs.makeDirectory(path.join(pkgDir, "src"), { recursive: true })
          yield* fs.makeDirectory(path.join(pkgDir, "test"), { recursive: true })
          yield* fs.writeFileString(path.join(tmpRoot, ".oxlintrc.json"), rootConfig)
          yield* fs.writeFileString(
            path.join(pkgDir, ".oxlintrc.json"),
            renderCatalogDomainOxlintConfig(["@inventory/usage-domain"])
          )

          const fixtureCode = A.join(
            [
              'import { a } from "@inventory/usage-domain"',
              'import { b } from "@inventory/usage-domain/sub"',
              'import type { c } from "@inventory/usage-domain/a/b/c"',
              'export { d } from "@inventory/usage-domain/deep"',
              'import { allowed1 } from "@inventory/catalog-contract"',
              'import { allowed2 } from "@inventory/usage-domain-extra"',
              'import { allowed3 } from "@other/usage-domain"',
              "export const keep = [a, b, allowed1, allowed2, allowed3] as const",
              "export type KeepC = c",
              ""
            ],
            "\n"
          )

          yield* fs.writeFileString(path.join(pkgDir, "src", "probe.ts"), fixtureCode)
          yield* fs.writeFileString(path.join(pkgDir, "test", "probe.test.ts"), fixtureCode)

          const run = yield* repo.run(oxlintBin, ["--format", "json", "src", "test"], { cwd: pkgDir })
          const decoded = yield* S.decodeEffect(S.fromJsonString(OxlintJsonReport))(run.stdout).pipe(
            Effect.mapError((cause) => RepoError.fromPathError("oxlint")(cause))
          )

          const restricted = A.filter(decoded.diagnostics, (d) => d.code === "eslint(no-restricted-imports)")
          expect(A.length(restricted)).toBe(8)
          const srcHits = A.filter(restricted, (d) => Str.includes("src/probe.ts")(d.filename))
          const testHits = A.filter(restricted, (d) => Str.includes("test/probe.test.ts")(d.filename))
          expect(A.length(srcHits)).toBe(4)
          expect(A.length(testHits)).toBe(4)
          expect(A.every(restricted, (d) => Str.includes("@inventory/usage-domain")(d.message))).toBe(true)
        })
      )
    })
  )

  it.live(
    "refreshes diagnostics live in one un-restarted oxlint.main.ts --lsp session when a package is renamed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | PlatformError.PlatformError> {
      yield* withLiveRepo(
        Effect.gen(function* () {
          const repo = yield* Repo
          const fs = yield* FileSystem.FileSystem
          const path = yield* Path.Path
          const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
          const tmpRoot = yield* fs.makeTempDirectoryScoped({ prefix: "oxlint-lsp-e2e-" })
          const rootNodeModules = repo.join(repo.root, "node_modules")
          const oxlintMain = repo.join(repo.root, "packages", "tooling", "tool", "cli", "src", "oxlint.main.ts")
          const traceFile = path.join(tmpRoot, "trace.ndjson")

          yield* Effect.forEach(
            R.toEntries(sampleRepoTree),
            Effect.fnUntraced(function* ([rel, content]): Effect.fn.Return<void, PlatformError.PlatformError> {
              const full = path.join(tmpRoot, rel)
              yield* fs.makeDirectory(path.dirname(full), { recursive: true })
              yield* fs.writeFileString(full, content)
            }),
            { concurrency: 1, discard: true }
          )
          const probePath = path.join(tmpRoot, "packages", "catalog", "domain", "src", "probe.ts")
          const probeCode =
            'import { u } from "@inventory/usage-domain"\nimport { m } from "@inventory/metering-domain"\nexport { u, m }\n'
          yield* fs.makeDirectory(path.dirname(probePath), { recursive: true })
          yield* fs.writeFileString(probePath, probeCode)
          yield* fs.symlink(rootNodeModules, path.join(tmpRoot, "node_modules"))
          yield* repo.run("git", ["init", "-q"], { cwd: tmpRoot })

          const stdinQueue = yield* Queue.unbounded<Uint8Array, Cause.Done>()
          const serverReadyDeferred = yield* Deferred.make<void>()
          const diagQueue = yield* Queue.unbounded<{ readonly uri: string; readonly messages: ReadonlyArray<string> }>()
          const stdoutBufferRef = yield* Ref.make<Uint8Array>(emptyBytes)

          const handle = yield* spawner.spawn(
            ChildProcess.make("bun", [oxlintMain, "--lsp"], {
              cwd: tmpRoot,
              stdin: Stream.fromQueue(stdinQueue),
              stdout: "pipe",
              stderr: "pipe",
              env: R.singleton("BEEP_OXLINT_TRACE_FILE", traceFile),
              extendEnv: true
            })
          )

          yield* Stream.runForEach(
            handle.stdout,
            Effect.fnUntraced(function* (chunk): Effect.fn.Return<void> {
              const prev = yield* Ref.get(stdoutBufferRef)
              const { frames, rest } = extractLspFrames(Bytes.concat([prev, chunk]))
              yield* Ref.set(stdoutBufferRef, rest)
              yield* Effect.forEach(
                frames,
                Effect.fnUntraced(function* (frame): Effect.fn.Return<void> {
                  const summary = summarizeServerLspFrame(frame)
                  if (O.isSome(summary) && summary.value.kind === "ServerInfo") {
                    yield* Deferred.succeed(serverReadyDeferred, undefined)
                    return
                  }
                  const published = decodeLspFrameJson(frame).pipe(O.flatMap(decodeLspPublishMessage))
                  if (O.isSome(published)) {
                    yield* Queue.offer(diagQueue, {
                      uri: published.value.params.uri,
                      messages: A.map(published.value.params.diagnostics, (d) => d.message)
                    })
                  }
                }),
                { concurrency: 1, discard: true }
              )
            })
          ).pipe(Effect.result, Effect.asVoid, Effect.forkScoped)

          const probeUri = fileUriOf(probePath)
          const rootUri = fileUriOf(tmpRoot)
          yield* Queue.offer(
            stdinQueue,
            encodeLspMessage({
              jsonrpc: "2.0",
              id: 1,
              method: "initialize",
              params: {
                processId: null,
                rootUri,
                workspaceFolders: [{ uri: rootUri, name: "root" }],
                capabilities: {
                  textDocument: {
                    publishDiagnostics: { relatedInformation: true }
                  }
                }
              }
            })
          )
          const serverReadyOption = yield* Deferred.await(serverReadyDeferred).pipe(Effect.timeoutOption("10 seconds"))
          assertSome(serverReadyOption, undefined)

          yield* Queue.offer(stdinQueue, encodeLspMessage({ jsonrpc: "2.0", method: "initialized", params: {} }))
          yield* Queue.offer(
            stdinQueue,
            encodeLspMessage({
              jsonrpc: "2.0",
              method: "textDocument/didOpen",
              params: {
                textDocument: {
                  uri: probeUri,
                  languageId: "typescript",
                  version: 1,
                  text: probeCode
                }
              }
            })
          )

          const sawInitialUsageDenied = yield* waitForDiagnosticMatch({
            diagQueue,
            targetUri: probeUri,
            expectedSubstring: "@inventory/usage-domain"
          })
          expect(sawInitialUsageDenied).toBe(true)

          // Rename usage-domain -> metering-domain on disk while the LSP stays running (triggers via FileSystem.watch).
          const usageManifest = path.join(tmpRoot, "packages", "usage", "domain", "package.json")
          yield* fs.writeFileString(
            usageManifest,
            pkgJson({
              name: "@inventory/metering-domain",
              beep: { family: "context", context: "metering", layer: "domain" }
            })
          )

          const sawUpdatedMeteringDenied = yield* waitForDiagnosticMatch({
            diagQueue,
            targetUri: probeUri,
            expectedSubstring: "@inventory/metering-domain"
          })
          expect(sawUpdatedMeteringDenied).toBe(true)

          const updatedConfig = yield* fs.readFileString(
            path.join(tmpRoot, "packages", "catalog", "domain", ".oxlintrc.json")
          )
          expect(updatedConfig).toContain('"@inventory/metering-domain"')
          expect(updatedConfig).not.toContain('"@inventory/usage-domain"')

          const traceText = yield* fs.readFileString(traceFile)
          expect(traceText).toContain('"event":"LspConfigChangeSent"')

          yield* Queue.offer(stdinQueue, encodeLspMessage({ jsonrpc: "2.0", id: 2, method: "shutdown", params: null }))
          yield* Queue.offer(stdinQueue, encodeLspMessage({ jsonrpc: "2.0", method: "exit" }))
          yield* Queue.end(stdinQueue)
          const code = yield* handle.exitCode
          expect(Number(code)).toBe(0)
        })
      )
    }),
    30_000
  )

  it.live(
    "matches packages/catalog/domain/.oxlintrc.json format and syncs the live repo within budget",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | PlatformError.PlatformError> {
      yield* withLiveRepo(
        Effect.gen(function* () {
          const repo = yield* Repo
          const started = yield* Clock.currentTimeMillis
          const outcome = yield* syncCatalogDomainBoundaryOverrides()
          const elapsed = (yield* Clock.currentTimeMillis) - started
          assertTrue(BoundaryOverrideSyncOutcome.guards.Unchanged(outcome))
          expect(elapsed).toBeLessThan(2000)

          const fmtCheck = yield* repo.run("oxfmt", ["--check", catalogDomainConfigFile])
          expect(fmtCheck.code).toBe(0)
        })
      )
    })
  )
})

void BoundaryOverrideSyncOutcome
void BoundaryRefreshResult
