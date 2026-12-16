/**
 * The MSAL token-cache plugins: the edge where MSAL calls in and awaits a Promise, so the one file of the driver that
 * runs an Effect as a Promise. MSAL calls `beforeCacheAccess` and `afterCacheAccess` around every cache read and
 * write; a host-owned store answers through Effects, and the optional `@azure/msal-node-extensions` peer through its
 * own persistence.
 *
 * **Details**
 *
 * The extensions peer is optional: a host that sets `tokenCachePath` installs it, this workspace does not. It is
 * loaded with a dynamic import of a specifier held in a const, so TypeScript never resolves the module, and
 * `MsalNodeExtensions` mirrors the members of its 5.5.0 types the driver uses, so no ambient module declaration
 * shadows the real package types in a host program. The mirror is updated by hand when the driver uses more of it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"

import type { Configuration } from "@azure/msal-node"

import { M365Error } from "../M365.errors.ts"

/**
 * The cache plugin MSAL takes in its configuration.
 *
 * @category models
 */
export type ICachePlugin = NonNullable<NonNullable<Configuration["cache"]>["cachePlugin"]>

// A const, not a literal: a literal specifier would make TypeScript resolve the optional peer.
const MSAL_NODE_EXTENSIONS_SPECIFIER = "@azure/msal-node-extensions"

interface MsalPersistence {
  readonly load: () => Promise<string | null>
  readonly save: (contents: string) => Promise<void>
}

interface MsalNodeExtensions {
  readonly DataProtectionScope: {
    readonly CurrentUser: "CurrentUser"
    readonly LocalMachine: "LocalMachine"
  }
  readonly PersistenceCachePlugin: new (persistence: MsalPersistence) => ICachePlugin
  readonly PersistenceCreator: {
    readonly createPersistence: (config: {
      readonly accountName: string
      readonly cachePath: string
      readonly dataProtectionScope: "CurrentUser" | "LocalMachine"
      readonly serviceName: string
      readonly usePlaintextFileOnLinux: boolean
    }) => Promise<MsalPersistence>
  }
}

// The loaded module is the peer when it has the three members the driver reads.
const isMsalNodeExtensions = (u: unknown): u is MsalNodeExtensions =>
  P.isObject(u) &&
  P.hasProperty(u, "PersistenceCachePlugin") &&
  P.hasProperty(u, "PersistenceCreator") &&
  P.hasProperty(u, "DataProtectionScope")

/**
 * Host-supplied storage for the serialized MSAL token cache, as the plugin reads it.
 *
 * @category models
 */
export type TokenCacheStore = {
  readonly load: Effect.Effect<O.Option<string>, M365Error>
  readonly save: (contents: string) => Effect.Effect<void, M365Error>
}

/**
 * The plugin over a host-owned store: the loaded cache is deserialized before every MSAL cache access, and saved
 * only when MSAL changed it.
 *
 * @category constructors
 */
export const storePlugin = (store: TokenCacheStore): ICachePlugin => ({
  beforeCacheAccess: (context) =>
    store.load.pipe(
      Effect.map(
        O.match({
          onNone: () => undefined,
          onSome: (contents) => context.tokenCache.deserialize(contents)
        })
      ),
      Effect.runPromise
    ),
  afterCacheAccess: (context) =>
    Effect.runPromise(context.cacheHasChanged ? store.save(context.tokenCache.serialize()) : Effect.void)
})

/**
 * The plugin over the extensions peer's encrypted file at a path (DPAPI, Keychain or libsecret), failing with a
 * `Config` reason when the peer is not installed or refuses the path.
 *
 * @category constructors
 */
export const encryptedFilePlugin = Effect.fnUntraced(function* (
  cachePath: string
): Effect.fn.Return<ICachePlugin, M365Error> {
  const extensions = yield* Effect.tryPromise({
    try: () => import(MSAL_NODE_EXTENSIONS_SPECIFIER),
    catch: (cause) => M365Error.fromReason("Config", { cause })
  }).pipe(Effect.filterOrFail(isMsalNodeExtensions, () => M365Error.fromReason("Config")))
  const persistence = yield* Effect.tryPromise({
    try: () =>
      extensions.PersistenceCreator.createPersistence({
        accountName: "beep-m365-token-cache",
        cachePath,
        dataProtectionScope: extensions.DataProtectionScope.CurrentUser,
        serviceName: "beep-m365",
        usePlaintextFileOnLinux: false
      }),
    catch: (cause) => M365Error.fromReason("Config", { cause })
  })
  return new extensions.PersistenceCachePlugin(persistence)
})
