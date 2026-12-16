import { assert, describe, it, vi } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Sink from "effect/Sink"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { BlobClient, BlockBlobClient } from "@azure/storage-blob"

import type { ActionCacheReason } from "@beep/github-actions/ActionCache"
import { ActionCache, ActionCacheError } from "@beep/github-actions/ActionCache"
import type { FileBlobTransfer } from "@beep/github-actions/BlobTransfer"
import { BlobTransferError } from "@beep/github-actions/BlobTransfer"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"

import { UnstubbedMemberError } from "../src/internal/testDouble.ts"
import { commandArgs } from "./support/commandArgs.ts"
import { json, jsonStatus, resultsEnv, twirpFetch } from "./support/results.ts"

const { Exited } = Data.taggedEnum<ChildProcessSpawner.ExitStatus>()

const fault = PlatformError.badArgument({ module: "FileSystem", method: "test", description: "injected failure" })

// How one fixture differs from a cache that answers every RPC and a `tar` that exits 0.
interface Options {
  readonly azure?: boolean
  readonly code?: number
  readonly env?: Readonly<Record<string, string>>
  readonly expectedPath?: string
  readonly fs?: (fs: FileSystem.FileSystem) => FileSystem.FileSystem
  readonly responses?: Parameters<typeof twirpFetch>[0]
  readonly spawnFails?: boolean
}

// What `tar czPf <archive> -T <manifest>` leaves behind: the archive, after checking the manifest it was handed.
const fakeTar = Effect.fnUntraced(function* (input: {
  readonly fs: FileSystem.FileSystem
  readonly args: ReadonlyArray<string>
  readonly expectedPath: string | undefined
}): Effect.fn.Return<void, PlatformError.PlatformError> {
  const [, destination, , manifest] = input.args
  if (P.isUndefined(destination) || P.isUndefined(manifest)) return assert.fail("missing tar arguments")
  const contents = yield* input.fs.readFileString(manifest)
  assert.isTrue(Str.endsWith("\n")(contents))
  if (!P.isUndefined(input.expectedPath)) assert.deepStrictEqual(Str.split(contents, "\n"), [input.expectedPath, ""])
  yield* input.fs.writeFileString(destination, "archive bytes")
})

const isArchiveCreate = (command: ChildProcess.Command): command is ChildProcess.StandardCommand =>
  ChildProcess.isStandardCommand(command) &&
  command.pipe(
    commandArgs,
    A.take(1),
    A.some((flag) => flag === "czPf")
  )

const fixture = (options: Options) => {
  const rpc = twirpFetch({
    CreateCacheEntry: () => json({ ok: true, signedUploadUrl: "https://blob.example/container/cache?sig=test" }),
    FinalizeCacheEntryUpload: () => json({ ok: true }),
    GetCacheEntryDownloadURL: () =>
      json({ ok: true, signedDownloadUrl: "https://blob.example/container/cache?sig=test" }),
    ...options.responses
  })
  const fsLayer = Layer.effect(
    FileSystem.FileSystem,
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      yield* fs.makeDirectory("/work", { recursive: true })
      yield* fs.writeFileString("/work/a.txt", "payload")
      yield* fs.makeDirectory("/work/sub")
      yield* fs.writeFileString("/work/sub/b.txt", "nested payload")
      return P.isUndefined(options.fs) ? fs : options.fs(fs)
    })
  ).pipe(Layer.provide(MemoryFileSystem.layer))
  const exitCode = ChildProcessSpawner.ExitCode(P.isUndefined(options.code) ? 0 : options.code)
  const spawner = FileSystem.FileSystem.pipe(
    Effect.map((fs) =>
      ChildProcessSpawner.make(
        Effect.fnUntraced(function* (
          command: ChildProcess.Command
        ): Effect.fn.Return<ChildProcessSpawner.ChildProcessHandle, PlatformError.PlatformError> {
          if (options.spawnFails === true) return yield* fault
          if (isArchiveCreate(command)) {
            yield* fakeTar({ fs, args: commandArgs(command), expectedPath: options.expectedPath })
          }
          return ChildProcessSpawner.makeHandle({
            pid: ChildProcessSpawner.ProcessId(42),
            exitCode: Effect.succeed(exitCode),
            exitStatus: Effect.succeed<ChildProcessSpawner.ExitStatus>(Exited({ code: exitCode })),
            isRunning: Effect.succeed(false),
            kill: () => Effect.void,
            stdin: Sink.drain,
            stdout: Stream.empty,
            stderr: Stream.make(new TextEncoder().encode("tar complaint")),
            all: Stream.empty,
            getInputFd: () => Sink.drain,
            getOutputFd: () => Stream.empty,
            unref: Effect.succeed(Effect.void)
          })
        })
      )
    ),
    Layer.effect(ChildProcessSpawner.ChildProcessSpawner),
    Layer.provide(fsLayer)
  )
  const transfer: FileBlobTransfer = {
    uploadFile: dual(2, (_url: string, _file: string) => Effect.void),
    downloadToFile: dual(2, (_url: string, _file: string) => Effect.void)
  }
  return (options.azure === true ? ActionCache.layer : ActionCache.layerWith(transfer)).pipe(
    Layer.provideMerge(
      Layer.mergeAll(fsLayer, Path.layer, spawner, resultsEnv({ GITHUB_WORKSPACE: "/work", ...options.env }), rpc.fetch)
    )
  )
}

// One failing call: the fixture it runs against, the cache operation, and the reason it must fail with.
interface FailingCall {
  readonly name: string
  readonly options: Options
  readonly operation: (cache: ActionCache["Service"]) => Effect.Effect<void | O.Option<string>, ActionCacheError>
  readonly reason: ActionCacheReason
}

const failed = (call: FailingCall): void => {
  it.layer(fixture(call.options), { timeout: "30 seconds" })((it) => {
    it.effect(
      call.name,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void | O.Option<string>, ActionCache> {
        const cache = yield* ActionCache
        const error = yield* call.operation(cache).pipe(Effect.flip)
        assert.strictEqual(error.reason, call.reason)
        assert.strictEqual(error.key, "key")
      })
    )
  })
}

const save = (cache: ActionCache["Service"]) => cache.save(["a.txt"], "key")
const restore = (cache: ActionCache["Service"]) => cache.restore(["a.txt"], "key")

// The members a fixture may replace.
type Replaceable = Pick<FileSystem.FileSystem, "makeTempDirectory" | "readDirectory" | "stat" | "writeFileString">

// The memory file system with the given members replaced.
const withMember =
  (
    replace: (fs: FileSystem.FileSystem) => Partial<Replaceable>
  ): ((fs: FileSystem.FileSystem) => FileSystem.FileSystem) =>
  (fs) => {
    const replaced = replace(fs)
    return Struct.assign(fs, {
      makeTempDirectory: O.match(O.fromUndefinedOr(replaced.makeTempDirectory), {
        onNone: () => fs.makeTempDirectory,
        onSome: (member) => member
      }),
      readDirectory: O.match(O.fromUndefinedOr(replaced.readDirectory), {
        onNone: () => fs.readDirectory,
        onSome: (member) => member
      }),
      stat: O.match(O.fromUndefinedOr(replaced.stat), { onNone: () => fs.stat, onSome: (member) => member }),
      writeFileString: O.match(O.fromUndefinedOr(replaced.writeFileString), {
        onNone: () => fs.writeFileString,
        onSome: (member) => member
      })
    })
  }

describe("cache supplemental failure paths", () => {
  failed({
    name: "archive temp directory failure",
    options: { fs: withMember(() => ({ makeTempDirectory: () => Effect.fail(fault) })) },
    operation: save,
    reason: "ArchiveFailed"
  })
  failed({
    name: "manifest write failure",
    options: { fs: withMember(() => ({ writeFileString: () => Effect.fail(fault) })) },
    operation: save,
    reason: "ArchiveFailed"
  })
  failed({
    name: "selected path inspection failure",
    options: {
      fs: withMember((fs) => ({ stat: (path) => (path === "/work/a.txt" ? Effect.fail(fault) : fs.stat(path)) }))
    },
    operation: (cache) => cache.save(["/work/*.txt"], "key"),
    reason: "ArchiveFailed"
  })
  failed({
    name: "archive stat failure",
    options: {
      fs: withMember((fs) => ({
        stat: (path) => (Str.endsWith("cache.tar.gz")(path) ? Effect.fail(fault) : fs.stat(path))
      }))
    },
    operation: save,
    reason: "ArchiveFailed"
  })
  failed({
    name: "archive subprocess failure",
    options: { spawnFails: true },
    operation: save,
    reason: "ArchiveFailed"
  })
  failed({ name: "archive nonzero status", options: { code: 2 }, operation: save, reason: "ArchiveFailed" })
  failed({
    name: "Windows fatal extraction status",
    options: { code: 2, env: { RUNNER_OS: "Windows" } },
    operation: restore,
    reason: "ArchiveFailed"
  })
  failed({
    name: "enumeration failure",
    options: { fs: withMember(() => ({ readDirectory: () => Effect.fail(fault) })) },
    operation: (cache) => cache.save(["**/*.txt"], "key"),
    reason: "ArchiveFailed"
  })
  failed({
    name: "missing home expansion",
    options: { env: { HOME: "", USERPROFILE: "" } },
    operation: (cache) => cache.save(["~/a.txt"], "key"),
    reason: "ArchiveFailed"
  })
  failed({ name: "invalid glob", options: {}, operation: (cache) => cache.save(["["], "key"), reason: "ArchiveFailed" })
  for (const response of [() => jsonStatus({}, 403), () => json({ ok: false })]) {
    failed({
      name: "finalize refusal",
      options: { responses: { FinalizeCacheEntryUpload: response } },
      operation: save,
      reason: "Refused"
    })
  }
  it.layer(fixture({ env: { HOME: "", USERPROFILE: "/work" }, expectedPath: "/work/a.txt" }), {
    timeout: "30 seconds"
  })((it) => {
    it.effect(
      "USERPROFILE supplies the home fallback",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ActionCacheError, ActionCache> {
        const cache = yield* ActionCache
        yield* cache.save(["~/a.txt"], "key")
      })
    )
  })
  it.layer(fixture({ azure: true }), { timeout: "30 seconds" })((it) => {
    it.effect(
      "Azure failures retain typed transfer errors",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void | O.Option<string>, ActionCache> {
        const upload = vi.spyOn(BlockBlobClient.prototype, "uploadFile").mockRejectedValue(new Error("upload refused"))
        const download = vi
          .spyOn(BlobClient.prototype, "downloadToFile")
          .mockRejectedValue(new Error("download refused"))
        yield* Effect.acquireUseRelease(
          Effect.void,
          Effect.fnUntraced(function* (): Effect.fn.Return<void, void | O.Option<string>, ActionCache> {
            const cache = yield* ActionCache
            for (const operation of [save(cache), restore(cache)]) {
              const error = yield* operation.pipe(Effect.flip)
              assert.strictEqual(error.reason, "TransferFailed")
              assert.instanceOf(error.cause, BlobTransferError)
            }
            assert.lengthOf(upload.mock.calls, 1)
            assert.lengthOf(download.mock.calls, 1)
          }),
          () =>
            Effect.sync(() => {
              upload.mockRestore()
              download.mockRestore()
            })
        )
      })
    )
  })
  it.layer(fixture({ code: 1, env: { RUNNER_OS: "Windows" } }), { timeout: "30 seconds" })((it) => {
    it.effect(
      "Windows extraction tolerates warnings and returns primary key",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ActionCacheError, ActionCache> {
        const cache = yield* ActionCache
        const restored = yield* restore(cache)
        assertSome(restored, "key")
      })
    )
  })
})

it("error messages retain every reason and optional context", () => {
  for (const [reason, message] of [
    ["Misconfigured", "The Actions cache is not reachable from here"],
    ["Unreachable", "The Actions cache could not be reached"],
    ["Refused", "The Actions cache refused the request"],
    ["ArchiveFailed", "The cache archive could not be built or extracted"],
    ["TransferFailed", "The cache archive did not transfer"]
  ] as const) {
    assert.strictEqual(ActionCacheError.make({ reason }).message, message)
  }
  assert.strictEqual(
    ActionCacheError.make({ reason: "Refused", key: "key", status: 403, detail: "denied" }).message,
    'The Actions cache refused the request for "key" with status 403: denied'
  )
  assert.strictEqual(
    ActionCacheError.make({ reason: "ArchiveFailed", key: "key", stderr: "disk full" }).message,
    'The cache archive could not be built or extracted for "key": disk full'
  )
})

it.effect(
  "unstubbed saves die and identify their missing override",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
    const cause = yield* ActionCache.makeTest().save([], "key").pipe(Effect.sandbox, Effect.flip)
    const defect = Cause.squash(cause)
    assert.instanceOf(defect, UnstubbedMemberError)
    assert.include(defect.message, "save")
  })
)

it.layer(fixture({}), { timeout: "30 seconds" })((it) => {
  it.effect(
    "root wildcard folds descendants and repeated include roots",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ActionCacheError, ActionCache> {
      const cache = yield* ActionCache
      yield* cache.save(["/*", "/work", "/work/*", "/work/*.txt"], "key")
      const restored = yield* restore(cache)
      assertSome(restored, "key")
    })
  )
})

it.layer(fixture({ env: { GITHUB_WORKSPACE: "" } }), { timeout: "30 seconds" })((it) => {
  it.effect(
    "missing workspace falls back to the filesystem working directory",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ActionCacheError, ActionCache> {
      const cache = yield* ActionCache
      yield* cache.save(["/work/a.txt"], "key")
      const restored = yield* restore(cache)
      assertSome(restored, "key")
    })
  )
})

it.layer(fixture({ expectedPath: "/work" }), { timeout: "30 seconds" })((it) => {
  it.effect(
    "a literal ancestor covers its wildcard descendants with one recursive tar input",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ActionCacheError, ActionCache> {
      const cache = yield* ActionCache
      yield* cache.save(["/work", "/work/sub/*.txt"], "key")
      const restored = yield* restore(cache)
      assertSome(restored, "key")
    })
  )
})

it.layer(fixture({ expectedPath: "/" }), { timeout: "30 seconds" })((it) => {
  it.effect(
    "a filesystem-root candidate is kept and covers every other match",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ActionCacheError, ActionCache> {
      const cache = yield* ActionCache
      yield* cache.save(["/", "/work", "/work/a.txt"], "key")
      const restored = yield* restore(cache)
      assertSome(restored, "key")
    })
  )
})

it.layer(fixture({ env: { RUNNER_OS: "Windows" }, expectedPath: "/work/a.txt" }), { timeout: "5 seconds" })((it) => {
  it.effect(
    "Windows path normalization preserves the resolved manifest path",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ActionCacheError, ActionCache> {
      const cache = yield* ActionCache
      yield* cache.save(["/work/a.txt"], "windows-key")
    })
  )
})
