/**
 * Fiber-resolved QuickBooks Online credentials and atomic, tenant-isolated connection storage contracts.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"

import {
  ConnectionKey,
  ConnectionStatus,
  QuickBooksConnection,
  ResolvedCredentials
} from "./QuickBooksConfig.config.ts"
import type { QuickBooksApiError } from "./QuickBooksError.errors.ts"
import { $I } from "./internal/identity.ts"

/**
 * Result of an atomic compare-and-swap update on a stored connection
 *
 * @see {@link CompareAndSwapResult.Encoded} for the input alternatives `Updated.Encoded` and `Conflict.Encoded`
 * @category models
 */
export const CompareAndSwapResult = S.TaggedUnion({
  Updated: {
    connection: QuickBooksConnection.pipe(
      S.annotateKey({ description: "Newly persisted connection with incremented version" })
    )
  },
  Conflict: {
    current: QuickBooksConnection.pipe(
      S.annotateKey({ description: "Current connection held in storage when expectedVersion did not match" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }
}).pipe(
  $I.annotate("CompareAndSwapResult", {
    description: "Result of an atomic compare-and-swap update on a stored connection"
  })
)

export type CompareAndSwapResult = typeof CompareAndSwapResult.Type

export declare namespace CompareAndSwapResult {
  /**
   * Successful compare-and-swap outcome.
   *
   * @category models
   */
  export type Updated = Extract<CompareAndSwapResult, { readonly _tag: "Updated" }>
  /**
   * Encoded namespace for a successful compare-and-swap outcome.
   *
   * @category models
   */
  export namespace Updated {
    /**
     * Encoded updated compare-and-swap outcome.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Updated"
      readonly connection: QuickBooksConnection.Encoded
    }
  }
  /**
   * Version conflict compare-and-swap outcome.
   *
   * @category models
   */
  export type Conflict = Extract<CompareAndSwapResult, { readonly _tag: "Conflict" }>
  /**
   * Encoded namespace for a version conflict compare-and-swap outcome.
   *
   * @category models
   */
  export namespace Conflict {
    /**
     * Encoded conflict compare-and-swap outcome.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Conflict"
      readonly current?: QuickBooksConnection.Encoded
    }
  }
  /**
   * Encoded compare-and-swap outcome union.
   *
   * @see {@link CompareAndSwapResult} for the schema that distinguishes the cases `Updated.Encoded` and `Conflict.Encoded`
   * @category models
   */
  export type Encoded = Updated.Encoded | Conflict.Encoded
}

/**
 * Storage contract for QuickBooks Online connections bound to environment, tenant and realm with atomic rotation.
 *
 * @category services
 */
export interface QuickBooksConnectionStoreShape {
  /** Reads the connection stored for one environment, tenant and realm key. */
  readonly get: (key: ConnectionKey) => Effect.Effect<O.Option<QuickBooksConnection>>
  /** Inserts or replaces a connection atomically under its environment, tenant and realm key. */
  readonly put: (connection: QuickBooksConnection) => Effect.Effect<QuickBooksConnection>
  /** Replaces a connection only when its stored version matches expectedVersion, returning the latest stored value on conflict. */
  readonly compareAndSwap: (input: {
    readonly expectedVersion: number
    readonly next: QuickBooksConnection
  }) => Effect.Effect<CompareAndSwapResult>
  /** Marks a stored connection as requiring reconnection without discarding its isolation key. */
  readonly markReconnectRequired: (key: ConnectionKey) => Effect.Effect<O.Option<QuickBooksConnection>>
  /** Removes a connection from storage when disconnected or revoked. */
  readonly remove: (key: ConnectionKey) => Effect.Effect<void>
}

/**
 * Injectable service storing authorized QuickBooks Online connections isolated by environment, tenant and realm.
 *
 * @category services
 */
export class QuickBooksConnectionStore extends Context.Service<
  QuickBooksConnectionStore,
  QuickBooksConnectionStoreShape
>()($I.id("QuickBooksConnectionStore")) {}

const cloneConnectionWith = (input: {
  readonly base: QuickBooksConnection
  readonly status?: ConnectionStatus
  readonly version: number
}): QuickBooksConnection => {
  const statusOpt = O.fromUndefinedOr(input.status)
  return QuickBooksConnection.make({
    key: input.base.key,
    accessToken: input.base.accessToken,
    refreshToken: input.base.refreshToken,
    accessTokenExpiresAt: input.base.accessTokenExpiresAt,
    refreshTokenExpiresAt: input.base.refreshTokenExpiresAt,
    scopes: input.base.scopes,
    status: O.isSome(statusOpt) ? statusOpt.value : input.base.status,
    version: input.version,
    apiBaseUrl: input.base.apiBaseUrl,
    minorVersion: input.base.minorVersion
  })
}

/**
 * In-memory atomic QuickBooksConnectionStore layer isolated by environment, tenant and realm.
 *
 * @category layers
 */
export const QuickBooksConnectionStoreMemory: Layer.Layer<QuickBooksConnectionStore> = Layer.effect(
  QuickBooksConnectionStore,
  Effect.gen(function* () {
    const storeRef = yield* Ref.make<HashMap.HashMap<string, QuickBooksConnection>>(HashMap.empty())

    const get: QuickBooksConnectionStoreShape["get"] = Effect.fn("QuickBooksConnectionStore.get")(function* (
      key: ConnectionKey
    ): Effect.fn.Return<O.Option<QuickBooksConnection>> {
      const current = yield* Ref.get(storeRef)
      return HashMap.get(current, ConnectionKey.storageKeyOf(key))
    })

    const put: QuickBooksConnectionStoreShape["put"] = Effect.fn("QuickBooksConnectionStore.put")(function* (
      connection: QuickBooksConnection
    ): Effect.fn.Return<QuickBooksConnection> {
      const storageKey = ConnectionKey.storageKeyOf(ConnectionKey.make(connection.key))
      return yield* Ref.modify(storeRef, (map) => {
        const existing = HashMap.get(map, storageKey)
        const nextVersion = O.match(existing, {
          onNone: () => connection.version,
          onSome: (prev) => prev.version + 1
        })
        const stored = cloneConnectionWith({ base: connection, version: nextVersion })
        return [stored, HashMap.set(map, storageKey, stored)] as const
      })
    })

    const compareAndSwap: QuickBooksConnectionStoreShape["compareAndSwap"] = Effect.fn(
      "QuickBooksConnectionStore.compareAndSwap"
    )(function* (input: {
      readonly expectedVersion: number
      readonly next: QuickBooksConnection
    }): Effect.fn.Return<CompareAndSwapResult> {
      const storageKey = ConnectionKey.storageKeyOf(ConnectionKey.make(input.next.key))
      return yield* Ref.modify(
        storeRef,
        (map): readonly [CompareAndSwapResult, HashMap.HashMap<string, QuickBooksConnection>] => {
          const existing = HashMap.get(map, storageKey)
          if (O.isNone(existing)) {
            return [CompareAndSwapResult.cases.Conflict.make({ current: O.none() }), map] as const
          }
          if (existing.value.version !== input.expectedVersion) {
            return [CompareAndSwapResult.cases.Conflict.make({ current: existing }), map] as const
          }
          const stored = cloneConnectionWith({ base: input.next, version: existing.value.version + 1 })
          return [
            CompareAndSwapResult.cases.Updated.make({ connection: stored }),
            HashMap.set(map, storageKey, stored)
          ] as const
        }
      )
    })

    const markReconnectRequired: QuickBooksConnectionStoreShape["markReconnectRequired"] = Effect.fn(
      "QuickBooksConnectionStore.markReconnectRequired"
    )(function* (key: ConnectionKey): Effect.fn.Return<O.Option<QuickBooksConnection>> {
      const storageKey = ConnectionKey.storageKeyOf(key)
      return yield* Ref.modify(storeRef, (map) => {
        const existing = HashMap.get(map, storageKey)
        if (O.isNone(existing)) {
          return [O.none(), map] as const
        }
        const updated = cloneConnectionWith({
          base: existing.value,
          status: ConnectionStatus.Enum.ReconnectRequired,
          version: existing.value.version + 1
        })
        return [O.some(updated), HashMap.set(map, storageKey, updated)] as const
      })
    })

    const remove: QuickBooksConnectionStoreShape["remove"] = Effect.fn("QuickBooksConnectionStore.remove")(function* (
      key: ConnectionKey
    ): Effect.fn.Return<void> {
      const storageKey = ConnectionKey.storageKeyOf(key)
      yield* Ref.update(storeRef, HashMap.remove(storageKey))
    })

    return QuickBooksConnectionStore.of({ get, put, compareAndSwap, markReconnectRequired, remove })
  })
)

/**
 * Per-request credentials resolver contract invoked on the calling fiber by the protocol.
 *
 * @category services
 */
export interface QuickBooksCredentialsShape {
  /** Resolves valid, non-expired credentials for the active connection on the calling fiber. */
  readonly resolve: Effect.Effect<ResolvedCredentials, QuickBooksApiError>
}

/**
 * Fiber-resolved QuickBooks Online credentials service injected into every generated operation.
 *
 * @category services
 */
export class QuickBooksCredentials extends Context.Service<QuickBooksCredentials, QuickBooksCredentialsShape>()(
  $I.id("QuickBooksCredentials")
) {}

/**
 * Builds a QuickBooksCredentials layer serving fixed resolved credentials for tests or single-connection scripts.
 *
 * @category layers
 */
export const QuickBooksCredentialsStatic = (credentials: ResolvedCredentials): Layer.Layer<QuickBooksCredentials> =>
  Layer.sync(QuickBooksCredentials, () => {
    const resolve: QuickBooksCredentialsShape["resolve"] = Effect.succeed(credentials)
    return QuickBooksCredentials.of({ resolve })
  })
