/**
 * The tool installer over a real filesystem and real `tar`/`zip`: the runner's cache layout, the stage-then-swap
 * publication, single-run extraction, the download's retry decision and single-binary provisioning.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertExitFailure, assertExitSuccess, assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Sink from "effect/Sink"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestClock from "effect/testing/TestClock"

import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
import type { ToolInstallerShape } from "@beep/github-actions/ToolInstaller"
import {
  ExtractOptions,
  ProvisionFileOptions,
  ProvisionedFile,
  ToolInstaller,
  ToolInstallerError
} from "@beep/github-actions/ToolInstaller"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import { roundTrips } from "@beep/schema-tests/RoundTrips"
import { HostProcessArchitecture, currentHostArchitecture } from "@beep/utils/HostProcess"

import { $I } from "../src/internal/identity.ts"
import { UnstubbedMemberError } from "../src/internal/testDouble.ts"
import { commandArgs } from "./support/commandArgs.ts"
import { nativePlatform } from "./support/host.ts"
import { settle } from "./support/results.ts"

/** A client that answers every request with a fresh response from `respond`. */
const answering = (respond: () => Response): HttpClient.HttpClient =>
  HttpClient.make((request) => Effect.sync(() => HttpClientResponse.fromWeb(request, respond())))

const alwaysFails = answering(() => new Response("no", { status: 500 }))

const httpLayer = (http: HttpClient.HttpClient) => Layer.succeed(HttpClient.HttpClient, http)

/** Where a live installer runs: its cache root, what its downloads fetch, and the rest of its runner environment. */
interface LiveSite {
  readonly root: string
  readonly http: HttpClient.HttpClient
  readonly env: Readonly<Record<string, string>>
}

const live = (site: LiveSite): Layer.Layer<ToolInstaller> =>
  ToolInstaller.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        ActionEnvironment.layerTest({ RUNNER_TOOL_CACHE: site.root, ...site.env }),
        nativePlatform,
        httpLayer(site.http)
      )
    )
  )

const liveAt = (root: string): Layer.Layer<ToolInstaller> => live({ root, http: alwaysFails, env: {} })

/** A live installer over the host filesystem changed by `mutate`. */
interface LiveWithFileSystemSite extends LiveSite {
  readonly mutate: (fs: FileSystem.FileSystem) => FileSystem.FileSystem
}

const liveWithFileSystem = (site: LiveWithFileSystemSite): Layer.Layer<ToolInstaller> => {
  const fileSystemOverrideMergedLast = Layer.effect(
    FileSystem.FileSystem,
    FileSystem.FileSystem.pipe(Effect.map(site.mutate))
  ).pipe(Layer.provide(nativePlatform))
  return ToolInstaller.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        ActionEnvironment.layerTest({ RUNNER_TOOL_CACHE: site.root, ...site.env }),
        nativePlatform,
        fileSystemOverrideMergedLast,
        httpLayer(site.http)
      )
    )
  )
}

/** A live installer over an in-memory filesystem and a scripted spawner. */
interface LiveWithSpawnerSite {
  readonly root: string
  readonly spawner: Layer.Layer<ChildProcessSpawner.ChildProcessSpawner>
}

const liveWithSpawner = (site: LiveWithSpawnerSite): Layer.Layer<ToolInstaller> =>
  ToolInstaller.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        ActionEnvironment.layerTest({ RUNNER_TOOL_CACHE: site.root }),
        MemoryFileSystem.layer,
        Path.layer,
        httpLayer(alwaysFails),
        site.spawner
      )
    )
  )

/** An installer built over its own counting spawner, for the tar half of the once-only test. */
interface TarInstallerShape {
  readonly installer: ToolInstallerShape
}

class TarInstaller extends Context.Service<TarInstaller, TarInstallerShape>()(
  "@beep/github-actions/test/ToolInstaller.test/TarInstaller"
) {}

/** An installer built over its own counting spawner, for the zip half of the once-only test. */
interface ZipInstallerShape {
  readonly installer: ToolInstallerShape
}

class ZipInstaller extends Context.Service<ZipInstaller, ZipInstallerShape>()(
  "@beep/github-actions/test/ToolInstaller.test/ZipInstaller"
) {}

/** The scratch tool-cache root a test's installer was built over. */
interface TestRootShape {
  readonly root: string
}

class TestRoot extends Context.Service<TestRoot, TestRootShape>()(
  "@beep/github-actions/test/ToolInstaller.test/TestRoot"
) {}

/** What a test installer is built from: its scratch cache root and the host's path module. */
interface LayerSite {
  readonly root: string
  readonly path: Path.Path
}

const testLayer = (make: (site: LayerSite) => Layer.Layer<ToolInstaller>) =>
  Layer.unwrap(
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const root: TestRootShape["root"] = yield* fs.makeTempDirectoryScoped({ prefix: "effected-toolcache-" })
      const path = yield* Path.Path
      return Layer.mergeAll(Layer.succeed(TestRoot, TestRoot.of({ root })), make({ root, path }), nativePlatform)
    })
  ).pipe(Layer.provide(nativePlatform))

const freshLayer = () => testLayer(({ root }) => liveAt(root))

const fetchingLayer = (http: HttpClient.HttpClient) => testLayer(({ root }) => live({ root, http, env: {} }))

type Installed = TestRoot | ToolInstaller | FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner

type Failure = ToolInstallerError | PlatformError.PlatformError

/** An archive fixture to build: the scratch directory it goes in, and what its one file says. */
interface Fixture {
  readonly directory: string
  readonly contents: string
}

const makeTarball = Effect.fn("ToolInstaller.test.makeTarball")(function* (
  fixture: Fixture
): Effect.fn.Return<
  string,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const fs = yield* FileSystem.FileSystem
  const { join } = yield* Path.Path
  const staging = join(fixture.directory, "payload")
  yield* fs.makeDirectory(staging, { recursive: true })
  yield* fs.writeFileString(join(staging, "tool.txt"), fixture.contents)
  const archive = join(fixture.directory, "tool.tar.gz")
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const code = yield* spawner.exitCode(ChildProcess.make("tar", ["czf", archive, "-C", staging, "tool.txt"]))
  assert.strictEqual(Number(code), 0, "tar fixture creation must succeed")
  return archive
})

const makeZip = Effect.fn("ToolInstaller.test.makeZip")(function* (
  fixture: Fixture
): Effect.fn.Return<
  string,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const fs = yield* FileSystem.FileSystem
  const { join } = yield* Path.Path
  const staging = join(fixture.directory, "zip-payload")
  yield* fs.makeDirectory(staging, { recursive: true })
  yield* fs.writeFileString(join(staging, "tool.txt"), fixture.contents)
  const archive = join(fixture.directory, "tool.zip")
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const code = yield* spawner.exitCode(ChildProcess.make("zip", ["-q", archive, "tool.txt"], { cwd: staging }))
  assert.strictEqual(Number(code), 0, "zip fixture creation must succeed")
  return archive
})

const { Exited } = Data.taggedEnum<ChildProcessSpawner.ExitStatus>()

/** The platform failures a scripted filesystem answers with, each under the reason the platform names. */
const SystemFailure = S.TaggedUnion({
  Unknown: { module: S.String, method: S.String, pathOrDescriptor: S.String, syscall: S.String, cause: S.Unknown },
  PermissionDenied: { module: S.String, method: S.String, pathOrDescriptor: S.String, cause: S.Unknown }
}).pipe($I.annotate("SystemFailure", { description: "A platform failure a scripted filesystem answers with." }))

const countingSpawner = (script: { readonly exitCode: number; readonly output: string }) => {
  let spawns = 0
  let argvs: ReadonlyArray<ReadonlyArray<string>> = []
  const service = ChildProcessSpawner.make((command) =>
    Effect.sync(() => {
      spawns += 1
      if (ChildProcess.isStandardCommand(command)) argvs = A.append(argvs, [command.command, ...commandArgs(command)])
      const bytes = new TextEncoder().encode(script.output)
      return ChildProcessSpawner.makeHandle({
        pid: ChildProcessSpawner.ProcessId(4321),
        exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(script.exitCode)),
        exitStatus: Effect.succeed(Exited({ code: ChildProcessSpawner.ExitCode(script.exitCode) })),
        isRunning: Effect.succeed(false),
        kill: () => Effect.void,
        stdin: Sink.drain,
        stdout: Stream.fromIterable([bytes]),
        stderr: Stream.empty,
        all: Stream.fromIterable([bytes]),
        getInputFd: () => Sink.drain,
        getOutputFd: () => Stream.empty,
        unref: Effect.succeed(Effect.void)
      })
    })
  )
  return {
    count: () => spawns,
    argvs: () => argvs,
    layer: Layer.succeed(ChildProcessSpawner.ChildProcessSpawner, service)
  }
}

/** A rename that crossed filesystems: the two paths it was asked to join. */
interface CrossDeviceRename {
  readonly from: string
  readonly to: string
}

const exdev = (rename: CrossDeviceRename) =>
  PlatformError.systemError(
    SystemFailure.cases.Unknown.make({
      module: "FileSystem",
      method: "rename",
      pathOrDescriptor: rename.from,
      syscall: "rename",
      cause: {
        code: "EXDEV",
        syscall: "rename",
        message: `EXDEV: cross-device link not permitted, rename '${rename.from}' -> '${rename.to}'`
      }
    })
  )

const countingFetch = (respond: () => Response) => {
  let count = 0
  const http = answering(() => {
    count += 1
    return respond()
  })
  return { http, count: () => count }
}

describe("ToolInstaller", () => {
  it("preserves the structural extraction and provisioning contracts", () => {
    const extraction: ExtractOptions.Encoded = { destination: "/out", flags: ["xz"] }
    const options: ProvisionFileOptions.Encoded = { tool: "tool", version: "1", url: "url", binary: "cli" }
    const provisioned: ProvisionedFile.Encoded = { directory: "/cache/tool/1/x64", binDir: "/cache/tool/1/x64" }
    assert.isTrue(S.is(ExtractOptions)({}))
    assert.isTrue(S.is(ExtractOptions)(extraction))
    assert.deepEqual(S.decodeResult(ExtractOptions)(extraction).pipe(Result.getOrThrow), extraction)
    assert.isFalse(
      S.is(ExtractOptions)({ destination: undefined }),
      "exact optional keys: an optional key is omitted, never undefined"
    )
    assert.isFalse(S.is(ExtractOptions)({ flags: undefined }))
    assert.deepEqual(S.decodeResult(ExtractOptions)({}).pipe(Result.getOrThrow), ExtractOptions.make({}))
    assert.isTrue(S.is(ExtractOptions)({ flags: [] }))
    assert.isTrue(S.is(ExtractOptions)({ destination: "", flags: ["xz", "-f"] }))
    assert.isFalse(S.is(ExtractOptions)({ flags: [1] }))
    assert.isTrue(S.is(ProvisionFileOptions)(options))
    assert.deepEqual(S.decodeResult(ProvisionFileOptions)(options).pipe(Result.getOrThrow), options)
    assert.isTrue(S.is(ProvisionFileOptions)({ tool: "", version: "", url: "", binary: "" }))
    assert.isFalse(S.is(ProvisionFileOptions)({ tool: "tool", version: "1", url: "url" }))
    assert.isFalse(S.is(ProvisionFileOptions)({ ...options, binary: undefined }))
    assert.isTrue(S.is(ProvisionedFile)(provisioned))
    assert.deepEqual(S.decodeResult(ProvisionedFile)(provisioned).pipe(Result.getOrThrow), provisioned)
    assert.isFalse(S.is(ProvisionedFile)({ directory: "/cache" }))
  })

  {
    let copies = 0
    let publications = 0
    const requests = countingFetch(() => new Response("binary"))
    it.layer(
      testLayer(({ root }) =>
        liveWithFileSystem({
          root,
          http: requests.http,
          env: {},
          mutate: (fs) => {
            const copyFile: FileSystem.FileSystem["copyFile"] = (source, destination) => {
              copies += 1
              return fs.copyFile(source, destination)
            }
            const rename: FileSystem.FileSystem["rename"] = (source, destination) => {
              publications += 1
              return fs.rename(source, destination)
            }
            return Struct.assign(fs, { copyFile, rename })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "rejects ../victim on cacheFile misses and provisionFile misses and hits without copying or publishing",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure | string | ProvisionedFile, Installed> {
          const fs = yield* FileSystem.FileSystem
          const path = yield* Path.Path
          const { root } = yield* TestRoot
          const installer = yield* ToolInstaller
          const source = path.join(root, "source")
          yield* fs.writeFileString(source, "source")
          const cacheError = yield* Effect.flip(installer.cacheFile(source, "../victim", "tool", "1"))
          assert.strictEqual(cacheError.reason, "CacheFailed")
          const victimExists = yield* fs.exists(path.join(root, "victim"))
          assert.isFalse(victimExists)
          for (const cached of [false, true]) {
            const directory = installer.cachePath("tool", "1")
            if (cached) {
              yield* fs.makeDirectory(directory, { recursive: true })
              yield* fs.writeFileString(path.join(directory, "..", "victim"), "untouched")
            }
            const error = yield* Effect.flip(
              installer.provisionFile({
                tool: "tool",
                version: "1",
                url: "https://example.test/tool",
                binary: "../victim"
              })
            )
            assert.strictEqual(error.reason, "CacheFailed")
            if (cached) {
              const victim = yield* fs.readFileString(path.join(directory, "..", "victim"))
              assert.strictEqual(victim, "untouched")
            }
            const marked = yield* fs.exists(`${directory}.complete`)
            assert.isFalse(marked)
          }
          assert.strictEqual(requests.count(), 0)
          assert.strictEqual(copies, 0)
          assert.strictEqual(publications, 0)
        })
      )
    })
  }

  it.layer(freshLayer(), { timeout: "30 seconds" })((it) => {
    it.effect(
      "publishes entries discoverable by the official directory-and-completion-marker lookup predicate",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Installed> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const { root } = yield* TestRoot
        const installer = yield* ToolInstaller
        const source = path.join(root, "marker-source")
        yield* fs.writeFileString(source, "binary")
        const directory = yield* installer.cacheFile(source, "tool", "tool", "1")
        assert.isTrue(
          (yield* fs.exists(directory)) && (yield* fs.exists(`${directory}.complete`)),
          "@actions/tool-cache.find checks both the tool path and its sibling <arch>.complete"
        )
        const marker = yield* fs.readFileString(`${directory}.complete`)
        assert.strictEqual(marker, "")
        const tree = path.join(root, "marker-tree")
        yield* fs.makeDirectory(tree)
        yield* fs.writeFileString(path.join(tree, "tool"), "directory tool")
        const treeDirectory = yield* installer.cacheDir(tree, "tree", "1")
        assert.isTrue((yield* fs.exists(treeDirectory)) && (yield* fs.exists(`${treeDirectory}.complete`)))
        const treeMarker = yield* fs.readFileString(`${treeDirectory}.complete`)
        assert.strictEqual(treeMarker, "")
      })
    )
  })

  for (const failure of ["Publication", "Marker", "Invalidation"] as const) {
    let markerWrites = 0
    it.layer(
      testLayer(({ root, path }) =>
        liveWithFileSystem({
          root,
          http: alwaysFails,
          env: {},
          mutate: (fs) => {
            const destination = ToolInstaller.cachePath({
              root,
              tool: "tool",
              version: "1",
              arch: currentHostArchitecture
            })
            const remove: FileSystem.FileSystem["remove"] = (file, options) =>
              failure === "Invalidation" && file === `${destination}.complete`
                ? Effect.fail(
                    PlatformError.badArgument({
                      module: "FileSystem",
                      method: "remove",
                      description: "marker invalidation refused"
                    })
                  )
                : fs.remove(file, options)
            const rename: FileSystem.FileSystem["rename"] = (from, to) =>
              failure === "Publication" && to === destination
                ? Effect.fail(
                    PlatformError.badArgument({
                      module: "FileSystem",
                      method: "rename",
                      description: "publication refused"
                    })
                  )
                : fs.rename(from, to)
            const writeFileString: FileSystem.FileSystem["writeFileString"] = (file, content, options) => {
              if (file === `${destination}.complete`) {
                markerWrites += 1
                if (failure === "Marker")
                  return Effect.fail(
                    PlatformError.badArgument({
                      module: "FileSystem",
                      method: "writeFileString",
                      description: "marker write refused"
                    })
                  )
                assert.isTrue(path.isAbsolute(destination))
              }
              return fs.writeFileString(file, content, options)
            }
            return Struct.assign(fs, { remove, rename, writeFileString })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        `maps ${failure} failures to CacheFailed and never advertises an incomplete replacement`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure | string, Installed> {
          const fs = yield* FileSystem.FileSystem
          const path = yield* Path.Path
          const { root } = yield* TestRoot
          const installer = yield* ToolInstaller
          const destination = installer.cachePath("tool", "1")
          yield* fs.makeDirectory(destination, { recursive: true })
          yield* fs.writeFileString(path.join(destination, "old"), "old entry")
          yield* fs.writeFileString(`${destination}.complete`, "stale")
          const source = path.join(root, "new-source")
          yield* fs.writeFileString(source, "new binary")
          const error = yield* Effect.flip(installer.cacheFile(source, "tool", "tool", "1"))
          assert.strictEqual(error.reason, "CacheFailed")
          assert.strictEqual(markerWrites, failure === "Marker" ? 1 : 0)
          const officiallyDiscoverable =
            (yield* fs.exists(destination)) && (yield* fs.exists(`${destination}.complete`))
          assert.strictEqual(officiallyDiscoverable, failure === "Invalidation")
          if (failure === "Invalidation") {
            const old = yield* fs.readFileString(path.join(destination, "old"))
            assert.strictEqual(old, "old entry")
          } else {
            const marked = yield* fs.exists(`${destination}.complete`)
            assert.isFalse(marked)
            const oldExists = yield* fs.exists(path.join(destination, "old"))
            assert.isFalse(oldExists)
          }
        })
      )
    })
  }

  describe("the cache layout", () => {
    it("is the layout the runner and @actions/tool-cache both use", () => {
      assert.strictEqual(
        ToolInstaller.cachePath({ root: "/opt/hostedtoolcache", tool: "node", version: "22.11.0", arch: "x64" }),
        "/opt/hostedtoolcache/node/22.11.0/x64",
        "a runner contract: a tool cached at any other path is invisible to every other workflow step"
      )
    })

    it.layer(freshLayer(), { timeout: "30 seconds" })((it) => {
      it.effect(
        "the service's cachePath is the static layout over the resolved root — pure, no IO",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Installed> {
          const { root } = yield* TestRoot
          const fs = yield* FileSystem.FileSystem
          const installer = yield* ToolInstaller
          assert.strictEqual(
            installer.cachePath("node", "22.11.0"),
            ToolInstaller.cachePath({ root, tool: "node", version: "22.11.0", arch: currentHostArchitecture }),
            "PackageManagerInstaller's shims name this path before the swap, so it must be where cacheDir lands"
          )
          const created = yield* fs.exists(installer.cachePath("node", "22.11.0"))
          assert.isFalse(created, "cachePath must not create anything")
        })
      )
    })

    it.layer(
      testLayer(({ root }) =>
        liveAt(root).pipe(Layer.provide(Layer.succeedContext(Context.make(HostProcessArchitecture, "arm64"))))
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "the service's cachePath arch segment is the injected HostProcessArchitecture",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Installed> {
          const { root } = yield* TestRoot
          const installer = yield* ToolInstaller
          assert.strictEqual(
            installer.cachePath("node", "22.11.0"),
            ToolInstaller.cachePath({ root, tool: "node", version: "22.11.0", arch: "arm64" })
          )
        })
      )
    })

    it.layer(freshLayer(), { timeout: "30 seconds" })((it) => {
      it.effect(
        "cacheDir lands exactly where cachePath said it would",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Installed> {
          const { root } = yield* TestRoot
          const fs = yield* FileSystem.FileSystem
          const { join } = yield* Path.Path
          const installer = yield* ToolInstaller
          const source = join(root, "staged")
          yield* fs.makeDirectory(source, { recursive: true })
          yield* fs.writeFileString(join(source, "tool.txt"), "x")
          const cached = yield* installer.cacheDir(source, "node", "1.2.3")
          assert.strictEqual(cached, installer.cachePath("node", "1.2.3"))
        })
      )
    })
  })

  describe("find", () => {
    it.layer(freshLayer(), { timeout: "30 seconds" })((it) => {
      it.effect(
        "reports a cached tool",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Installed> {
          const { root } = yield* TestRoot
          const fs = yield* FileSystem.FileSystem
          const expected = ToolInstaller.cachePath({
            root,
            tool: "node",
            version: "22.11.0",
            arch: currentHostArchitecture
          })
          yield* fs.makeDirectory(expected, { recursive: true })
          const found = yield* (yield* ToolInstaller).find("node", "22.11.0")
          assertSome(found, expected)
        })
      )
    })

    it.layer(freshLayer(), { timeout: "30 seconds" })((it) => {
      it.effect(
        "reports nothing for a tool that is not there",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Installed> {
          const found = yield* (yield* ToolInstaller).find("node", "0.0.1")
          assertNone(found)
        })
      )
    })

    it.layer(freshLayer(), { timeout: "30 seconds" })((it) => {
      it.effect(
        "reports nothing when the cache path is a file, a path the caller could not use",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Installed> {
          const { root } = yield* TestRoot
          const fs = yield* FileSystem.FileSystem
          const { join } = yield* Path.Path
          const expected = ToolInstaller.cachePath({
            root,
            tool: "node",
            version: "1.0.0",
            arch: currentHostArchitecture
          })
          yield* fs.makeDirectory(join(expected, ".."), { recursive: true })
          yield* fs.writeFileString(expected, "not a directory")
          const found = yield* (yield* ToolInstaller).find("node", "1.0.0")
          assertNone(found)
        })
      )
    })
  })

  describe("caching, and the stage-then-swap invariant", () => {
    it.layer(freshLayer(), { timeout: "30 seconds" })((it) => {
      it.effect(
        "installs a directory at the cache path",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Installed> {
          const { root } = yield* TestRoot
          const fs = yield* FileSystem.FileSystem
          const { join } = yield* Path.Path
          const source = join(root, "src")
          yield* fs.makeDirectory(source, { recursive: true })
          yield* fs.writeFileString(join(source, "bin"), "#!/bin/sh\n")

          const installer = yield* ToolInstaller
          const cached = yield* installer.cacheDir(source, "node", "22.11.0")
          assert.strictEqual(
            cached,
            ToolInstaller.cachePath({ root, tool: "node", version: "22.11.0", arch: currentHostArchitecture })
          )
          const binary = yield* fs.readFileString(join(cached, "bin"))
          assert.strictEqual(binary, "#!/bin/sh\n")
          const found = yield* installer.find("node", "22.11.0")
          assertSome(found, cached)
          const sourceLeft = yield* fs.exists(source)
          assert.isFalse(
            sourceLeft,
            "cacheDir must consume its source: on one filesystem the tree is renamed into the cache"
          )
        })
      )
    })

    {
      let refused = 0
      it.layer(
        testLayer(({ root, path }) =>
          liveWithFileSystem({
            root,
            http: alwaysFails,
            env: {},
            mutate: (fs) => {
              const rename: FileSystem.FileSystem["rename"] = (from, to) =>
                from === path.join(root, "src")
                  ? Effect.sync(() => {
                      refused += 1
                    }).pipe(Effect.flatMap(() => Effect.fail(exdev({ from, to }))))
                  : fs.rename(from, to)
              return Struct.assign(fs, { rename })
            }
          })
        ),
        { timeout: "30 seconds" }
      )((it) => {
        it.effect(
          "falls back to a copy when the source is on another filesystem, and still consumes it",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Installed> {
            const { root } = yield* TestRoot
            const fs = yield* FileSystem.FileSystem
            const { join } = yield* Path.Path
            const source = join(root, "src")
            yield* fs.makeDirectory(join(source, "nested"), { recursive: true })
            yield* fs.writeFileString(join(source, "bin"), "#!/bin/sh\n")
            yield* fs.writeFileString(join(source, "nested", "lib.js"), "module.exports = 1;\n")

            const installer = yield* ToolInstaller
            const cached = yield* installer.cacheDir(source, "node", "22.11.0")
            assert.strictEqual(refused, 1, "exactly the source rename is refused; the swap into the cache stays real")
            const binary = yield* fs.readFileString(join(cached, "bin"))
            assert.strictEqual(binary, "#!/bin/sh\n")
            const library = yield* fs.readFileString(join(cached, "nested", "lib.js"))
            assert.strictEqual(library, "module.exports = 1;\n")
            const found = yield* installer.find("node", "22.11.0")
            assertSome(found, cached)
            const sourceLeft = yield* fs.exists(source)
            assert.isFalse(sourceLeft, "the copy path must consume the source too")
          })
        )
      })
    }

    it.layer(
      testLayer(({ root, path }) =>
        liveWithFileSystem({
          root,
          http: alwaysFails,
          env: {},
          mutate: (fs) => {
            const rename: FileSystem.FileSystem["rename"] = (from, to) =>
              from === path.join(root, "src")
                ? Effect.fail(
                    PlatformError.systemError(
                      SystemFailure.cases.PermissionDenied.make({
                        module: "FileSystem",
                        method: "rename",
                        pathOrDescriptor: from,
                        cause: { code: "EACCES", message: `EACCES: permission denied, rename '${from}' -> '${to}'` }
                      })
                    )
                  )
                : fs.rename(from, to)
            return Struct.assign(fs, { rename })
          }
        })
      ),
      { timeout: "30 seconds" }
    )((it) => {
      it.effect(
        "does not fall back to a copy for a rename failure that is not EXDEV",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure | string, Installed> {
          const { root } = yield* TestRoot
          const fs = yield* FileSystem.FileSystem
          const { join } = yield* Path.Path
          const source = join(root, "src")
          yield* fs.makeDirectory(source, { recursive: true })
          yield* fs.writeFileString(join(source, "bin"), "#!/bin/sh\n")

          const installer = yield* ToolInstaller
          const error = yield* Effect.flip(installer.cacheDir(source, "node", "22.11.0"))
          assert.instanceOf(error, ToolInstallerError)
          assert.strictEqual(error.reason, "CacheFailed")
          const sourceLeft = yield* fs.exists(join(source, "bin"))
          assert.isTrue(
            sourceLeft,
            "a non-EXDEV failure leaves the source; a copy fallback would mask it as a slow success"
          )
          const found = yield* installer.find("node", "22.11.0")
          assertNone(found)
        })
      )
    })

    it.layer(freshLayer(), { timeout: "30 seconds" })((it) => {
      it.effect(
        "leaves NOTHING at the cache path when the install fails",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure | string, Installed> {
          const { root } = yield* TestRoot
          const fs = yield* FileSystem.FileSystem
          const { join } = yield* Path.Path
          const installer = yield* ToolInstaller
          const error = yield* Effect.flip(installer.cacheDir(join(root, "does-not-exist"), "node", "22.11.0"))
          assert.instanceOf(error, ToolInstallerError)
          assert.strictEqual(error.reason, "CacheFailed")

          const destination = ToolInstaller.cachePath({
            root,
            tool: "node",
            version: "22.11.0",
            arch: currentHostArchitecture
          })
          const left = yield* fs.exists(destination)
          assert.isFalse(
            left,
            "a failed install leaves nothing on the real filesystem: find calls an empty directory a hit"
          )
          const found = yield* installer.find("node", "22.11.0")
          assertNone(found)
        })
      )
    })

    it.layer(freshLayer(), { timeout: "30 seconds" })((it) => {
      it.effect(
        "leaves no staging directory behind after a failure",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure | string, Installed> {
          const { root } = yield* TestRoot
          const fs = yield* FileSystem.FileSystem
          const { join } = yield* Path.Path
          const installer = yield* ToolInstaller
          yield* Effect.flip(installer.cacheDir(join(root, "does-not-exist"), "node", "22.11.0"))
          const entries = yield* fs.readDirectory(root)
          const leftovers = A.filter(entries, Str.startsWith(".staging-"))
          assert.deepStrictEqual(leftovers, [], "the staging directory must be cleaned up on the failure path")
        })
      )
    })

    it.layer(freshLayer(), { timeout: "30 seconds" })((it) => {
      it.effect(
        "replaces an existing install rather than merging into it",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Installed> {
          const { root } = yield* TestRoot
          const fs = yield* FileSystem.FileSystem
          const { join } = yield* Path.Path
          const installer = yield* ToolInstaller
          const first = join(root, "first")
          yield* fs.makeDirectory(first, { recursive: true })
          yield* fs.writeFileString(join(first, "stale.txt"), "old")
          yield* installer.cacheDir(first, "node", "22.11.0")

          const second = join(root, "second")
          yield* fs.makeDirectory(second, { recursive: true })
          yield* fs.writeFileString(join(second, "fresh.txt"), "new")
          const cached = yield* installer.cacheDir(second, "node", "22.11.0")

          const fresh = yield* fs.exists(join(cached, "fresh.txt"))
          assert.isTrue(fresh)
          const stale = yield* fs.exists(join(cached, "stale.txt"))
          assert.isFalse(stale, "a re-install must replace, not merge in the previous version's stale.txt")
        })
      )
    })

    it.layer(freshLayer(), { timeout: "30 seconds" })((it) => {
      it.effect(
        "installs a single file under the name it is given",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Installed> {
          const { root } = yield* TestRoot
          const fs = yield* FileSystem.FileSystem
          const { join } = yield* Path.Path
          const source = join(root, "downloaded-binary")
          yield* fs.writeFileString(source, "binary")
          const cached = yield* (yield* ToolInstaller).cacheFile(source, "mytool", "mytool", "1.0.0")
          const binary = yield* fs.readFileString(join(cached, "mytool"))
          assert.strictEqual(binary, "binary")
        })
      )
    })
  })

  describe("extraction", () => {
    it.layer(freshLayer(), { timeout: "30 seconds" })((it) => {
      it.effect(
        "extracts a real gzipped tarball",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Installed> {
          const { root } = yield* TestRoot
          const fs = yield* FileSystem.FileSystem
          const { join } = yield* Path.Path
          const archive = yield* makeTarball({ directory: root, contents: "hello" })
          const extracted = yield* (yield* ToolInstaller).extractTar(archive, {})
          const contents = yield* fs.readFileString(join(extracted, "tool.txt"))
          assert.strictEqual(contents, "hello")
        })
      )
    })

    it.layer(freshLayer(), { timeout: "30 seconds" })((it) => {
      it.effect(
        "extracts into a destination it is given, creating it",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Installed> {
          const { root } = yield* TestRoot
          const fs = yield* FileSystem.FileSystem
          const { join } = yield* Path.Path
          const archive = yield* makeTarball({ directory: root, contents: "hello" })
          const destination = join(root, "nested", "target")
          const extracted = yield* (yield* ToolInstaller).extractTar(archive, { destination })
          assert.strictEqual(extracted, destination)
          const contents = yield* fs.readFileString(join(destination, "tool.txt"))
          assert.strictEqual(contents, "hello")
        })
      )
    })

    it.layer(freshLayer(), { timeout: "30 seconds" })((it) => {
      it.effect(
        "fails typed, carrying tar's own complaint, on a corrupt archive",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure | string, Installed> {
          const { root } = yield* TestRoot
          const fs = yield* FileSystem.FileSystem
          const { join } = yield* Path.Path
          const archive = join(root, "not-really.tar.gz")
          yield* fs.writeFileString(archive, "this is not a tarball")
          const error = yield* Effect.flip((yield* ToolInstaller).extractTar(archive, {}))
          assert.strictEqual(error.reason, "ExtractFailed")
          assert.isTrue(
            P.isString(error.stderr) && Str.isNonEmpty(error.stderr),
            "tar's stderr must survive: it tells a corrupt archive from a missing tar"
          )
        })
      )
    })
  })

  describe("extraction runs exactly once", () => {
    {
      const root = "/tool-cache"
      const tarSpawner = countingSpawner({ exitCode: 0, output: "" })
      const zipSpawner = countingSpawner({ exitCode: 0, output: "" })
      const tarLayer = Layer.effect(
        TarInstaller,
        Effect.gen(function* () {
          const installer: TarInstallerShape["installer"] = yield* ToolInstaller
          return TarInstaller.of({ installer })
        })
      ).pipe(Layer.provide(liveWithSpawner({ root, spawner: tarSpawner.layer })))
      const zipLayer = Layer.effect(
        ZipInstaller,
        Effect.gen(function* () {
          const installer: ZipInstallerShape["installer"] = yield* ToolInstaller
          return ZipInstaller.of({ installer })
        })
      ).pipe(Layer.provide(Layer.fresh(liveWithSpawner({ root, spawner: zipSpawner.layer }))))
      it.layer(Layer.mergeAll(tarLayer, zipLayer, Path.layer), { timeout: "30 seconds" })((it) => {
        it.effect(
          "a successful extraction spawns its command EXACTLY once",
          Effect.fnUntraced(function* (): Effect.fn.Return<
            void,
            ToolInstallerError,
            TarInstaller | ZipInstaller | Path.Path
          > {
            const { join } = yield* Path.Path
            yield* (yield* TarInstaller).installer.extractTar(join(root, "a.tgz"), {})
            assert.strictEqual(
              tarSpawner.count(),
              1,
              "extractTar must spawn once; composing string and exitCode re-runs tar"
            )
            yield* (yield* ZipInstaller).installer.extractZip(join(root, "a.zip"), {})
            assert.strictEqual(zipSpawner.count(), 1, "extractZip must spawn exactly once")
          })
        )
      })
    }

    {
      const root = "/tool-cache"
      const spawner = countingSpawner({ exitCode: 1, output: "the actual complaint" })
      it.layer(Layer.merge(liveWithSpawner({ root, spawner: spawner.layer }), Path.layer), { timeout: "30 seconds" })(
        (it) => {
          it.effect(
            "a failed extraction spawns once and reports THAT run's complaint",
            Effect.fnUntraced(function* (): Effect.fn.Return<void, string, ToolInstaller | Path.Path> {
              const { join } = yield* Path.Path
              const error = yield* Effect.flip((yield* ToolInstaller).extractTar(join(root, "a.tgz"), {}))
              assert.instanceOf(error, ToolInstallerError)
              assert.strictEqual(error.reason, "ExtractFailed")
              assert.strictEqual(error.stderr, "the actual complaint")
              assert.strictEqual(spawner.count(), 1, "the failure must come from the one and only run")
            })
          )
        }
      )
    }

    {
      const root = "/tool-cache"
      const spawner = countingSpawner({ exitCode: 0, output: "" })
      it.layer(Layer.merge(liveWithSpawner({ root, spawner: spawner.layer }), Path.layer), { timeout: "30 seconds" })(
        (it) => {
          it.effect(
            "caller tar flags replace the default xzf in the spawned command",
            Effect.fnUntraced(function* (): Effect.fn.Return<void, ToolInstallerError, ToolInstaller | Path.Path> {
              const { join } = yield* Path.Path
              const archive = join(root, "a.tar")
              const destination = yield* (yield* ToolInstaller).extractTar(archive, {
                destination: "/out",
                flags: ["xf"]
              })
              assert.strictEqual(destination, "/out")
              assert.deepStrictEqual(spawner.argvs(), [["tar", "xf", archive, "-C", "/out"]])
            })
          )
        }
      )
    }

    it.layer(freshLayer(), { timeout: "30 seconds" })((it) => {
      it.effect(
        "extracting the same zip twice into the same destination succeeds",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Installed> {
          const { root } = yield* TestRoot
          const fs = yield* FileSystem.FileSystem
          const { join } = yield* Path.Path
          const archive = yield* makeZip({ directory: root, contents: "zipped" })
          const destination = join(root, "dest")
          const installer = yield* ToolInstaller
          yield* installer.extractZip(archive, { destination })
          yield* installer.extractZip(archive, { destination })
          const contents = yield* fs.readFileString(join(destination, "tool.txt"))
          assert.strictEqual(
            contents,
            "zipped",
            "a re-extraction overwrites: unzip -o, or ExtractToDirectory's overwrite overload"
          )
        })
      )
    })
  })

  describe("download", () => {
    it.layer(fetchingLayer(answering(() => new Response("archive-bytes", { status: 200 }))), {
      timeout: "30 seconds"
    })((it) => {
      it.effect(
        "streams the body to a file",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Installed> {
          const fs = yield* FileSystem.FileSystem
          const file = yield* (yield* ToolInstaller).download("https://example.test/tool.tar.gz", {})
          const body = yield* fs.readFileString(file)
          assert.strictEqual(body, "archive-bytes")
        })
      )
    })

    it.layer(fetchingLayer(answering(() => new Response("gone", { status: 404 }))), {
      timeout: "30 seconds"
    })((it) => {
      it.effect(
        "fails typed on a 404 and does NOT retry it",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, string, Installed> {
          const error = yield* Effect.flip((yield* ToolInstaller).download("https://example.test/gone", {}))
          assert.strictEqual(error.reason, "DownloadFailed")
          assert.strictEqual(error.status, 404)
          assert.isFalse(error.retryable, "a 404 will not fix itself; retrying only makes a broken url fail later")
        })
      )
    })

    it("classifies what is worth retrying", () => {
      const subject = "https://example.test/tool.tgz"
      const of = (status: number) => ToolInstallerError.make({ reason: "DownloadFailed", subject, status })
      assert.isTrue(of(500).retryable)
      assert.isTrue(of(503).retryable)
      assert.isTrue(of(408).retryable)
      assert.isTrue(of(429).retryable)
      assert.isTrue(
        ToolInstallerError.make({ reason: "DownloadFailed", subject }).retryable,
        "a transport fault with no status is the most retryable thing there is"
      )
      assert.isFalse(of(404).retryable)
      assert.isFalse(of(401).retryable)
      assert.isFalse(ToolInstallerError.make({ reason: "ExtractFailed", subject: "tool.tgz" }).retryable)
    })

    {
      const stalled = HttpClient.make(() => Effect.never)
      it.layer(fetchingLayer(stalled), { timeout: "30 seconds" })((it) => {
        it.effect(
          "a connection that stops moving times out typed, statusless, and retryable",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, string, Installed> {
            const installer = yield* ToolInstaller
            const exit = yield* settle(
              installer.download("https://example.test/stall", {}).pipe(Effect.flip),
              TestClock.adjust("6 minutes")
            )
            const error = yield* exit
            assertExitSuccess(exit, error)
            assert.instanceOf(error, ToolInstallerError)
            assert.strictEqual(error.reason, "DownloadFailed")
            assert.isUndefined(error.status, "a timeout has no status")
            assert.isTrue(error.retryable, "a dead connection is a transport fault, the most retryable thing there is")
          })
        )
      })
    }
  })

  describe("provisionFile", () => {
    const options = { tool: "biome", version: "2.3.4", url: "https://example.test/biome", binary: "biome" }
    const binaryBody = "#!/bin/sh\necho biome\n"
    const servesBinary = () => answering(() => new Response(binaryBody, { status: 200 }))

    it.layer(fetchingLayer(servesBinary()), { timeout: "30 seconds" })((it) => {
      it.effect(
        "provisions a single binary: downloaded, executable, cached, binDir answered",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Installed> {
          const { root } = yield* TestRoot
          const fs = yield* FileSystem.FileSystem
          const { join } = yield* Path.Path
          const provisioned = yield* (yield* ToolInstaller).provisionFile(options)
          assert.strictEqual(
            provisioned.directory,
            ToolInstaller.cachePath({ root, tool: "biome", version: "2.3.4", arch: currentHostArchitecture })
          )
          assert.strictEqual(
            provisioned.binDir,
            provisioned.directory,
            "a single binary's cached directory is the addPath target"
          )
          const file = join(provisioned.directory, "biome")
          const body = yield* fs.readFileString(file)
          assert.strictEqual(body, binaryBody)
          assert.strictEqual(
            (yield* fs.stat(file)).mode & 0o777,
            0o755,
            "the cached file is executable; a chmod after caching would mutate a swapped-in entry"
          )
        })
      )
    })

    {
      const counting = countingFetch(() => new Response(binaryBody, { status: 200 }))
      it.layer(fetchingLayer(counting.http), { timeout: "30 seconds" })((it) => {
        it.effect(
          "short-circuits on a cache hit carrying the binary, and the hit answers binDir too",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Installed> {
            const { root } = yield* TestRoot
            const fs = yield* FileSystem.FileSystem
            const { join } = yield* Path.Path
            const directory = ToolInstaller.cachePath({
              root,
              tool: "biome",
              version: "2.3.4",
              arch: currentHostArchitecture
            })
            yield* fs.makeDirectory(directory, { recursive: true })
            yield* fs.writeFileString(join(directory, "biome"), "already cached")
            const provisioned = yield* (yield* ToolInstaller).provisionFile(options)
            assert.strictEqual(provisioned.directory, directory)
            assert.strictEqual(provisioned.binDir, directory)
            const body = yield* fs.readFileString(join(directory, "biome"))
            assert.strictEqual(body, "already cached")
            assert.strictEqual(counting.count(), 0, "a hit must not download")
          })
        )
      })
    }

    {
      const counting = countingFetch(() => new Response(binaryBody, { status: 200 }))
      it.layer(fetchingLayer(counting.http), { timeout: "30 seconds" })((it) => {
        it.effect(
          "reinstalls over a foreign hit that is MISSING the binary",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Installed> {
            const { root } = yield* TestRoot
            const fs = yield* FileSystem.FileSystem
            const { join } = yield* Path.Path
            const directory = ToolInstaller.cachePath({
              root,
              tool: "biome",
              version: "2.3.4",
              arch: currentHostArchitecture
            })
            yield* fs.makeDirectory(directory, { recursive: true })
            yield* fs.writeFileString(join(directory, "other-layout.txt"), "a different writer's idea of biome")
            const provisioned = yield* (yield* ToolInstaller).provisionFile(options)
            assert.strictEqual(
              counting.count(),
              1,
              "a foreign hit without the binary must reinstall: find guarantees only the location"
            )
            const body = yield* fs.readFileString(join(provisioned.directory, "biome"))
            assert.strictEqual(body, binaryBody)
          })
        )
      })
    }

    {
      let chmods: ReadonlyArray<string> = []
      const spying = (fs: FileSystem.FileSystem): FileSystem.FileSystem => {
        const chmod: FileSystem.FileSystem["chmod"] = (file, mode) => {
          chmods = A.append(chmods, String(file))
          return fs.chmod(file, mode)
        }
        return Struct.assign(fs, { chmod })
      }
      it.layer(
        testLayer(({ root }) =>
          liveWithFileSystem({ root, mutate: spying, http: servesBinary(), env: { RUNNER_OS: "Windows" } })
        ),
        { timeout: "30 seconds" }
      )((it) => {
        it.effect(
          "skips chmod entirely when RUNNER_OS is Windows",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, ToolInstallerError, Installed> {
            const provisioned = yield* Effect.flatMap(ToolInstaller, (installer) => installer.provisionFile(options))
            assert.deepStrictEqual(chmods, [], "no chmod may be attempted on Windows — the bit does not exist there")
            assert.strictEqual(provisioned.binDir, provisioned.directory)
          })
        )
      })
    }

    {
      let chmods: ReadonlyArray<string> = []
      const spying = (fs: FileSystem.FileSystem): FileSystem.FileSystem => {
        const chmod: FileSystem.FileSystem["chmod"] = (file, mode) => {
          chmods = A.append(chmods, String(file))
          return fs.chmod(file, mode)
        }
        return Struct.assign(fs, { chmod })
      }
      it.layer(
        testLayer(({ root }) => liveWithFileSystem({ root, mutate: spying, http: servesBinary(), env: {} })),
        { timeout: "30 seconds" }
      )((it) => {
        it.effect(
          "the control: off Windows the same spy sees exactly one chmod, on the downloaded file",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, ToolInstallerError, Installed> {
            yield* Effect.flatMap(ToolInstaller, (installer) => installer.provisionFile(options))
            assert.lengthOf(chmods, 1, "the Windows test's spy must be able to see a chmod at all")
            assert.isTrue(
              O.exists(A.head(chmods), Str.endsWith("download")),
              "the chmod lands on the downloaded file, before caching"
            )
          })
        )
      })
    }

    {
      const failing = (fs: FileSystem.FileSystem): FileSystem.FileSystem => {
        const chmod: FileSystem.FileSystem["chmod"] = () =>
          Effect.fail(PlatformError.badArgument({ module: "FileSystem", method: "chmod", description: "refused" }))
        return Struct.assign(fs, { chmod })
      }
      it.layer(
        testLayer(({ root }) => liveWithFileSystem({ root, mutate: failing, http: servesBinary(), env: {} })),
        { timeout: "30 seconds" }
      )((it) => {
        it.effect(
          "a chmod failure is CacheFailed naming the downloaded file, and nothing is cached",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, ProvisionedFile, Installed> {
            const error = yield* ToolInstaller.pipe(
              Effect.flatMap((installer) => installer.provisionFile(options)),
              Effect.flip
            )
            assert.instanceOf(error, ToolInstallerError)
            assert.strictEqual(error.reason, "CacheFailed")
            assert.isTrue(
              Str.endsWith("download")(error.subject),
              "the subject is the file that could not be made executable"
            )
            const found = yield* Effect.flatMap(ToolInstaller, (installer) => installer.find("biome", "2.3.4"))
            assertNone(found)
          })
        )
      })
    }
  })

  describe("test double", () => {
    it.effect(
      "an unstubbed member dies rather than reporting a tool that is not there",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const exit = yield* ToolInstaller.pipe(
          Effect.flatMap((installer) => installer.find("node", "1")),
          Effect.provideService(ToolInstaller, ToolInstaller.makeTest()),
          Effect.exit
        )
        assertExitFailure(
          exit,
          Cause.die(
            UnstubbedMemberError.make({
              message: "ToolInstaller.makeTest: find() was called but not stubbed — pass a `find` override."
            })
          )
        )
      })
    )

    it.effect(
      "an override wins",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const found = yield* Effect.flatMap(ToolInstaller, (installer) => installer.find("node", "1")).pipe(
          Effect.provideService(
            ToolInstaller,
            ToolInstaller.makeTest({
              find: dual(2, (_self: string, _version: string) => Effect.succeedSome("/cached"))
            })
          )
        )
        assertSome(found, "/cached")
      })
    )

    it.effect(
      "cachePath is the one member with a starting answer: the static layout over RUNNER_TOOL_CACHE or the off-runner root",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError> {
        const root = yield* Config.String("RUNNER_TOOL_CACHE").pipe(Config.withDefault("/tmp/runner-tool-cache"))
        assert.strictEqual(
          ToolInstaller.makeTest().cachePath("node", "22.11.0"),
          ToolInstaller.cachePath({ root, tool: "node", version: "22.11.0", arch: currentHostArchitecture }),
          "pure and total, so it must not die; it mirrors make's resolution from the ambient environment"
        )
        assert.strictEqual(
          ToolInstaller.makeTest({ cachePath: dual(2, (_self: string, _version: string) => "/elsewhere") }).cachePath(
            "node",
            "1"
          ),
          "/elsewhere"
        )
      })
    )
  })
})

describe("ProvisionedFile codec property", () => {
  roundTrips({ name: "ProvisionedFile", schema: ProvisionedFile })
})
