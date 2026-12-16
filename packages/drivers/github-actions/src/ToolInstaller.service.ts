/**
 * Download, extract and cache a toolchain in the runner's tool cache.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import type * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import { dual, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import type * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { HostProcessArchitecture, currentHostArchitecture } from "@beep/utils/HostProcess"
import * as O from "@beep/utils/Option"

import { ActionEnvironment } from "./ActionEnvironment.service.ts"
import { DurationInput } from "./DurationInput.schema.ts"
import { tarExtractCommand, unzipCommand } from "./internal/archiveCommands.ts"
import { escapesRoot, isErrno, realDestination, typeAt } from "./internal/fsProbe.ts"
import { $I } from "./internal/identity.ts"
import { detailText, framed } from "./internal/messageText.ts"
import { isWindowsRunner, toolCacheRoot } from "./internal/runner.ts"
import { spawnOnce } from "./internal/spawn.ts"
import { unstubbed } from "./internal/testDouble.ts"

/**
 * Why a tool could not be downloaded, extracted or cached.
 *
 * **Details**
 *
 * `DownloadFailed`: the archive could not be fetched. `ExtractFailed`: the extraction tool refused the archive or is
 * not installed. `CacheFailed`: the tool could not be written into the runner's tool cache.
 *
 * **Example** (Recognise a download failure)
 *
 * ```ts
 * import { ToolInstallerErrorReason } from "@beep/github-actions/ToolInstaller"
 *
 * ToolInstallerErrorReason.is.DownloadFailed("DownloadFailed") // => true
 * ```
 *
 * @see {@link ToolInstallerErrorReason.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ToolInstallerErrorReason = LiteralKit(["DownloadFailed", "ExtractFailed", "CacheFailed"]).pipe(
  $I.annotate("ToolInstallerErrorReason", { description: "Why a tool could not be downloaded, extracted or cached." })
)

export type ToolInstallerErrorReason = typeof ToolInstallerErrorReason.Type

export declare namespace ToolInstallerErrorReason {
  /**
   * {@link ToolInstallerErrorReason} as it is encoded.
   *
   * @see {@link ToolInstallerErrorReason} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "DownloadFailed" | "ExtractFailed" | "CacheFailed"
}

/**
 * Raised when a tool cannot be downloaded, extracted or cached.
 *
 * **Example** (Inspect a download failure)
 *
 * ```ts
 * import { ToolInstallerError } from "@beep/github-actions/ToolInstaller"
 *
 * ToolInstallerError.make({ reason: "DownloadFailed", subject: "https://example.com/tool", status: 429 }).message
 * // => "Could not download https://example.com/tool (HTTP 429)"
 * ```
 *
 * @see {@link ToolInstallerError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class ToolInstallerError extends S.TaggedError<ToolInstallerError, { readonly brand: unique symbol }>(
  $I.id("ToolInstallerError")
)(
  "ToolInstallerError",
  {
    /** Which step failed. */
    reason: ToolInstallerErrorReason.pipe(S.annotateKey({ description: "Which step of the install failed." })),
    /** The HTTP status, when there was one. Drives the retry decision. */
    status: S.optionalKey(S.Finite).pipe(
      S.annotateKey({ description: "The HTTP status, when there was one. Drives the retry decision." })
    ),
    /** What was being worked on: a url, an archive path, or a tool name. */
    subject: S.String.pipe(
      S.annotateKey({ description: "What was being worked on: a url, an archive path, or a tool name." })
    ),
    /** The extraction tool's own complaint, which is the only useful part of a tar failure. */
    stderr: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "The extraction tool's own complaint, which is the only useful part of a tar failure."
      })
    ),
    /** The underlying failure, preserved structurally. */
    cause: S.optionalKey(S.Defect()).pipe(
      S.annotateKey({ description: "The underlying failure, preserved structurally." })
    )
  },
  { description: "Raised when a tool cannot be downloaded, extracted or cached." }
) {
  /**
   * Decodes an encoded {@link ToolInstallerError}, failing with a schema error.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(this)

  /**
   * Encodes a {@link ToolInstallerError} to its encoded shape, failing with a schema error.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(this)

  /**
   * Whether two {@link ToolInstallerError} values carry the same fields.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(this)

  /**
   * Renders the failed operation, subject and available HTTP status or extraction stderr.
   *
   * **Example** (Render a download message)
   *
   * ```ts
   * import { ToolInstallerError } from "@beep/github-actions/ToolInstaller"
   *
   * ToolInstallerError.make({ reason: "DownloadFailed", subject: "https://example.com/tool", status: 429 }).message
   * // => "Could not download https://example.com/tool (HTTP 429)"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return ToolInstallerErrorReason.match(this.reason, {
      DownloadFailed: () =>
        `Could not download ${this.subject}${framed({ prefix: " (HTTP ", closing: ")" })(this.status)}`,
      ExtractFailed: () => `Could not extract ${this.subject}${detailText(this.stderr)}`,
      CacheFailed: () => `Could not cache ${this.subject} into the tool cache`
    })
  }

  /**
   * Whether retrying could plausibly help.
   *
   * **Details**
   *
   * A derived getter rather than a field, so it cannot be set inconsistently with the status it is derived from.
   * `408`, `429` and any `5xx` are the server saying "later"; a `404` is it saying "never", and retrying that three
   * times just makes a broken url take longer to fail. A download failure with no status is a transport fault, which
   * is worth retrying.
   *
   * **Example** (Retry a throttled download)
   *
   * ```ts
   * import { ToolInstallerError } from "@beep/github-actions/ToolInstaller"
   *
   * ToolInstallerError.make({ reason: "DownloadFailed", subject: "https://example.com/tool", status: 429 }).retryable
   * // => true
   * ```
   *
   * @category predicates
   */
  get retryable(): boolean {
    const status = this.status
    return (
      ToolInstallerErrorReason.is.DownloadFailed(this.reason) &&
      (P.isUndefined(status) || status >= 500 || status === 408 || status === 429)
    )
  }
}

export declare namespace ToolInstallerError {
  /**
   * {@link ToolInstallerError} as it is encoded.
   *
   * @see {@link ToolInstallerError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ToolInstallerError"
    readonly reason: ToolInstallerErrorReason.Encoded
    readonly status?: number
    readonly subject: string
    readonly stderr?: string
    readonly cause?: S.Json
  }
}

/**
 * Structural archive extraction options; absent fields stay absent and an explicit undefined is rejected.
 *
 * **Details**
 *
 * Where extraction should put its output.
 *
 * **Example** (Validate ExtractOptions input)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { ExtractOptions } from "@beep/github-actions/ToolInstaller"
 *
 * S.is(ExtractOptions)({ destination: "/tools/staging", flags: ["xzf"] }) // => true
 * ```
 *
 * @see {@link ExtractOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ExtractOptions extends S.Opaque<ExtractOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The destination. A fresh temporary directory when omitted. */
    destination: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "Requested extraction destination; omission allocates a temporary directory." })
    ),
    /**
     * Flags for `tar`. `["xzf"]`, a gzipped tarball, when omitted.
     *
     * **Gotchas**
     *
     * The argv is assembled as `[...flags, archive, "-C", destination]`: the archive path is appended directly AFTER
     * the flags, so the LAST flag must be the one that consumes the archive operand. `["xzf"]` works because `f` is
     * last inside the cluster; a custom set like `["xz", "--strip=1", "-f"]` must end the same way, deliberately
     * rather than by ordering luck.
     */
    flags: S.String.pipe(
      S.Array,
      S.annotateKey({ description: "Custom tar flags in argv order; omission retains the extraction default." }),
      S.optionalKey
    )
  }).pipe(
    $I.annotate("ExtractOptions", {
      description:
        "Structural archive extraction options; absent fields stay absent and an explicit undefined is rejected."
    })
  )
) {}

export declare namespace ExtractOptions {
  /**
   * {@link ExtractOptions} as it is encoded.
   *
   * @see {@link ExtractOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly destination?: string
    readonly flags?: ReadonlyArray<string>
  }
}

/**
 * How to bound one tool download attempt.
 *
 * **Details**
 *
 * How a {@link ToolInstallerShape.download} should behave.
 *
 * `timeout` is the overall time budget for ONE download attempt (request plus streaming the body to disk), five
 * minutes when left out. The usual budget is deliberately generous: toolchain archives run to hundreds of megabytes,
 * and a healthy runner connection moves tens of megabytes a second; even a 500 MB archive on a degraded 2 MB/s link
 * fits in five minutes. What the budget exists for is the connection that stops moving entirely: without it, a dead
 * connection is a silent CI hang until the job timeout; with it, the attempt fails typed as `DownloadFailed` with no
 * status (which `retryable` classifies as a transport fault) and the download's own retry policy tries again.
 *
 * **Example** (Read the usual download budget)
 *
 * ```ts
 * import { ToolDownloadOptions } from "@beep/github-actions/ToolInstaller"
 *
 * ToolDownloadOptions.make({}).timeout // => "5 minutes"
 * ```
 *
 * @see {@link ToolDownloadOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ToolDownloadOptions extends S.Opaque<ToolDownloadOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The time budget for one download attempt, request plus body. */
    timeout: DurationInput.pipe(
      S.annotateKey({
        description: "The time budget for one download attempt, request plus body. Starts at five minutes."
      }),
      S.withConstructorDefault(Effect.succeed<Duration.Input>("5 minutes")),
      S.withDecodingDefaultKey(Effect.succeed<Duration.Input>("5 minutes"))
    )
  }).pipe($I.annotate("ToolDownloadOptions", { description: "How to bound one tool download attempt." }))
) {}

export declare namespace ToolDownloadOptions {
  /**
   * {@link ToolDownloadOptions} as it is encoded.
   *
   * @see {@link ToolDownloadOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly timeout?: Duration.Input
  }
}

/**
 * The tool, exact version, download URL and binary filename for single-file provisioning.
 *
 * **Details**
 *
 * What {@link ToolInstallerShape.provisionFile} should provision.
 *
 * **Example** (Validate ProvisionFileOptions input)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { ProvisionFileOptions } from "@beep/github-actions/ToolInstaller"
 *
 * S.is(ProvisionFileOptions)({ tool: "biome", version: "2.0.0", url: "https://example.com/biome", binary: "biome" })
 * // => true
 * ```
 *
 * @see {@link ProvisionFileOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ProvisionFileOptions extends S.Opaque<ProvisionFileOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The tool-cache name the binary is provisioned under, e.g. `"biome"`. */
    tool: S.String.pipe(S.annotateKey({ description: "The name under which the binary is cached." })),
    /** The exact version: a tool-cache path segment, so spell it canonically. */
    version: S.String.pipe(S.annotateKey({ description: "The exact version used in the cache path." })),
    /** The url the binary downloads from on a cache miss. */
    url: S.String.pipe(S.annotateKey({ description: "The binary download URL used on a cache miss." })),
    /**
     * The cached file's name: what the tool is invoked as once its directory is on the `PATH` (e.g. `"biome"`, or
     * `"biome.exe"` on Windows).
     */
    binary: S.String.pipe(S.annotateKey({ description: "The filename of the binary inside the cache entry." }))
  }).pipe(
    $I.annotate("ProvisionFileOptions", {
      description: "The tool, exact version, download URL and binary filename for single-file provisioning."
    })
  )
) {}

export declare namespace ProvisionFileOptions {
  /**
   * {@link ProvisionFileOptions} as it is encoded.
   *
   * @see {@link ProvisionFileOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly tool: string
    readonly version: string
    readonly url: string
    readonly binary: string
  }
}

/**
 * Structural paths to the published single-file tool entry and its executable directory.
 *
 * **Details**
 *
 * Where {@link ToolInstallerShape.provisionFile} put a single-binary tool.
 *
 * The same `directory`/`binDir` shape as `PackageManagerInstaller`'s `CachedPackageManager`, so a consumer publishes
 * either the same way. For a single binary the two coincide: the cached directory contains exactly the executable, so
 * it IS the directory to hand to `ActionOutputs.addPath`.
 *
 * **Example** (Validate ProvisionedFile input)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { ProvisionedFile } from "@beep/github-actions/ToolInstaller"
 *
 * S.is(ProvisionedFile)({ directory: "/tools/biome/2.0.0/x64", binDir: "/tools/biome/2.0.0/x64" }) // => true
 * ```
 *
 * @see {@link ProvisionedFile.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ProvisionedFile extends S.Opaque<ProvisionedFile, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The cached entry: `<tool-cache>/<tool>/<version>/<arch>`. */
    directory: S.String.pipe(S.annotateKey({ description: "The published tool-cache entry directory." })),
    /** The directory to `addPath`: for a single binary, the cached directory itself. */
    binDir: S.String.pipe(S.annotateKey({ description: "The directory to publish on PATH for the provisioned tool." }))
  }).pipe(
    $I.annotate("ProvisionedFile", {
      description: "Structural paths to the published single-file tool entry and its executable directory."
    })
  )
) {}

export declare namespace ProvisionedFile {
  /**
   * {@link ProvisionedFile} as it is encoded.
   *
   * @see {@link ProvisionedFile} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly directory: string
    readonly binDir: string
  }
}

/**
 * The members of the {@link ToolInstaller} service: find, download, extract and cache tools in the runner's tool
 * cache, each failing with {@link ToolInstallerError}.
 *
 * **Gotchas**
 *
 * A statusless download failure is a retryable transport fault. The per-attempt timeout sits inside the retries, so a
 * stalled connection becomes a typed statusless `DownloadFailed` instead of hanging to the job timeout. A shared-cache
 * hit missing the requested binary falls through to a reinstall, since another writer may have left an incomplete
 * entry.
 *
 * @category services
 */
export interface ToolInstallerShape {
  /**
   * Install a directory into the tool cache. Answers its cached path.
   *
   * **Gotchas**
   *
   * **`source` is consumed.** On success it no longer exists at its original path: the tree is renamed into the cache
   * when the two share a filesystem (`RUNNER_TEMP` and `RUNNER_TOOL_CACHE` do on hosted runners, making the install
   * O(1) rather than a recursive copy of the whole toolchain), and otherwise copied and then removed. Write everything
   * the cached entry must contain (shims, overlaid binaries) into `source` *before* this call, and read nothing from it
   * afterwards.
   */
  readonly cacheDir: {
    /**
     * Data-last: the tool and its version first, then the source directory.
     *
     * **Example** (Cache a directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ToolInstallerShape } from "@beep/github-actions/ToolInstaller"
     * import { ToolInstaller } from "@beep/github-actions/ToolInstaller"
     *
     * const program = Effect.flatMap(ToolInstaller, (installer: ToolInstallerShape) =>
     *   installer.cacheDir("node", "22.11.0")("/tmp/node")
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (tool: string, version: string): (self: string) => Effect.Effect<string, ToolInstallerError>
    /**
     * Data-first: the source directory, the tool and its version in one call.
     *
     * **Example** (Cache a directory)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ToolInstallerShape } from "@beep/github-actions/ToolInstaller"
     * import { ToolInstaller } from "@beep/github-actions/ToolInstaller"
     *
     * const program = Effect.flatMap(ToolInstaller, (installer: ToolInstallerShape) =>
     *   installer.cacheDir("/tmp/node", "node", "22.11.0")
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, tool: string, version: string): Effect.Effect<string, ToolInstallerError>
  }
  /**
   * Install a single file into the tool cache under `name`. Answers the cached directory.
   */
  readonly cacheFile: {
    /**
     * Data-last: the file's name, the tool and its version first, then the source file.
     *
     * **Example** (Cache a file given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ToolInstallerShape } from "@beep/github-actions/ToolInstaller"
     * import { ToolInstaller } from "@beep/github-actions/ToolInstaller"
     *
     * const program = Effect.flatMap(ToolInstaller, (installer: ToolInstallerShape) =>
     *   installer.cacheFile("biome", "biome", "2.0.0")("/tmp/download")
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (name: string, tool: string, version: string): (self: string) => Effect.Effect<string, ToolInstallerError>
    /**
     * Data-first: the source file, its name, the tool and its version in one call.
     *
     * **Example** (Cache a file)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ToolInstallerShape } from "@beep/github-actions/ToolInstaller"
     * import { ToolInstaller } from "@beep/github-actions/ToolInstaller"
     *
     * const program = Effect.flatMap(ToolInstaller, (installer: ToolInstallerShape) =>
     *   installer.cacheFile("/tmp/download", "biome", "biome", "2.0.0")
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, name: string, tool: string, version: string): Effect.Effect<string, ToolInstallerError>
  }
  /**
   * Where this installer's `cacheDir` / `cacheFile` will land `tool@version`: the final `<root>/<tool>/<version>/<arch>`,
   * over the root this layer resolved at construction.
   *
   * **Details**
   *
   * Pure (no IO, nothing is created) and exposed so a caller that must write the final path INTO the staged tree
   * before the swap (a shim that names its own cached entry) reads the one answer `cacheDir` is about to use, instead
   * of deriving root and arch a second time and guarding the two against drifting apart.
   * {@link ToolInstaller.cachePath} is the same layout as a static function of an explicit root.
   */
  readonly cachePath: {
    /**
     * Data-last: the version first, then the tool.
     *
     * **Example** (Locate an entry with the tool given last)
     *
     * ```ts
     * import * as Str from "effect/String"
     *
     * import type { ToolInstallerShape } from "@beep/github-actions/ToolInstaller"
     * import { ToolInstaller } from "@beep/github-actions/ToolInstaller"
     *
     * const installer: ToolInstallerShape = ToolInstaller.makeTest()
     * const entry = installer.cachePath("22.11.0")("node")
     * Str.endsWith(`/node/22.11.0/${process.arch}`)(entry) // => true
     * ```
     */
    (version: string): (self: string) => string
    /**
     * Data-first: the tool and its version in one call.
     *
     * **Example** (Locate an entry)
     *
     * ```ts
     * import * as Str from "effect/String"
     *
     * import type { ToolInstallerShape } from "@beep/github-actions/ToolInstaller"
     * import { ToolInstaller } from "@beep/github-actions/ToolInstaller"
     *
     * const installer: ToolInstallerShape = ToolInstaller.makeTest()
     * const entry = installer.cachePath("node", "22.11.0")
     * Str.endsWith(`/node/22.11.0/${process.arch}`)(entry) // => true
     * ```
     */
    (self: string, version: string): string
  }
  /**
   * Download a url to a temporary file, retrying what is worth retrying.
   */
  readonly download: {
    /**
     * Data-last: the download options first, then the url.
     *
     * **Example** (Download with the url given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ToolInstallerShape } from "@beep/github-actions/ToolInstaller"
     * import { ToolInstaller } from "@beep/github-actions/ToolInstaller"
     *
     * const program = Effect.flatMap(ToolInstaller, (installer: ToolInstallerShape) =>
     *   installer.download({})("https://example.com/tool")
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: ToolDownloadOptions.Encoded): (self: string) => Effect.Effect<string, ToolInstallerError>
    /**
     * Data-first: the url and the download options in one call.
     *
     * **Example** (Download a tool)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ToolInstallerShape } from "@beep/github-actions/ToolInstaller"
     * import { ToolInstaller } from "@beep/github-actions/ToolInstaller"
     *
     * const program = Effect.flatMap(ToolInstaller, (installer: ToolInstallerShape) =>
     *   installer.download("https://example.com/tool", { timeout: "1 minute" })
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, options: ToolDownloadOptions.Encoded): Effect.Effect<string, ToolInstallerError>
  }
  /**
   * Extract a tarball. Answers the directory its contents landed in.
   */
  readonly extractTar: {
    /**
     * Data-last: the extraction options first, then the archive.
     *
     * **Example** (Extract a tarball given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ToolInstallerShape } from "@beep/github-actions/ToolInstaller"
     * import { ToolInstaller } from "@beep/github-actions/ToolInstaller"
     *
     * const program = Effect.flatMap(ToolInstaller, (installer: ToolInstallerShape) =>
     *   installer.extractTar({})("/tmp/node.tar.gz")
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: ExtractOptions.Encoded): (self: string) => Effect.Effect<string, ToolInstallerError>
    /**
     * Data-first: the archive and the extraction options in one call.
     *
     * **Example** (Extract a tarball)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ToolInstallerShape } from "@beep/github-actions/ToolInstaller"
     * import { ToolInstaller } from "@beep/github-actions/ToolInstaller"
     *
     * const program = Effect.flatMap(ToolInstaller, (installer: ToolInstallerShape) =>
     *   installer.extractTar("/tmp/node.tar.gz", { destination: "/tmp/node" })
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, options: ExtractOptions.Encoded): Effect.Effect<string, ToolInstallerError>
  }
  /**
   * Extract a zip. Answers the directory its contents landed in.
   */
  readonly extractZip: {
    /**
     * Data-last: the extraction options first, then the archive.
     *
     * **Example** (Extract a zip given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ToolInstallerShape } from "@beep/github-actions/ToolInstaller"
     * import { ToolInstaller } from "@beep/github-actions/ToolInstaller"
     *
     * const program = Effect.flatMap(ToolInstaller, (installer: ToolInstallerShape) =>
     *   installer.extractZip({})("/tmp/tool.zip")
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: ExtractOptions.Encoded): (self: string) => Effect.Effect<string, ToolInstallerError>
    /**
     * Data-first: the archive and the extraction options in one call.
     *
     * **Example** (Extract a zip)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ToolInstallerShape } from "@beep/github-actions/ToolInstaller"
     * import { ToolInstaller } from "@beep/github-actions/ToolInstaller"
     *
     * const program = Effect.flatMap(ToolInstaller, (installer: ToolInstallerShape) =>
     *   installer.extractZip("/tmp/tool.zip", {})
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, options: ExtractOptions.Encoded): Effect.Effect<string, ToolInstallerError>
  }
  /**
   * A cached tool, if this runner already has it.
   *
   * **Gotchas**
   *
   * Absent is not an error, and neither is an unreadable cache: both mean "install it", which is the only thing a
   * caller can do about either.
   *
   * **The tool cache is SHARED.** The hosted runner image pre-populates it and every `setup-*` action writes into it:
   * this package is a co-writer, not the owner. A hit guarantees only the `<root>/<tool>/<version>/<arch>` location
   * contract ({@link ToolInstaller.cachePath}); the directory's *interior* layout is whatever its writer produced, which
   * is not necessarily what this consumer's own `cacheDir` would have written. Validate the layout of a foreign hit
   * before relying on it: an assumption from your own install path (an archive-wrapper subdirectory, say) may not hold
   * for a foreign entry.
   */
  readonly find: {
    /**
     * Data-last: the version first, then the tool.
     *
     * **Example** (Look a tool up with its name given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ToolInstallerShape } from "@beep/github-actions/ToolInstaller"
     * import { ToolInstaller } from "@beep/github-actions/ToolInstaller"
     *
     * const program = Effect.flatMap(ToolInstaller, (installer: ToolInstallerShape) =>
     *   installer.find("22.11.0")("node")
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (version: string): (self: string) => Effect.Effect<O.Option<string>>
    /**
     * Data-first: the tool and its version in one call.
     *
     * **Example** (Look a tool up)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ToolInstallerShape } from "@beep/github-actions/ToolInstaller"
     * import { ToolInstaller } from "@beep/github-actions/ToolInstaller"
     *
     * const program = Effect.flatMap(ToolInstaller, (installer: ToolInstallerShape) =>
     *   installer.find("node", "22.11.0")
     * )
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, version: string): Effect.Effect<O.Option<string>>
  }
  /**
   * Provision a single-binary tool: the whole `find` → `download` → chmod → `cacheFile` composition as one call.
   *
   * **Details**
   *
   * The one packaged workflow among the primitives, because the single-binary shape (biome, and every Rust/Go tool
   * distributed as a bare executable) has no per-tool variation left to compose: there is no archive, so no extraction
   * and no layout fixup. A cache hit whose entry contains the named `binary` short-circuits; a hit *missing* it (a
   * foreign or partial entry, see {@link ToolInstallerShape.find}'s shared-cache warning) is treated as a miss and
   * reinstalled over, rather than handing back a directory that cannot run the tool. On the install path the
   * downloaded file is made executable (`0o755`) BEFORE caching (skipped when `RUNNER_OS` is Windows, where the bit
   * does not exist), so the cache only ever contains a runnable tool; a chmod failure is `CacheFailed` with the file as
   * its subject.
   *
   * **Example** (Provision a single binary)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { ToolInstaller } from "@beep/github-actions/ToolInstaller"
   *
   * const program = Effect.flatMap(ToolInstaller, (installer) =>
   *   installer.provisionFile({ tool: "biome", version: "2.0.0", url: "https://example.com/biome", binary: "biome" })
   * )
   * Effect.isEffect(program) // => true
   * ```
   */
  readonly provisionFile: (options: ProvisionFileOptions.Encoded) => Effect.Effect<ProvisionedFile, ToolInstallerError>
}

const DOWNLOAD_RETRIES = 2

const stripEdges = Str.replace(/^\s+|\s+$/gu, "")

// A cache entry is published atomically: staged beside the cache, swapped into place, and only then marked complete.
const make = Effect.gen(function* () {
  const env = yield* ActionEnvironment
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const http = yield* HttpClient.HttpClient
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

  const root = yield* toolCacheRoot(env, path)
  const windows = yield* isWindowsRunner(env)
  const arch = yield* HostProcessArchitecture

  const cachePath: ToolInstallerShape["cachePath"] = dual(2, (self: string, version: string): string =>
    ToolInstaller.cachePath({ root, tool: self, version, arch })
  )

  const destinationFor = (options: ExtractOptions.Encoded): Effect.Effect<string, ToolInstallerError> =>
    O.match(O.fromUndefinedOr(options.destination), {
      onNone: () =>
        fs.makeTempDirectory({ prefix: "effected-extract-" }).pipe(
          Effect.mapError((cause) =>
            ToolInstallerError.make({
              reason: ToolInstallerErrorReason.Enum.ExtractFailed,
              subject: "a temporary extraction directory",
              cause
            })
          )
        ),
      onSome: (requested) =>
        fs.makeDirectory(requested, { recursive: true }).pipe(
          Effect.as(requested),
          Effect.mapError((cause) =>
            ToolInstallerError.make({ reason: ToolInstallerErrorReason.Enum.ExtractFailed, subject: requested, cause })
          )
        )
    })

  // Run an extraction command ONCE, keeping its stderr. `tar`'s exit code says only that it failed; its stderr says
  // why, and it is the difference between "this is not a gzip archive" and "tar is not installed". One spawn, not two,
  // is load-bearing and spelled once in `spawnOnce`: a second run fails on Windows because .NET's
  // `ZipFile.ExtractToDirectory` refuses to overwrite.
  const extractWith: {
    (archive: string): (command: ChildProcess.Command) => Effect.Effect<void, ToolInstallerError>
    (command: ChildProcess.Command, archive: string): Effect.Effect<void, ToolInstallerError>
  } = dual(
    2,
    Effect.fnUntraced(function* (
      command: ChildProcess.Command,
      archive: string
    ): Effect.fn.Return<void, ToolInstallerError> {
      const { output, code } = yield* spawnOnce(spawner, command).pipe(
        Effect.mapError((cause) =>
          ToolInstallerError.make({ reason: ToolInstallerErrorReason.Enum.ExtractFailed, subject: archive, cause })
        )
      )
      if (code !== 0) {
        return yield* ToolInstallerError.make({
          reason: ToolInstallerErrorReason.Enum.ExtractFailed,
          subject: archive,
          stderr: stripEdges(output)
        })
      }
    })
  )

  const swapIntoCache: {
    (tool: string, version: string): (staging: string) => Effect.Effect<string, ToolInstallerError>
    (staging: string, tool: string, version: string): Effect.Effect<string, ToolInstallerError>
  } = dual(
    3,
    Effect.fnUntraced(
      function* (
        staging: string,
        tool: string,
        version: string
      ): Effect.fn.Return<string, PlatformError.PlatformError> {
        const destination = cachePath(tool, version)
        yield* fs.makeDirectory(path.dirname(destination), { recursive: true })
        yield* fs.remove(`${destination}.complete`, { force: true })
        yield* fs.remove(destination, { recursive: true, force: true })
        yield* fs.rename(staging, destination)
        yield* fs.writeFileString(`${destination}.complete`, "")
        return destination
      },
      (effect, _staging, tool) =>
        Effect.mapError(effect, (cause) =>
          ToolInstallerError.make({ reason: ToolInstallerErrorReason.Enum.CacheFailed, subject: tool, cause })
        )
    )
  )

  const moveIntoStaging: {
    (staging: string): (source: string) => Effect.Effect<void, PlatformError.PlatformError>
    (source: string, staging: string): Effect.Effect<void, PlatformError.PlatformError>
  } = dual(2, (source: string, staging: string): Effect.Effect<void, PlatformError.PlatformError> =>
    fs.remove(staging, { recursive: true, force: true }).pipe(
      Effect.flatMap(() => fs.rename(source, staging)),
      Effect.catchIf(
        (error) => isErrno(error.cause, "EXDEV"),
        () =>
          fs.copy(source, staging, { overwrite: true }).pipe(
            Effect.andThen(
              Effect.ignore(fs.remove(source, { recursive: true, force: true }), {
                log: "Debug",
                message: "could not remove the copied source after a cross-device copy"
              })
            )
          )
      )
    )
  )

  const newStaging = Effect.gen(function* () {
    yield* fs.makeDirectory(root, { recursive: true })
    return yield* fs.makeTempDirectory({ directory: root, prefix: ".staging-" })
  })

  const staged: {
    <A>(
      use: (staging: string) => Effect.Effect<A, ToolInstallerError>
    ): (tool: string) => Effect.Effect<A, ToolInstallerError>
    <A>(
      tool: string,
      use: (staging: string) => Effect.Effect<A, ToolInstallerError>
    ): Effect.Effect<A, ToolInstallerError>
  } = dual(
    2,
    <A>(
      tool: string,
      use: (staging: string) => Effect.Effect<A, ToolInstallerError>
    ): Effect.Effect<A, ToolInstallerError> =>
      newStaging.pipe(
        Effect.mapError((cause) =>
          ToolInstallerError.make({ reason: ToolInstallerErrorReason.Enum.CacheFailed, subject: tool, cause })
        ),
        Effect.flatMap((staging) =>
          use(staging).pipe(
            Effect.tapCause(() =>
              Effect.ignore(fs.remove(staging, { recursive: true, force: true }), {
                log: "Debug",
                message: "could not remove an abandoned staging directory"
              })
            )
          )
        )
      )
  )

  const download: ToolInstallerShape["download"] = dual(
    2,
    Effect.fn("ToolInstaller.download")(function* (
      self: string,
      options: ToolDownloadOptions.Encoded
    ): Effect.fn.Return<string, ToolInstallerError> {
      const url = self
      const { timeout } = ToolDownloadOptions.make(options)
      const downloadFailed = (cause: unknown): ToolInstallerError =>
        ToolInstallerError.make({ reason: ToolInstallerErrorReason.Enum.DownloadFailed, subject: url, cause })
      const attempt = Effect.gen(function* () {
        const response = yield* http.get(url).pipe(Effect.mapError(downloadFailed))
        if (response.status < 200 || response.status >= 300) {
          return yield* ToolInstallerError.make({
            reason: ToolInstallerErrorReason.Enum.DownloadFailed,
            subject: url,
            status: response.status
          })
        }
        const directory = yield* fs
          .makeTempDirectory({ prefix: "effected-download-" })
          .pipe(Effect.mapError(downloadFailed))
        const file = path.join(directory, "download")
        // Streamed to disk rather than buffered: a toolchain archive is measured in hundreds of megabytes and a runner
        // is not generous with memory.
        yield* Stream.run(response.stream, fs.sink(file)).pipe(Effect.mapError(downloadFailed))
        return file
      })

      return yield* attempt.pipe(
        Effect.timeout(timeout),
        Effect.catchTag("TimeoutError", (cause) => cause.pipe(downloadFailed, Effect.fail)),
        Effect.retry({
          schedule: Schedule.exponential("1 second"),
          times: DOWNLOAD_RETRIES,
          while: (error: ToolInstallerError) => error.retryable
        })
      )
    })
  )

  const find: ToolInstallerShape["find"] = dual(2, (self: string, version: string): Effect.Effect<O.Option<string>> =>
    Effect.map(typeAt(fs, cachePath(self, version)), (type) =>
      type === "Directory" ? O.some(cachePath(self, version)) : O.none()
    )
  )

  const binaryDestination: {
    (name: string): (directory: string) => Effect.Effect<string, ToolInstallerError>
    (directory: string, name: string): Effect.Effect<string, ToolInstallerError>
  } = dual(2, (directory: string, name: string): Effect.Effect<string, ToolInstallerError> => {
    const destination = path.resolve(directory, name)
    const relative = path.relative(path.resolve(directory), destination)
    return escapesRoot(path, relative)
      ? Effect.fail(ToolInstallerError.make({ reason: ToolInstallerErrorReason.Enum.CacheFailed, subject: name }))
      : Effect.succeed(destination)
  })

  const resolvedDestination = realDestination({ fs, path })

  const containedBinaryDestination: {
    (name: string): (directory: string) => Effect.Effect<string, ToolInstallerError>
    (directory: string, name: string): Effect.Effect<string, ToolInstallerError>
  } = dual(
    2,
    Effect.fnUntraced(function* (directory: string, name: string): Effect.fn.Return<string, ToolInstallerError> {
      const destination = yield* binaryDestination(directory, name)
      const realRoot = yield* fs
        .realPath(directory)
        .pipe(
          Effect.mapError((cause) =>
            ToolInstallerError.make({ reason: ToolInstallerErrorReason.Enum.CacheFailed, subject: directory, cause })
          )
        )
      const realFile = yield* resolvedDestination(destination).pipe(
        Effect.mapError((cause) =>
          ToolInstallerError.make({ reason: ToolInstallerErrorReason.Enum.CacheFailed, subject: destination, cause })
        )
      )
      yield* binaryDestination(realRoot, path.relative(realRoot, realFile))
      return destination
    })
  )

  const stageAndSwap: {
    <E>(
      version: string,
      place: (staging: string) => Effect.Effect<unknown, E>
    ): (tool: string) => Effect.Effect<string, ToolInstallerError>
    <E>(
      tool: string,
      version: string,
      place: (staging: string) => Effect.Effect<unknown, E>
    ): Effect.Effect<string, ToolInstallerError>
  } = dual(
    3,
    <E>(
      tool: string,
      version: string,
      place: (staging: string) => Effect.Effect<unknown, E>
    ): Effect.Effect<string, ToolInstallerError> =>
      staged(tool, (staging) =>
        place(staging).pipe(
          Effect.mapError((cause) =>
            ToolInstallerError.make({ reason: ToolInstallerErrorReason.Enum.CacheFailed, subject: tool, cause })
          ),
          Effect.flatMap(() => swapIntoCache(staging, tool, version))
        )
      )
  )

  const cacheFile: ToolInstallerShape["cacheFile"] = dual(
    4,
    Effect.fn("ToolInstaller.cacheFile")(function* (
      self: string,
      name: string,
      tool: string,
      version: string
    ): Effect.fn.Return<string, ToolInstallerError> {
      return yield* stageAndSwap(tool, version, (staging) =>
        containedBinaryDestination(staging, name).pipe(Effect.flatMap((destination) => fs.copyFile(self, destination)))
      )
    })
  )

  const extractTar: ToolInstallerShape["extractTar"] = dual(
    2,
    Effect.fn("ToolInstaller.extractTar")(function* (
      self: string,
      options: ExtractOptions.Encoded
    ): Effect.fn.Return<string, ToolInstallerError> {
      const archive = self
      const destination = yield* destinationFor(options)
      yield* extractWith(
        tarExtractCommand({
          archive,
          destination,
          ...O.getSomesStruct({ flags: O.fromUndefinedOr(options.flags) })
        }),
        archive
      )
      return destination
    })
  )

  const extractZip: ToolInstallerShape["extractZip"] = dual(
    2,
    Effect.fn("ToolInstaller.extractZip")(function* (
      self: string,
      options: ExtractOptions.Encoded
    ): Effect.fn.Return<string, ToolInstallerError> {
      const destination = yield* destinationFor(options)
      yield* extractWith(unzipCommand({ windows, source: self, destination }), self)
      return destination
    })
  )

  const cacheDir: ToolInstallerShape["cacheDir"] = dual(
    3,
    Effect.fn("ToolInstaller.cacheDir")(function* (
      self: string,
      tool: string,
      version: string
    ): Effect.fn.Return<string, ToolInstallerError> {
      return yield* stageAndSwap(tool, version, (staging) => moveIntoStaging(self, staging))
    })
  )

  const provisionFile: ToolInstallerShape["provisionFile"] = Effect.fn("ToolInstaller.provisionFile")(function* (
    options: ProvisionFileOptions.Encoded
  ): Effect.fn.Return<ProvisionedFile, ToolInstallerError> {
    yield* binaryDestination(cachePath(options.tool, options.version), options.binary)
    const cached = yield* find(options.tool, options.version)
    if (O.isSome(cached)) {
      const destination = yield* containedBinaryDestination(cached.value, options.binary)
      if ((yield* typeAt(fs, destination)) === "File") {
        return ProvisionedFile.make({ directory: cached.value, binDir: cached.value })
      }
    }
    const file = yield* download(options.url, {})
    if (!windows) {
      // A downloaded file has no executable bit, and the cached binary must be invocable as-is; on Windows the bit
      // does not exist and chmod is skipped entirely. BEFORE caching, so the cache only ever contains a runnable tool,
      // the same ordering as PackageManagerInstaller's bun path.
      yield* fs
        .chmod(file, 0o755)
        .pipe(
          Effect.mapError((cause) =>
            ToolInstallerError.make({ reason: ToolInstallerErrorReason.Enum.CacheFailed, subject: file, cause })
          )
        )
    }
    const directory = yield* cacheFile(file, options.binary, options.tool, options.version)
    return ProvisionedFile.make({ directory, binDir: directory })
  })

  return ToolInstaller.of({ cacheDir, cacheFile, cachePath, download, extractTar, extractZip, find, provisionFile })
})

const dies = unstubbed("ToolInstaller.makeTest")

// The root that `make` resolves off a runner, where `RUNNER_TOOL_CACHE` is not set (`toolCacheRoot`).
const OFF_RUNNER_ROOT = "/tmp/runner-tool-cache"

const ambientRoot = Config.String("RUNNER_TOOL_CACHE").pipe(Config.withDefault(OFF_RUNNER_ROOT))

// The test double's cache root: `RUNNER_TOOL_CACHE` from the ambient environment, or the off-runner root. Reading the
// environment cannot fail once the default is in place, so the failure side only names that root again.
const testRoot = (): string => {
  const read = ambientRoot.parse(ConfigProvider.fromEnv({ preserveEmptyStrings: true })).pipe(Effect.runSyncExit)
  return Exit.match(read, { onFailure: () => OFF_RUNNER_ROOT, onSuccess: identity })
}

const unstubbedMembers: ToolInstallerShape = {
  cacheDir: dual(3, (_self: string, _tool: string, _version: string): Effect.Effect<string, ToolInstallerError> =>
    dies("cacheDir")
  ),
  cacheFile: dual(
    4,
    (_self: string, _name: string, _tool: string, _version: string): Effect.Effect<string, ToolInstallerError> =>
      dies("cacheFile")
  ),
  cachePath: dual(2, (self: string, version: string): string =>
    ToolInstaller.cachePath({ root: testRoot(), tool: self, version, arch: currentHostArchitecture })
  ),
  download: dual(2, (_self: string, _options: ToolDownloadOptions.Encoded): Effect.Effect<string, ToolInstallerError> =>
    dies("download")
  ),
  extractTar: dual(2, (_self: string, _options: ExtractOptions.Encoded): Effect.Effect<string, ToolInstallerError> =>
    dies("extractTar")
  ),
  extractZip: dual(2, (_self: string, _options: ExtractOptions.Encoded): Effect.Effect<string, ToolInstallerError> =>
    dies("extractZip")
  ),
  find: dual(2, (_self: string, _version: string): Effect.Effect<O.Option<string>> => dies("find")),
  provisionFile: () => dies("provisionFile")
}

/**
 * Download, extract and cache a toolchain in the runner's tool cache.
 *
 * **Details**
 *
 * The primitives, plus exactly one packaged workflow: a consumer composes `find` → `download` → `extractTar` →
 * `cacheDir` in whatever order its tool needs, because the orders genuinely differ (a tarball with a nested root
 * directory needs a path fixup between extract and cache). The one shape with no per-tool variation (a single bare
 * binary, which skips extraction and needs only the executable bit) ships whole as
 * {@link ToolInstallerShape.provisionFile}.
 *
 * No `@actions/tool-cache` dependency: the cache is a directory layout, and this reproduces the layout rather than
 * importing a package to compute it.
 *
 * **Example** (Download and cache Node on a cache miss)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 *
 * import { ToolInstaller } from "@beep/github-actions/ToolInstaller"
 *
 * const install = Effect.gen(function* () {
 *   const installer = yield* ToolInstaller
 *   const cached = yield* installer.find("node", "22.11.0")
 *   if (O.isSome(cached)) return cached.value
 *   const archive = yield* installer.download("https://nodejs.org/dist/v22.11.0/node.tar.gz", {})
 *   const extracted = yield* installer.extractTar(archive, {})
 *   return yield* installer.cacheDir(extracted, "node", "22.11.0")
 * })
 * Effect.isEffect(install) // => true
 * ```
 *
 * @category services
 */
export class ToolInstaller extends Context.Service<ToolInstaller, ToolInstallerShape>()($I.id("ToolInstaller")) {
  /**
   * The live installer, over the runner's tool cache, `HttpClient` and `tar`.
   *
   * **Details**
   *
   * The cache root comes from `RUNNER_TOOL_CACHE`, resolved once at layer construction.
   *
   * **Example** (Compose the live installer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { ToolInstaller } from "@beep/github-actions/ToolInstaller"
   *
   * Layer.isLayer(ToolInstaller.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<
    ToolInstaller,
    never,
    | ActionEnvironment
    | FileSystem.FileSystem
    | Path.Path
    | HttpClient.HttpClient
    | ChildProcessSpawner.ChildProcessSpawner
  > = Layer.effect(this, make)

  /**
   * Where a tool lives in the cache.
   *
   * **Details**
   *
   * Pure, exported and tested on its own, because the layout is a **contract with the runner**:
   * `<root>/<tool>/<version>/<arch>` is what the hosted image populates and what `@actions/tool-cache` reads, so a tool
   * cached at any other path is invisible to every other step in the workflow. The `arch` segment uses Node's
   * `process.arch` spelling (`x64`) rather than the runner's `RUNNER_ARCH` (`X64`) for the same reason.
   *
   * **Example** (Locate an x64 tool entry)
   *
   * ```ts
   * import { ToolInstaller } from "@beep/github-actions/ToolInstaller"
   *
   * ToolInstaller.cachePath({ root: "/tools", tool: "node", version: "22.11.0", arch: "x64" })
   * // => "/tools/node/22.11.0/x64"
   * ```
   *
   * @category formatting
   */
  static readonly cachePath = (options: {
    readonly root: string
    readonly tool: string
    readonly version: string
    readonly arch: string
  }): string => `${options.root}/${options.tool}/${options.version}/${options.arch}`

  /**
   * A test double. Unstubbed members die rather than reporting a tool that is not there.
   *
   * **Details**
   *
   * `cachePath` is the one member with a starting answer rather than a death: it is pure and total, and a caller
   * composing it into shim contents would otherwise have to stub it in every test. It is the static layout over
   * `RUNNER_TOOL_CACHE`, or the same off-runner root `make` resolves (`toolCacheRoot`). **That is a read of the
   * ambient environment**, sanctioned here only because a double has no `ActionEnvironment` to ask, and limited to the
   * test double. Its POSIX off-runner root is `/tmp/runner-tool-cache`.
   *
   * **Example** (Stub a cache lookup)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   * import * as O from "effect/Option"
   *
   * import { ToolInstaller } from "@beep/github-actions/ToolInstaller"
   *
   * const installer = ToolInstaller.makeTest({
   *   find: dual(2, (_self: string, _version: string) => Effect.succeedSome("/tools/node"))
   * })
   * installer.find("node", "22.11.0").pipe(Effect.runSync, O.getOrNull) // => "/tools/node"
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<ToolInstallerShape>): ToolInstallerShape => {
    const shape: ToolInstallerShape = { ...unstubbedMembers, ...overrides }
    const cacheDir: ToolInstallerShape["cacheDir"] = shape.cacheDir
    const cacheFile: ToolInstallerShape["cacheFile"] = shape.cacheFile
    const cachePath: ToolInstallerShape["cachePath"] = shape.cachePath
    const download: ToolInstallerShape["download"] = shape.download
    const extractTar: ToolInstallerShape["extractTar"] = shape.extractTar
    const extractZip: ToolInstallerShape["extractZip"] = shape.extractZip
    const find: ToolInstallerShape["find"] = shape.find
    const provisionFile: ToolInstallerShape["provisionFile"] = shape.provisionFile
    return { cacheDir, cacheFile, cachePath, download, extractTar, extractZip, find, provisionFile }
  }

  /**
   * {@link ToolInstaller.makeTest} behind a `Layer`.
   *
   * **Example** (Provide a stubbed installer)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   * import * as Layer from "effect/Layer"
   * import * as O from "effect/Option"
   *
   * import { ToolInstaller } from "@beep/github-actions/ToolInstaller"
   *
   * const lookup = Effect.gen(function* () {
   *   const installer = yield* ToolInstaller
   *   return yield* installer.find("node", "22.11.0")
   * })
   * const stub = ToolInstaller.layerTest({ find: dual(2, (_self: string, _version: string) => Effect.succeedNone) })
   * const program = Effect.gen(function* () {
   *   const services = yield* Layer.build(stub)
   *   return yield* lookup.pipe(Effect.provideContext(services))
   * }).pipe(Effect.scoped)
   * program.pipe(Effect.runSync, O.isNone) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<ToolInstallerShape>): Layer.Layer<ToolInstaller> =>
    Layer.effect(
      ToolInstaller,
      Effect.sync(() => ToolInstaller.makeTest(overrides))
    )
}
