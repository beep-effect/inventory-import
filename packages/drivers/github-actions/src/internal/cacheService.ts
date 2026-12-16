/**
 * The Actions cache protocol both cache-backed services speak: a per-key client over the Twirp transport, the
 * reserve, finalize and lookup RPCs, and the hit a lookup answers.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as HttpClient from "effect/http/HttpClient"

import { $I } from "./identity.ts"
import type { TwirpResult } from "./twirp.ts"
import { CONFLICT, isOk, stringField, twirpCall, twirpFailureFields } from "./twirp.ts"

/**
 * The Twirp service the Actions cache protocol lives under.
 *
 * **Example** (Name the cache RPC service)
 *
 * ```ts
 * import { CACHE_SERVICE } from "./cacheService.ts"
 *
 * CACHE_SERVICE // => "github.actions.results.api.v1.CacheService"
 * ```
 *
 * @category constants
 */
export const CACHE_SERVICE = "github.actions.results.api.v1.CacheService"

/**
 * How a caller reaches the cache service for one key: the RPC, already mapped into the caller's error, and the
 * caller's own refusal.
 *
 * @category models
 */
export interface CacheServiceClient<E> {
  /** One RPC of the cache service, its failure already the caller's error. */
  readonly call: {
    /**
     * Data-first: the method and the JSON body.
     *
     * **Example** (Call an RPC)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { dual } from "effect/Function"
     *
     * import type { CacheServiceClient } from "./cacheService.ts"
     * import { CONFLICT } from "./twirp.ts"
     *
     * const client: CacheServiceClient<string> = {
     *   call: dual(2, (_method: string, _body: Record<string, unknown>) => Effect.succeed(CONFLICT)),
     *   refused: (detail: string) => detail
     * }
     * client.call("CreateCacheEntry", { key: "tool", version: "v1" }).pipe(Effect.runSync) === CONFLICT // => true
     * ```
     */
    (method: string, body: Record<string, unknown>): Effect.Effect<TwirpResult<unknown>, E>
    /**
     * Data-last: the JSON body, giving a function of the method.
     *
     * **Example** (Call an RPC in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { dual } from "effect/Function"
     *
     * import type { CacheServiceClient } from "./cacheService.ts"
     * import { CONFLICT } from "./twirp.ts"
     *
     * const client: CacheServiceClient<string> = {
     *   call: dual(2, (_method: string, _body: Record<string, unknown>) => Effect.succeed(CONFLICT)),
     *   refused: (detail: string) => detail
     * }
     * client.call({ key: "tool", version: "v1" })("CreateCacheEntry").pipe(Effect.runSync) === CONFLICT // => true
     * ```
     */
    (body: Record<string, unknown>): (method: string) => Effect.Effect<TwirpResult<unknown>, E>
  }
  /** The caller's error for an answer that refused what the RPC asked. */
  readonly refused: (detail: string) => E
}

/**
 * What a failed cache RPC reports, for one key: a refusal or an unreachable backend, in the shape both callers'
 * tagged errors take.
 *
 * @category models
 */
export type CacheServiceFailure = ReturnType<typeof twirpFailureFields> & { readonly key: string }

/**
 * What {@link cacheServiceFor} needs: the HTTP client, the caller's results-backend lookup (already failing with the
 * caller's error), and the caller's error constructor.
 *
 * @category models
 */
export interface CacheServiceOptions<E> {
  readonly backend: Effect.Effect<{ readonly baseUrl: string; readonly token: Redacted.Redacted<string> }, E>
  readonly fail: (failure: CacheServiceFailure) => E
  readonly http: HttpClient.HttpClient
}

/**
 * The per-key client both cache-backed services speak through: every RPC resolves the backend, calls the cache
 * service, and maps a Twirp failure into the caller's error naming the key.
 *
 * **Gotchas**
 *
 * Share reserve, upload, finalize and lookup between archive caches and envelope caches, keeping each caller's
 * per-key failure constructors. This protocol-only module depends on Effect and Twirp; Azure byte transfer stays in
 * the three consumers that license it, so lighter modules do not acquire the SDK.
 *
 * **Example** (Build a per-key client)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as HttpClient from "effect/http/HttpClient"
 *
 * import { cacheServiceFor } from "./cacheService.ts"
 *
 * const program = Effect.map(HttpClient.HttpClient, (http) =>
 *   cacheServiceFor({ http, backend: Effect.die("no backend"), fail: (failure) => failure })("key")
 * )
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category constructors
 */
export const cacheServiceFor =
  <E>(options: CacheServiceOptions<E>) =>
  (key: string): CacheServiceClient<E> => {
    const call: CacheServiceClient<E>["call"] = dual(
      2,
      Effect.fn("CacheService.call")(function* (
        method: string,
        body: Record<string, unknown>
      ): Effect.fn.Return<TwirpResult<unknown>, E> {
        const { baseUrl, token } = yield* options.backend
        return yield* twirpCall({ http: options.http, baseUrl, service: CACHE_SERVICE, token, method, body }).pipe(
          Effect.mapError((failure) => options.fail({ ...twirpFailureFields(failure), key }))
        )
      })
    )
    const refused: CacheServiceClient<E>["refused"] = (detail) => options.fail({ reason: "Refused", key, detail })
    return { call, refused }
  }

/**
 * Reserve `(key, version)` for an upload. `Option.none()` means another job saved this key first: entries are
 * immutable, so the cache already holds what the caller wanted and there is nothing left to do.
 *
 * @category programs
 */
export const reserveUpload: {
  /**
   * Data-first: the client, the key and the version.
   *
   * **Example** (Observe an existing cache reservation)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   * import * as O from "effect/Option"
   *
   * import { reserveUpload } from "./cacheService.ts"
   * import { CONFLICT } from "./twirp.ts"
   *
   * const client = {
   *   call: dual(2, (_method: string, _body: Record<string, unknown>) => Effect.succeed(CONFLICT)),
   *   refused: (detail: string) => detail
   * }
   * reserveUpload(client, "tool", "v1").pipe(Effect.runSync, O.isNone) // => true
   * ```
   */
  <E>(client: CacheServiceClient<E>, key: string, version: string): Effect.Effect<O.Option<string>, E>
  /**
   * Data-last: the key and the version, giving a function of the client.
   *
   * **Example** (Reserve an upload in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   * import * as O from "effect/Option"
   *
   * import { reserveUpload } from "./cacheService.ts"
   * import { CONFLICT } from "./twirp.ts"
   *
   * const client = {
   *   call: dual(2, (_method: string, _body: Record<string, unknown>) => Effect.succeed(CONFLICT)),
   *   refused: (detail: string) => detail
   * }
   * reserveUpload("tool", "v1")(client).pipe(Effect.runSync, O.isNone) // => true
   * ```
   */
  (key: string, version: string): <E>(client: CacheServiceClient<E>) => Effect.Effect<O.Option<string>, E>
} = dual(3, <E>(client: CacheServiceClient<E>, key: string, version: string): Effect.Effect<O.Option<string>, E> =>
  Effect.flatMap(client.call("CreateCacheEntry", { key, version }), (created) => {
    if (created === CONFLICT) {
      return Effect.succeedNone
    }
    const url = stringField(created, "signedUploadUrl")
    return !isOk(created) || P.isUndefined(url)
      ? Effect.fail(client.refused("CreateCacheEntry returned no upload url"))
      : Effect.succeedSome(url)
  })
)

/**
 * Confirm an upload. Not folded in with the reservation: an unfinalized upload leaves bytes in Azure that no lookup
 * can reach, a silent no-op that reads as a successful save, so it is a failure even though every byte arrived.
 *
 * @category programs
 */
export const finalizeUpload: {
  /**
   * Data-first: the client, the key, the version and the archive's size.
   *
   * **Example** (Compose upload finalization)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   *
   * import { finalizeUpload } from "./cacheService.ts"
   * import { CONFLICT } from "./twirp.ts"
   *
   * const client = {
   *   call: dual(2, (_method: string, _body: Record<string, unknown>) => Effect.succeed(CONFLICT)),
   *   refused: (detail: string) => detail
   * }
   * Effect.isEffect(finalizeUpload(client, "tool", "v1", 128)) // => true
   * ```
   */
  <E>(client: CacheServiceClient<E>, key: string, version: string, sizeBytes: number | bigint): Effect.Effect<void, E>
  /**
   * Data-last: the key, the version and the archive's size, giving a function of the client.
   *
   * **Example** (Finalize an upload in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   *
   * import { finalizeUpload } from "./cacheService.ts"
   * import { CONFLICT } from "./twirp.ts"
   *
   * const client = {
   *   call: dual(2, (_method: string, _body: Record<string, unknown>) => Effect.succeed(CONFLICT)),
   *   refused: (detail: string) => detail
   * }
   * Effect.isEffect(finalizeUpload("tool", "v1", 128)(client)) // => true
   * ```
   */
  (
    key: string,
    version: string,
    sizeBytes: number | bigint
  ): <E>(client: CacheServiceClient<E>) => Effect.Effect<void, E>
} = dual(
  4,
  <E>(
    client: CacheServiceClient<E>,
    key: string,
    version: string,
    sizeBytes: number | bigint
  ): Effect.Effect<void, E> =>
    Effect.flatMap(
      client.call("FinalizeCacheEntryUpload", { key, version, size_bytes: String(sizeBytes) }),
      (finalized) =>
        finalized === CONFLICT || !isOk(finalized)
          ? Effect.fail(client.refused("FinalizeCacheEntryUpload did not confirm the upload"))
          : Effect.void
    )
)

/**
 * A hit: where to download from, and which key in the ladder matched.
 *
 * **Example** (Validate a cache hit)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { CacheHit } from "./cacheService.ts"
 *
 * S.is(CacheHit)({ url: "https://cache.example/blob", matchedKey: undefined }) // => true
 * ```
 *
 * @see {@link CacheHit.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CacheHit extends S.Opaque<CacheHit, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String.pipe(S.annotateKey({ description: "The signed download URL." })),
    /** Absent when the backend did not say; a caller treats that as the primary key. */
    matchedKey: S.UndefinedOr(S.String).pipe(
      S.annotateKey({
        description: "The matched cache key; explicitly undefined when the backend did not say."
      })
    )
  }).pipe(
    $I.annotate("CacheHit", { description: "A hit: where to download from, and which key in the ladder matched." })
  )
) {}

export declare namespace CacheHit {
  /**
   * {@link CacheHit} as it is encoded.
   *
   * @see {@link CacheHit} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly url: string
    readonly matchedKey: string | undefined
  }
}

/**
 * The signed download url for a key, walking the restore-key ladder. `Option.none()` is a miss, not a failure: a cold
 * cache is the normal state.
 *
 * @category programs
 */
export const lookupDownload: {
  /**
   * Data-first: the client, the key, the restore keys and the version.
   *
   * **Example** (Observe a cold cache)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   * import * as O from "effect/Option"
   *
   * import { lookupDownload } from "./cacheService.ts"
   * import { CONFLICT } from "./twirp.ts"
   *
   * const client = {
   *   call: dual(2, (_method: string, _body: Record<string, unknown>) => Effect.succeed(CONFLICT)),
   *   refused: (detail: string) => detail
   * }
   * lookupDownload(client, "tool", ["fallback"], "v1").pipe(Effect.runSync, O.isNone) // => true
   * ```
   */
  <E>(
    client: CacheServiceClient<E>,
    key: string,
    restoreKeys: ReadonlyArray<string>,
    version: string
  ): Effect.Effect<O.Option<CacheHit>, E>
  /**
   * Data-last: the key, the restore keys and the version, giving a function of the client.
   *
   * **Example** (Look a key up in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   * import * as O from "effect/Option"
   *
   * import { lookupDownload } from "./cacheService.ts"
   * import { CONFLICT } from "./twirp.ts"
   *
   * const client = {
   *   call: dual(2, (_method: string, _body: Record<string, unknown>) => Effect.succeed(CONFLICT)),
   *   refused: (detail: string) => detail
   * }
   * lookupDownload("tool", [], "v1")(client).pipe(Effect.runSync, O.isNone) // => true
   * ```
   */
  (
    key: string,
    restoreKeys: ReadonlyArray<string>,
    version: string
  ): <E>(client: CacheServiceClient<E>) => Effect.Effect<O.Option<CacheHit>, E>
} = dual(
  4,
  <E>(
    client: CacheServiceClient<E>,
    key: string,
    restoreKeys: ReadonlyArray<string>,
    version: string
  ): Effect.Effect<O.Option<CacheHit>, E> =>
    Effect.map(client.call("GetCacheEntryDownloadURL", { key, restore_keys: [...restoreKeys], version }), (found) => {
      if (found === CONFLICT || !isOk(found)) {
        return O.none()
      }
      const url = stringField(found, "signedDownloadUrl")
      return P.isUndefined(url) ? O.none() : CacheHit.makeOption({ url, matchedKey: stringField(found, "matchedKey") })
    })
)
