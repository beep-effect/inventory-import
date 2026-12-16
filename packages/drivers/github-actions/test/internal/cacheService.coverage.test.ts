import { assert, it } from "@effect/vitest"
import { assertFailure, assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"

import type { CacheServiceClient } from "../../src/internal/cacheService.ts"
import { CacheHit, finalizeUpload, lookupDownload, reserveUpload } from "../../src/internal/cacheService.ts"
import { CONFLICT } from "../../src/internal/twirp.ts"

// One RPC a test client received.
interface RecordedCall {
  readonly method: string
  readonly body: Record<string, unknown>
}

it.effect(
  "cache RPCs reject absent upload URLs and unconfirmed finalization and preserve lookup keys",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
    const calls = yield* Ref.make<ReadonlyArray<RecordedCall>>([])
    const client = (response: unknown): CacheServiceClient<string> => ({
      call: dual(2, (method: string, body: Record<string, unknown>) =>
        Ref.update(calls, (recorded) => A.append(recorded, { method, body })).pipe(Effect.as(response))
      ),
      refused: (detail) => detail
    })
    const missingUrl = yield* reserveUpload(client({ ok: true }), "key", "version").pipe(Effect.result)
    assertFailure(missingUrl, "CreateCacheEntry returned no upload url")
    const reserved = yield* reserveUpload("key", "version")(client({ ok: true, signedUploadUrl: "https://upload" }))
    assertSome(reserved, "https://upload")
    const conflicted = yield* reserveUpload(client(CONFLICT), "key", "version")
    assertNone(conflicted)
    for (const response of [CONFLICT, { ok: false }]) {
      const unconfirmed = yield* finalizeUpload("key", "version", 12n)(client(response)).pipe(Effect.result)
      assertFailure(unconfirmed, "FinalizeCacheEntryUpload did not confirm the upload")
    }
    yield* finalizeUpload(client({ ok: true }), "key", "version", 12)
    const recorded = yield* Ref.get(calls)
    assertSome(A.last(recorded), {
      method: "FinalizeCacheEntryUpload",
      body: { key: "key", version: "version", size_bytes: "12" }
    })
    const lookedUpConflict = yield* lookupDownload(client(CONFLICT), "key", [], "version")
    assertNone(lookedUpConflict)
    const lookedUpRefused = yield* lookupDownload(client({ ok: false }), "key", [], "version")
    assertNone(lookedUpRefused)
    const lookedUpEmpty = yield* lookupDownload(client({ ok: true }), "key", [], "version")
    assertNone(lookedUpEmpty)
    const hit = yield* lookupDownload(
      "key",
      ["fallback"],
      "version"
    )(client({ ok: true, signedDownloadUrl: "https://download", matchedKey: "fallback" }))
    assertSome(hit, CacheHit.make({ url: "https://download", matchedKey: "fallback" }))
  })
)

it.effect(
  "cache hit schema requires matchedKey while accepting explicit undefined",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    for (const matchedKey of ["fallback", undefined]) {
      const hit = { url: "", matchedKey } satisfies CacheHit.Encoded
      const decoded = yield* S.decodeEffect(CacheHit)(hit)
      assert.deepStrictEqual(decoded, hit)
      const encoded = yield* S.encodeEffect(CacheHit)(CacheHit.make(hit))
      assert.deepStrictEqual(encoded, hit)
    }
    assert.isFalse(S.is(CacheHit)({ url: "https://download" }))
    assert.isFalse(S.is(CacheHit)({ url: "https://download", matchedKey: 1 }))
    assert.isFalse(S.is(CacheHit)({ url: 1, matchedKey: undefined }))
  })
)

it.effect(
  "upload outcome matching constructs refusal only for rejected responses",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
    const refusals = MutableRef.make(0)
    const client = (response: unknown): CacheServiceClient<string> => ({
      call: dual(2, (_method: string, _body: Record<string, unknown>) => Effect.succeed(response)),
      refused: (detail) => {
        MutableRef.increment(refusals)
        return detail
      }
    })
    const conflicted = yield* reserveUpload(client(CONFLICT), "key", "version")
    assertNone(conflicted)
    const reserved = yield* reserveUpload(client({ ok: true, signedUploadUrl: "https://upload" }), "key", "version")
    assertSome(reserved, "https://upload")
    yield* finalizeUpload(client({ ok: true }), "key", "version", 0)
    assert.strictEqual(MutableRef.get(refusals), 0)
    for (const response of [
      { ok: false, signedUploadUrl: "https://upload" },
      { ok: true, signedUploadUrl: "" }
    ]) {
      const refused = yield* reserveUpload(client(response), "key", "version").pipe(Effect.result)
      assertFailure(refused, "CreateCacheEntry returned no upload url")
    }
    const unconfirmed = yield* finalizeUpload(client(CONFLICT), "key", "version", 0).pipe(Effect.result)
    assertFailure(unconfirmed, "FinalizeCacheEntryUpload did not confirm the upload")
    assert.strictEqual(MutableRef.get(refusals), 3)
    const hit = yield* lookupDownload(client({ ok: true, signedDownloadUrl: "https://download" }), "key", [], "version")
    assertSome(hit, CacheHit.make({ url: "https://download", matchedKey: undefined }))
  })
)
