import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import { dual, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Sink from "effect/Sink"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import {
  Artifact,
  ArtifactError,
  ArtifactRef,
  DownloadOptions,
  DownloadResult,
  UploadOptions,
  UploadResult
} from "@beep/github-actions/Artifact"
import type { FileBlobTransfer } from "@beep/github-actions/BlobTransfer"
import { BlobTransferError } from "@beep/github-actions/BlobTransfer"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

import { $I } from "../src/internal/identity.ts"
import { UnstubbedMemberError } from "../src/internal/testDouble.ts"
import { commandArgs } from "./support/commandArgs.ts"
import { nativePlatform } from "./support/host.ts"
import type { Rpc } from "./support/results.ts"
import { json, resultsEnv, runtimeToken, twirpFetch } from "./support/results.ts"

const QuotedPath = S.fromJsonString(S.String).pipe(
  $I.annotate("ArtifactTestQuotedPath", { description: "A path written as a JSON string, as an error quotes it." })
)

type ProtocolR = Artifact | FileSystem.FileSystem | Path.Path | Scope.Scope

type LiveR = ProtocolR | Digest.Digest

type TransferFor = (fs: FileSystem.FileSystem) => FileBlobTransfer

interface FileTransfer {
  readonly blobs: MutableHashMap.MutableHashMap<string, Uint8Array>
  readonly transfer: TransferFor
}

const fileTransfer = (): FileTransfer => {
  const blobs = MutableHashMap.empty<string, Uint8Array>()
  const transfer = (fs: FileSystem.FileSystem): FileBlobTransfer => ({
    uploadFile: dual(2, (url: string, file: string) =>
      fs.readFile(file).pipe(
        Effect.tap((bytes) => Effect.sync(() => MutableHashMap.set(blobs, url, bytes))),
        Effect.asVoid,
        Effect.mapError((cause) => BlobTransferError.make({ reason: "UploadFailed", cause }))
      )
    ),
    downloadToFile: dual(2, (url: string, file: string) =>
      Effect.suspend(() =>
        O.match(MutableHashMap.get(blobs, url), {
          onNone: () =>
            Effect.fail(BlobTransferError.make({ reason: "DownloadFailed", cause: `nothing was uploaded to ${url}` })),
          onSome: (found) =>
            fs
              .writeFile(file, found)
              .pipe(Effect.mapError((cause) => BlobTransferError.make({ reason: "DownloadFailed", cause })))
        })
      )
    )
  })
  return { blobs, transfer }
}

const artifactLayer = (transfer: TransferFor) =>
  Layer.unwrap(Effect.map(FileSystem.FileSystem, (fs) => Artifact.layerWith(transfer(fs))))

interface Setup {
  readonly fetch: typeof globalThis.fetch
  readonly transfer: TransferFor
  readonly env: Readonly<Record<string, string>>
}

const live = (setup: Setup) =>
  artifactLayer(setup.transfer).pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        resultsEnv(setup.env),
        nativePlatform,
        FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.Fetch)(setup.fetch)))
      )
    )
  )

const noSpawner = Layer.mock(ChildProcessSpawner.ChildProcessSpawner, {})

const protocol = (setup: Setup & { readonly spawner: Layer.Layer<ChildProcessSpawner.ChildProcessSpawner> }) =>
  artifactLayer(setup.transfer).pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        resultsEnv(setup.env),
        MemoryFileSystem.layer,
        Path.layer,
        setup.spawner,
        FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.Fetch)(setup.fetch)))
      )
    )
  )

const fakeZipSpawner = Layer.effect(
  ChildProcessSpawner.ChildProcessSpawner,
  Effect.map(FileSystem.FileSystem, (fs) =>
    ChildProcessSpawner.make(
      Effect.fnUntraced(function* (
        command: ChildProcess.Command
      ): Effect.fn.Return<ChildProcessSpawner.ChildProcessHandle, PlatformError.PlatformError> {
        const destination = yield* Effect.fromOption(
          "args" in command ? A.get(commandArgs(command), 2) : O.none<string>()
        ).pipe(Effect.orDie)
        yield* fs.writeFileString(destination, "archive bytes").pipe(Effect.orDie)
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
  )
).pipe(Layer.provide(MemoryFileSystem.layer))

const uploadable = {
  CreateArtifact: () => json({ ok: true, signedUploadUrl: "https://blob.example/artifact?sig=abc" }),
  FinalizeArtifact: () => json({ ok: true, artifactId: "4242" })
}

const MALFORMED_ID_CASES = A.flatMap(["artifactId", "artifact_id"], (idField) =>
  A.flatMap(["not-a-number", "Infinity", "1e309"], (malformed) =>
    A.map(["FinalizeArtifact", "DeleteArtifact"] as const, (method) => ({ idField, malformed, method }))
  )
)

const MALFORMED_ID_CALL = {
  FinalizeArtifact: (artifacts: Artifact["Service"]): Effect.Effect<void, ArtifactError> =>
    Effect.asVoid(artifacts.upload("logs", ["/work/a.txt"], "/work", {})),
  DeleteArtifact: (artifacts: Artifact["Service"]): Effect.Effect<void, ArtifactError> =>
    Effect.asVoid(artifacts.remove("logs"))
}

const MALFORMED_ID_METHODS = {
  FinalizeArtifact: ["CreateArtifact", "FinalizeArtifact"],
  DeleteArtifact: ["ListArtifacts", "DeleteArtifact"]
}

const finalizeCall = (calls: ReadonlyArray<Rpc>): O.Option<Rpc> =>
  A.findFirst(calls, (call) => call.method === "FinalizeArtifact")

const textOf = (value: O.Option<string>): string => A.join(A.getSomes([value]), "")

const captured = (match: RegExpExecArray | null): string =>
  textOf(O.flatMap(O.fromNullishOr(match), (groups) => A.get(groups, 1)))

describe("Artifact", () => {
  it.effect(
    "option and result schemas preserve plain objects and reject explicit undefined fields",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      for (const options of [
        {},
        { retentionDays: 7, compressionLevel: 4.9 },
        { retentionDays: -1, compressionLevel: 12 }
      ]) {
        const plain: UploadOptions.Encoded = options
        const value1 = yield* S.decodeEffect(UploadOptions)(plain)
        assert.deepStrictEqual(value1, plain)
      }
      assert.isFalse(
        S.is(UploadOptions)({ retentionDays: undefined }),
        "exact optional keys: an absent option is omitted, never undefined"
      )
      assert.isFalse(S.is(UploadOptions)({ compressionLevel: undefined }))
      assert.isFalse(S.is(DownloadOptions)({ path: undefined }))
      for (const options of [{}, { path: "/out" }]) {
        const plain: DownloadOptions.Encoded = options
        const value2 = yield* S.decodeEffect(DownloadOptions)(plain)
        assert.deepStrictEqual(value2, plain)
      }
      const result: DownloadResult.Encoded = { downloadPath: "/out" }
      const value3 = yield* S.decodeEffect(DownloadResult)(result)
      assert.deepStrictEqual(value3, result)
      assert.isFalse(S.is(UploadOptions)({ retentionDays: Number.POSITIVE_INFINITY }))
      assert.isFalse(S.is(UploadOptions)({ compressionLevel: Number.NaN }))
      assert.isFalse(S.is(DownloadOptions)({ path: 1 }))
      assert.isFalse(S.is(DownloadResult)({}))
      assert.isFalse(S.is(DownloadResult)({ downloadPath: undefined }))
    })
  )

  {
    let scratches = 0
    let archives = 0
    let transfers = 0
    const fsLayer = Layer.effect(
      FileSystem.FileSystem,
      Effect.map(FileSystem.FileSystem, (fs) =>
        Struct.assign(fs, {
          makeTempDirectory: Effect.fnUntraced(function* (
            ...args: Parameters<typeof fs.makeTempDirectory>
          ): Effect.fn.Return<string, PlatformError.PlatformError> {
            scratches += 1
            return yield* fs.makeTempDirectory(...args)
          })
        })
      )
    ).pipe(Layer.provide(MemoryFileSystem.layer))
    const spawner = Layer.mock(ChildProcessSpawner.ChildProcessSpawner, {
      spawn: Effect.fnUntraced(function* (): Effect.fn.Return<never> {
        archives += 1
        return yield* Effect.die(UnstubbedMemberError.make({ message: "invalid options reached the archiver" }))
      })
    })
    const transfer: FileBlobTransfer = {
      uploadFile: dual(2, (_url: string, _file: string) =>
        Effect.sync(() => {
          transfers += 1
        })
      ),
      downloadToFile: dual(2, (_url: string, _file: string) =>
        Effect.sync(() => {
          transfers += 1
        })
      )
    }
    const { calls, fetch } = twirpFetch(uploadable)
    const layer = Artifact.layerWith(transfer).pipe(
      Layer.provideMerge(
        Layer.mergeAll(
          resultsEnv({}),
          fsLayer,
          Path.layer,
          spawner,
          FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.Fetch)(fetch)))
        )
      )
    )
    it.layer(layer, { timeout: "30 seconds" })((it) => {
      for (const [label, options] of [
        ["NaN retention", { retentionDays: Number.NaN }],
        ["infinite retention", { retentionDays: Number.POSITIVE_INFINITY }],
        ["negative infinite retention", { retentionDays: Number.NEGATIVE_INFINITY }],
        ["finite expiration overflow", { retentionDays: 1e20 }],
        ["finite arithmetic overflow", { retentionDays: Number.MAX_VALUE }],
        ["NaN compression", { compressionLevel: Number.NaN }]
      ] as const) {
        it.effect(
          `refuses ${label} before scratch, archive, RPC or transfer`,
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Artifact> {
            const artifacts = yield* Artifact
            const error = yield* Effect.flip(artifacts.upload("logs", ["/work/a.txt"], "/work", options))
            assert.instanceOf(error, ArtifactError)
            assert.strictEqual(error.reason, "InvalidOptions")
            assert.strictEqual(error.artifact, "logs")
            assert.strictEqual(scratches, 0)
            assert.strictEqual(archives, 0)
            assert.strictEqual(transfers, 0)
            assert.lengthOf(calls, 0)
          })
        )
      }
    })
  }

  {
    const { transfer } = fileTransfer()
    const { calls, fetch } = twirpFetch(uploadable)
    it.layer(protocol({ fetch, transfer, env: {}, spawner: fakeZipSpawner }), { timeout: "30 seconds" })((it) => {
      it.effect(
        "preserves valid retention, omitted expiry and infinity compression acceptance",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Artifact> {
          const artifacts = yield* Artifact
          const now = yield* Clock.currentTimeMillis
          yield* artifacts.upload("retained", ["/work/a.txt"], "/work", { retentionDays: 7 })
          assertSome(
            O.map(finalizeCall(calls), (call) => call.body.expiresAt),
            DateTime.formatIso(DateTime.makeUnsafe(now + 7 * 86_400_000))
          )
          for (const compressionLevel of [12, -3, 4.9, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
            yield* artifacts.upload("default", ["/work/a.txt"], "/work", { compressionLevel })
          }
          for (const call of A.filter(
            calls,
            (call) => call.method === "FinalizeArtifact" && call.body.name === "default"
          )) {
            assert.notProperty(call.body, "expiresAt")
          }
        })
      )
    })
  }

  for (const { idField, malformed, method } of MALFORMED_ID_CASES) {
    const { transfer } = fileTransfer()
    const { calls, fetch } = twirpFetch({
      ...uploadable,
      ListArtifacts: () => json({ artifacts: [{ databaseId: "11", name: "logs", size: "1" }] }),
      [method]: () => json({ ok: true, [idField]: malformed })
    })
    it.layer(protocol({ fetch, transfer, env: {}, spawner: fakeZipSpawner }), { timeout: "10 seconds" })((it) => {
      it.effect(
        `rejects malformed ${idField} ${malformed} from ${method}`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Artifact> {
          const artifacts = yield* Artifact
          const error = yield* Effect.flip(MALFORMED_ID_CALL[method](artifacts))
          assert.instanceOf(error, ArtifactError)
          assert.strictEqual(error.reason, "Unreachable")
          assert.strictEqual(error.artifact, "logs")
          assert.strictEqual(error.detail, `${method} did not answer with a Twirp body`)
          assert.instanceOf(error.cause, S.SchemaError)
          assert.deepStrictEqual(
            A.map(calls, (call) => call.method),
            MALFORMED_ID_METHODS[method],
            "the malformed id stops each call right after the RPC that answered it"
          )
        })
      )
    })
  }

  {
    const { transfer } = fileTransfer()
    const { fetch } = twirpFetch({
      ...uploadable,
      FinalizeArtifact: () => json({ ok: true }),
      ListArtifacts: () => json({ artifacts: [{ databaseId: "11", name: "logs", size: "1" }] }),
      DeleteArtifact: () => json({ ok: true })
    })
    it.layer(protocol({ fetch, transfer, env: {}, spawner: fakeZipSpawner }), { timeout: "10 seconds" })((it) => {
      it.effect(
        "preserves missing-id defaults at finalize and remove boundaries",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Artifact> {
          const artifacts = yield* Artifact
          const upload4 = yield* artifacts.upload("logs", ["/work/a.txt"], "/work", {})
          assert.deepStrictEqual(upload4, UploadResult.make({ id: 0, size: 13 }))
          const removed = yield* artifacts.remove("logs")
          assert.deepStrictEqual(removed, ArtifactRef.make({ id: 11 }))
        })
      )
    })
  }

  {
    const { blobs, transfer } = fileTransfer()
    const { calls, fetch } = twirpFetch(uploadable)
    it.layer(live({ fetch, transfer, env: {} }), { timeout: "30 seconds" })((it) => {
      it.effect(
        "uploads a real zip, and finalizes against the bytes it uploaded",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, LiveR> {
          const fs = yield* FileSystem.FileSystem
          const { join } = yield* Path.Path
          const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-artifact-test-" })
          yield* fs.makeDirectory(join(root, "nested"), { recursive: true })
          yield* fs.writeFileString(join(root, "nested", "log.txt"), "build output")

          const result = yield* Effect.flatMap(Artifact, (artifacts) =>
            artifacts.upload("logs", [join(root, "nested", "log.txt")], root, {})
          )

          const uploaded = yield* Effect.fromOption(MutableHashMap.get(blobs, "https://blob.example/artifact?sig=abc"))
          assert.deepStrictEqual(
            A.fromIterable(uploaded.subarray(0, 4)),
            [0x50, 0x4b, 0x03, 0x04],
            "PK\\x03\\x04: what was uploaded is a zip, not a description of one"
          )

          const create = yield* Effect.fromOption(A.findFirst(calls, (call) => call.method === "CreateArtifact"))
          assert.strictEqual(
            create.body.version,
            7,
            "the protocol version is 7, unrelated to upload-artifact@v4; the obvious guess 4 is a rejected create"
          )
          assert.strictEqual(create.body.mimeType, "application/zip")

          const finalize = yield* Effect.fromOption(finalizeCall(calls))
          const digest1 = yield* (yield* Digest.Digest).digest(Digest.sha256, uploaded)
          assert.strictEqual(
            finalize.body.hash,
            `sha256:${Buffer.from(digest1).toString("hex")}`,
            "the digest is over the stored zip; any other hash finalizes, then the backend refuses to serve it"
          )
          assert.strictEqual(finalize.body.size, String(uploaded.byteLength))
          assert.strictEqual(result.id, 4242)
          assert.strictEqual(result.size, uploaded.byteLength)
        })
      )
    })
  }

  {
    const { transfer } = fileTransfer()
    const { fetch } = twirpFetch({
      ...uploadable,
      ListArtifacts: () => json({ artifacts: [{ databaseId: "4242", name: "logs", size: "10" }] }),
      GetSignedArtifactURL: () => json({ signedUrl: "https://blob.example/artifact?sig=abc" })
    })
    it.layer(live({ fetch, transfer, env: {} }), { timeout: "30 seconds" })((it) => {
      it.effect(
        "stores entries relative to the root directory, so a download rebuilds the layout",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, LiveR> {
          const fs = yield* FileSystem.FileSystem
          const { join } = yield* Path.Path
          const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-artifact-test-" })
          yield* fs.makeDirectory(join(root, "src", "deep"), { recursive: true })
          yield* fs.writeFileString(join(root, "src", "deep", "file.txt"), "contents")

          const destination = join(root, "out")

          const artifacts = yield* Artifact
          yield* artifacts.upload("logs", [join(root, "src", "deep", "file.txt")], root, {})
          yield* artifacts.download(4242, { path: destination })

          const readFileString6 = yield* fs.readFileString(join(destination, "src", "deep", "file.txt"))
          assert.strictEqual(
            readFileString6,
            "contents",
            "absolute zip paths would extract under a runner-named tree such as out/private/var/folders/…"
          )
        })
      )
    })
  }

  {
    const { transfer } = fileTransfer()
    const { calls, fetch } = twirpFetch({ ListArtifacts: () => json({ artifacts: [] }) })
    it.layer(protocol({ fetch, transfer, env: {}, spawner: noSpawner }), { timeout: "30 seconds" })((it) => {
      it.effect(
        "scopes every call to the run and job in the runtime token",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Artifact> {
          yield* Effect.flatMap(Artifact, (artifacts) => artifacts.list)
          assert.strictEqual(
            calls[0]?.body.workflowRunBackendId,
            "run-1",
            "unscoped, the backend answers about another job or refuses; the ids live inside the credential"
          )
          assert.strictEqual(calls[0]?.body.workflowJobRunBackendId, "job-1")
        })
      )
    })
  }

  {
    const { transfer } = fileTransfer()
    const { calls, fetch } = twirpFetch({})
    it.layer(
      protocol({
        fetch,
        transfer,
        env: { ACTIONS_RUNTIME_TOKEN: runtimeToken("Actions.Uploads:x") },
        spawner: noSpawner
      }),
      {
        timeout: "30 seconds"
      }
    )((it) => {
      it.effect(
        "reports a runtime token with no Actions.Results scope as a misconfiguration",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Artifact> {
          const error = yield* Effect.flip(Effect.flatMap(Artifact, (artifacts) => artifacts.list))
          assert.instanceOf(error, ArtifactError)
          assert.strictEqual(error.reason, "Misconfigured")
          assert.include(error.message, "Actions.Results")
          assert.lengthOf(calls, 0)
        })
      )
    })
  }

  {
    const { transfer } = fileTransfer()
    const { fetch } = twirpFetch({
      ListArtifacts: () =>
        json({
          artifacts: [
            { databaseId: "1", name: "camel", size: "10", createdAt: "2026-01-01T00:00:00Z" },
            { database_id: "2", name: "snake", size: "20", created_at: "2026-01-02T00:00:00Z" }
          ]
        })
    })
    it.layer(protocol({ fetch, transfer, env: {}, spawner: noSpawner }), { timeout: "30 seconds" })((it) => {
      it.effect(
        "reads a listing under either field spelling",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Artifact> {
          const items = yield* Effect.flatMap(Artifact, (artifacts) => artifacts.list)
          assert.deepStrictEqual(
            A.map(items, (item) => [item.id, item.name, item.size, item.createdAt]),
            [
              [1, "camel", 10, "2026-01-01T00:00:00Z"],
              [2, "snake", 20, "2026-01-02T00:00:00Z"]
            ]
          )
        })
      )
    })
  }

  for (const idField of ["databaseId", "database_id"]) {
    for (const numericField of [idField, "size"]) {
      for (const malformed of ["not-a-number", "Infinity", "1e309"]) {
        {
          const { transfer } = fileTransfer()
          const { calls, fetch } = twirpFetch({
            ListArtifacts: () =>
              json({
                artifacts: [
                  { [idField]: "1", name: "valid", size: "10" },
                  { [idField]: "2", name: "broken", size: "20", [numericField]: malformed }
                ]
              })
          })
          it.layer(protocol({ fetch, transfer, env: {}, spawner: noSpawner }), { timeout: "30 seconds" })((it) => {
            it.effect(
              `rejects malformed ${numericField} ${malformed} in a ${idField} listing`,
              Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Artifact> {
                const error = yield* Effect.flip(Effect.flatMap(Artifact, (artifacts) => artifacts.list))
                assert.instanceOf(error, ArtifactError)
                assert.strictEqual(error.reason, "Unreachable")
                assert.strictEqual(error.artifact, "*")
                assert.strictEqual(error.detail, "ListArtifacts did not answer with a Twirp body")
                assert.instanceOf(error.cause, S.SchemaError)
                assert.lengthOf(calls, 1)
              })
            )
          })
        }
      }
    }
  }

  {
    const { transfer } = fileTransfer()
    const { fetch } = twirpFetch({
      ListArtifacts: () => json({ artifacts: [{ databaseId: "7", name: "logs", size: "3" }] })
    })
    const layer = protocol({ fetch, transfer, env: {}, spawner: noSpawner })
    it.layer(layer, { timeout: "30 seconds" })((it) => {
      it.effect(
        "finds one by name, and reports an absent one as nothing, not a failure, as a cache miss does",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Artifact> {
          const found = yield* Effect.flatMap(Artifact, (artifacts) => artifacts.get("logs"))
          assertSome(
            O.map(found, (artifact) => artifact.id),
            7
          )
          const flatMap7 = yield* Effect.flatMap(Artifact, (artifacts) => artifacts.get("other"))
          assertNone(flatMap7)
        })
      )
    })
  }

  {
    const { transfer } = fileTransfer()
    const { fetch } = twirpFetch({ CreateArtifact: () => new Response(null, { status: 409 }) })
    it.layer(live({ fetch, transfer, env: {} }), { timeout: "30 seconds" })((it) => {
      it.effect(
        "refuses a duplicate name, because a run holds one artifact per name",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, LiveR> {
          const fs = yield* FileSystem.FileSystem
          const { join } = yield* Path.Path
          const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-artifact-test-" })
          yield* fs.writeFileString(join(root, "a.txt"), "x")

          const error = yield* Effect.flip(
            Effect.flatMap(Artifact, (artifacts) => artifacts.upload("logs", [join(root, "a.txt")], root, {}))
          )
          assert.strictEqual(
            error.reason,
            "Refused",
            "unlike a cache conflict, a second artifact under one name is a mistake the caller must see"
          )
        })
      )
    })
  }

  {
    const { transfer } = fileTransfer()
    const { calls, fetch } = twirpFetch({})
    const layer = protocol({ fetch, transfer, env: {}, spawner: noSpawner })
    it.layer(layer, { timeout: "30 seconds" })((it) => {
      it.effect(
        "refuses an impossible retention, and an empty file list, without asking the backend",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ProtocolR> {
          const fs = yield* FileSystem.FileSystem
          const { join } = yield* Path.Path
          const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-artifact-test-" })
          yield* fs.writeFileString(join(root, "a.txt"), "x")

          const retention = yield* Effect.flip(
            Effect.flatMap(Artifact, (artifacts) =>
              artifacts.upload("logs", [join(root, "a.txt")], root, { retentionDays: 0 })
            )
          )
          assert.strictEqual(retention.reason, "InvalidOptions")

          const empty = yield* Effect.flip(
            Effect.flatMap(Artifact, (artifacts) => artifacts.upload("logs", [], root, {}))
          )
          assert.strictEqual(empty.reason, "InvalidOptions")
          assert.lengthOf(calls, 0, "neither reserved a name for an upload that will never happen")
        })
      )
    })
  }

  {
    const { transfer } = fileTransfer()
    const { calls, fetch } = twirpFetch({})
    it.layer(protocol({ fetch, transfer, env: {}, spawner: noSpawner }), { timeout: "30 seconds" })((it) => {
      it.effect(
        "refuses a file path holding a line break on every platform, naming it, before anything is written",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ProtocolR> {
          const fs = yield* FileSystem.FileSystem
          const { join } = yield* Path.Path
          const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-artifact-test-" })
          const broken = join(root, "a\nb.txt")
          yield* fs.writeFileString(broken, "x")

          const error = yield* Effect.flip(
            Effect.flatMap(Artifact, (artifacts) => artifacts.upload("logs", [broken], root, {}))
          )
          assert.strictEqual(
            error.reason,
            "InvalidOptions",
            "the Windows list is one path per line, and POSIX refuses too so no runner passes what another fails"
          )
          assert.include(error.message, Result.getOrThrowWith(S.encodeResult(QuotedPath)("a\nb.txt"), identity))
          assert.lengthOf(calls, 0)
        })
      )
    })
  }

  {
    const { transfer } = fileTransfer()
    const { calls, fetch } = twirpFetch({})
    const spawns: Array<{
      readonly command: string
      readonly args: ReadonlyArray<string>
      readonly manifest: Buffer
    }> = []
    const spy = Layer.effect(
      ChildProcessSpawner.ChildProcessSpawner,
      Effect.map(FileSystem.FileSystem, (fs) =>
        ChildProcessSpawner.make(
          Effect.fnUntraced(function* (
            command: ChildProcess.Command
          ): Effect.fn.Return<ChildProcessSpawner.ChildProcessHandle, PlatformError.PlatformError> {
            if ("args" in command) {
              const args = commandArgs(command)
              const script = textOf(A.get(args, 3))
              const manifestPath = captured(/ReadAllLines\('([^']*)'\)/.exec(script))
              const readFile2 = yield* fs.readFile(manifestPath)
              spawns.push({
                command: command.command,
                args,
                manifest: Buffer.from(readFile2)
              })
            }
            const bytes = new TextEncoder().encode("System.IO.IOException: disk full")
            return ChildProcessSpawner.makeHandle({
              pid: ChildProcessSpawner.ProcessId(4321),
              exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(1)),
              exitStatus: Effect.succeed<ChildProcessSpawner.ExitStatus>({
                _tag: "Exited",
                code: ChildProcessSpawner.ExitCode(1)
              }),
              isRunning: Effect.succeed(false),
              kill: () => Effect.void,
              stdin: Sink.drain,
              stdout: Stream.empty,
              stderr: Stream.fromIterable([bytes]),
              all: Stream.fromIterable([bytes]),
              getInputFd: () => Sink.drain,
              getOutputFd: () => Stream.empty,
              unref: Effect.succeed(Effect.void)
            })
          })
        )
      )
    )
    const layer = artifactLayer(transfer).pipe(
      Layer.provide(spy),
      Layer.provideMerge(
        Layer.mergeAll(
          resultsEnv({ RUNNER_OS: "Windows" }),
          nativePlatform,
          FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.Fetch)(fetch)))
        )
      )
    )
    it.layer(layer, { timeout: "30 seconds" })((it) => {
      it.effect(
        "Windows: writes the manifest beside the zip, BOM-free, before spawning the constant-size script",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, LiveR> {
          const fs = yield* FileSystem.FileSystem
          const { join, dirname, basename } = yield* Path.Path
          const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-artifact-test-" })
          yield* fs.makeDirectory(join(root, "dir"), { recursive: true })
          yield* fs.writeFileString(join(root, "a.txt"), "a")
          yield* fs.writeFileString(join(root, "dir", "b.txt"), "b")

          const error = yield* Effect.flip(
            Effect.flatMap(Artifact, (artifacts) =>
              artifacts.upload("logs", [join(root, "a.txt"), join(root, "dir", "b.txt")], root, {})
            )
          )
          assert.strictEqual(error.reason, "ArchiveFailed")
          assert.strictEqual(error.stderr, "System.IO.IOException: disk full")
          assert.lengthOf(calls, 0, "the spy answers as a failed pwsh would, so nothing reaches the backend")

          assert.lengthOf(spawns, 1)
          const spawn = yield* Effect.fromOption(A.get(spawns, 0))
          assert.strictEqual(spawn.command, "pwsh")
          const script = textOf(A.get(spawn.args, 3))
          const zipPath = captured(/ZipFile\]::Open\('([^']*)'/.exec(script))
          const manifestPath = captured(/ReadAllLines\('([^']*)'\)/.exec(script))
          assert.strictEqual(
            manifestPath,
            join(dirname(zipPath), "artifact.manifest"),
            "the manifest sits beside the archive in the scratch directory, so the scratch release removes both"
          )
          assert.strictEqual(basename(zipPath), "artifact.zip")
          assert.strictEqual(
            spawn.manifest.toString("utf8"),
            `a.txt\n${join("dir", "b.txt")}\n`,
            "one relative path per line, with a trailing newline"
          )
          assert.notDeepEqual(
            A.fromIterable(spawn.manifest.subarray(0, 3)),
            [0xef, 0xbb, 0xbf],
            "no BOM, or .NET's ReadAllLines would prefix the first path with it"
          )
          assert.notInclude(script, "a.txt", "the script never names a file, so its size is independent of the list")
          assert.notInclude(script, "b.txt")
        })
      )
    })
  }

  {
    const { transfer } = fileTransfer()
    const { calls, fetch } = twirpFetch(uploadable)
    it.layer(live({ fetch, transfer, env: {} }), { timeout: "30 seconds" })((it) => {
      it.effect(
        "carries a retention as an expiry the backend understands",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, LiveR> {
          const fs = yield* FileSystem.FileSystem
          const { join } = yield* Path.Path
          const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-artifact-test-" })
          yield* fs.writeFileString(join(root, "a.txt"), "x")

          yield* Effect.flatMap(Artifact, (artifacts) =>
            artifacts.upload("logs", [join(root, "a.txt")], root, { retentionDays: 7 })
          )
          const finalize = yield* Effect.fromOption(finalizeCall(calls))
          const expiry = finalize.body.expiresAt
          assert.isString(expiry)
          const argument2 = Date.parse(String(expiry))
          const currentTimeMillis3 = yield* Clock.currentTimeMillis
          assert.isAbove(argument2, currentTimeMillis3)
        })
      )
    })
  }

  {
    const { transfer } = fileTransfer()
    const { calls, fetch } = twirpFetch(uploadable)
    it.layer(live({ fetch, transfer, env: {} }), { timeout: "30 seconds" })((it) => {
      it.effect(
        "omits the expiry entirely when no retention is asked for",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, LiveR> {
          const fs = yield* FileSystem.FileSystem
          const { join } = yield* Path.Path
          const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-artifact-test-" })
          yield* fs.writeFileString(join(root, "a.txt"), "x")

          yield* Effect.flatMap(Artifact, (artifacts) => artifacts.upload("logs", [join(root, "a.txt")], root, {}))
          const finalize = yield* Effect.fromOption(finalizeCall(calls))
          assert.notProperty(
            finalize.body,
            "expiresAt",
            "present-but-undefined is not absent on the wire: the backend reads a null expiry as expire now"
          )
        })
      )
    })
  }

  {
    const { transfer } = fileTransfer()
    const { fetch } = twirpFetch({ ListArtifacts: () => json({ artifacts: [] }) })
    const layer = protocol({ fetch, transfer, env: {}, spawner: noSpawner })
    it.layer(layer, { timeout: "30 seconds" })((it) => {
      it.effect(
        "fails typed when an id or a name is not in this run",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Artifact> {
          const download = yield* Effect.flip(Effect.flatMap(Artifact, (artifacts) => artifacts.download(99, {})))
          assert.strictEqual(download.reason, "NotFound")
          const removal = yield* Effect.flip(Effect.flatMap(Artifact, (artifacts) => artifacts.remove("absent")))
          assert.strictEqual(removal.reason, "NotFound")
        })
      )
    })
  }

  {
    const { transfer } = fileTransfer()
    const { calls, fetch } = twirpFetch({
      ListArtifacts: () => json({ artifacts: [{ databaseId: "11", name: "logs", size: "1" }] }),
      DeleteArtifact: () => json({ ok: true, artifact_id: "11" })
    })
    it.layer(protocol({ fetch, transfer, env: {}, spawner: noSpawner }), { timeout: "30 seconds" })((it) => {
      it.effect(
        "removes by name and answers with the id that is gone",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Artifact> {
          const gone = yield* Effect.flatMap(Artifact, (artifacts) => artifacts.remove("logs"))
          assert.strictEqual(gone.id, 11)
          assert.deepStrictEqual(
            A.map(calls, (call) => call.method),
            ["ListArtifacts", "DeleteArtifact"]
          )
        })
      )
    })
  }

  {
    const { transfer } = fileTransfer()
    const { fetch } = twirpFetch({})
    it.layer(protocol({ fetch, transfer, env: { ACTIONS_RESULTS_URL: "" }, spawner: noSpawner }), {
      timeout: "30 seconds"
    })((it) => {
      it.effect(
        "names the missing variable outside a `uses:` step",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Artifact> {
          const error = yield* Effect.flip(Effect.flatMap(Artifact, (artifacts) => artifacts.list))
          assert.strictEqual(error.reason, "Misconfigured")
          assert.include(error.message, "ACTIONS_RESULTS_URL")
        })
      )
    })
  }

  it.layer(Artifact.layerTest(), { timeout: "30 seconds" })("test double", (it) => {
    it.effect(
      "an unstubbed member dies rather than reporting an empty run",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Artifact> {
        const exit = yield* Effect.exit(Effect.flatMap(Artifact, (artifacts) => artifacts.list))
        assert.isTrue(Exit.hasDies(exit), "expected the unstubbed member to die")
      })
    )
  })
})

describe("DownloadResult codec property", () => {
  roundTrips({ name: "DownloadResult", schema: DownloadResult })
})
