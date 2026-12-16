import { assert, describe, it, vi } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { toCompatResponse } from "@azure/core-http-compat"
import { createHttpHeaders, createPipelineRequest } from "@azure/core-rest-pipeline"
import { BlobClient, BlockBlobClient } from "@azure/storage-blob"

import type { BlobEnvelopeError } from "@beep/github-actions/BlobEnvelope"
import { BlobEnvelope } from "@beep/github-actions/BlobEnvelope"
import type { StoredBlob } from "@beep/github-actions/BlobStore"
import { BlobStore, BlobStoreError } from "@beep/github-actions/BlobStore"
import { GitHubCacheBlobStore } from "@beep/github-actions/BlobStoreGithubCache"

import { json, resultsEnv, twirpFetch } from "./support/results.ts"

const { fetch, calls } = twirpFetch({
  CreateCacheEntry: () => json({ ok: true, signed_upload_url: "https://blob.example/upload" }),
  FinalizeCacheEntryUpload: () => json({ ok: true, entry_id: "1" }),
  GetCacheEntryDownloadURL: () =>
    json({ ok: true, signed_download_url: "https://blob.example/download", matched_key: "key" })
})

const layer = GitHubCacheBlobStore.layer.pipe(
  Layer.provide(
    Layer.mergeAll(
      resultsEnv({}),
      FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.Fetch)(fetch)))
    )
  )
)

describe("Azure cache transport", () => {
  it.layer(layer, { timeout: "30 seconds" })((it) => {
    it.effect(
      "uploads the envelope and downloads only the returned buffer slice",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BlobStore> {
        const frame = Result.getOrThrow(BlobEnvelope.encodeResult("metadata", new Uint8Array([7, 8]), S.String))
        const padded = Buffer.alloc(frame.length + 2)
        padded.set([99], 0)
        padded.set(frame, 1)
        padded.set([98], frame.length + 1)
        const upload = vi.spyOn(BlockBlobClient.prototype, "uploadData").mockResolvedValue({
          _response: toCompatResponse({
            request: createPipelineRequest({ url: "https://blob.example/upload" }),
            status: 201,
            headers: createHttpHeaders()
          })
        })
        const download = vi
          .spyOn(BlobClient.prototype, "downloadToBuffer")
          .mockResolvedValue(padded.subarray(1, padded.length - 1))
        const exercise = Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          BlobStoreError | BlobEnvelopeError,
          BlobStore
        > {
          const store = yield* BlobStore
          yield* store.put("key", { metadata: "metadata", body: new Uint8Array([7, 8]) }, S.String)
          assert.deepStrictEqual(upload.mock.calls[0]?.[0], frame)
          const got = yield* store.get("key", S.String)
          assertSome(got, { metadata: "metadata", body: new Uint8Array([7, 8]) })
          assert.isTrue(A.some(calls, (call) => call.method === "FinalizeCacheEntryUpload"))
        })
        yield* exercise().pipe(
          Effect.ensuring(
            Effect.sync(() => {
              upload.mockRestore()
              download.mockRestore()
            })
          )
        )
      })
    )
    it.effect(
      "maps both Azure rejections to keyed Unreachable errors",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BlobStore> {
        const upload = vi.spyOn(BlockBlobClient.prototype, "uploadData").mockRejectedValue("upload unavailable")
        const download = vi.spyOn(BlobClient.prototype, "downloadToBuffer").mockRejectedValue("download unavailable")
        const exercise = Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          void | O.Option<StoredBlob<string>>,
          BlobStore
        > {
          const store = yield* BlobStore
          const putError = yield* Effect.flip(store.put("key", { metadata: "m", body: new Uint8Array() }, S.String))
          const getError = yield* Effect.flip(store.get("key", S.String))
          for (const error of [putError, getError]) {
            assert.instanceOf(error, BlobStoreError)
            if (BlobStoreError.is(error)) {
              assert.strictEqual(error.key, "key")
              assert.strictEqual(error.reason, "Unreachable")
            }
          }
        })
        yield* exercise().pipe(
          Effect.ensuring(
            Effect.sync(() => {
              upload.mockRestore()
              download.mockRestore()
            })
          )
        )
      })
    )
  })
})
