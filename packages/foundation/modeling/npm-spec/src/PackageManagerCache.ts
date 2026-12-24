/**
 * Default package-manager cache directory facts table by manager, platform, and home directory.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Match from "effect/Match"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * The package managers the default-cache table has a row for.
 *
 * **Details**
 *
 * Yarn has two rows (`yarn-classic` for v1 and `yarn-berry` for v2+) because the two series document different
 * default cache paths.
 *
 * **Example** (Read the cache-manager vocabulary)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { CachingPackageManager } from "@beep/npm-spec/PackageManagerCache"
 *
 * A.join(CachingPackageManager.literals, ",")
 * ```
 *
 * @see {@link CachingPackageManager.Encoded} for the input alternatives including `"npm"` and `"pnpm"`
 * @category models
 */
// literal-case: package manager CLI and release-line names
export const CachingPackageManager = LiteralKit(["npm", "pnpm", "yarn-classic", "yarn-berry", "bun"]).pipe(
  $I.annotate("CachingPackageManager", {
    description: "The package managers the default-cache table has a row for."
  }),
  withStatics((schema) => ({
    decodeResult: S.decodeResult(schema),
    decodeUnknownResult: S.decodeUnknownResult(schema)
  }))
)

export type CachingPackageManager = typeof CachingPackageManager.Type
export declare namespace CachingPackageManager {
  /**
   * `CachingPackageManager` as it is encoded.
   *
   * @see {@link CachingPackageManager} for the schema that distinguishes the cases including `"npm"` and `"pnpm"`
   * @category models
   */
  export type Encoded = "npm" | "pnpm" | "yarn-classic" | "yarn-berry" | "bun"
}

/**
 * The platform and home directory used to derive a package manager's default cache directory.
 *
 * **Details**
 *
 * `win32` selects Windows paths, `darwin` selects macOS paths, and any other platform falls back to Linux/XDG paths.
 *
 * **Example** (Construct cache-directory inputs)
 *
 * ```ts
 * import { DefaultCacheDirectoryOptions, PackageManagerCache } from "@beep/npm-spec/PackageManagerCache"
 *
 * const options = DefaultCacheDirectoryOptions.make({ platform: "darwin", home: "/srv/ci" })
 * PackageManagerCache.defaultDirectory("pnpm", options)
 * ```
 *
 * @see {@link DefaultCacheDirectoryOptions.Encoded} for the `platform` and `home` fields
 * @category models
 */
export class DefaultCacheDirectoryOptions extends S.Opaque<
  DefaultCacheDirectoryOptions,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    /** The `process.platform`-shaped platform name. */
    platform: S.String.pipe(
      S.annotateKey({
        description:
          "The process.platform-shaped platform; win32 is Windows, darwin is macOS, and anything else uses Linux/XDG defaults."
      })
    ),
    /** The user's home directory, e.g. `os.homedir()` or `$HOME`. */
    home: S.String.pipe(
      S.annotateKey({
        description: "The user's home directory, e.g. os.homedir() or $HOME."
      })
    )
  }).pipe(
    $I.annotate("DefaultCacheDirectoryOptions", {
      description: "The platform and home directory used to derive a package manager's default cache directory."
    })
  )
) {}

export declare namespace DefaultCacheDirectoryOptions {
  /**
   * `DefaultCacheDirectoryOptions` as it is encoded.
   *
   * @see {@link DefaultCacheDirectoryOptions} for the schema that checks the `platform` and `home` fields
   * @category models
   */
  export interface Encoded {
    readonly platform: string
    readonly home: string
  }
}

const joinUnderHomeWithoutNodePath = (params: {
  readonly home: string
  readonly windows: boolean
  readonly parts: ReadonlyArray<string>
}): string => A.join([params.home, ...params.parts], params.windows ? "\\" : "/")

/**
 * Default cache directories for each package manager on fresh machines.
 *
 * **Gotchas**
 *
 * Models defaults only and does not inspect environment variable overrides such as `$PNPM_HOME` or `$XDG_DATA_HOME`.
 *
 * **Example** (Find the default pnpm cache directory on macOS)
 *
 * ```ts
 * import { PackageManagerCache } from "@beep/npm-spec/PackageManagerCache"
 *
 * PackageManagerCache.defaultDirectory("pnpm", { platform: "darwin", home: "/srv/ci" })
 * ```
 *
 * @category getters
 */
export abstract class PackageManagerCache {
  /**
   * The literal schema of managers the table covers.
   *
   * **Example** (Inspect supported cache managers)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { PackageManagerCache } from "@beep/npm-spec/PackageManagerCache"
   *
   * A.contains(PackageManagerCache.Manager.literals, "pnpm")
   * ```
   *
   * @category models
   */
  static readonly Manager = CachingPackageManager

  /**
   * Compute the default cache directory for a package manager on a platform.
   *
   * **Details**
   *
   * - `npm`: `%LocalAppData%\npm-cache` on Windows, `~/.npm` on Posix.
   * - `pnpm`: `~/AppData/Local/pnpm/store` on Windows, `~/Library/pnpm/store` on macOS, `~/.local/share/pnpm/store` on Linux.
   * - `yarn-classic`: `%LocalAppData%\Yarn\Cache` on Windows, `~/Library/Caches/Yarn` on macOS, `~/.cache/yarn` on Linux.
   * - `yarn-berry`: `%LocalAppData%\Yarn\Berry\cache` on Windows, `~/.yarn/berry/cache` elsewhere.
   * - `bun`: `~/.bun/install/cache` on every platform.
   *
   * @category getters
   */
  static readonly defaultDirectory: {
    /**
     * Data-first: compute the default cache directory for `manager` and `options`.
     *
     * **Example** (Find the Linux npm cache directory)
     *
     * ```ts
     * import { PackageManagerCache } from "@beep/npm-spec/PackageManagerCache"
     *
     * PackageManagerCache.defaultDirectory("npm", { platform: "linux", home: "/var/ci" })
     * ```
     */
    (manager: CachingPackageManager, options: DefaultCacheDirectoryOptions.Encoded): string
    /**
     * Data-last: fix `options` and return a lookup over a package manager.
     *
     * **Example** (Find the Linux npm cache directory in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { PackageManagerCache } from "@beep/npm-spec/PackageManagerCache"
     *
     * pipe("npm" as const, PackageManagerCache.defaultDirectory({ platform: "linux", home: "/var/ci" }))
     * ```
     */
    (options: DefaultCacheDirectoryOptions.Encoded): (manager: CachingPackageManager) => string
  } = dual(2, (manager: CachingPackageManager, options: DefaultCacheDirectoryOptions.Encoded): string => {
    const windows = options.platform === "win32"
    const darwin = options.platform === "darwin"
    const join = (parts: ReadonlyArray<string>) => joinUnderHomeWithoutNodePath({ home: options.home, windows, parts })
    return Match.value(manager).pipe(
      Match.when("npm", () => (windows ? join(["AppData", "Local", "npm-cache"]) : join([".npm"]))),
      Match.when("pnpm", () =>
        windows
          ? join(["AppData", "Local", "pnpm", "store"])
          : darwin
            ? join(["Library", "pnpm", "store"])
            : join([".local", "share", "pnpm", "store"])
      ),
      Match.when("yarn-classic", () =>
        windows
          ? join(["AppData", "Local", "Yarn", "Cache"])
          : darwin
            ? join(["Library", "Caches", "Yarn"])
            : join([".cache", "yarn"])
      ),
      Match.when("yarn-berry", () =>
        windows ? join(["AppData", "Local", "Yarn", "Berry", "cache"]) : join([".yarn", "berry", "cache"])
      ),
      Match.when("bun", () => join([".bun", "install", "cache"])),
      Match.exhaustive
    )
  })
}
