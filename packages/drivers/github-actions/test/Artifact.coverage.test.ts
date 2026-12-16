import { assert, describe, it, vi } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Sink from "effect/Sink"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { BlobClient, BlockBlobClient } from "@azure/storage-blob"

import type { ArtifactErrorReason } from "@beep/github-actions/Artifact"
import {
  Artifact,
  ArtifactError,
  ArtifactItem,
  ArtifactRef,
  DownloadResult,
  UploadResult
} from "@beep/github-actions/Artifact"
import type { FileBlobTransfer } from "@beep/github-actions/BlobTransfer"
import { BlobTransferError } from "@beep/github-actions/BlobTransfer"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"

import { commandArgs } from "./support/commandArgs.ts"
import { json, jsonStatus, resultsEnv, runtimeToken, twirpFetch } from "./support/results.ts"

const fault = PlatformError.badArgument({ module: "FileSystem", method: "test", description: "injected failure" })

const handlers = {
  ListArtifacts: () => json({ artifacts: [{ databaseId: "7", name: "logs", size: "4" }] }),
  CreateArtifact: () => json({ ok: true, signedUploadUrl: "https://blob.example/container/artifact?sig=test" }),
  FinalizeArtifact: () => json({ ok: true, artifactId: "7" }),
  GetSignedArtifactURL: () => json({ signedUrl: "https://blob.example/container/artifact?sig=test" }),
  DeleteArtifact: () => json({ ok: true })
}

interface FixtureOptions {
  readonly azure?: boolean
  readonly env?: Readonly<Record<string, string>>
  readonly fs?: (fs: FileSystem.FileSystem) => FileSystem.FileSystem
  readonly responses?: Parameters<typeof twirpFetch>[0]
  readonly spawnFails?: boolean
  readonly transferFails?: boolean
}

const fixture = (options: FixtureOptions) => {
  const rpc = twirpFetch({ ...handlers, ...options.responses })
  const mutate = options.fs
  const fsLayer = P.isUndefined(mutate)
    ? MemoryFileSystem.layer
    : FileSystem.FileSystem.pipe(
        Effect.map(mutate),
        Layer.effect(FileSystem.FileSystem),
        Layer.provide(MemoryFileSystem.layer)
      )
  const spawner = FileSystem.FileSystem.pipe(
    Effect.map((fs) =>
      ChildProcessSpawner.make(
        Effect.fnUntraced(function* (
          command: ChildProcess.Command
        ): Effect.fn.Return<ChildProcessSpawner.ChildProcessHandle, PlatformError.PlatformError> {
          if (options.spawnFails === true) {
            return yield* fault
          }
          if ("args" in command && command.command === "zip") {
            const zipped = command.pipe(commandArgs, A.get(2))
            const destination = yield* Effect.fromOption(zipped).pipe(Effect.orDie)
            yield* fs.writeFileString(destination, "archive bytes")
          }
          return ChildProcessSpawner.makeHandle({
            pid: ChildProcessSpawner.ProcessId(42),
            exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(0)),
            exitStatus: Effect.succeed<ChildProcessSpawner.ExitStatus>({
              _tag: "Exited",
              code: ChildProcessSpawner.ExitCode(0)
            }),
            isRunning: Effect.succeed(false),
            kill: () => Effect.void,
            stdin: Sink.drain,
            stdout: Stream.empty,
            stderr: Stream.empty,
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
  const artifact =
    options.azure === true
      ? Artifact.layer
      : FileSystem.FileSystem.pipe(
          Effect.map((fs) => {
            const transfer: FileBlobTransfer = {
              uploadFile: dual(2, (_url: string, _file: string) =>
                options.transferFails === true
                  ? Effect.fail(BlobTransferError.make({ reason: "UploadFailed" }))
                  : Effect.void
              ),
              downloadToFile: dual(2, (_url: string, destination: string) =>
                options.transferFails === true
                  ? Effect.fail(BlobTransferError.make({ reason: "DownloadFailed" }))
                  : fs
                      .writeFileString(destination, "archive bytes")
                      .pipe(Effect.mapError((cause) => BlobTransferError.make({ reason: "DownloadFailed", cause })))
              )
            }
            return Artifact.layerWith(transfer)
          }),
          Layer.unwrap
        )
  return artifact.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        fsLayer,
        Path.layer,
        spawner,
        resultsEnv({ ...options.env }),
        FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.Fetch)(rpc.fetch)))
      )
    )
  )
}

const upload = (artifact: Artifact["Service"]) => artifact.upload("logs", ["/work/a.txt"], "/work", {})

interface FailedCase<A> {
  readonly name: string
  readonly options: FixtureOptions
  readonly operation: (artifact: Artifact["Service"]) => Effect.Effect<A, ArtifactError>
  readonly reason: ArtifactErrorReason
  readonly detail?: string
}

const failed = <A>(spec: FailedCase<A>): void => {
  it.layer(fixture(spec.options), { timeout: "30 seconds" })((it) => {
    it.effect(
      spec.name,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Artifact> {
        const artifact = yield* Artifact
        const error = yield* Effect.flip(spec.operation(artifact))
        assert.strictEqual(error.reason, spec.reason)
        if (P.isString(spec.detail)) {
          assert.include(error.message, spec.detail)
        }
      })
    )
  })
}

describe("Artifact uncovered protocol outcomes", () => {
  failed({
    name: "invalid token scopes name the misconfiguration",
    options: { env: { ACTIONS_RUNTIME_TOKEN: runtimeToken("other:scope") } },
    operation: (a) => a.list,
    reason: "Misconfigured"
  })
  failed({
    name: "malformed Twirp bodies retain the Unreachable failure",
    options: { responses: { ListArtifacts: () => new Response("not json") } },
    operation: (a) => a.list,
    reason: "Unreachable"
  })
  for (const response of [() => jsonStatus({}, 409), () => json({ ok: false })]) {
    failed({
      name: "create refusal terminates upload",
      options: { responses: { CreateArtifact: response } },
      operation: upload,
      reason: "Refused",
      detail: "already exists"
    })
    failed({
      name: "finalize refusal terminates upload",
      options: { responses: { FinalizeArtifact: response } },
      operation: upload,
      reason: "Refused",
      detail: "did not confirm"
    })
    failed({
      name: "remove refusal terminates removal",
      options: { responses: { DeleteArtifact: response } },
      operation: (a) => a.remove("logs"),
      reason: "Refused",
      detail: "did not confirm"
    })
    failed({
      name: "signed URL refusal terminates download",
      options: { responses: { GetSignedArtifactURL: response } },
      operation: (a) => a.download(7, {}),
      reason: "Refused",
      detail: "no url"
    })
  }
  failed({
    name: "successful create without URL is refused",
    options: { responses: { CreateArtifact: () => json({ ok: true }) } },
    operation: upload,
    reason: "Refused",
    detail: "no upload url"
  })
  failed({
    name: "upload transfer errors stay typed",
    options: { transferFails: true },
    operation: upload,
    reason: "TransferFailed"
  })
  failed({
    name: "download transfer errors stay typed",
    options: { transferFails: true },
    operation: (a) => a.download(7, {}),
    reason: "TransferFailed"
  })
  failed({
    name: "spawn failure preserves the archive failure",
    options: { spawnFails: true },
    operation: upload,
    reason: "ArchiveFailed"
  })
  failed({
    name: "scratch creation failure stays typed",
    options: { fs: (fs) => Struct.assign(fs, { makeTempDirectory: () => Effect.fail(fault) }) },
    operation: upload,
    reason: "ArchiveFailed"
  })
  failed({
    name: "default download directory failure stays typed",
    options: { fs: (fs) => Struct.assign(fs, { makeTempDirectory: () => Effect.fail(fault) }) },
    operation: (a) => a.download(7, {}),
    reason: "ArchiveFailed"
  })
  failed({
    name: "explicit download directory failure stays typed",
    options: { fs: (fs) => Struct.assign(fs, { makeDirectory: () => Effect.fail(fault) }) },
    operation: (a) => a.download(7, { path: "/out" }),
    reason: "ArchiveFailed"
  })
  failed({
    name: "Windows manifest write failure stays typed",
    options: {
      env: { RUNNER_OS: "Windows" },
      fs: (fs) => Struct.assign(fs, { writeFileString: () => Effect.fail(fault) })
    },
    operation: upload,
    reason: "ArchiveFailed"
  })
  failed({
    name: "packed file stat failure stays typed",
    options: { fs: (fs) => Struct.assign(fs, { stat: () => Effect.fail(fault) }) },
    operation: upload,
    reason: "ArchiveFailed"
  })
  failed({
    name: "packed file digest stream failure stays typed",
    options: { fs: (fs) => Struct.assign(fs, { stream: () => Stream.fail(fault) }) },
    operation: upload,
    reason: "ArchiveFailed"
  })

  for (const [response, expected] of [
    [() => jsonStatus({}, 409), []],
    [() => json({}), []],
    [() => json({ artifacts: [{}] }), [{ id: 0, name: "", size: 0 }]]
  ] as const) {
    it.layer(fixture({ responses: { ListArtifacts: response } }), { timeout: "30 seconds" })((it) => {
      it.effect(
        "list handles conflicts, missing rows and row defaults",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Artifact> {
          const list = yield* (yield* Artifact).list
          assert.deepStrictEqual(
            list,
            A.map(expected, (item) => ArtifactItem.make(item))
          )
        })
      )
    })
  }
  it.layer(fixture({ responses: { FinalizeArtifact: () => json({ ok: true }) } }), { timeout: "30 seconds" })((it) => {
    it.effect(
      "finalize defaults a missing id and remove uses the listed id",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Artifact> {
        const artifact = yield* Artifact
        assert.strictEqual((yield* upload(artifact)).id, 0)
        const removed = yield* artifact.remove("logs")
        assert.deepStrictEqual(removed, ArtifactRef.make({ id: 7 }))
        const got = yield* artifact.get("absent")
        assertNone(got)
        const downloaded = yield* artifact.download(7, {})
        assert.include(downloaded.downloadPath, "effected-artifact-download-")
      })
    )
  })
  it.layer(
    fixture({
      responses: {
        FinalizeArtifact: (body) => {
          assert.strictEqual(body.expiresAt, "1970-01-08T00:00:00.000Z")
          return json({ ok: true, artifactId: "7" })
        }
      }
    }),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "positive retention and explicit compression upload and explicit paths download",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Artifact> {
        const artifact = yield* Artifact
        const upload3 = yield* artifact.upload("logs", ["/work/a.txt"], "/work", {
          retentionDays: 7,
          compressionLevel: 3
        })
        assert.deepStrictEqual(upload3, UploadResult.make({ id: 7, size: 13 }))
        const download4 = yield* artifact.download(7, { path: "/out" })
        assert.deepStrictEqual(download4, DownloadResult.make({ downloadPath: "/out" }))
      })
    )
  })
  it.layer(fixture({ azure: true }), { timeout: "30 seconds" })((it) => {
    it.effect(
      "Azure rejections are mapped for both live transfer operations",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Artifact> {
        const uploadSpy = vi.spyOn(BlockBlobClient.prototype, "uploadFile").mockRejectedValue("upload refused")
        const downloadSpy = vi.spyOn(BlobClient.prototype, "downloadToFile").mockRejectedValue("download refused")
        const exercise = Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          UploadResult | DownloadResult,
          Artifact
        > {
          const artifact = yield* Artifact
          assert.strictEqual((yield* Effect.flip(upload(artifact))).reason, "TransferFailed")
          assert.strictEqual((yield* Effect.flip(artifact.download(7, {}))).reason, "TransferFailed")
          assert.strictEqual(uploadSpy.mock.calls.length, 1)
          assert.strictEqual(downloadSpy.mock.calls.length, 1)
        })
        yield* Effect.acquireUseRelease(Effect.void, exercise, () =>
          Effect.sync(() => {
            uploadSpy.mockRestore()
            downloadSpy.mockRestore()
          })
        )
      })
    )
  })
})

it.effect(
  "unstubbed artifact members die and supplied members take precedence",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
    const artifact = Artifact.makeTest()
    const effects: ReadonlyArray<Effect.Effect<unknown, ArtifactError>> = [
      artifact.list,
      artifact.upload("x", [], "/", {}),
      artifact.get("x"),
      artifact.download(1, {}),
      artifact.remove("x")
    ]
    for (const effect of effects) {
      const exit = yield* Effect.exit(effect)
      assert.isTrue(Exit.hasDies(exit), "an unstubbed member dies")
    }
    const list5 = yield* Artifact.makeTest({ list: Effect.succeed([]) }).list
    assert.deepStrictEqual(list5, [])
  })
)

it.effect("ArtifactError renders each reason and optional context", () =>
  Effect.sync(() => {
    const messages = [
      ["Misconfigured", "The artifact service is not reachable from here"],
      ["Unreachable", "The artifact service could not be reached"],
      ["Refused", "The artifact service refused"],
      ["NotFound", "No artifact exists in this run"],
      ["ArchiveFailed", "The artifact archive could not be built or extracted"],
      ["TransferFailed", "The artifact archive did not transfer"],
      ["InvalidOptions", "The artifact call cannot be made as asked"]
    ] as const
    for (const [reason, message] of messages) {
      assert.strictEqual(ArtifactError.make({ reason }).message, message)
    }
    assert.strictEqual(
      ArtifactError.make({ reason: "Refused", artifact: "logs", status: 403, detail: "denied" }).message,
      'The artifact service refused "logs" with status 403: denied'
    )
    assert.strictEqual(
      ArtifactError.make({ reason: "ArchiveFailed", artifact: "logs", stderr: "disk full" }).message,
      'The artifact archive could not be built or extracted "logs": disk full'
    )
  })
)
