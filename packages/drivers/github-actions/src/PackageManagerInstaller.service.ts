/**
 * Provisions exact package-manager versions through the runner's tool cache.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual, pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { IntegrityHashBrand } from "@beep/npm-spec/IntegrityHash"
import { CorepackIntegrityHash, IntegrityHash } from "@beep/npm-spec/IntegrityHash"
import { PackageManagerPin, PackageManagerPinName } from "@beep/npm-spec/PackageManagerPin"
import { DEFAULT_REGISTRY } from "@beep/npm-spec/RegistryKind"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { UnknownValue } from "@beep/schema/Wire"
import { HostProcessArchitecture, HostProcessPlatform } from "@beep/utils/HostProcess"
import * as O from "@beep/utils/Option"

import { ActionEnvironment } from "./ActionEnvironment.service.ts"
import type { ToolInstallerError } from "./ToolInstaller.service.ts"
import { ToolInstaller } from "./ToolInstaller.service.ts"
import { digestFileHex } from "./internal/digest.ts"
import { escapesRoot, realDestination, typeAt } from "./internal/fsProbe.ts"
import { $I } from "./internal/identity.ts"
import { detailText, framed } from "./internal/messageText.ts"
import {
  PNPM_EXE_PREFIX,
  caselessEquals,
  detectMusl,
  isNodeScript,
  pnpmExeTarget,
  strongestSri
} from "./internal/pnpmExe.ts"
import { isWindowsRunner } from "./internal/runner.ts"
import { unstubbed } from "./internal/testDouble.ts"

const BinName = S.String.check(
  S.isPattern(/^(?!\.{1,2}$)[^/\\:\x00]+$/, {
    title: "Package manager bin name",
    description: "A nonempty filename component without path separators, drive prefixes or NUL bytes."
  })
).pipe(
  $I.annotate("BinName", { description: "A package manager command name confined to one shim filename." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const WindowsDeviceName = S.String.check(
  S.isPattern(/^(?:CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])(?:\.|$)/i, {
    title: "Windows reserved device name",
    description: "A reserved Win32 device stem, including names with extensions."
  })
).pipe(
  $I.annotate("WindowsDeviceName", { description: "A command name that Windows resolves as a device." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const WindowsShimTarget = S.String.check(
  S.isPattern(/^[^"%!\x00-\x1f\x7f]+$/, {
    title: "Literal Windows shim target",
    description:
      "A complete target without quotes, cmd expansion markers or control bytes; path separators are allowed."
  })
).pipe(
  $I.annotate("WindowsShimTarget", { description: "A complete path safe inside a quoted cmd argument." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/** What `npm --version` prints, read without the line break around it. */
const NpmVersionOutput = S.String.pipe(
  S.decode(SchemaTransformation.trim()),
  $I.annotate("NpmVersionOutput", { description: "The version npm prints, without surrounding whitespace." }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

/**
 * Why a package manager could not be provisioned.
 *
 * **Details**
 *
 * `DownloadFailed`, `ExtractFailed` and `CacheFailed` mirror the `ToolInstallerError` that caused them;
 * `IntegrityMismatch` and `IntegrityMissing` are the integrity rules; `UnsupportedPlatform` means no build exists for
 * the runner; `LayoutUnexpected` means the artifact is not shaped like the package manager it claims to be.
 *
 * **Example** (Recognize a layout failure)
 *
 * ```ts
 * import { PackageManagerInstallerReason } from "@beep/github-actions/PackageManagerInstaller"
 *
 * PackageManagerInstallerReason.is.LayoutUnexpected("LayoutUnexpected") // => true
 * ```
 *
 * @see {@link PackageManagerInstallerReason.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const PackageManagerInstallerReason = LiteralKit([
  "DownloadFailed",
  "ExtractFailed",
  "IntegrityMismatch",
  "IntegrityMissing",
  "UnsupportedPlatform",
  "LayoutUnexpected",
  "CacheFailed"
]).pipe(
  $I.annotate("PackageManagerInstallerReason", { description: "Why a package manager could not be provisioned." })
)

export type PackageManagerInstallerReason = typeof PackageManagerInstallerReason.Type

export declare namespace PackageManagerInstallerReason {
  /**
   * {@link PackageManagerInstallerReason} as it is encoded.
   *
   * @see {@link PackageManagerInstallerReason} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | "DownloadFailed"
    | "ExtractFailed"
    | "IntegrityMismatch"
    | "IntegrityMissing"
    | "UnsupportedPlatform"
    | "LayoutUnexpected"
    | "CacheFailed"
}

/**
 * Raised when a package manager cannot be provisioned on the runner.
 *
 * **Example** (Inspect an integrity requirement failure)
 *
 * ```ts
 * import { PackageManagerInstallerError } from "@beep/github-actions/PackageManagerInstaller"
 *
 * const error = PackageManagerInstallerError.make({ reason: "IntegrityMissing", manager: "pnpm", version: "10.13.1" })
 * error.reason // => "IntegrityMissing"
 * ```
 *
 * @see {@link PackageManagerInstallerError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class PackageManagerInstallerError extends S.TaggedError<
  PackageManagerInstallerError,
  { readonly brand: unique symbol }
>($I.id("PackageManagerInstallerError"))(
  "PackageManagerInstallerError",
  {
    /**
     * `DownloadFailed`, `ExtractFailed` and `CacheFailed` mirror the {@link ToolInstallerError} that caused them,
     * preserved on `cause` (`CacheFailed` also covers a shim that could not be written into the entry).
     * `IntegrityMismatch`: the downloaded artifact does not hash to what the pin or the `integrity` option (or, for
     * pnpm 12's native binary, the registry or the caller's `nativeIntegrity`) declares; nothing was cached. Also
     * raised before anything runs when the `integrity` option is malformed or disagrees with the pin.
     * `IntegrityMissing`: neither the pin nor the `integrity` option carries integrity and the caller asked for
     * `requireIntegrity`, or, with `subject` naming the package, the caller supplied `nativeIntegrity` without an
     * entry for the host's `@pnpm/exe.*` package. `UnsupportedPlatform`: no build exists for this runner's OS and
     * architecture: bun publishes none, or pnpm 12 ships no `@pnpm/exe.*` native binary for it.
     * `LayoutUnexpected`: the artifact extracted, but its contents are not shaped like the package manager it
     * claims to be.
     */
    reason: PackageManagerInstallerReason.pipe(
      S.annotateKey({
        description:
          "`DownloadFailed`, `ExtractFailed` and `CacheFailed` mirror the ToolInstallerError that caused them, preserved on `cause` (`CacheFailed` also covers a shim that could not be written into the entry). `IntegrityMismatch`: the downloaded artifact does not hash to what the pin or the `integrity` option (or, for pnpm 12's native binary, the registry or the caller's `nativeIntegrity`) declares; nothing was cached. Also raised before anything runs when the `integrity` option is malformed or disagrees with the pin. `IntegrityMissing`: neither the pin nor the `integrity` option carries integrity and the caller asked for `requireIntegrity`, or, with `subject` naming the package, the caller supplied `nativeIntegrity` without an entry for the host's `@pnpm/exe.*` package. `UnsupportedPlatform`: no build exists for this runner's OS and architecture: bun publishes none, or pnpm 12 ships no `@pnpm/exe.*` native binary for it. `LayoutUnexpected`: the artifact extracted, but its contents are not shaped like the package manager it claims to be."
      })
    ),
    /** The package manager being installed. */
    manager: PackageManagerPinName.pipe(S.annotateKey({ description: "The package manager being installed." })),
    /** The exact version being installed, in string form. */
    version: S.String.pipe(S.annotateKey({ description: "The exact version being installed, in string form." })),
    /** What was being worked on: a url, a path, or an OS/arch pair. */
    subject: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "What was being worked on: a url, a path, or an OS/arch pair." })
    ),
    /** The integrity the pin declares (`<algo>.<hex>`), on a mismatch. */
    expected: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The integrity the pin declares (`<algo>.<hex>`), on a mismatch." })
    ),
    /** The integrity the artifact actually hashed to, on a mismatch. */
    actual: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The integrity the artifact actually hashed to, on a mismatch." })
    ),
    /** The underlying failure, preserved structurally. */
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "Raised when a package manager cannot be provisioned on the runner." }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)

  /**
   * Explains the provisioning failure using the manager pin and available diagnostic fields.
   *
   * **Example** (Read a download failure explanation)
   *
   * ```ts
   * import { PackageManagerInstallerError } from "@beep/github-actions/PackageManagerInstaller"
   *
   * const error = PackageManagerInstallerError.make({ reason: "DownloadFailed", manager: "pnpm", version: "10.13.1" })
   * error.message // => "Could not download pnpm@10.13.1"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    const pin = `${this.manager}@${this.version}`
    return PackageManagerInstallerReason.match(this.reason, {
      DownloadFailed: () => `Could not download ${pin}${framed({ prefix: " from " })(this.subject)}`,
      ExtractFailed: () => `Could not extract ${pin}${framed({ prefix: " (", closing: ")" })(this.subject)}`,
      IntegrityMismatch: () =>
        P.isUndefined(this.expected) || P.isUndefined(this.actual)
          ? `Could not verify the integrity of ${pin}${framed({ prefix: " (", closing: ")" })(this.subject)}`
          : `Integrity mismatch for ${pin}: expected ${this.expected}, got ${this.actual}`,
      IntegrityMissing: () =>
        P.isUndefined(this.subject)
          ? `Neither the pin for ${pin} nor the integrity option carries an integrity hash, and requireIntegrity is set`
          : `No integrity was supplied for ${this.subject}, which ${pin} needs on this runner`,
      UnsupportedPlatform: () => `No ${pin} build is published for ${this.subject}`,
      LayoutUnexpected: () => `The ${pin} artifact does not have the expected layout${detailText(this.subject)}`,
      CacheFailed: () => `Could not cache ${pin} into the tool cache${detailText(this.subject)}`
    })
  }
}

export declare namespace PackageManagerInstallerError {
  /**
   * {@link PackageManagerInstallerError} as it is encoded.
   *
   * @see {@link PackageManagerInstallerError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "PackageManagerInstallerError"
    readonly reason: PackageManagerInstallerReason.Encoded
    readonly manager: PackageManagerPinName.Encoded
    readonly version: string
    readonly subject?: string
    readonly expected?: string
    readonly actual?: string
    readonly cause?: S.Json
  }
}

/**
 * Structural provisioning options; absent fields stay absent and an explicit undefined is rejected.
 *
 * **Details**
 *
 * How {@link PackageManagerInstallerShape.install} should behave.
 *
 * **Example** (Validate install options)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { PackageManagerInstallOptions } from "@beep/github-actions/PackageManagerInstaller"
 *
 * S.is(PackageManagerInstallOptions)({ requireIntegrity: true }) // => true
 * ```
 *
 * @see {@link PackageManagerInstallOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PackageManagerInstallOptions extends S.Opaque<
  PackageManagerInstallOptions,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    /**
     * Fail with `IntegrityMissing` when neither the pin nor the `integrity` option carries an integrity hash, instead
     * of proceeding with a logged warning. Off when absent, because in-the-wild `devEngines` pins routinely carry no
     * integrity.
     */
    requireIntegrity: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({ description: "Require an integrity authority before provisioning." })
    ),
    /**
     * The expected integrity of the manager's own artifact, supplied beside the pin rather than through its
     * `+<integrity>` tail: for a caller whose digest comes from somewhere other than the pin (a lockfile, or the
     * registry's `dist.integrity`) and that should not have to rewrite the pin to carry it.
     *
     * **Details**
     *
     * Corepack form only (`<algo>.<hex>`), the same brand the pin's own `integrity` carries; convert a registry or
     * lockfile SRI string with `CorepackIntegrityHash.fromSri` from `@beep/npm-spec/IntegrityHash`. It verifies
     * exactly what a pin integrity verifies (the registry tarball for npm, pnpm and yarn 1.x, the standalone
     * `yarn.js` for yarn 2+, the platform zip for bun) and stands in for the pin's in every rule: it silences the
     * "carries no integrity hash" warning, satisfies `requireIntegrity`, and a tool-cache hit is answered without
     * re-verifying, exactly as it is for an integrity-carrying pin.
     *
     * Fail-closed, before any cache lookup or download: a value not in corepack form (an SRI or yarn hash) fails with
     * `IntegrityMismatch` on its could-not-verify arm (no `expected`, no `actual`, `subject` naming the option); and
     * when the pin also carries an integrity and the two differ, the install fails with `IntegrityMismatch`
     * (`expected` is this option, `subject` names the pin's value): neither is chosen silently. Equal values verify
     * once. It governs the wrapper only; pnpm 12's native binary is `nativeIntegrity`'s business.
     */
    integrity: S.optionalKey(IntegrityHash).pipe(
      S.annotateKey({ description: "The existing branded integrity hash supplied alongside the pin." })
    ),
    /**
     * The npm registry host the npm, pnpm and yarn tarballs download from; `https://registry.npmjs.org` when absent.
     * A corporate mirror qualifies when it serves the standard `/<name>/-/<basename>-<version>.tgz` tarball route and,
     * for pnpm 12 and later, whose native binary is a second artifact verified against the registry's own integrity,
     * the `/<name>/<version>` packument route as JSON carrying `dist.integrity`. A tarball-only proxy fails a pnpm 12
     * pin with `DownloadFailed` naming that packument url, unless `nativeIntegrity` vouches for the host's native
     * package, which skips the packument. bun does not ship through a registry: its per-platform zip always comes
     * from GitHub releases.
     */
    registry: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The optional registry override; the install operation supplies its default." })
    ),
    /**
     * The expected Subresource Integrity of each pnpm native-binary package, keyed by bare package name with no
     * version (`"@pnpm/exe.linux-x64"`), usually read straight from the lockfile, which records every platform's
     * entry.
     *
     * **Details**
     *
     * Consulted only for a pin whose wrapper overlays a native binary (pnpm 12 and later); every other pin ignores it.
     * When supplied, the installer verifies the host's `@pnpm/exe.<target>` tarball against this map's entry (its
     * strongest listed algorithm) INSTEAD of the registry's packument, so the packument route is never requested and
     * a tarball-only mirror suffices. Fail-closed throughout: a map with no entry for the host's package fails with
     * `IntegrityMissing` naming that package, an entry carrying no parseable SRI fails with `IntegrityMismatch` (the
     * could-not-verify arm), and a tarball that hashes to anything else fails with `IntegrityMismatch` naming the
     * tarball url. Absent, the registry's own `dist.integrity` is the authority. A tool-cache hit is answered without
     * re-verifying, exactly as the pin's own integrity is.
     */
    nativeIntegrity: S.optionalKey(S.Record(S.String, S.String)).pipe(
      S.annotateKey({ description: "Native package names mapped to caller-supplied SRI strings." })
    ),
    /**
     * Whether an npm pin may be answered by the runner's own ambient npm; allowed when absent.
     *
     * **Gotchas**
     *
     * Set `false` when the run REPLACES node: a consumer that installs a pinned node in the same run puts that node's
     * bundled npm ahead of the runner's on every path that matters afterward (the install child's `PATH`, and every
     * later workflow step via `GITHUB_PATH`). The ambient probe interrogates the RUNNER's npm, so its exact-version
     * match can diverge from the npm that actually executes once the pinned node shadows it. Suppressing the probe
     * skips it entirely (no `npm --version` is ever spawned) and the install goes straight to the tool-cache and dist
     * path, answering `source: "ToolCache"` with its own `binDir` as usual.
     */
    allowAmbient: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({ description: "Whether the install operation may use the runner ambient npm." })
    )
  }).pipe(
    $I.annotate("PackageManagerInstallOptions", {
      description: "Structural provisioning options; absent fields stay absent and an explicit undefined is rejected."
    })
  )
) {}

export declare namespace PackageManagerInstallOptions {
  /**
   * {@link PackageManagerInstallOptions} as it is encoded.
   *
   * @see {@link PackageManagerInstallOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly requireIntegrity?: boolean
    readonly integrity?: IntegrityHash.Encoded
    readonly registry?: string
    readonly nativeIntegrity?: { readonly [x: string]: string }
    readonly allowAmbient?: boolean
  }

  /**
   * The field values {@link PackageManagerInstaller} takes: the `integrity` option already an admitted
   * `IntegrityHash` (decoded, or built by its schema), so nothing re-validates it.
   *
   * @category models
   */
  export type Admitted = S.Struct.Type<typeof PackageManagerInstallOptions.fields>
}

/**
 * A package manager the runner's own toolchain already had: nothing was downloaded and nothing was cached, so there is
 * no directory to publish.
 *
 * **Details**
 *
 * `bins` values are bare command names (`npm`, `npx`) resolved through the ambient `PATH`: the toolchain already put
 * them there.
 *
 * **Example** (Construct an ambient npm record)
 *
 * ```ts
 * import { AmbientPackageManager } from "@beep/github-actions/PackageManagerInstaller"
 *
 * const manager = AmbientPackageManager.make({ name: "npm", version: "11.0.0", bins: { npm: "npm", npx: "npx" } })
 * manager.bins.npm // => "npm"
 * ```
 *
 * @see {@link AmbientPackageManager.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class AmbientPackageManager extends S.Opaque<AmbientPackageManager, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The discriminant: the runner's own toolchain answered. */
    source: S.tag("Ambient").pipe(
      S.annotateKey({ description: "The discriminant: the runner's own toolchain answered." })
    ),
    /** The package-manager name (`npm`, `pnpm`, `yarn` or `bun`). */
    name: PackageManagerPinName.pipe(
      S.annotateKey({ description: "The package-manager name (`npm`, `pnpm`, `yarn` or `bun`)." })
    ),
    /** The exact installed version, in string form. */
    version: S.String.pipe(S.annotateKey({ description: "The exact installed version, in string form." })),
    /** Bin name to the ambient command name that invokes it. */
    bins: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "Bin name to the ambient command name that invokes it." })
    )
  }).pipe(
    $I.annotate("AmbientPackageManager", {
      description:
        "A package manager the runner's own toolchain already had: nothing was downloaded and nothing was cached, so there is no directory to publish."
    })
  )
) {}

export declare namespace AmbientPackageManager {
  /**
   * {@link AmbientPackageManager} as it is encoded.
   *
   * @see {@link AmbientPackageManager} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly source: "Ambient"
    readonly name: PackageManagerPinName.Encoded
    readonly version: string
    readonly bins: { readonly [x: string]: string }
  }
}

/**
 * A package manager living in the runner's tool cache: found there, or installed into it by this call.
 *
 * **Details**
 *
 * `binDir` is the directory a consumer hands to `ActionOutputs.addPath` to make the manager invocable by name in
 * subsequent workflow steps. For the npm-registry managers it is the entry's `.bin` directory of executable shims this
 * installer writes (`#!/bin/sh` exec wrappers, or `.cmd` wrappers on Windows); for bun it is the entry directory
 * itself, because the cached `bun` binary is directly executable and a shim would add nothing but a fork. `bins`
 * still maps each published bin name to the underlying entry: a Node script to run with `node` for npm, yarn and
 * pnpm 11 and earlier; an executable to run directly for bun and for pnpm 12+, whose `pnpm` is the host's native
 * binary (overlaid onto the cached wrapper the way pnpm's own install script does) and whose `pn`/`pnpx`/`pnx` are
 * shell aliases of it. Each shim already applies that distinction. Calling `addPath` remains deliberately the
 * consumer's move, and `addPath` targets *subsequent* steps: a same-process probe must use the absolute paths in
 * `bins` or `binDir`.
 *
 * **Example** (Locate cached executable shims)
 *
 * ```ts
 * import { CachedPackageManager } from "@beep/github-actions/PackageManagerInstaller"
 *
 * const manager = CachedPackageManager.make({
 *   name: "pnpm",
 *   version: "10.13.1",
 *   directory: "/tools/pnpm/10.13.1/x64",
 *   binDir: "/tools/pnpm/10.13.1/x64/.bin",
 *   bins: { pnpm: "/tools/pnpm/10.13.1/x64/bin/pnpm.cjs" }
 * })
 * manager.binDir // => "/tools/pnpm/10.13.1/x64/.bin"
 * ```
 *
 * @see {@link CachedPackageManager.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class CachedPackageManager extends S.Opaque<CachedPackageManager, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The discriminant: the manager lives in the tool cache. */
    source: S.tag("ToolCache").pipe(
      S.annotateKey({ description: "The discriminant: the manager lives in the tool cache." })
    ),
    /** The package-manager name (`npm`, `pnpm`, `yarn` or `bun`). */
    name: PackageManagerPinName.pipe(
      S.annotateKey({ description: "The package-manager name (`npm`, `pnpm`, `yarn` or `bun`)." })
    ),
    /** The exact installed version, in string form. */
    version: S.String.pipe(S.annotateKey({ description: "The exact installed version, in string form." })),
    /** The cached entry: `<tool-cache>/<name>/<version>/<arch>`. */
    directory: S.String.pipe(
      S.annotateKey({ description: "The cached entry: `<tool-cache>/<name>/<version>/<arch>`." })
    ),
    /** The directory to `addPath`: executable shims, or bun's own directory. */
    binDir: S.String.pipe(
      S.annotateKey({ description: "The directory to `addPath`: executable shims, or bun's own directory." })
    ),
    /** Bin name to the absolute path of the underlying entry point. */
    bins: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "Bin name to the absolute path of the underlying entry point." })
    )
  }).pipe(
    $I.annotate("CachedPackageManager", {
      description:
        "A package manager living in the runner's tool cache: found there, or installed into it by this call."
    })
  )
) {}

export declare namespace CachedPackageManager {
  /**
   * {@link CachedPackageManager} as it is encoded.
   *
   * @see {@link CachedPackageManager} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly source: "ToolCache"
    readonly name: PackageManagerPinName.Encoded
    readonly version: string
    readonly directory: string
    readonly binDir: string
    readonly bins: { readonly [x: string]: string }
  }
}

/**
 * An installed package manager, discriminated by `source`: `Ambient` carries no directory, `ToolCache` carries the
 * cached `directory` and the `addPath`-able `binDir`.
 *
 * **Details**
 *
 * The union is a schema, so the record round-trips through `ActionState` for a later phase to read back.
 *
 * **Gotchas**
 *
 * Construct the variant classes, never the union: {@link AmbientPackageManager}`.make` and
 * {@link CachedPackageManager}`.make` fill `source` from their tag, and a wrong field names the variant it belongs to.
 *
 * **Example** (Recognize an ambient variant)
 *
 * ```ts
 * import { AmbientPackageManager, InstalledPackageManager } from "@beep/github-actions/PackageManagerInstaller"
 *
 * const manager = AmbientPackageManager.make({ name: "npm", version: "11.0.0", bins: { npm: "npm", npx: "npx" } })
 * InstalledPackageManager.guards.Ambient(manager) // => true
 * ```
 *
 * @see {@link InstalledPackageManager.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const InstalledPackageManager = S.Union([AmbientPackageManager, CachedPackageManager]).pipe(
  $I.annotate("InstalledPackageManager", {
    description:
      "An installed package manager, discriminated by `source`: `Ambient` carries no directory, `ToolCache` carries the cached `directory` and the `addPath`-able `binDir`."
  }),
  S.toTaggedUnion("source")
)

export type InstalledPackageManager = typeof InstalledPackageManager.Type

export declare namespace InstalledPackageManager {
  /**
   * {@link InstalledPackageManager} as it is encoded.
   *
   * @see {@link InstalledPackageManager} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = AmbientPackageManager.Encoded | CachedPackageManager.Encoded
}

/**
 * The members of the {@link PackageManagerInstaller} service: `install` the exact package-manager version a pin
 * names.
 *
 * @category services
 */
export interface PackageManagerInstallerShape {
  /**
   * Provision the exact package-manager version a pin names, answering with where it landed and how to invoke it.
   *
   * **Gotchas**
   *
   * An integrity-less pin may proceed with a warning because devEngines pins commonly omit it, but requireIntegrity is
   * decided on inputs before cache, ambient probing or download: a cache hit cannot launder a missing checksum, and an
   * option-supplied checksum counts.
   *
   * Settle one effective pin before every path. Validate the integrity option as corepack `<algo>.<hex>` once even
   * though its input type accepts broader IntegrityHash forms. Refuse disagreement with pin integrity instead of
   * preferring either. A malformed supplied option is could-not-verify IntegrityMismatch without expected/actual,
   * rather than incorrectly reporting IntegrityMissing.
   *
   * Package roots must be real directories. Bin links may resolve only inside them: a manifest target that climbs out of the package
   * root must not escape into a file the archive never owned for existence checks, chmod, shim execution or published bin
   * paths. Preflight every target, shim directory and destination before writing any shim, including literal .cmd
   * representability on Windows, so a later hostile bin leaves no partial shim set.
   *
   * The shared cache may have been populated by the runner image, setup actions or older writers with no shims.
   * Regenerate missing shims without replacing ones owned by another writer; failure to write remains typed
   * CacheFailed rather than a silent PATH hole.
   *
   * For pnpm native binaries, settle the expected checksum before fetching the roughly 36 MB archive: a supplied
   * nativeIntegrity map is authoritative and skips packument lookup, otherwise the exact-version registry
   * dist.integrity is authoritative. Either unavailable authority fails closed; this second artifact has no
   * integrity-less posture.
   *
   * Bun has no corepack integrity authority: its checksum covers the downloaded platform zip and is inherently
   * platform-specific. npm, pnpm and Yarn 1 corepack pins cover registry tarball bytes; Yarn 2 and later pins cover
   * the standalone yarn script from repo.yarnpkg.com, byte-identical to the yarn script in the bin folder of
   * cli-dist, so verify that extracted file instead.
   *
   * Prefer the runner npm only when it already matches the pin; a failed probe falls through to distribution install
   * rather than failing. allowAmbient=false suppresses the probe entirely when replacing node, because the current
   * npm is about to be shadowed and is not the one that will execute.
   */
  readonly install: {
    /**
     * Data-last: the options, giving a function of the pin.
     *
     * **Example** (Install a pin named last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { PackageManagerInstallerShape } from "@beep/github-actions/PackageManagerInstaller"
     * import { PackageManagerInstaller } from "@beep/github-actions/PackageManagerInstaller"
     * import { PackageManagerPin } from "@beep/npm-spec/PackageManagerPin"
     *
     * const program = Effect.gen(function* () {
     *   const installer: PackageManagerInstallerShape = yield* PackageManagerInstaller
     *   const pin = yield* PackageManagerPin.parse("pnpm@10.13.1")
     *   return yield* installer.install({ requireIntegrity: false })(pin)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: PackageManagerInstallOptions.Admitted
    ): (self: PackageManagerPin) => Effect.Effect<InstalledPackageManager, PackageManagerInstallerError>
    /**
     * Data-first: the pin and the options in one call.
     *
     * **Example** (Install a pin with no options)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { PackageManagerInstallerShape } from "@beep/github-actions/PackageManagerInstaller"
     * import { PackageManagerInstaller } from "@beep/github-actions/PackageManagerInstaller"
     * import { PackageManagerPin } from "@beep/npm-spec/PackageManagerPin"
     *
     * const program = Effect.gen(function* () {
     *   const installer: PackageManagerInstallerShape = yield* PackageManagerInstaller
     *   const pin = yield* PackageManagerPin.parse("pnpm@10.13.1")
     *   return yield* installer.install(pin, {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: PackageManagerPin,
      options: PackageManagerInstallOptions.Admitted
    ): Effect.Effect<InstalledPackageManager, PackageManagerInstallerError>
  }
}

/** Where the npm-registry managers download from, and who vouches for pnpm's native binary. */
interface RegistrySource {
  readonly nativeIntegrity: O.Option<Readonly<Record<string, string>>>
  readonly registry: string
}

/** What a package's own manifest says about its entry points. */
interface PackageManifest {
  readonly bins: Record<string, string>
  readonly nativePackages: Record<string, string>
}

/** The native package pnpm's wrapper names for this runner, and the placeholder it overlays. */
interface NativeOverlayPlan {
  readonly nativeVersion: string
  readonly packageName: string
  readonly placeholder: string
  readonly target: string
}

/** The digest an artifact must hash to. */
interface ExpectedDigest {
  readonly algorithm: string
  readonly hex: string
}

const SHIM_DIR = ".bin"

/**
 * The POSIX shim body: an `exec` wrapper so the shim's process *becomes* the target, and `"$@"` so arguments survive
 * quoting intact. A Node script (`.js`/`.mjs`/`.cjs`) runs under `node`; anything else (pnpm 12's native binary, its
 * `#!/bin/sh` alias scripts) is exec'd directly, because handing a shell script or a Mach-O to node is exactly the
 * "Invalid or unexpected token" failure this rule exists to prevent.
 */
const posixShim = (target: string): string => {
  const literal = `'${Str.replaceAll("'", "'\\''")(target)}'`
  return isNodeScript(target) ? `#!/bin/sh\nexec node -- ${literal} "$@"\n` : `#!/bin/sh\nexec ${literal} "$@"\n`
}

const cmdShim = (target: string): string =>
  isNodeScript(target) ? `@echo off\r\nnode -- "${target}" %*\r\n` : `@echo off\r\n"${target}" %*\r\n`

const PNPM_NATIVE_BIN_NAMES: ReadonlyArray<string> = ["pnpm", "pn", "pnpx", "pnx"]

/**
 * The bun release asset name for a runner platform, or `None` when bun publishes no build for it.
 *
 * **Details**
 *
 * Asset names verified against the `bun-v1.3.14` release: `bun-{linux,darwin,windows}-{x64,aarch64}.zip`, with the
 * runner's `RUNNER_OS` values mapped to bun's spelling (`macOS` to `darwin`) and the Node arch spelling to bun's
 * (`arm64` to `aarch64`).
 */
const BUN_OS: ReadonlyArray<readonly [runnerOs: string, bunOs: string]> = [
  ["linux", "linux"],
  ["macos", "darwin"],
  ["windows", "windows"]
]
const BUN_CPU: Readonly<Record<string, string>> = { x64: "x64", arm64: "aarch64" }
const bunTarget: {
  (arch: string): (runnerOs: string) => O.Option<string>
  (runnerOs: string, arch: string): O.Option<string>
} = dual(2, (runnerOs: string, arch: string): O.Option<string> =>
  O.flatMap(
    A.findFirst(BUN_OS, ([os, bunOs]) => (caselessEquals(runnerOs, os) ? O.some(bunOs) : O.none())),
    (os) => O.map(R.get(BUN_CPU, arch), (cpu) => `bun-${os}-${cpu}`)
  )
)

const registryTarballUrl: {
  (version: string, major: number, registry: string): (name: string) => string
  (name: string, version: string, major: number, registry: string): string
} = dual(4, (name: string, version: string, major: number, registry: string): string =>
  name === "yarn" && major >= 2
    ? `${registry}/@yarnpkg/cli-dist/-/cli-dist-${version}.tgz`
    : `${registry}/${name}/-/${name}-${version}.tgz`
)

const withoutDotSlash = Str.replace(/^\.\//, "")

const normalizeBins: {
  (fallbackName: string): (bin: unknown) => O.Option<Record<string, string>>
  (bin: unknown, fallbackName: string): O.Option<Record<string, string>>
} = dual(2, (bin: unknown, fallbackName: string): O.Option<Record<string, string>> => {
  if (P.isString(bin)) {
    return O.some({ [fallbackName]: withoutDotSlash(bin) })
  }
  if (!P.isObjectOrArray(bin)) {
    return O.none()
  }
  const entries: Record<string, string> = {}
  const properties: ReadonlyArray<[string, unknown]> = R.toEntries<never, unknown>(bin)
  for (const [name, value] of properties) {
    if (!P.isString(value)) {
      return O.none()
    }
    R.assignProperty(entries, name, withoutDotSlash(value))
  }
  return R.isEmptyRecord(entries) ? O.none() : O.some(entries)
})

const KNOWN_ARCHES: ReadonlyArray<string> = ["x64", "arm64"]

/** The runner's arch in Node's spelling when it is one Node knows in any casing, as the runner gave it otherwise. */
const archFromRunner = (runnerArch: string): string =>
  A.headNonEmpty(A.append(A.filter(KNOWN_ARCHES, caselessEquals(runnerArch)), runnerArch))

/** What every live installer reads from its environment once, at construction. */
type Requirements =
  | ActionEnvironment
  | FileSystem.FileSystem
  | Path.Path
  | ChildProcessSpawner.ChildProcessSpawner
  | ToolInstaller

// Every cache entry is written whole before it is published: the installer stages the package, its shims and any
// overlaid binary, and only then hands the directory to the ToolInstaller, whose stage-then-swap keeps the tool cache
// free of half-written managers.
const make = Effect.fn("PackageManagerInstaller.make")(function* (): Effect.fn.Return<
  PackageManagerInstallerShape,
  never,
  Requirements
> {
  const env = yield* ActionEnvironment
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const installer = yield* ToolInstaller

  const runnerOs = yield* Effect.map(env.getOptional("RUNNER_OS"), O.filter(Str.isNonEmpty))
  const hostArch = yield* HostProcessArchitecture
  const arch = yield* Effect.map(env.getOptional("RUNNER_ARCH"), (found) =>
    O.match(found, { onNone: (): string => hostArch, onSome: archFromRunner })
  )
  const windows = yield* isWindowsRunner(env)
  const hostPlatform = yield* HostProcessPlatform
  const musl = detectMusl(hostPlatform)
  const platformLabel = O.match(runnerOs, { onNone: () => `unknown/${arch}`, onSome: (os) => `${os}/${arch}` })
  const bunBinaryName = windows ? "bun.exe" : "bun"
  const shimFileName = (name: string): string => (windows ? `${name}.cmd` : name)
  const shimBody = windows ? cmdShim : posixShim

  const errorFor =
    (pin: PackageManagerPin) =>
    (fields: {
      readonly reason: PackageManagerInstallerReason
      readonly subject?: string
      readonly expected?: string
      readonly actual?: string
      readonly cause?: unknown
    }): PackageManagerInstallerError =>
      PackageManagerInstallerError.make({ manager: pin.name, version: pin.version.toString(), ...fields })

  const fromInstaller =
    (pin: PackageManagerPin) =>
    (cause: ToolInstallerError): PackageManagerInstallerError =>
      errorFor(pin)({ reason: cause.reason, subject: cause.subject, cause })

  const hashFile: {
    (file: string, algorithm: string): (pin: PackageManagerPin) => Effect.Effect<string, PackageManagerInstallerError>
    (pin: PackageManagerPin, file: string, algorithm: string): Effect.Effect<string, PackageManagerInstallerError>
  } = dual(
    3,
    (pin: PackageManagerPin, file: string, algorithm: string): Effect.Effect<string, PackageManagerInstallerError> =>
      // The pin grammar admits sha1/sha256/sha384/sha512 only, all of which `node:crypto` supports.
      digestFileHex(fs, file, algorithm).pipe(
        Effect.mapError((cause) => errorFor(pin)({ reason: "IntegrityMismatch", subject: file, cause }))
      )
  )

  const verifyIntegrity: {
    (file: string): (pin: PackageManagerPin) => Effect.Effect<void, PackageManagerInstallerError>
    (pin: PackageManagerPin, file: string): Effect.Effect<void, PackageManagerInstallerError>
  } = dual(
    2,
    Effect.fnUntraced(function* (
      pin: PackageManagerPin,
      file: string
    ): Effect.fn.Return<void, PackageManagerInstallerError> {
      const integrity = pin.integrity
      if (P.isUndefined(integrity)) {
        yield* Effect.logWarning(
          `The pin ${pin.toString()} carries no integrity hash and none was supplied; the downloaded artifact was not verified.`
        )
        return
      }
      const algorithm = A.headNonEmpty(Str.split(".")(integrity))
      const expectedHex = Str.slice(Str.length(algorithm) + 1)(integrity)
      const actualHex = yield* hashFile(pin, file, algorithm)
      if (actualHex !== expectedHex) {
        return yield* errorFor(pin)({
          reason: "IntegrityMismatch",
          subject: file,
          expected: integrity,
          actual: `${algorithm}.${actualHex}`
        })
      }
    })
  )

  const ambientNpmVersion: Effect.Effect<O.Option<string>> = spawner
    .string(ChildProcess.make("npm", ["--version"]))
    .pipe(Effect.option, Effect.map(O.flatMap(NpmVersionOutput.decodeOption)))

  const assertFile: {
    (file: string, subject: string): (pin: PackageManagerPin) => Effect.Effect<void, PackageManagerInstallerError>
    (pin: PackageManagerPin, file: string, subject: string): Effect.Effect<void, PackageManagerInstallerError>
  } = dual(
    3,
    Effect.fnUntraced(function* (
      pin: PackageManagerPin,
      file: string,
      subject: string
    ): Effect.fn.Return<void, PackageManagerInstallerError> {
      if ((yield* typeAt(fs, file)) !== "File") {
        return yield* errorFor(pin)({ reason: "LayoutUnexpected", subject })
      }
    })
  )

  const resolvedDestination = realDestination({ fs, path })

  const containedPackagePath: {
    (packageDir: string, file: string): (pin: PackageManagerPin) => Effect.Effect<void, PackageManagerInstallerError>
    (pin: PackageManagerPin, packageDir: string, file: string): Effect.Effect<void, PackageManagerInstallerError>
  } = dual(
    3,
    Effect.fnUntraced(function* (
      pin: PackageManagerPin,
      packageDir: string,
      file: string
    ): Effect.fn.Return<void, PackageManagerInstallerError> {
      const root = path.resolve(packageDir)
      const link = yield* Effect.option(fs.readLink(root))
      if (O.isSome(link)) {
        return yield* errorFor(pin)({ reason: "LayoutUnexpected", subject: "package root is a symbolic link" })
      }
      const realRoot = yield* fs
        .realPath(root)
        .pipe(Effect.mapError((cause) => errorFor(pin)({ reason: "LayoutUnexpected", subject: packageDir, cause })))
      const target = yield* resolvedDestination(path.resolve(file)).pipe(
        Effect.mapError((cause) => errorFor(pin)({ reason: "LayoutUnexpected", subject: file, cause }))
      )
      const relative = path.relative(realRoot, target)
      if (escapesRoot(path, relative)) {
        return yield* errorFor(pin)({
          reason: "LayoutUnexpected",
          subject: `${file} escapes the real package directory`
        })
      }
    })
  )

  const isShimName = (name: string): boolean => BinName.is(name) && !(windows && WindowsDeviceName.is(name))

  const staysInShimDir = (containment: string): boolean =>
    !(
      Str.isEmpty(containment) ||
      containment === ".." ||
      Str.startsWith(`..${path.sep}`)(containment) ||
      path.isAbsolute(containment)
    )

  const validateShimDestinations: {
    (
      into: string,
      bins: Record<string, string>
    ): (pin: PackageManagerPin) => Effect.Effect<void, PackageManagerInstallerError>
    (
      pin: PackageManagerPin,
      into: string,
      bins: Record<string, string>
    ): Effect.Effect<void, PackageManagerInstallerError>
  } = dual(
    3,
    Effect.fnUntraced(function* (
      pin: PackageManagerPin,
      into: string,
      bins: Record<string, string>
    ): Effect.fn.Return<void, PackageManagerInstallerError> {
      const shimDir = path.resolve(into, SHIM_DIR)
      for (const name of R.keys(bins)) {
        const shim = path.resolve(shimDir, shimFileName(name))
        const containment = path.relative(shimDir, shim)
        if (!isShimName(name) || !staysInShimDir(containment)) {
          return yield* errorFor(pin)({
            reason: "LayoutUnexpected",
            subject: `bin ${name} does not name a shim inside ${SHIM_DIR}`
          })
        }
      }
    })
  )

  const nativePackagesOf = (optionalDependencies: unknown): Record<string, string> => {
    if (!P.isObjectOrArray(optionalDependencies)) {
      return {}
    }
    const entries: Record<string, string> = {}
    const properties: ReadonlyArray<[string, unknown]> = R.toEntries<never, unknown>(optionalDependencies)
    for (const [name, version] of properties) {
      if (Str.startsWith(PNPM_EXE_PREFIX)(name) && P.isString(version)) {
        R.assignProperty(entries, name, version)
      }
    }
    return entries
  }

  /**
   * What a package directory's own manifest says about its entry points: the `bin` map, plus the `@pnpm/exe.*`
   * optional dependencies that mark the pnpm 12 native-binary layout (empty for every other manager and version).
   *
   * **Details**
   *
   * Read from the artifact rather than hardcoded per manager, because the layouts genuinely move: corepack's own table
   * has pnpm's entry as a CommonJS script in its bin folder through v10 and as an ES module script from v11, and from v12 the `pnpm` bin is a
   * placeholder for a native binary shipped as a separate package. Both maps are attacker-supplied bytes and are
   * normalized to string to string before anything downstream reads them.
   */
  const readPackageManifest: {
    (packageDir: string): (pin: PackageManagerPin) => Effect.Effect<PackageManifest, PackageManagerInstallerError>
    (pin: PackageManagerPin, packageDir: string): Effect.Effect<PackageManifest, PackageManagerInstallerError>
  } = dual(
    2,
    Effect.fnUntraced(function* (
      pin: PackageManagerPin,
      packageDir: string
    ): Effect.fn.Return<PackageManifest, PackageManagerInstallerError> {
      const manifestPath = path.join(packageDir, "package.json")
      yield* containedPackagePath(pin, packageDir, manifestPath)
      const raw = yield* fs
        .readFileString(manifestPath)
        .pipe(
          Effect.mapError((cause) => errorFor(pin)({ reason: "LayoutUnexpected", subject: "no package.json", cause }))
        )
      const manifest = yield* UnknownValue.FromJson.decodeEffect(raw).pipe(
        Effect.mapError((cause) =>
          errorFor(pin)({ reason: "LayoutUnexpected", subject: "unparseable package.json", cause })
        )
      )
      const bins = yield* Effect.fromOption(
        normalizeBins(P.hasProperty(manifest, "bin") ? manifest.bin : undefined, pin.name),
        () => errorFor(pin)({ reason: "LayoutUnexpected", subject: "package.json names no bin" })
      )
      yield* validateShimDestinations(pin, packageDir, bins)
      for (const [name, relative] of R.toEntries(bins)) {
        const target = path.join(packageDir, relative)
        const containment = path.relative(packageDir, target)
        if (containment === ".." || Str.startsWith(`..${path.sep}`)(containment) || path.isAbsolute(containment)) {
          return yield* errorFor(pin)({
            reason: "LayoutUnexpected",
            subject: `bin ${name} (${relative}) escapes the package directory`
          })
        }
        yield* containedPackagePath(pin, packageDir, target)
        yield* assertFile(pin, target, `bin ${name} (${relative}) is missing`)
      }
      return {
        bins,
        nativePackages: nativePackagesOf(
          P.hasProperty(manifest, "optionalDependencies") ? manifest.optionalDependencies : undefined
        )
      }
    })
  )

  const nativeWindowsBins = (bins: Record<string, string>): Record<string, string> =>
    R.fromEntries(
      A.map(R.toEntries(bins), ([name, relative]): [string, string] => [
        name,
        A.contains(PNPM_NATIVE_BIN_NAMES, name) ? `${relative}.exe` : relative
      ])
    )

  /**
   * Whether a file is still pnpm's shebang-less placeholder (a `#`-led text file that is not a `#!` script) rather than
   * the native binary meant to overlay it: the mark of an entry written without the overlay, by an older writer or a
   * foreign one that ran no lifecycle scripts. Anything else (a shebang, an executable's magic, an unreadable or empty
   * file) is left to the ordinary layout checks.
   */
  const isPlaceholder = (file: string): Effect.Effect<boolean> =>
    fs.open(file).pipe(
      Effect.flatMap((handle) => handle.readAlloc(2)),
      Effect.scoped,
      Effect.map((head) => O.exists(head, (bytes) => bytes[0] === 0x23 && bytes[1] !== 0x21)),
      Effect.orElseSucceed(() => false)
    )

  const rootBins: {
    (directory: string): (bins: Record<string, string>) => Record<string, string>
    (bins: Record<string, string>, directory: string): Record<string, string>
  } = dual(2, (bins: Record<string, string>, directory: string): Record<string, string> =>
    R.fromEntries(
      A.map(R.toEntries(bins), ([name, relative]): [string, string] => [name, path.join(directory, relative)])
    )
  )

  const preflightShims = Effect.fnUntraced(function* (shims: {
    readonly pin: PackageManagerPin
    readonly into: string
    readonly finalDirectory: string
    readonly bins: Record<string, string>
  }): Effect.fn.Return<void, PackageManagerInstallerError> {
    const { bins, finalDirectory, into, pin } = shims
    for (const [name, relative] of R.toEntries(bins)) {
      const target = path.join(into, relative)
      yield* containedPackagePath(pin, into, target)
      yield* assertFile(pin, target, `bin ${name} (${relative}) is missing`)
    }
    yield* containedPackagePath(pin, into, path.join(into, SHIM_DIR))
    yield* validateShimDestinations(pin, into, bins)
    const unrepresentable = A.findFirst(
      R.toEntries(bins),
      ([, relative]) => windows && !WindowsShimTarget.is(path.join(finalDirectory, relative))
    )
    if (O.isSome(unrepresentable)) {
      const [name, relative] = unrepresentable.value
      return yield* errorFor(pin)({
        reason: "LayoutUnexpected",
        subject: `bin ${name} (${path.join(finalDirectory, relative)}) cannot be represented literally in a Windows shim`
      })
    }
  })

  const writeShim = Effect.fnUntraced(function* (shim: {
    readonly pin: PackageManagerPin
    readonly into: string
    readonly file: string
    readonly target: string
    readonly skipExisting: boolean
  }): Effect.fn.Return<void, PackageManagerInstallerError> {
    const { file, into, pin, skipExisting, target } = shim
    yield* containedPackagePath(pin, into, file)
    if (skipExisting && (yield* typeAt(fs, file)) === "File") {
      return
    }
    const cacheFailed = (cause: unknown) => errorFor(pin)({ reason: "CacheFailed", subject: file, cause })
    yield* fs.writeFileString(file, shimBody(target)).pipe(Effect.mapError(cacheFailed))
    if (!windows) {
      yield* fs.chmod(file, 0o755).pipe(Effect.mapError(cacheFailed))
    }
  })

  const writeShims: {
    (
      into: string,
      finalDirectory: string,
      bins: Record<string, string>,
      options: { readonly skipExisting: boolean }
    ): (pin: PackageManagerPin) => Effect.Effect<void, PackageManagerInstallerError>
    (
      pin: PackageManagerPin,
      into: string,
      finalDirectory: string,
      bins: Record<string, string>,
      options: { readonly skipExisting: boolean }
    ): Effect.Effect<void, PackageManagerInstallerError>
  } = dual(
    5,
    Effect.fnUntraced(function* (
      pin: PackageManagerPin,
      into: string,
      finalDirectory: string,
      bins: Record<string, string>,
      options: { readonly skipExisting: boolean }
    ): Effect.fn.Return<void, PackageManagerInstallerError> {
      const shimDir = path.join(into, SHIM_DIR)
      yield* preflightShims({ pin, into, finalDirectory, bins })
      yield* fs
        .makeDirectory(shimDir, { recursive: true })
        .pipe(Effect.mapError((cause) => errorFor(pin)({ reason: "CacheFailed", subject: shimDir, cause })))
      yield* Effect.forEach(
        R.toEntries(bins),
        ([name, relative]) =>
          writeShim({
            pin,
            into,
            file: path.join(shimDir, shimFileName(name)),
            target: path.join(finalDirectory, relative),
            skipExisting: options.skipExisting
          }),
        { concurrency: 1, discard: true }
      )
    })
  )

  const cachedRecord: {
    (
      directory: string
    ): (pin: PackageManagerPin) => Effect.Effect<O.Option<InstalledPackageManager>, PackageManagerInstallerError>
    (
      pin: PackageManagerPin,
      directory: string
    ): Effect.Effect<O.Option<InstalledPackageManager>, PackageManagerInstallerError>
  } = dual(
    2,
    Effect.fnUntraced(function* (
      pin: PackageManagerPin,
      directory: string
    ): Effect.fn.Return<O.Option<InstalledPackageManager>, PackageManagerInstallerError> {
      if (pin.name === "bun") {
        const binary = path.join(directory, bunBinaryName)
        yield* assertFile(pin, binary, `cached bun binary (${bunBinaryName}) is missing`)
        return O.some(
          CachedPackageManager.make({
            name: pin.name,
            version: pin.version.toString(),
            directory,
            binDir: directory,
            bins: { bun: binary }
          })
        )
      }
      const manifest = yield* readPackageManifest(pin, directory)
      const native = !R.isEmptyRecord(manifest.nativePackages)
      // A native-binary wrapper cached by an older writer (which shimmed the placeholder as a Node script) or by a
      // foreign writer that ran no lifecycle scripts still holds the placeholder. A stale `exec node` shim beside it
      // would survive `skipExisting`, so the whole entry is reinstalled over rather than patched in place: the install
      // path rewrites every shim.
      const stale =
        native &&
        (yield* O.match(R.get(manifest.bins, pin.name), {
          onNone: () => Effect.succeed(false),
          onSome: (entry) => isPlaceholder(path.join(directory, entry))
        }))
      if (stale) {
        yield* Effect.logInfo(
          `The cached ${pin.name}@${pin.version.toString()} still holds pnpm's placeholder bin; reinstalling it over.`
        )
        return O.none()
      }
      const bins = native && windows ? nativeWindowsBins(manifest.bins) : manifest.bins
      yield* writeShims(pin, directory, directory, bins, { skipExisting: true })
      return O.some(
        CachedPackageManager.make({
          name: pin.name,
          version: pin.version.toString(),
          directory,
          binDir: path.join(directory, SHIM_DIR),
          bins: rootBins(bins, directory)
        })
      )
    })
  )

  const expectedFromSri: {
    (
      sri: unknown,
      subject: string
    ): (pin: PackageManagerPin) => Effect.Effect<ExpectedDigest, PackageManagerInstallerError>
    (pin: PackageManagerPin, sri: unknown, subject: string): Effect.Effect<ExpectedDigest, PackageManagerInstallerError>
  } = dual(
    3,
    (
      pin: PackageManagerPin,
      sri: unknown,
      subject: string
    ): Effect.Effect<ExpectedDigest, PackageManagerInstallerError> =>
      Effect.fromOption(P.isString(sri) ? strongestSri(sri) : O.none(), () =>
        errorFor(pin)({ reason: "IntegrityMismatch", subject })
      )
  )

  const registryIntegrity: {
    (
      packageName: string,
      version: string,
      registry: string
    ): (pin: PackageManagerPin) => Effect.Effect<ExpectedDigest, PackageManagerInstallerError>
    (
      pin: PackageManagerPin,
      packageName: string,
      version: string,
      registry: string
    ): Effect.Effect<ExpectedDigest, PackageManagerInstallerError>
  } = dual(
    4,
    Effect.fnUntraced(function* (
      pin: PackageManagerPin,
      packageName: string,
      version: string,
      registry: string
    ): Effect.fn.Return<ExpectedDigest, PackageManagerInstallerError> {
      const packumentUrl = `${registry}/${packageName}/${version}`
      const packumentFile = yield* installer.download(packumentUrl, {}).pipe(Effect.mapError(fromInstaller(pin)))
      const unverifiable = (cause: unknown) =>
        errorFor(pin)({ reason: "IntegrityMismatch", subject: packumentUrl, cause })
      const packument = yield* fs
        .readFileString(packumentFile)
        .pipe(Effect.flatMap(UnknownValue.FromJson.decodeEffect), Effect.mapError(unverifiable))
      const dist = P.hasProperty(packument, "dist") ? packument.dist : undefined
      return yield* expectedFromSri(pin, P.hasProperty(dist, "integrity") ? dist.integrity : undefined, packumentUrl)
    })
  )

  const suppliedIntegrity: {
    (
      packageName: string,
      nativeIntegrity: Readonly<Record<string, string>>
    ): (pin: PackageManagerPin) => Effect.Effect<ExpectedDigest, PackageManagerInstallerError>
    (
      pin: PackageManagerPin,
      packageName: string,
      nativeIntegrity: Readonly<Record<string, string>>
    ): Effect.Effect<ExpectedDigest, PackageManagerInstallerError>
  } = dual(
    3,
    (
      pin: PackageManagerPin,
      packageName: string,
      nativeIntegrity: Readonly<Record<string, string>>
    ): Effect.Effect<ExpectedDigest, PackageManagerInstallerError> =>
      R.get(nativeIntegrity, packageName).pipe(
        O.filter(P.isString),
        O.match({
          onNone: () => Effect.fail(errorFor(pin)({ reason: "IntegrityMissing", subject: packageName })),
          onSome: (supplied) => expectedFromSri(pin, supplied, packageName)
        })
      )
  )

  const nativeOverlayPlan: {
    (
      manifest: PackageManifest
    ): (pin: PackageManagerPin) => Effect.Effect<NativeOverlayPlan, PackageManagerInstallerError>
    (pin: PackageManagerPin, manifest: PackageManifest): Effect.Effect<NativeOverlayPlan, PackageManagerInstallerError>
  } = dual(
    2,
    Effect.fnUntraced(function* (
      pin: PackageManagerPin,
      manifest: PackageManifest
    ): Effect.fn.Return<NativeOverlayPlan, PackageManagerInstallerError> {
      const located = pipe(
        O.flatMap(runnerOs, (os) => pnpmExeTarget(os, arch, musl)),
        O.flatMap((target) => {
          const packageName = `${PNPM_EXE_PREFIX}${target}`
          return O.map(R.get(manifest.nativePackages, packageName), (nativeVersion) => ({
            target,
            packageName,
            nativeVersion
          }))
        })
      )
      if (O.isNone(located)) {
        return yield* errorFor(pin)({ reason: "UnsupportedPlatform", subject: platformLabel })
      }
      const { nativeVersion, packageName, target } = located.value
      if (nativeVersion !== pin.version.toString()) {
        return yield* errorFor(pin)({
          reason: "LayoutUnexpected",
          subject: `${packageName} is pinned at ${nativeVersion}, not the wrapper's ${pin.version.toString()}`
        })
      }
      const placeholder = yield* Effect.fromOption(R.get(manifest.bins, pin.name), () =>
        errorFor(pin)({ reason: "LayoutUnexpected", subject: `package.json names no ${pin.name} bin to overlay` })
      )
      return { target, packageName, nativeVersion, placeholder }
    })
  )

  const fetchNativeBinary: {
    (
      plan: NativeOverlayPlan,
      source: RegistrySource
    ): (pin: PackageManagerPin) => Effect.Effect<string, PackageManagerInstallerError>
    (
      pin: PackageManagerPin,
      plan: NativeOverlayPlan,
      source: RegistrySource
    ): Effect.Effect<string, PackageManagerInstallerError>
  } = dual(
    3,
    Effect.fnUntraced(function* (
      pin: PackageManagerPin,
      plan: NativeOverlayPlan,
      source: RegistrySource
    ): Effect.fn.Return<string, PackageManagerInstallerError> {
      const { nativeVersion, packageName, target } = plan
      const expected = yield* O.match(source.nativeIntegrity, {
        onNone: () => registryIntegrity(pin, packageName, nativeVersion, source.registry),
        onSome: (nativeIntegrity) => suppliedIntegrity(pin, packageName, nativeIntegrity)
      })
      const tarballUrl = `${source.registry}/${packageName}/-/exe.${target}-${nativeVersion}.tgz`
      const archive = yield* installer.download(tarballUrl, {}).pipe(Effect.mapError(fromInstaller(pin)))
      const actualHex = yield* hashFile(pin, archive, expected.algorithm)
      if (actualHex !== expected.hex) {
        return yield* errorFor(pin)({
          reason: "IntegrityMismatch",
          subject: tarballUrl,
          expected: `${expected.algorithm}.${expected.hex}`,
          actual: `${expected.algorithm}.${actualHex}`
        })
      }
      const extracted = yield* installer.extractTar(archive, {}).pipe(Effect.mapError(fromInstaller(pin)))
      const nativeName = windows ? "pnpm.exe" : "pnpm"
      const native = path.join(extracted, "package", nativeName)
      yield* containedPackagePath(pin, path.join(extracted, "package"), native)
      yield* assertFile(pin, native, `package/${nativeName} is missing from the ${packageName} tarball`)
      return native
    })
  )

  const copyNative = (copy: {
    readonly pin: PackageManagerPin
    readonly packageDir: string
    readonly native: string
    readonly destination: string
  }): Effect.Effect<void, PackageManagerInstallerError> =>
    containedPackagePath(copy.pin, copy.packageDir, copy.destination).pipe(
      Effect.andThen(
        fs
          .copyFile(copy.native, copy.destination)
          .pipe(
            Effect.mapError((cause) => errorFor(copy.pin)({ reason: "CacheFailed", subject: copy.destination, cause }))
          )
      )
    )

  /**
   * Mirrors the wrapper's own Windows install script: the binary lands as `<name>.exe` AND over the extensionless
   * placeholder for each bin (a pre-existing shim may still name the latter), and `bin` is repointed at the `.exe`
   * twins.
   */
  const placeNativeWindows = Effect.fnUntraced(function* (placing: {
    readonly pin: PackageManagerPin
    readonly packageDir: string
    readonly bins: Record<string, string>
    readonly native: string
  }): Effect.fn.Return<Record<string, string>, PackageManagerInstallerError> {
    const { bins, native, packageDir, pin } = placing
    const relatives = A.getSomes(A.map(PNPM_NATIVE_BIN_NAMES, (name) => R.get(bins, name)))
    const destinations = A.flatMap(relatives, (relative) => [
      path.join(packageDir, relative),
      path.join(packageDir, `${relative}.exe`)
    ])
    yield* Effect.forEach(destinations, (destination) => copyNative({ pin, packageDir, native, destination }), {
      concurrency: 1,
      discard: true
    })
    return nativeWindowsBins(bins)
  })

  /**
   * The binary over the placeholder, then the executable bit on every non-Node bin: the overlaid binary and the
   * `#!/bin/sh` alias bins are exec'd directly by their shims, and tar extraction does not reliably carry the bit (the
   * bun rule).
   */
  const placeNativePosix = Effect.fnUntraced(function* (placing: {
    readonly pin: PackageManagerPin
    readonly packageDir: string
    readonly bins: Record<string, string>
    readonly placeholder: string
    readonly native: string
  }): Effect.fn.Return<Record<string, string>, PackageManagerInstallerError> {
    const { bins, native, packageDir, pin, placeholder } = placing
    yield* copyNative({ pin, packageDir, native, destination: path.join(packageDir, placeholder) })
    const executables = A.map(
      A.filter(R.values(bins), (relative) => !isNodeScript(relative)),
      (relative) => path.join(packageDir, relative)
    )
    yield* Effect.forEach(
      executables,
      (file) =>
        containedPackagePath(pin, packageDir, file).pipe(
          Effect.andThen(
            fs
              .chmod(file, 0o755)
              .pipe(Effect.mapError((cause) => errorFor(pin)({ reason: "CacheFailed", subject: file, cause })))
          )
        ),
      { concurrency: 1, discard: true }
    )
    return bins
  })

  /**
   * pnpm 12's native overlay, done here because the installer never runs the lifecycle script that does it upstream:
   * pick the host's `@pnpm/exe.*` package from the wrapper's optional dependencies, fetch its tarball from the SAME
   * registry the wrapper came from, verify it against the caller's `nativeIntegrity` entry when one was supplied or
   * else the registry's own `dist.integrity` (fail-closed either way: this is a second artifact the pin never named, so
   * there is no integrity-less posture to honor), and copy the executable over the placeholder in the STAGED wrapper,
   * where `dist/` sits beside it as the binary expects. Answers the bins as they should be shimmed and recorded,
   * retargeted to `.exe` on Windows, as pnpm's own script does.
   */
  const overlayNativeBinary: {
    (
      packageDir: string,
      manifest: PackageManifest,
      source: RegistrySource
    ): (pin: PackageManagerPin) => Effect.Effect<Record<string, string>, PackageManagerInstallerError>
    (
      pin: PackageManagerPin,
      packageDir: string,
      manifest: PackageManifest,
      source: RegistrySource
    ): Effect.Effect<Record<string, string>, PackageManagerInstallerError>
  } = dual(
    4,
    Effect.fnUntraced(function* (
      pin: PackageManagerPin,
      packageDir: string,
      manifest: PackageManifest,
      source: RegistrySource
    ): Effect.fn.Return<Record<string, string>, PackageManagerInstallerError> {
      const plan = yield* nativeOverlayPlan(pin, manifest)
      const native = yield* fetchNativeBinary(pin, plan, source)
      return windows
        ? yield* placeNativeWindows({ pin, packageDir, bins: manifest.bins, native })
        : yield* placeNativePosix({ pin, packageDir, bins: manifest.bins, placeholder: plan.placeholder, native })
    })
  )

  const installBun = Effect.fnUntraced(function* (
    pin: PackageManagerPin
  ): Effect.fn.Return<InstalledPackageManager, PackageManagerInstallerError> {
    const version = pin.version.toString()
    const target = yield* Effect.fromOption(
      O.flatMap(runnerOs, (os) => bunTarget(os, arch)),
      () => errorFor(pin)({ reason: "UnsupportedPlatform", subject: platformLabel })
    )
    const url = `https://github.com/oven-sh/bun/releases/download/bun-v${version}/${target}.zip`
    const archive = yield* installer.download(url, {}).pipe(Effect.mapError(fromInstaller(pin)))

    yield* verifyIntegrity(pin, archive)
    const extracted = yield* installer.extractZip(archive, {}).pipe(Effect.mapError(fromInstaller(pin)))
    const binary = path.join(extracted, target, bunBinaryName)
    yield* assertFile(pin, binary, `${target}/${bunBinaryName} is missing from the zip`)
    if (!windows) {
      // The zip does not reliably carry the executable bit through every extractor; the cached binary must be
      // invocable as-is.
      yield* fs
        .chmod(binary, 0o755)
        .pipe(Effect.mapError((cause) => errorFor(pin)({ reason: "CacheFailed", subject: binary, cause })))
    }
    const directory = yield* installer
      .cacheFile(binary, bunBinaryName, pin.name, version)
      .pipe(Effect.mapError(fromInstaller(pin)))
    return CachedPackageManager.make({
      name: pin.name,
      version,
      directory,
      binDir: directory,
      bins: { bun: path.join(directory, bunBinaryName) }
    })
  })

  const installFromRegistry: {
    (
      source: RegistrySource
    ): (pin: PackageManagerPin) => Effect.Effect<InstalledPackageManager, PackageManagerInstallerError>
    (
      pin: PackageManagerPin,
      source: RegistrySource
    ): Effect.Effect<InstalledPackageManager, PackageManagerInstallerError>
  } = dual(
    2,
    Effect.fnUntraced(function* (
      pin: PackageManagerPin,
      source: RegistrySource
    ): Effect.fn.Return<InstalledPackageManager, PackageManagerInstallerError> {
      const { name } = pin
      const version = pin.version.toString()
      const url = registryTarballUrl(name, version, pin.version.major, source.registry)
      const archive = yield* installer.download(url, {}).pipe(Effect.mapError(fromInstaller(pin)))

      const berry = name === "yarn" && pin.version.major >= 2
      if (!berry) {
        yield* verifyIntegrity(pin, archive)
      }
      const extracted = yield* installer.extractTar(archive, {}).pipe(Effect.mapError(fromInstaller(pin)))
      const packageDir = path.join(extracted, "package")
      if ((yield* typeAt(fs, packageDir)) !== "Directory") {
        return yield* errorFor(pin)({ reason: "LayoutUnexpected", subject: "tarball has no package/ root" })
      }
      const manifest = yield* readPackageManifest(pin, packageDir)

      // pnpm 12's layout, detected by what the manifest declares rather than by major: the `pnpm` bin is a placeholder
      // for a native binary that ships as an `@pnpm/exe.*` optional dependency and is overlaid here.
      const bins = R.isEmptyRecord(manifest.nativePackages)
        ? manifest.bins
        : yield* overlayNativeBinary(pin, packageDir, manifest, source)
      if (berry) {
        const cli = path.join(packageDir, "bin/yarn.js")
        yield* assertFile(pin, cli, "bin/yarn.js is missing from the cli-dist tarball")
        yield* verifyIntegrity(pin, cli)
      }
      const destination = installer.cachePath(name, version)
      yield* writeShims(pin, packageDir, destination, bins, { skipExisting: false })
      const directory = yield* installer.cacheDir(packageDir, name, version).pipe(Effect.mapError(fromInstaller(pin)))
      return CachedPackageManager.make({
        name,
        version,
        directory,
        binDir: path.join(directory, SHIM_DIR),
        bins: rootBins(bins, directory)
      })
    })
  )

  const cachedInstall: {
    (
      version: string
    ): (effective: PackageManagerPin) => Effect.Effect<O.Option<InstalledPackageManager>, PackageManagerInstallerError>
    (
      effective: PackageManagerPin,
      version: string
    ): Effect.Effect<O.Option<InstalledPackageManager>, PackageManagerInstallerError>
  } = dual(
    2,
    Effect.fnUntraced(function* (
      effective: PackageManagerPin,
      version: string
    ): Effect.fn.Return<O.Option<InstalledPackageManager>, PackageManagerInstallerError> {
      const cached = yield* installer.find(effective.name, version)
      return O.isSome(cached) ? yield* cachedRecord(effective, cached.value) : O.none()
    })
  )

  const ambientInstall: {
    (
      version: string,
      allowAmbient: boolean
    ): (effective: PackageManagerPin) => Effect.Effect<O.Option<InstalledPackageManager>>
    (
      effective: PackageManagerPin,
      version: string,
      allowAmbient: boolean
    ): Effect.Effect<O.Option<InstalledPackageManager>>
  } = dual(
    3,
    Effect.fnUntraced(function* (
      effective: PackageManagerPin,
      version: string,
      allowAmbient: boolean
    ): Effect.fn.Return<O.Option<InstalledPackageManager>> {
      if (effective.name !== "npm" || !allowAmbient) {
        return O.none()
      }
      const probed = yield* ambientNpmVersion
      return O.contains(probed, version)
        ? O.some(AmbientPackageManager.make({ name: effective.name, version, bins: { npm: "npm", npx: "npx" } }))
        : O.none()
    })
  )

  const settlePin: {
    (
      integrity: O.Option<IntegrityHashBrand>
    ): (pin: PackageManagerPin) => Effect.Effect<PackageManagerPin, PackageManagerInstallerError>
    (
      pin: PackageManagerPin,
      integrity: O.Option<IntegrityHashBrand>
    ): Effect.Effect<PackageManagerPin, PackageManagerInstallerError>
  } = dual(
    2,
    Effect.fnUntraced(function* (
      pin: PackageManagerPin,
      integrity: O.Option<IntegrityHashBrand>
    ): Effect.fn.Return<PackageManagerPin, PackageManagerInstallerError> {
      if (O.isNone(integrity)) {
        return pin
      }
      const supplied = integrity.value
      const option = yield* S.decodeEffect(CorepackIntegrityHash)(supplied).pipe(
        Effect.mapError((cause) =>
          errorFor(pin)({
            reason: "IntegrityMismatch",
            subject: `the integrity option ${supplied} is not a corepack <algo>.<hex> hash`,
            cause
          })
        )
      )
      if (P.isNotUndefined(pin.integrity) && pin.integrity !== option) {
        return yield* errorFor(pin)({
          reason: "IntegrityMismatch",
          subject: `the pin declares ${pin.integrity}, which disagrees with the integrity option`,
          expected: option
        })
      }
      return PackageManagerPin.make({ name: pin.name, version: pin.version, integrity: option })
    })
  )

  const fromDist: {
    (
      options: PackageManagerInstallOptions.Admitted
    ): (effective: PackageManagerPin) => Effect.Effect<InstalledPackageManager, PackageManagerInstallerError>
    (
      effective: PackageManagerPin,
      options: PackageManagerInstallOptions.Admitted
    ): Effect.Effect<InstalledPackageManager, PackageManagerInstallerError>
  } = dual(
    2,
    (
      effective: PackageManagerPin,
      options: PackageManagerInstallOptions.Admitted
    ): Effect.Effect<InstalledPackageManager, PackageManagerInstallerError> =>
      effective.name === "bun"
        ? installBun(effective)
        : installFromRegistry(effective, {
            registry: O.match(O.fromUndefinedOr(options.registry), {
              onNone: () => DEFAULT_REGISTRY,
              onSome: Str.replace(/\/+$/, "")
            }),
            nativeIntegrity: O.fromUndefinedOr(options.nativeIntegrity)
          })
  )

  const install: PackageManagerInstallerShape["install"] = dual(
    2,
    Effect.fn("PackageManagerInstaller.install")(function* (
      pin: PackageManagerPin,
      options: PackageManagerInstallOptions.Admitted
    ): Effect.fn.Return<InstalledPackageManager, PackageManagerInstallerError> {
      const version = pin.version.toString()
      const effective = yield* settlePin(pin, O.fromUndefinedOr(options.integrity))

      if (options.requireIntegrity === true && P.isUndefined(effective.integrity)) {
        return yield* errorFor(pin)({ reason: "IntegrityMissing" })
      }

      const cached = yield* cachedInstall(effective, version)
      if (O.isSome(cached)) {
        return cached.value
      }
      const ambient = yield* ambientInstall(effective, version, options.allowAmbient !== false)
      if (O.isSome(ambient)) {
        return ambient.value
      }
      return yield* fromDist(effective, options)
    })
  )

  return { install }
})

const dies = unstubbed("PackageManagerInstaller.makeTest")

/**
 * First-class exact-version package-manager provisioning on a GitHub runner.
 *
 * **Details**
 *
 * Takes a corepack pin (`PackageManagerPin` of `@beep/npm-spec/PackageManagerPin`) and answers with an installed
 * manager: tool-cache `find` first, then, for npm, an ambient `npm --version` probe (every Node toolchain ships npm),
 * and only then the manager's own dist: npm, pnpm and yarn 1.x from their registry tarballs, yarn 2+ (Berry) from
 * `@yarnpkg/cli-dist`, bun from its per-platform GitHub-release zip. An install with an expected integrity (the pin's
 * `+<integrity>` tail or the `integrity` option) is verified fail-closed against what corepack itself hashes; one
 * without proceeds with a logged warning unless `requireIntegrity` says otherwise.
 *
 * Every tool-cache answer carries a `binDir` a consumer can hand straight to `ActionOutputs.addPath`: the npm-registry
 * managers get a `.bin` directory of executable shims written as part of the cached entry, bun's entry is its own
 * `binDir`. Caching goes through {@link ToolInstaller}, so the stage-then-swap invariant holds here for free, shims
 * included: the tool cache only ever contains complete package managers.
 *
 * The pin is the whole contract: the installer provisions exactly the named version and does not read the artifact's
 * `engines.node` against the runner's node. A pin whose engines the runner does not satisfy (npm 12 on a node below
 * `^22.22.2 || ^24.15.0 || >=26.0.0`) still installs and still runs: npm itself warns (`npm warn cli npm v12.0.2 does
 * not support ...`) on every invocation and carries on, so the mismatch is visible in the job log but is not a typed
 * failure here. Keeping node and the manager pins coherent is the consumer's call, made where it pins node.
 *
 * **Example** (Install pinned pnpm and publish its bin directory)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { ActionOutputs } from "@beep/github-actions/ActionOutputs"
 * import { PackageManagerInstaller } from "@beep/github-actions/PackageManagerInstaller"
 * import { PackageManagerPin } from "@beep/npm-spec/PackageManagerPin"
 *
 * const provision = Effect.gen(function* () {
 *   const installer = yield* PackageManagerInstaller
 *   const outputs = yield* ActionOutputs
 *   const pin = yield* PackageManagerPin.parse("pnpm@10.13.1")
 *   const installed = yield* installer.install(pin, {})
 *   if (installed.source === "ToolCache") {
 *     yield* outputs.addPath(installed.binDir)
 *   }
 * })
 * Effect.isEffect(provision) // => true
 * ```
 *
 * @category services
 */
export class PackageManagerInstaller extends Context.Service<PackageManagerInstaller, PackageManagerInstallerShape>()(
  $I.id("PackageManagerInstaller")
) {
  /**
   * The live installer, caching through {@link ToolInstaller}.
   *
   * **Details**
   *
   * Fails with {@link PackageManagerInstallerError}; requires the runner's environment, a filesystem, `Path`, a
   * child-process spawner and a `ToolInstaller`.
   *
   * **Example** (Construct the live installer layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { PackageManagerInstaller } from "@beep/github-actions/PackageManagerInstaller"
   *
   * Layer.isLayer(PackageManagerInstaller.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<
    PackageManagerInstaller,
    never,
    ActionEnvironment | FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | ToolInstaller
  > = Layer.effect(PackageManagerInstaller, make())

  /**
   * A test double. The unstubbed member dies rather than reporting an install that did not happen.
   *
   * **Example** (Override installation in a double)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   *
   * import { AmbientPackageManager, PackageManagerInstaller } from "@beep/github-actions/PackageManagerInstaller"
   * import type { PackageManagerPin } from "@beep/npm-spec/PackageManagerPin"
   *
   * const manager = AmbientPackageManager.make({ name: "npm", version: "11.0.0", bins: { npm: "npm", npx: "npx" } })
   * const installer = PackageManagerInstaller.makeTest({
   *   install: dual(2, (_pin: PackageManagerPin, _options: object) => Effect.succeed(manager))
   * })
   * typeof installer.install // => "function"
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<PackageManagerInstallerShape>): PackageManagerInstallerShape => {
    const given: Partial<PackageManagerInstallerShape> = P.isUndefined(overrides) ? {} : overrides
    const install: PackageManagerInstallerShape["install"] = P.isUndefined(given.install)
      ? dual(2, (_pin: PackageManagerPin, _options: PackageManagerInstallOptions.Admitted) => dies("install"))
      : given.install
    return { install }
  }

  /**
   * {@link PackageManagerInstaller.makeTest} behind a `Layer`.
   *
   * **Example** (Construct the test installer layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { PackageManagerInstaller } from "@beep/github-actions/PackageManagerInstaller"
   *
   * Layer.isLayer(PackageManagerInstaller.layerTest()) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (
    overrides?: Partial<PackageManagerInstallerShape>
  ): Layer.Layer<PackageManagerInstaller> =>
    Layer.sync(PackageManagerInstaller, () => {
      const install: PackageManagerInstallerShape["install"] = PackageManagerInstaller.makeTest(overrides).install
      return PackageManagerInstaller.of({ install })
    })
}
