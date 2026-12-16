import { assert, describe, it } from "@effect/vitest"
import { assertExitFailure, assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import * as Hex from "effect/encoding/Hex"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { ActionCache, ActionCacheError, CacheLookup } from "@beep/github-actions/ActionCache"
import type { FileBlobTransfer } from "@beep/github-actions/BlobTransfer"
import { BlobTransferError } from "@beep/github-actions/BlobTransfer"
import { CacheKey } from "@beep/github-actions/CacheKey"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"

import { spawnOnce } from "../src/internal/spawn.ts"
import { UnstubbedMemberError } from "../src/internal/testDouble.ts"
import { memoryFileTransfer } from "./support/blobTransfer.ts"
import { commandArgs } from "./support/commandArgs.ts"
import { nativePlatform } from "./support/host.ts"
import type { Rpc } from "./support/results.ts"
import { json, resultsEnv, twirpFetch } from "./support/results.ts"

// What a fixture's tests run against: the cache, the fixture's own values, and the host's platform.
type Env<F> =
  | ActionCache
  | F
  | FileSystem.FileSystem
  | Path.Path
  | ChildProcessSpawner.ChildProcessSpawner
  | Digest.Digest

// The cache over the host's platform, a stubbed results backend and the given transfer.
const live = (input: {
  readonly fetch: typeof globalThis.fetch
  readonly transfer: FileBlobTransfer
  readonly env: Readonly<Record<string, string>>
}) =>
  ActionCache.layerWith(input.transfer).pipe(
    Layer.provide(
      Layer.mergeAll(
        resultsEnv(input.env),
        nativePlatform,
        FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.Fetch)(input.fetch)))
      )
    )
  )

// The entry version `actions/cache` derives from a literal path list.
const versionOf = (paths: ReadonlyArray<string>): Effect.Effect<string, never, Digest.Digest> =>
  Digest.Digest.use((crypto) =>
    crypto
      .digest(Digest.sha256, new TextEncoder().encode(A.join(A.appendAll(paths, ["gzip", "1.0"]), "|")))
      .pipe(Effect.map(Hex.encode))
  )

// One field of the body of the RPC a backend received at `index`.
const bodyField = (input: {
  readonly calls: ReadonlyArray<Rpc>
  readonly index: number
  readonly name: string
}): O.Option<unknown> => O.map(A.get(input.calls, input.index), (call) => call.body[input.name])

// One field of the body of the first RPC of the given method.
const methodField = (input: {
  readonly calls: ReadonlyArray<Rpc>
  readonly method: string
  readonly name: string
}): O.Option<unknown> =>
  O.map(
    A.findFirst(input.calls, (call) => call.method === input.method),
    (call) => call.body[input.name]
  )

describe("ActionCache", () => {
  {
    const manifestWrites = MutableRef.make(0)
    const archives = MutableRef.make(0)
    const uploads = MutableRef.make(0)
    const fsLayer = FileSystem.FileSystem.pipe(
      Effect.map((fs) =>
        Struct.assign(fs, {
          writeFileString: Effect.fnUntraced(function* (
            ...args: Parameters<typeof fs.writeFileString>
          ): Effect.fn.Return<void, PlatformError.PlatformError> {
            if (Str.endsWith("manifest.txt")(args[0])) MutableRef.increment(manifestWrites)
            return yield* fs.writeFileString(...args)
          })
        })
      ),
      Layer.effect(FileSystem.FileSystem),
      Layer.provide(MemoryFileSystem.layer)
    )
    const spawner = Layer.mock(ChildProcessSpawner.ChildProcessSpawner, {
      spawn: Effect.fnUntraced(function* (): Effect.fn.Return<ChildProcessSpawner.ChildProcessHandle> {
        MutableRef.increment(archives)
        return assert.fail("backslash filename reached tar")
      })
    })
    const transfer: FileBlobTransfer = {
      uploadFile: dual(2, (_url: string, _file: string) =>
        Effect.sync(() => {
          MutableRef.increment(uploads)
        })
      ),
      downloadToFile: dual(2, (_url: string, _file: string) => Effect.void)
    }
    const { calls, fetch } = twirpFetch({})
    const layer = ActionCache.layerWith(transfer).pipe(
      Layer.provideMerge(
        Layer.mergeAll(
          resultsEnv({ RUNNER_OS: "Linux", GITHUB_WORKSPACE: "/work/backslash" }),
          fsLayer,
          Path.layer,
          spawner,
          FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.Fetch)(fetch)))
        )
      )
    )
    it.layer(layer, { timeout: "30 seconds" })((it) => {
      it.effect(
        "preserves a POSIX backslash filename and refuses it before manifest, tar or upload",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionCache | FileSystem.FileSystem> {
          const fs = yield* FileSystem.FileSystem
          const original = "/work/backslash/foo\\bar"
          yield* fs.makeDirectory("/work/backslash/foo", { recursive: true })
          yield* fs.writeFileString(original, "original")
          yield* fs.writeFileString("/work/backslash/foo/bar", "different file")
          const cache = yield* ActionCache
          const error = yield* Effect.flip(cache.save(["/work/backslash/**"], "backslash-name"))
          assert.instanceOf(error, ActionCacheError)
          assert.strictEqual(error.reason, "ArchiveFailed")
          assert.strictEqual(error.key, "backslash-name")
          assert.include(error.detail, original)
          assert.include(error.detail, "backslash")
          assert.strictEqual(MutableRef.get(manifestWrites), 0)
          assert.strictEqual(MutableRef.get(archives), 0)
          assert.strictEqual(MutableRef.get(uploads), 0)
          assert.lengthOf(calls, 0)
        })
      )
    })
  }

  {
    const setup = Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const { join } = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-cache-test-" })

      const file = join(root, "payload.txt")
      yield* fs.writeFileString(file, "cached contents")
      const url = "https://blob.example/archive?sig=abc"
      const { blobs, transfer: transferOver } = memoryFileTransfer()
      const transfer = transferOver(fs)
      const { fetch } = twirpFetch({
        CreateCacheEntry: () => json({ ok: true, signedUploadUrl: url }),
        FinalizeCacheEntryUpload: () => json({ ok: true }),
        GetCacheEntryDownloadURL: () => json({ ok: true, signedDownloadUrl: url, matched_key: "the-key" })
      })
      return { root, file, url, blobs, transfer, fetch, layer: live({ fetch, transfer, env: {} }) }
    })
    // What the fixture's setup made, for its test to read.
    interface Fixture1Shape extends Effect.Success<typeof setup> {}
    class Fixture1 extends Context.Service<Fixture1, Fixture1Shape>()(
      "@beep/github-actions/test/ActionCache.test/Fixture1"
    ) {}
    const fixtureLayer = Layer.effect(Fixture1, setup).pipe(Layer.provideMerge(nativePlatform))
    it.layer(
      Fixture1.pipe(
        Effect.map((fixture) => fixture.layer),
        Layer.unwrap,
        Layer.provideMerge(fixtureLayer)
      ),
      {
        timeout: "30 seconds"
      }
    )((it) => {
      it.effect(
        "round-trips real files through a real archive",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture1>> {
          const fs = yield* FileSystem.FileSystem
          const { file, url, blobs } = yield* Fixture1

          const cache = yield* ActionCache
          yield* cache.save([file], "the-key")
          const matched = yield* cache.restore([file], "the-key")

          assertSome(matched, "the-key")
          assert.strictEqual(MutableHashMap.size(blobs), 1)
          // gzip's magic: what was uploaded is an archive, not a description of one.
          assertSome(
            blobs.pipe(
              MutableHashMap.get(url),
              O.map((bytes) => A.take(bytes, 2))
            ),
            [0x1f, 0x8b]
          )
          const readFileString1 = yield* fs.readFileString(file)
          assert.strictEqual(readFileString1, "cached contents")
        })
      )
    })
  }

  {
    const setup = Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const { join } = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-cache-test-" })

      const file = join(root, "gone.txt")
      yield* fs.writeFileString(file, "recovered")
      const url = "https://blob.example/a"
      const transfer = memoryFileTransfer().transfer(fs)
      const { fetch } = twirpFetch({
        CreateCacheEntry: () => json({ ok: true, signedUploadUrl: url }),
        FinalizeCacheEntryUpload: () => json({ ok: true }),
        GetCacheEntryDownloadURL: () => json({ ok: true, signedDownloadUrl: url })
      })
      return { root, file, url, transfer, fetch, layer: live({ fetch, transfer, env: {} }) }
    })
    // What the fixture's setup made, for its test to read.
    interface Fixture2Shape extends Effect.Success<typeof setup> {}
    class Fixture2 extends Context.Service<Fixture2, Fixture2Shape>()(
      "@beep/github-actions/test/ActionCache.test/Fixture2"
    ) {}
    const fixtureLayer = Layer.effect(Fixture2, setup).pipe(Layer.provideMerge(nativePlatform))
    it.layer(
      Fixture2.pipe(
        Effect.map((fixture) => fixture.layer),
        Layer.unwrap,
        Layer.provideMerge(fixtureLayer)
      ),
      {
        timeout: "30 seconds"
      }
    )((it) => {
      it.effect(
        "restores a file the save archived and the caller then deleted",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture2>> {
          const fs = yield* FileSystem.FileSystem
          const { file } = yield* Fixture2

          yield* Effect.flatMap(ActionCache, (cache) => cache.save([file], "k"))
          yield* fs.remove(file)
          yield* Effect.flatMap(ActionCache, (cache) => cache.restore([file], "k"))
          const readFileString2 = yield* fs.readFileString(file)
          assert.strictEqual(
            readFileString2,
            "recovered",
            "The in-memory transport holds real bytes, not a recorded call: this round trip saves through the real tar, deletes the originals and restores them, the one claim an in-memory double cannot make."
          )
        })
      )
    })
  }

  {
    const setup = Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const transfer = memoryFileTransfer().transfer(fs)
      const { calls, fetch } = twirpFetch({ GetCacheEntryDownloadURL: () => json({ ok: false }) })
      return { transfer, calls, fetch, layer: live({ fetch, transfer, env: {} }) }
    })
    // What the fixture's setup made, for its test to read.
    interface Fixture3Shape extends Effect.Success<typeof setup> {}
    class Fixture3 extends Context.Service<Fixture3, Fixture3Shape>()(
      "@beep/github-actions/test/ActionCache.test/Fixture3"
    ) {}
    const fixtureLayer = Layer.effect(Fixture3, setup).pipe(Layer.provideMerge(nativePlatform))
    it.layer(
      Fixture3.pipe(
        Effect.map((fixture) => fixture.layer),
        Layer.unwrap,
        Layer.provideMerge(fixtureLayer)
      ),
      {
        timeout: "30 seconds"
      }
    )((it) => {
      it.effect(
        "derives the entry version from the paths, in the order given",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture3>> {
          const { calls } = yield* Fixture3

          yield* Effect.flatMap(ActionCache, (cache) => cache.restore(["b", "a"], "k"))
          // Sorting the paths would be the obvious tidy-up and would compute a version no other cache step in the
          // workflow agrees with: the entry a sibling actions/cache step wrote would simply never be found.
          const versionOf3 = yield* versionOf(["b", "a"])
          assertSome(bodyField({ calls, index: 0, name: "version" }), versionOf3)
          const versionOf14 = yield* versionOf(["a", "b"])
          assert.notStrictEqual(versionOf3, versionOf14)
        })
      )
    })
  }

  {
    const setup = Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const key = CacheKey.of("Linux", "pnpm-store", "abc123")
      const transfer = memoryFileTransfer().transfer(fs)
      const { calls, fetch } = twirpFetch({ GetCacheEntryDownloadURL: () => json({ ok: false }) })
      return { key, transfer, calls, fetch, layer: live({ fetch, transfer, env: {} }) }
    })
    // What the fixture's setup made, for its test to read.
    interface Fixture4Shape extends Effect.Success<typeof setup> {}
    class Fixture4 extends Context.Service<Fixture4, Fixture4Shape>()(
      "@beep/github-actions/test/ActionCache.test/Fixture4"
    ) {}
    const fixtureLayer = Layer.effect(Fixture4, setup).pipe(Layer.provideMerge(nativePlatform))
    it.layer(
      Fixture4.pipe(
        Effect.map((fixture) => fixture.layer),
        Layer.unwrap,
        Layer.provideMerge(fixtureLayer)
      ),
      {
        timeout: "30 seconds"
      }
    )((it) => {
      it.effect(
        "sends a CacheKey's own restore-key ladder",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture4>> {
          const { key, calls } = yield* Fixture4

          yield* Effect.flatMap(ActionCache, (cache) => cache.restore(["x"], key))
          assertSome(bodyField({ calls, index: 0, name: "key" }), "Linux-pnpm-store-abc123")
          assert.deepStrictEqual(
            bodyField({ calls, index: 0, name: "restore_keys" }),
            O.some([...key.restoreKeys]),
            "Deriving the ladder at the call site is what every consumer re-invents and gets subtly wrong; passing the key passes the ladder with it."
          )
        })
      )
    })
  }

  {
    const setup = Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const key = CacheKey.of("Linux", "X64", "v1hash", "main", "lockhash").withRestoreDepths([4, 3])
      const transfer = memoryFileTransfer().transfer(fs)
      const { calls, fetch } = twirpFetch({ GetCacheEntryDownloadURL: () => json({ ok: false }) })
      return { key, transfer, calls, fetch, layer: live({ fetch, transfer, env: {} }) }
    })
    // What the fixture's setup made, for its test to read.
    interface Fixture5Shape extends Effect.Success<typeof setup> {}
    class Fixture5 extends Context.Service<Fixture5, Fixture5Shape>()(
      "@beep/github-actions/test/ActionCache.test/Fixture5"
    ) {}
    const fixtureLayer = Layer.effect(Fixture5, setup).pipe(Layer.provideMerge(nativePlatform))
    it.layer(
      Fixture5.pipe(
        Effect.map((fixture) => fixture.layer),
        Layer.unwrap,
        Layer.provideMerge(fixtureLayer)
      ),
      {
        timeout: "30 seconds"
      }
    )((it) => {
      it.effect(
        "hands a policy-carrying key's EXACT ladder through, not the derived prefixes",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture5>> {
          const { key, calls } = yield* Fixture5

          yield* Effect.flatMap(ActionCache, (cache) => cache.restore(["x"], key))
          assertSome(bodyField({ calls, index: 0, name: "key" }), "Linux-X64-v1hash-main-lockhash")
          assert.deepStrictEqual(
            bodyField({ calls, index: 0, name: "restore_keys" }),
            O.some(["Linux-X64-v1hash-main-", "Linux-X64-v1hash-"]),
            "The whole point of the ladder policy: the typed-key path must carry it, or every consumer with a policy is back to hand-building the restore-key list and bypassing CacheKey. The expected rungs are LITERAL: an implementation that ignores the policy sends four derived prefixes here, and asserting against key.restoreKeys would agree with that mutant on both sides."
          )
        })
      )
    })
  }

  {
    const setup = Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const key = CacheKey.of("Linux", "pnpm-store", "abc123").withoutRestoreKeys()
      const transfer = memoryFileTransfer().transfer(fs)
      const { calls, fetch } = twirpFetch({ GetCacheEntryDownloadURL: () => json({ ok: false }) })
      return { key, transfer, calls, fetch, layer: live({ fetch, transfer, env: {} }) }
    })
    // What the fixture's setup made, for its test to read.
    interface Fixture6Shape extends Effect.Success<typeof setup> {}
    class Fixture6 extends Context.Service<Fixture6, Fixture6Shape>()(
      "@beep/github-actions/test/ActionCache.test/Fixture6"
    ) {}
    const fixtureLayer = Layer.effect(Fixture6, setup).pipe(Layer.provideMerge(nativePlatform))
    it.layer(
      Fixture6.pipe(
        Effect.map((fixture) => fixture.layer),
        Layer.unwrap,
        Layer.provideMerge(fixtureLayer)
      ),
      {
        timeout: "30 seconds"
      }
    )((it) => {
      it.effect(
        "sends ZERO restore keys for an exact-match-only key",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture6>> {
          const { key, calls } = yield* Fixture6

          yield* Effect.flatMap(ActionCache, (cache) => cache.restore(["x"], key))
          assertSome(bodyField({ calls, index: 0, name: "key" }), "Linux-pnpm-store-abc123")
          assert.deepStrictEqual(
            bodyField({ calls, index: 0, name: "restore_keys" }),
            O.some([]),
            'The cache-bust mode: a stale partial hit is worse than a cold start, so the body must carry an EMPTY restore_keys — an implementation that reads the empty policy as "no policy" sends the two derived prefixes here instead.'
          )
        })
      )
    })
  }

  {
    const setup = Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const transfer = memoryFileTransfer().transfer(fs)
      const { fetch } = twirpFetch({ GetCacheEntryDownloadURL: () => json({ ok: false }) })
      return { transfer, fetch, layer: live({ fetch, transfer, env: {} }) }
    })
    // What the fixture's setup made, for its test to read.
    interface Fixture7Shape extends Effect.Success<typeof setup> {}
    class Fixture7 extends Context.Service<Fixture7, Fixture7Shape>()(
      "@beep/github-actions/test/ActionCache.test/Fixture7"
    ) {}
    const fixtureLayer = Layer.effect(Fixture7, setup).pipe(Layer.provideMerge(nativePlatform))
    it.layer(
      Fixture7.pipe(
        Effect.map((fixture) => fixture.layer),
        Layer.unwrap,
        Layer.provideMerge(fixtureLayer)
      ),
      {
        timeout: "30 seconds"
      }
    )((it) => {
      it.effect(
        "reports a miss as nothing",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture7>> {
          const found = yield* Effect.flatMap(ActionCache, (cache) => cache.restore(["x"], "k"))
          assertNone(found)
        })
      )
    })
  }

  {
    const setup = Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const { join } = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-cache-test-" })

      const file = join(root, "f.txt")
      yield* fs.writeFileString(file, "x")
      const url = "https://blob.example/b"
      const transfer = memoryFileTransfer().transfer(fs)
      const { fetch } = twirpFetch({
        CreateCacheEntry: () => json({ ok: true, signedUploadUrl: url }),
        FinalizeCacheEntryUpload: () => json({ ok: true }),
        GetCacheEntryDownloadURL: () => json({ ok: true, signedDownloadUrl: url, matchedKey: "Linux-pnpm-store-" })
      })
      return { root, file, url, transfer, fetch, layer: live({ fetch, transfer, env: {} }) }
    })
    // What the fixture's setup made, for its test to read.
    interface Fixture8Shape extends Effect.Success<typeof setup> {}
    class Fixture8 extends Context.Service<Fixture8, Fixture8Shape>()(
      "@beep/github-actions/test/ActionCache.test/Fixture8"
    ) {}
    const fixtureLayer = Layer.effect(Fixture8, setup).pipe(Layer.provideMerge(nativePlatform))
    it.layer(
      Fixture8.pipe(
        Effect.map((fixture) => fixture.layer),
        Layer.unwrap,
        Layer.provideMerge(fixtureLayer)
      ),
      {
        timeout: "30 seconds"
      }
    )((it) => {
      it.effect(
        "returns a partial-hit key for re-saving and warming the primary entry",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture8>> {
          const { file } = yield* Fixture8

          yield* Effect.flatMap(ActionCache, (cache) => cache.save([file], "primary"))
          const matched = yield* Effect.flatMap(ActionCache, (cache) =>
            cache.restore([file], CacheLookup.make({ key: "primary", restoreKeys: ["Linux-"] }))
          )
          assertSome(matched, "Linux-pnpm-store-")
        })
      )
    })
  }

  {
    const setup = Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const transfer = memoryFileTransfer().transfer(fs)
      const { calls, fetch } = twirpFetch({})
      return { transfer, calls, fetch, layer: live({ fetch, transfer, env: {} }) }
    })
    // What the fixture's setup made, for its test to read.
    interface Fixture9Shape extends Effect.Success<typeof setup> {}
    class Fixture9 extends Context.Service<Fixture9, Fixture9Shape>()(
      "@beep/github-actions/test/ActionCache.test/Fixture9"
    ) {}
    const fixtureLayer = Layer.effect(Fixture9, setup).pipe(Layer.provideMerge(nativePlatform))
    it.layer(
      Fixture9.pipe(
        Effect.map((fixture) => fixture.layer),
        Layer.unwrap,
        Layer.provideMerge(fixtureLayer)
      ),
      {
        timeout: "30 seconds"
      }
    )((it) => {
      it.effect(
        "refuses to save nothing, without asking the backend",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture9>> {
          const { calls } = yield* Fixture9

          const error = yield* ActionCache.pipe(
            Effect.flatMap((cache) => cache.save([], "k")),
            Effect.flip
          )
          assert.instanceOf(error, ActionCacheError)
          assert.strictEqual(error.reason, "ArchiveFailed")
          assert.lengthOf(
            calls,
            0,
            'Reserving an entry for an archive that will never exist leaves a key that answers "present" and serves nothing.'
          )
        })
      )
    })
  }

  {
    const setup = Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const corrupt: FileBlobTransfer = {
        uploadFile: dual(2, (_url: string, _file: string) => Effect.void),
        downloadToFile: dual(2, (_url: string, file: string) =>
          fs
            .writeFileString(file, "this is not an archive")
            .pipe(Effect.mapError((cause) => BlobTransferError.make({ reason: "DownloadFailed", cause })))
        )
      }
      const { fetch } = twirpFetch({
        GetCacheEntryDownloadURL: () => json({ ok: true, signedDownloadUrl: "https://blob.example/junk" })
      })
      return { corrupt, fetch, layer: live({ fetch, transfer: corrupt, env: {} }) }
    })
    // What the fixture's setup made, for its test to read.
    interface Fixture10Shape extends Effect.Success<typeof setup> {}
    class Fixture10 extends Context.Service<Fixture10, Fixture10Shape>()(
      "@beep/github-actions/test/ActionCache.test/Fixture10"
    ) {}
    const fixtureLayer = Layer.effect(Fixture10, setup).pipe(Layer.provideMerge(nativePlatform))
    it.layer(
      Fixture10.pipe(
        Effect.map((fixture) => fixture.layer),
        Layer.unwrap,
        Layer.provideMerge(fixtureLayer)
      ),
      {
        timeout: "30 seconds"
      }
    )((it) => {
      it.effect(
        "fails with tar's own complaint when the archive cannot be extracted",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture10>> {
          const error = yield* ActionCache.pipe(
            Effect.flatMap((cache) => cache.restore(["x"], "k")),
            Effect.flip
          )
          assert.strictEqual(
            error.reason,
            "ArchiveFailed",
            "A missing path never reaches tar (resolution existence-filters it), so the stderr channel is proved on the extract side: bytes that are not a gzip archive."
          )
          assert.isDefined(
            error.stderr,
            'The exit code says it failed; only stderr says why, and the difference between "not in gzip format" and "tar is not installed" is the whole message.'
          )
        })
      )
    })
  }

  {
    const setup = Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const { join } = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-cache-test-" })

      const file = join(root, "f.txt")
      yield* fs.writeFileString(file, "x")
      const { blobs, transfer: transferOver } = memoryFileTransfer()
      const transfer = transferOver(fs)
      const { calls, fetch } = twirpFetch({ CreateCacheEntry: () => new Response(null, { status: 409 }) })
      return { root, file, blobs, transfer, calls, fetch, layer: live({ fetch, transfer, env: {} }) }
    })
    // What the fixture's setup made, for its test to read.
    interface Fixture11Shape extends Effect.Success<typeof setup> {}
    class Fixture11 extends Context.Service<Fixture11, Fixture11Shape>()(
      "@beep/github-actions/test/ActionCache.test/Fixture11"
    ) {}
    const fixtureLayer = Layer.effect(Fixture11, setup).pipe(Layer.provideMerge(nativePlatform))
    it.layer(
      Fixture11.pipe(
        Effect.map((fixture) => fixture.layer),
        Layer.unwrap,
        Layer.provideMerge(fixtureLayer)
      ),
      {
        timeout: "30 seconds"
      }
    )((it) => {
      it.effect(
        "treats a create conflict as a save that already happened",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture11>> {
          const { file, blobs, calls } = yield* Fixture11

          yield* Effect.flatMap(ActionCache, (cache) => cache.save([file], "k"))
          assert.strictEqual(MutableHashMap.size(blobs), 0)
          assert.lengthOf(calls, 1)
        })
      )
    })
  }

  {
    const setup = Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const { join } = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-cache-test-" })

      const file = join(root, "f.txt")
      yield* fs.writeFileString(file, "x")
      const { blobs, transfer: transferOver } = memoryFileTransfer()
      const transfer = transferOver(fs)
      const { fetch } = twirpFetch({
        CreateCacheEntry: () => json({ ok: true, signedUploadUrl: "https://blob.example/c" }),
        FinalizeCacheEntryUpload: () => json({ ok: false })
      })
      return { root, file, blobs, transfer, fetch, layer: live({ fetch, transfer, env: {} }) }
    })
    // What the fixture's setup made, for its test to read.
    interface Fixture12Shape extends Effect.Success<typeof setup> {}
    class Fixture12 extends Context.Service<Fixture12, Fixture12Shape>()(
      "@beep/github-actions/test/ActionCache.test/Fixture12"
    ) {}
    const fixtureLayer = Layer.effect(Fixture12, setup).pipe(Layer.provideMerge(nativePlatform))
    it.layer(
      Fixture12.pipe(
        Effect.map((fixture) => fixture.layer),
        Layer.unwrap,
        Layer.provideMerge(fixtureLayer)
      ),
      {
        timeout: "30 seconds"
      }
    )((it) => {
      it.effect(
        "fails when the upload is never finalized, even though every byte arrived",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture12>> {
          const { file, blobs } = yield* Fixture12

          const error = yield* ActionCache.pipe(
            Effect.flatMap((cache) => cache.save([file], "k")),
            Effect.flip
          )
          assert.strictEqual(MutableHashMap.size(blobs), 1, "the archive did arrive")
          assert.strictEqual(error.reason, "Refused")
          assert.include(error.message, "FinalizeCacheEntryUpload")
        })
      )
    })
  }

  {
    const setup = Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const { join } = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-cache-test-" })

      const file = join(root, "f.txt")
      yield* fs.writeFileString(file, "x")
      const failing: FileBlobTransfer = {
        uploadFile: dual(2, (_url: string, _file: string) =>
          Effect.fail(BlobTransferError.make({ reason: "UploadFailed" }))
        ),
        downloadToFile: dual(2, (_url: string, _file: string) =>
          Effect.fail(BlobTransferError.make({ reason: "DownloadFailed" }))
        )
      }
      const { fetch } = twirpFetch({
        CreateCacheEntry: () => json({ ok: true, signedUploadUrl: "https://blob.example/d" })
      })
      return { root, file, failing, fetch, layer: live({ fetch, transfer: failing, env: {} }) }
    })
    // What the fixture's setup made, for its test to read.
    interface Fixture13Shape extends Effect.Success<typeof setup> {}
    class Fixture13 extends Context.Service<Fixture13, Fixture13Shape>()(
      "@beep/github-actions/test/ActionCache.test/Fixture13"
    ) {}
    const fixtureLayer = Layer.effect(Fixture13, setup).pipe(Layer.provideMerge(nativePlatform))
    it.layer(
      Fixture13.pipe(
        Effect.map((fixture) => fixture.layer),
        Layer.unwrap,
        Layer.provideMerge(fixtureLayer)
      ),
      {
        timeout: "30 seconds"
      }
    )((it) => {
      it.effect(
        "distinguishes a transfer failure from a protocol failure",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture13>> {
          const { file } = yield* Fixture13

          const error = yield* ActionCache.pipe(
            Effect.flatMap((cache) => cache.save([file], "k")),
            Effect.flip
          )
          assert.strictEqual(error.reason, "TransferFailed")
        })
      )
    })
  }

  {
    const setup = Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const transfer = memoryFileTransfer().transfer(fs)
      const { fetch } = twirpFetch({})
      return { transfer, fetch, layer: live({ fetch, transfer, env: { ACTIONS_RESULTS_URL: "" } }) }
    })
    // What the fixture's setup made, for its test to read.
    interface Fixture14Shape extends Effect.Success<typeof setup> {}
    class Fixture14 extends Context.Service<Fixture14, Fixture14Shape>()(
      "@beep/github-actions/test/ActionCache.test/Fixture14"
    ) {}
    const fixtureLayer = Layer.effect(Fixture14, setup).pipe(Layer.provideMerge(nativePlatform))
    it.layer(
      Fixture14.pipe(
        Effect.map((fixture) => fixture.layer),
        Layer.unwrap,
        Layer.provideMerge(fixtureLayer)
      ),
      {
        timeout: "30 seconds"
      }
    )((it) => {
      it.effect(
        "names the variable that is missing outside a `uses:` step",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture14>> {
          const error = yield* ActionCache.pipe(
            Effect.flatMap((cache) => cache.restore(["x"], "k")),
            Effect.flip
          )
          assert.strictEqual(error.reason, "Misconfigured")
          assert.include(error.message, "ACTIONS_RESULTS_URL")
        })
      )
    })
  }

  describe("glob resolution on save", () => {
    const tree = Effect.fn("tree")(function* (
      root: string
    ): Effect.fn.Return<
      { readonly aDep: string; readonly bDep: string; readonly bystander: string },
      PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path
    > {
      const fs = yield* FileSystem.FileSystem
      const { join } = yield* Path.Path
      const aDep = join(root, "a", "node_modules", "pkg", "dep.txt")
      const bDep = join(root, "b", "node_modules", "dep.txt")
      const bystander = join(root, "src", "keep.ts")
      for (const file of [aDep, bDep, bystander]) {
        yield* fs.makeDirectory(join(file, ".."), { recursive: true })
        yield* fs.writeFileString(file, `contents of ${file}`)
      }
      return { aDep, bDep, bystander }
    })

    const backend = (url: string) =>
      twirpFetch({
        CreateCacheEntry: () => json({ ok: true, signedUploadUrl: url }),
        FinalizeCacheEntryUpload: () => json({ ok: true }),
        GetCacheEntryDownloadURL: () => json({ ok: true, signedDownloadUrl: url })
      })

    {
      const setup = Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-cache-test-" })

        const { aDep, bDep, bystander } = yield* tree(root)
        const transfer = memoryFileTransfer().transfer(fs)
        const { fetch } = backend("https://blob.example/resolved")
        const scope = live({ fetch, transfer, env: {} })
        return { root, aDep, bDep, bystander, transfer, fetch, scope, layer: scope }
      })
      // What the fixture's setup made, for its test to read.
      interface Fixture15Shape extends Effect.Success<typeof setup> {}
      class Fixture15 extends Context.Service<Fixture15, Fixture15Shape>()(
        "@beep/github-actions/test/ActionCache.test/Fixture15"
      ) {}
      const fixtureLayer = Layer.effect(Fixture15, setup).pipe(Layer.provideMerge(nativePlatform))
      it.layer(
        Fixture15.pipe(
          Effect.map((fixture) => fixture.layer),
          Layer.unwrap,
          Layer.provideMerge(fixtureLayer)
        ),
        {
          timeout: "30 seconds"
        }
      )((it) => {
        it.effect(
          "resolves `**/` patterns to real directories and archives them recursively",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture15>> {
            const fs = yield* FileSystem.FileSystem
            const { join } = yield* Path.Path
            const { root, aDep, bDep, bystander } = yield* Fixture15

            yield* Effect.flatMap(ActionCache, (cache) => cache.save([`${root}/**/node_modules`], "k"))
            yield* fs.remove(join(root, "a"), { recursive: true })
            yield* fs.remove(join(root, "b"), { recursive: true })
            yield* fs.remove(bystander)
            yield* Effect.flatMap(ActionCache, (cache) => cache.restore([`${root}/**/node_modules`], "k"))
            const readFileString4 = yield* fs.readFileString(aDep)
            assert.strictEqual(
              readFileString4,
              `contents of ${aDep}`,
              "The real-runner repro: tar: **/node_modules: Cannot stat — the pattern must be resolved BEFORE tar, and a matched directory is archived recursively (implicitDescendants stays off, as in actions/toolkit cacheUtils.ts:48-70; tar's own recursion does the descending). Handing the pattern to tar verbatim fails this test with tar's exact production complaint."
            )
            const readFileString5 = yield* fs.readFileString(bDep)
            assert.strictEqual(readFileString5, `contents of ${bDep}`)
            const exists6 = yield* fs.exists(bystander)
            assert.isFalse(exists6, "The bystander never matched, so the archive must not resurrect it.")
          })
        )
      })
    }

    {
      const setup = Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-cache-test-" })

        yield* tree(root)
        const literals = [`${root}/**/node_modules`, `${root}/src`]
        const transfer = memoryFileTransfer().transfer(fs)
        const { calls, fetch } = backend("https://blob.example/resolved")
        const scope = live({ fetch, transfer, env: {} })
        return { root, literals, transfer, calls, fetch, scope, layer: scope }
      })
      // What the fixture's setup made, for its test to read.
      interface Fixture16Shape extends Effect.Success<typeof setup> {}
      class Fixture16 extends Context.Service<Fixture16, Fixture16Shape>()(
        "@beep/github-actions/test/ActionCache.test/Fixture16"
      ) {}
      const fixtureLayer = Layer.effect(Fixture16, setup).pipe(Layer.provideMerge(nativePlatform))
      it.layer(
        Fixture16.pipe(
          Effect.map((fixture) => fixture.layer),
          Layer.unwrap,
          Layer.provideMerge(fixtureLayer)
        ),
        {
          timeout: "30 seconds"
        }
      )((it) => {
        it.effect(
          "hashes the LITERAL pattern list into the version, on save AND restore",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture16>> {
            const { literals, calls } = yield* Fixture16

            yield* Effect.flatMap(ActionCache, (cache) => cache.save(literals, "k"))
            yield* Effect.flatMap(ActionCache, (cache) => cache.restore(literals, "k"))
            const expected = yield* versionOf(literals)
            // actions/toolkit hashes the caller's un-resolved list on both sides (getCacheVersion,
            // cacheUtils.ts:136-159; cache.ts:689 and :361): restore resolves nothing, so hashing the RESOLVED list on
            // save would compute a version restore can never reproduce, and every save would be an entry no restore finds.
            assertSome(methodField({ calls, method: "CreateCacheEntry", name: "version" }), expected)
            assertSome(methodField({ calls, method: "GetCacheEntryDownloadURL", name: "version" }), expected)
          })
        )
      })
    }

    {
      const setup = Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const { join } = yield* Path.Path
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-cache-test-" })

        const file = join(root, "payload.txt")
        yield* fs.writeFileString(file, "kept")
        const { blobs, transfer: transferOver } = memoryFileTransfer()
        const transfer = transferOver(fs)
        const { fetch } = backend("https://blob.example/resolved")
        return { root, file, blobs, transfer, fetch, layer: live({ fetch, transfer, env: {} }) }
      })
      // What the fixture's setup made, for its test to read.
      interface Fixture17Shape extends Effect.Success<typeof setup> {}
      class Fixture17 extends Context.Service<Fixture17, Fixture17Shape>()(
        "@beep/github-actions/test/ActionCache.test/Fixture17"
      ) {}
      const fixtureLayer = Layer.effect(Fixture17, setup).pipe(Layer.provideMerge(nativePlatform))
      it.layer(
        Fixture17.pipe(
          Effect.map((fixture) => fixture.layer),
          Layer.unwrap,
          Layer.provideMerge(fixtureLayer)
        ),
        {
          timeout: "30 seconds"
        }
      )((it) => {
        it.effect(
          "drops a pattern that matches nothing and saves the rest",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture17>> {
            const { join } = yield* Path.Path
            const { root, file, blobs } = yield* Fixture17

            yield* Effect.flatMap(ActionCache, (cache) =>
              cache.save([file, `${root}/nothing-*`, join(root, "absent-literal")], "k")
            )
            assert.strictEqual(
              MutableHashMap.size(blobs),
              1,
              "the archive with the surviving path was uploaded. Toolkit parity: the globber simply yields nothing for a pattern with no matches — and for a LITERAL path that is not on disk, which goes through the same existence filter (internal-globber.ts:90-100). Neither is an error while anything else matched."
            )
          })
        )
      })
    }

    {
      const setup = Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-cache-test-" })

        const transfer = memoryFileTransfer().transfer(fs)
        const { calls, fetch } = twirpFetch({})
        return { root, transfer, calls, fetch, layer: live({ fetch, transfer, env: {} }) }
      })
      // What the fixture's setup made, for its test to read.
      interface Fixture18Shape extends Effect.Success<typeof setup> {}
      class Fixture18 extends Context.Service<Fixture18, Fixture18Shape>()(
        "@beep/github-actions/test/ActionCache.test/Fixture18"
      ) {}
      const fixtureLayer = Layer.effect(Fixture18, setup).pipe(Layer.provideMerge(nativePlatform))
      it.layer(
        Fixture18.pipe(
          Effect.map((fixture) => fixture.layer),
          Layer.unwrap,
          Layer.provideMerge(fixtureLayer)
        ),
        {
          timeout: "30 seconds"
        }
      )((it) => {
        it.effect(
          "fails typed, before the backend, when nothing at all matches",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture18>> {
            const { root, calls } = yield* Fixture18

            const error = yield* ActionCache.pipe(
              Effect.flatMap((cache) => cache.save([`${root}/nothing-*`], "k")),
              Effect.flip
            )
            assert.strictEqual(error.reason, "ArchiveFailed")
            assert.include(error.detail, "matched")
            assert.lengthOf(
              calls,
              0,
              'Reserving an entry for an archive that will never exist leaves a key that answers "present" and serves nothing — same rule as the empty input list, which is the toolkit\'s hard Path Validation Error (cache.ts:662-666).'
            )
          })
        )
      })
    }

    {
      const setup = Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-cache-test-" })

        const { aDep } = yield* tree(root)
        const transfer = memoryFileTransfer().transfer(fs)
        const { fetch } = backend("https://blob.example/resolved")
        const scope = live({ fetch, transfer, env: { GITHUB_WORKSPACE: root } })
        return { root, aDep, transfer, fetch, scope, layer: scope }
      })
      // What the fixture's setup made, for its test to read.
      interface Fixture19Shape extends Effect.Success<typeof setup> {}
      class Fixture19 extends Context.Service<Fixture19, Fixture19Shape>()(
        "@beep/github-actions/test/ActionCache.test/Fixture19"
      ) {}
      const fixtureLayer = Layer.effect(Fixture19, setup).pipe(Layer.provideMerge(nativePlatform))
      it.layer(
        Fixture19.pipe(
          Effect.map((fixture) => fixture.layer),
          Layer.unwrap,
          Layer.provideMerge(fixtureLayer)
        ),
        {
          timeout: "30 seconds"
        }
      )((it) => {
        it.effect(
          "roots a relative pattern at GITHUB_WORKSPACE",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture19>> {
            const fs = yield* FileSystem.FileSystem
            const { join } = yield* Path.Path
            const { root, aDep } = yield* Fixture19

            yield* Effect.flatMap(ActionCache, (cache) => cache.save(["**/node_modules"], "k"))
            yield* fs.remove(join(root, "a"), { recursive: true })
            yield* Effect.flatMap(ActionCache, (cache) => cache.restore(["**/node_modules"], "k"))
            const readFileString7 = yield* fs.readFileString(aDep)
            assert.strictEqual(readFileString7, `contents of ${aDep}`)
          })
        )
      })
    }

    {
      const setup = Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const { join } = yield* Path.Path
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-cache-test-" })

        const file = join(root, "payload.txt")
        yield* fs.writeFileString(file, "from home")
        const { blobs, transfer: transferOver } = memoryFileTransfer()
        const transfer = transferOver(fs)
        const { fetch } = backend("https://blob.example/resolved")
        return { root, file, blobs, transfer, fetch, layer: live({ fetch, transfer, env: { HOME: root } }) }
      })
      // What the fixture's setup made, for its test to read.
      interface Fixture20Shape extends Effect.Success<typeof setup> {}
      class Fixture20 extends Context.Service<Fixture20, Fixture20Shape>()(
        "@beep/github-actions/test/ActionCache.test/Fixture20"
      ) {}
      const fixtureLayer = Layer.effect(Fixture20, setup).pipe(Layer.provideMerge(nativePlatform))
      it.layer(
        Fixture20.pipe(
          Effect.map((fixture) => fixture.layer),
          Layer.unwrap,
          Layer.provideMerge(fixtureLayer)
        ),
        {
          timeout: "30 seconds"
        }
      )((it) => {
        it.effect(
          "expands a leading ~ against HOME",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture20>> {
            const { blobs } = yield* Fixture20

            yield* Effect.flatMap(ActionCache, (cache) => cache.save(["~/payload.txt"], "k"))
            assert.strictEqual(MutableHashMap.size(blobs), 1)
          })
        )
      })
    }

    {
      const setup = Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-cache-test-" })

        const { aDep, bDep } = yield* tree(root)
        const transfer = memoryFileTransfer().transfer(fs)
        const { fetch } = backend("https://blob.example/resolved")
        const patterns = [`${root}/**/node_modules`, `!${root}/b/**`]
        const scope = live({ fetch, transfer, env: {} })
        return { root, aDep, bDep, transfer, fetch, patterns, scope, layer: scope }
      })
      // What the fixture's setup made, for its test to read.
      interface Fixture21Shape extends Effect.Success<typeof setup> {}
      class Fixture21 extends Context.Service<Fixture21, Fixture21Shape>()(
        "@beep/github-actions/test/ActionCache.test/Fixture21"
      ) {}
      const fixtureLayer = Layer.effect(Fixture21, setup).pipe(Layer.provideMerge(nativePlatform))
      it.layer(
        Fixture21.pipe(
          Effect.map((fixture) => fixture.layer),
          Layer.unwrap,
          Layer.provideMerge(fixtureLayer)
        ),
        {
          timeout: "30 seconds"
        }
      )((it) => {
        it.effect(
          "a `!` exclusion filters what the includes matched",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture21>> {
            const fs = yield* FileSystem.FileSystem
            const { join } = yield* Path.Path
            const { root, aDep, bDep, patterns } = yield* Fixture21

            yield* Effect.flatMap(ActionCache, (cache) => cache.save(patterns, "k"))
            yield* fs.remove(join(root, "a"), { recursive: true })
            yield* fs.remove(join(root, "b"), { recursive: true })
            yield* Effect.flatMap(ActionCache, (cache) => cache.restore(patterns, "k"))
            const readFileString8 = yield* fs.readFileString(aDep)
            assert.strictEqual(readFileString8, `contents of ${aDep}`)
            const exists9 = yield* fs.exists(bDep)
            assert.isFalse(exists9)
          })
        )
      })
    }

    // One `tar` call the spying spawner saw: its arguments, and the manifest it was handed, if any.
    interface SeenSpawn {
      readonly args: ReadonlyArray<string>
      readonly manifest: string | undefined
    }

    // The host's spawner, recording each standard command and the manifest a `-T` names before running it.
    const spyingSpawner = () => {
      const spawns = MutableRef.make<ReadonlyArray<SeenSpawn>>([])
      const layer = Layer.effect(
        ChildProcessSpawner.ChildProcessSpawner,
        Effect.gen(function* () {
          const real = yield* ChildProcessSpawner.ChildProcessSpawner
          const fs = yield* FileSystem.FileSystem
          return Struct.assign(real, {
            spawn: Effect.fn("ChildProcessSpawner.ChildProcessSpawner.spawn")(function* (
              command: ChildProcess.Command
            ): Effect.fn.Return<ChildProcessSpawner.ChildProcessHandle, PlatformError.PlatformError, Scope.Scope> {
              if (ChildProcess.isStandardCommand(command)) {
                const args = commandArgs(command)
                const manifestPath = O.flatMap(
                  A.findFirstIndex(args, (arg) => arg === "-T"),
                  (flag) => A.get(args, flag + 1)
                )
                const manifest = yield* O.match(manifestPath, {
                  onNone: () => Effect.undefined,
                  onSome: (path) => fs.readFileString(path)
                })
                MutableRef.update(spawns, (seen) => A.append(seen, { args, manifest }))
              }
              return yield* real.spawn(command)
            })
          })
        })
      ).pipe(Layer.provide(nativePlatform))
      return { spawns: () => MutableRef.get(spawns), layer }
    }

    {
      const setup = Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const { join } = yield* Path.Path
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-cache-test-" })
        const files = [join(root, "payload\nnext.txt"), join(root, "payload\rnext.txt")]
        for (const file of files) {
          yield* fs.writeFileString(file, "unsafe manifest name")
        }
        const uploads = MutableRef.make(0)
        const transfer: FileBlobTransfer = {
          uploadFile: dual(2, (_url: string, _file: string) =>
            Effect.sync(() => {
              MutableRef.increment(uploads)
            })
          ),
          downloadToFile: dual(2, (_url: string, _file: string) => Effect.void)
        }
        const { calls, fetch } = twirpFetch({})
        const spying = spyingSpawner()
        const layer = ActionCache.layerWith(transfer).pipe(
          Layer.provide(spying.layer),
          Layer.provide(
            Layer.mergeAll(
              resultsEnv({}),
              nativePlatform,
              FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.Fetch)(fetch)))
            )
          )
        )
        return { files, calls, spying, uploads: () => MutableRef.get(uploads), layer }
      })
      // What the fixture's setup made, for its test to read.
      interface Fixture25Shape extends Effect.Success<typeof setup> {}
      class Fixture25 extends Context.Service<Fixture25, Fixture25Shape>()(
        "@beep/github-actions/test/ActionCache.test/Fixture25"
      ) {}
      const fixtureLayer = Layer.effect(Fixture25, setup).pipe(Layer.provideMerge(nativePlatform))
      it.layer(
        Fixture25.pipe(
          Effect.map((fixture) => fixture.layer),
          Layer.unwrap,
          Layer.provideMerge(fixtureLayer)
        ),
        {
          timeout: "30 seconds"
        }
      )((it) => {
        it.effect(
          "rejects LF and CR in resolved filenames before tar or upload",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture25>> {
            const { files, calls, spying, uploads } = yield* Fixture25
            const cache = yield* ActionCache
            for (const file of files) {
              const error = yield* Effect.flip(cache.save([file], "unsafe-name"))
              assert.instanceOf(error, ActionCacheError)
              assert.strictEqual(error.reason, "ArchiveFailed")
              assert.strictEqual(error.key, "unsafe-name")
              assert.include(error.detail, file)
            }
            assert.lengthOf(spying.spawns(), 0)
            assert.strictEqual(uploads(), 0)
            assert.lengthOf(calls, 0)
          })
        )
      })
    }

    {
      const setup = Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const { join } = yield* Path.Path
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-cache-test-" })
        const directory = join(root, "tree")
        const nested = join(directory, "nested")
        yield* fs.makeDirectory(nested, { recursive: true })
        const deep = join(nested, "deep.txt")
        const files = [join(directory, "top.txt"), deep]
        for (const file of files) {
          yield* fs.writeFileString(file, "stored once")
        }
        const broken = join(directory, "broken-link")
        yield* fs.symlink(join(root, "missing-target"), broken)
        const other = join(root, "tree-sibling.txt")
        yield* fs.writeFileString(other, "prefix sibling")
        const target = join(root, "target")
        yield* fs.makeDirectory(target)
        yield* fs.writeFileString(join(target, "linked.txt"), "explicit link descendant")
        const alias = join(root, "alias")
        yield* fs.symlink(target, alias)
        const archived = join(root, "uploaded.tar.gz")
        const transfer: FileBlobTransfer = {
          uploadFile: dual(2, (_url: string, file: string) =>
            fs
              .copyFile(file, archived)
              .pipe(Effect.mapError((cause) => BlobTransferError.make({ reason: "UploadFailed", cause })))
          ),
          downloadToFile: dual(2, (_url: string, _file: string) => Effect.void)
        }
        const { calls, fetch } = backend("https://blob.example/resolved")
        const spying = spyingSpawner()
        const patterns = [deep, `${directory}/**`, other, directory, alias, `${alias}/**`]
        const layer = ActionCache.layerWith(transfer).pipe(
          Layer.provide(spying.layer),
          Layer.provide(
            Layer.mergeAll(
              resultsEnv({}),
              nativePlatform,
              FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.Fetch)(fetch)))
            )
          )
        )
        return { directory, files, broken, other, alias, archived, patterns, calls, spying, layer }
      })
      // What the fixture's setup made, for its test to read.
      interface Fixture26Shape extends Effect.Success<typeof setup> {}
      class Fixture26 extends Context.Service<Fixture26, Fixture26Shape>()(
        "@beep/github-actions/test/ActionCache.test/Fixture26"
      ) {}
      const fixtureLayer = Layer.effect(Fixture26, setup).pipe(Layer.provideMerge(nativePlatform))
      it.layer(
        Fixture26.pipe(
          Effect.map((fixture) => fixture.layer),
          Layer.unwrap,
          Layer.provideMerge(fixtureLayer)
        ),
        {
          timeout: "30 seconds"
        }
      )((it) => {
        it.effect(
          "archives covered files once and keeps explicit directory-symlink descendants",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture26>> {
            const { directory, files, broken, other, alias, archived, patterns, calls, spying } = yield* Fixture26
            yield* (yield* ActionCache).save(patterns, "recursive")
            const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
            const listing = yield* spawnOnce(spawner, ChildProcess.make("tar", ["tzPf", archived]))
            assert.strictEqual(listing.code, 0)
            const members = Str.split(listing.output, "\n")
            for (const file of [...files, broken, other, alias, `${alias}/linked.txt`]) {
              assert.lengthOf(
                A.filter(members, (member) => member === file),
                1,
                file
              )
            }
            const create = A.findFirst(spying.spawns(), (spawn) =>
              O.exists(A.head(spawn.args), (flag) => flag === "czPf")
            )
            assertSome(
              O.map(create, (spawn) => spawn.manifest),
              `${other}\n${directory}\n${alias}\n${alias}/linked.txt\n`
            )
            const version = yield* versionOf(patterns)
            assertSome(bodyField({ calls, index: 0, name: "version" }), version)
          })
        )
      })
    }

    // The host's file system, counting directory listings.
    const countingFileSystem = () => {
      const reads = MutableRef.make(0)
      const layer = FileSystem.FileSystem.pipe(
        Effect.map((real) =>
          Struct.assign(real, {
            readDirectory: (...readArgs: Parameters<typeof real.readDirectory>) => {
              MutableRef.increment(reads)
              return real.readDirectory(...readArgs)
            }
          })
        ),
        Layer.effect(FileSystem.FileSystem),
        Layer.provide(nativePlatform)
      )
      return { layer, reads: () => MutableRef.get(reads) }
    }

    {
      const setup = Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const { join } = yield* Path.Path
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-cache-test-" })

        const segment = (label: string) => `${label}-${Str.repeat(180)("x")}`
        const deep = join(root, segment("d1"), segment("d2"), segment("d3"), segment("d4"))
        yield* fs.makeDirectory(deep, { recursive: true })
        const files = A.makeBy(2800, (index) =>
          join(deep, `file-${Str.padStart(4, "0")(String(index))}-${Str.repeat(180)("y")}.txt`)
        )
        yield* Effect.forEach(files, (file, index) => fs.writeFileString(file, `payload ${index}`), {
          concurrency: 1,
          discard: true
        })
        assert.isAbove(
          A.reduce(files, 0, (total, file) => total + file.length + 1),
          2_500_000,
          "the fixture must be big enough that argv would actually overflow ~2.7MB of resolved absolute paths: past Linux's ~2MB and macOS's 1MB execve budgets, so handing the list to tar as argv would die as E2BIG before tar even started — the ${workspace}/** shape at production scale."
        )

        const transfer = memoryFileTransfer().transfer(fs)
        const { fetch } = backend("https://blob.example/resolved")
        const spy = spyingSpawner()
        const scope = ActionCache.layerWith(transfer).pipe(
          Layer.provide(spy.layer),
          Layer.provide(
            Layer.mergeAll(
              resultsEnv({}),
              nativePlatform,
              FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.Fetch)(fetch)))
            )
          )
        )
        const pattern = `${deep}/*`
        return { root, segment, deep, files, transfer, fetch, spy, scope, pattern, layer: scope }
      })
      // What the fixture's setup made, for its test to read.
      interface Fixture22Shape extends Effect.Success<typeof setup> {}
      class Fixture22 extends Context.Service<Fixture22, Fixture22Shape>()(
        "@beep/github-actions/test/ActionCache.test/Fixture22"
      ) {}
      const fixtureLayer = Layer.effect(Fixture22, setup).pipe(Layer.provideMerge(nativePlatform))
      it.layer(
        Fixture22.pipe(
          Effect.map((fixture) => fixture.layer),
          Layer.unwrap,
          Layer.provideMerge(fixtureLayer)
        ),
        {
          timeout: "30 seconds"
        }
      )((it) => {
        it.effect(
          "a resolution too large for argv reaches tar through a manifest file",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture22>> {
            const fs = yield* FileSystem.FileSystem
            const { deep, files, spy, pattern } = yield* Fixture22

            yield* Effect.flatMap(ActionCache, (cache) => cache.save([pattern], "k"))
            yield* fs.remove(deep, { recursive: true })
            yield* Effect.flatMap(ActionCache, (cache) => cache.restore([pattern], "k"))
            const readFileString11 = yield* fs.readFileString(O.getOrThrow(A.get(files, 0)))
            assert.strictEqual(readFileString11, "payload 0", "The real-IO round trip held at manifest scale.")
            const readFileString12 = yield* fs.readFileString(O.getOrThrow(A.get(files, 2799)))
            assert.strictEqual(readFileString12, "payload 2799")

            // tar was invoked with a manifest, or this throws.
            const create = O.getOrThrow(A.findFirst(spy.spawns(), (spawn) => A.contains(spawn.args, "-T")))
            const resolvedSet = HashSet.fromIterable(files)
            assert.isFalse(
              A.some(create.args, (arg) => HashSet.has(resolvedSet, arg)),
              "resolved paths must not travel as argv. The create invocation carried -T <manifest> and not one resolved path; the manifest listed every match."
            )
            const listed = pipe(
              P.isUndefined(create.manifest) ? "" : create.manifest,
              Str.split("\n"),
              A.filter(Str.isNonEmpty)
            )
            assert.deepStrictEqual(A.sort(listed, Order.String), A.sort(files, Order.String))
          }),
          120_000
        )
      })
    }

    {
      const setup = Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const { join } = yield* Path.Path
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-cache-test-" })

        const store = join(root, "store")
        yield* fs.makeDirectory(join(store, "v3"), { recursive: true })
        yield* fs.writeFileString(join(store, "v3", "entry.txt"), "stored")
        const transfer = memoryFileTransfer().transfer(fs)
        const { fetch } = backend("https://blob.example/resolved")
        const counting = countingFileSystem()
        const scope = ActionCache.layerWith(transfer).pipe(
          Layer.provide(counting.layer),
          Layer.provide(
            Layer.mergeAll(
              resultsEnv({}),
              nativePlatform,
              FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.Fetch)(fetch)))
            )
          )
        )
        return { root, store, transfer, fetch, counting, scope, layer: scope }
      })
      // What the fixture's setup made, for its test to read.
      interface Fixture23Shape extends Effect.Success<typeof setup> {}
      class Fixture23 extends Context.Service<Fixture23, Fixture23Shape>()(
        "@beep/github-actions/test/ActionCache.test/Fixture23"
      ) {}
      const fixtureLayer = Layer.effect(Fixture23, setup).pipe(Layer.provideMerge(nativePlatform))
      it.layer(
        Fixture23.pipe(
          Effect.map((fixture) => fixture.layer),
          Layer.unwrap,
          Layer.provideMerge(fixtureLayer)
        ),
        {
          timeout: "30 seconds"
        }
      )((it) => {
        it.effect(
          "stat-and-admits a literal directory without enumerating it",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture23>> {
            const fs = yield* FileSystem.FileSystem
            const { join } = yield* Path.Path
            const { store, counting } = yield* Fixture23

            yield* Effect.flatMap(ActionCache, (cache) => cache.save([store], "k"))
            yield* fs.remove(store, { recursive: true })
            yield* Effect.flatMap(ActionCache, (cache) => cache.restore([store], "k"))
            const readFileString13 = yield* fs.readFileString(join(store, "v3", "entry.txt"))
            assert.strictEqual(readFileString13, "stored")
            assert.strictEqual(
              counting.reads(),
              0,
              "a literal-only resolution must not enumerate the directory. The literal contributed the only search root, and no pattern can match below it: admission comes from the stat alone, on save AND restore — a store-sized literal must not cost a full enumeration that can admit nothing. tar's recursion still archived the contents, which is what the round trip above proves."
            )
            yield* Effect.flatMap(ActionCache, (cache) => cache.save([`${store}/**`], "k2"))
            assert.isAbove(
              counting.reads(),
              0,
              "the toolkit-parity walk must survive for actual patterns. The control: a wildcard below the same root MUST enumerate — proof the counter is live rather than the wrapper being blind."
            )
          })
        )
      })
    }

    {
      const setup = Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "effected-cache-test-" })

        const transfer = memoryFileTransfer().transfer(fs)
        const { calls, fetch } = twirpFetch({})
        return { root, transfer, calls, fetch, layer: live({ fetch, transfer, env: {} }) }
      })
      // What the fixture's setup made, for its test to read.
      interface Fixture24Shape extends Effect.Success<typeof setup> {}
      class Fixture24 extends Context.Service<Fixture24, Fixture24Shape>()(
        "@beep/github-actions/test/ActionCache.test/Fixture24"
      ) {}
      const fixtureLayer = Layer.effect(Fixture24, setup).pipe(Layer.provideMerge(nativePlatform))
      it.layer(
        Fixture24.pipe(
          Effect.map((fixture) => fixture.layer),
          Layer.unwrap,
          Layer.provideMerge(fixtureLayer)
        ),
        {
          timeout: "30 seconds"
        }
      )((it) => {
        it.effect(
          "an uncompilable pattern fails typed, naming it",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Env<Fixture24>> {
            const { root, calls } = yield* Fixture24

            const error = yield* ActionCache.pipe(
              Effect.flatMap((cache) => cache.save([`${root}/${Str.repeat(70_000)("a")}`], "k")),
              Effect.flip
            )
            assert.strictEqual(
              error.reason,
              "ArchiveFailed",
              "The engine refuses a pattern past its 64KB guard — the one way a pattern fails to COMPILE rather than merely failing to match."
            )
            assert.include(error.detail, "not a usable glob pattern")
            assert.lengthOf(calls, 0)
          })
        )
      })
    }
  })

  it.layer(ActionCache.layerTest(), { timeout: "30 seconds" })("test double", (it) => {
    it.effect(
      "an unstubbed member dies rather than reporting a miss",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ActionCache> {
        const exit = yield* ActionCache.pipe(
          Effect.flatMap((cache) => cache.restore(["x"], "k")),
          Effect.exit
        )
        assertExitFailure(
          exit,
          Cause.die(
            UnstubbedMemberError.make({
              message: "ActionCache.makeTest: restore() was called but not stubbed — pass a `restore` override."
            })
          )
        )
      })
    )
  })
})
