/**
 * The one pinned spelling of each archiver call that the cache, artifacts and tool installs share: `zip` and `unzip`
 * on POSIX, .NET's `ZipFile` through `pwsh` on Windows, and `tar` everywhere.
 *
 * **Details**
 *
 * Windows packs from a manifest file rather than an inline list, because a command line has a length ceiling that
 * a large artifact passes; `Compress-Archive` is not used, as it cannot name entries or overwrite reliably. Every
 * Windows script runs under `$ErrorActionPreference = 'Stop'` and writes a failure to stderr, so a broken archive
 * never reads as success.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"

import { $I } from "./identity.ts"

const pwshLiteral = (value: string): string => `'${Str.replaceAll("'", "''")(value)}'`

const pwsh = (input: {
  readonly script: string
  readonly options: ChildProcess.CommandOptions
}): ChildProcess.StandardCommand =>
  ChildProcess.make("pwsh", ["-NoProfile", "-NonInteractive", "-Command", input.script], input.options)

/**
 * Plain-object inputs for constructing a zip command.
 *
 * **Details**
 *
 * A boundary struct preserves plain-object construction. Schema decoding
 * requires a finite level; the command builder still clamps infinite levels.
 *
 * **Example** (Validate zip inputs)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { ZipCommandOptions } from "./archiveCommands.ts"
 *
 * S.is(ZipCommandOptions)({
 *   windows: false,
 *   root: "/work",
 *   files: ["a.txt"],
 *   manifest: "/m",
 *   destination: "/a.zip",
 *   level: 6
 * })
 * // => true
 * ```
 *
 * @see {@link ZipCommandOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ZipCommandOptions extends S.Opaque<ZipCommandOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    /** Whether the runner is Windows (`RUNNER_OS`), which selects the .NET `ZipFile` over `zip`. */
    windows: S.Boolean.pipe(S.annotateKey({ description: "Selects the Windows .NET ZipFile command." })),
    /** The directory the archiver runs in; every entry is recorded relative to it. */
    root: S.String.pipe(S.annotateKey({ description: "Working directory; entries are relative to it." })),
    /**
     * The files to pack, ALREADY relative to `root` — the caller relativizes,
     * this module does not. POSIX passes them as `zip`'s argv; the Windows
     * branch ignores them and reads `manifest` instead.
     */
    files: S.Array(S.String).pipe(
      S.annotateKey({
        description: "Relative files passed as POSIX argv; Windows reads the manifest instead."
      })
    ),
    /**
     * Windows only: the path of a file holding {@link zipManifest}'s output for
     * the same `files`, which the pwsh script reads with `File.ReadAllLines`.
     * Each line becomes an entry named with every `\` turned to `/`. Ignored
     * by the POSIX branch, whose argv has no comparable ceiling.
     */
    manifest: S.String.pipe(
      S.annotateKey({
        description: "Windows manifest containing one relative file per line."
      })
    ),
    /** Where the archive is written; an existing archive is replaced on both platforms. */
    destination: S.String.pipe(
      S.annotateKey({
        description: "Destination archive, replaced if already present."
      })
    ),
    /**
     * The zlib level, clamped to `0..9` and truncated. `zip` takes it as
     * `-<level>`; on Windows it maps onto .NET's `CompressionLevel`: `0` is
     * `NoCompression`, `1..3` `Fastest`, `4..8` `Optimal`, `9` `SmallestSize`
     * (.NET 6+, which pwsh 7.2+ on the hosted runners has).
     */
    level: S.Finite.pipe(S.annotateKey({ description: "Zlib compression level, clamped to 0–9 and truncated." }))
  }).pipe($I.annotate("ZipCommandOptions", { description: "Plain-object inputs for constructing a zip command." }))
) {}

export declare namespace ZipCommandOptions {
  /**
   * {@link ZipCommandOptions} as it is encoded.
   *
   * @see {@link ZipCommandOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly windows: boolean
    readonly root: string
    readonly files: ReadonlyArray<string>
    readonly manifest: string
    readonly destination: string
    readonly level: number
  }
}

// zip's levels are the whole numbers 0 to 9; anything else is clamped and truncated into them.
const clampLevel = (level: number): number => Num.clamp(Math.trunc(level), { minimum: 0, maximum: 9 })

const dotnetCompressionLevel = (level: number): string =>
  level === 0 ? "NoCompression" : level <= 3 ? "Fastest" : level <= 8 ? "Optimal" : "SmallestSize"

/**
 * The manifest the Windows zip script reads: `files` one per line, `\n`-joined,
 * with a trailing newline. Pure; the caller writes it (UTF-8, no BOM).
 *
 * **Gotchas**
 *
 * A path containing `\n` or `\r` is unrepresentable (it would split into two
 * entries) and this function does not check; `Artifact.zip` rejects such a
 * file as invalid options, naming it, before anything is written.
 *
 * **Example** (Serialize archive entries)
 *
 * ```ts
 * import { zipManifest } from "./archiveCommands.ts"
 *
 * zipManifest(["a.txt", "dir/b.txt"]) // => "a.txt\ndir/b.txt\n"
 * ```
 *
 * @category converting
 */
export const zipManifest = (files: ReadonlyArray<string>): string =>
  pipe(
    files,
    A.map((file) => `${file}\n`),
    A.join("")
  )

/**
 * Pack `files` into a zip: `zip -<level> -qr <destination> -- <files...>` with
 * `root` as the working directory, or on Windows a pwsh script that opens
 * `destination` with `ZipFile.Open(..., Create)` after a `File.Delete` (the
 * overwrite) and adds one `CreateEntryFromFile` per line of `manifest`,
 * naming each entry explicitly — under `$ErrorActionPreference = 'Stop'` and
 * a stderr-writing try/catch, and with the archive disposed in a `finally` so
 * a failed entry cannot leave the handle open. `Compress-Archive` is not used:
 * it cannot name entries, and an inline file list would meet the command
 * line's length ceiling.
 *
 * **Example** (Construct a POSIX zip command)
 *
 * ```ts
 * import { zipCommand } from "./archiveCommands.ts"
 *
 * const command = zipCommand({
 *   windows: false,
 *   root: "/work",
 *   files: ["a.txt"],
 *   manifest: "/work/files.txt",
 *   destination: "/work/archive.zip",
 *   level: 6
 * })
 * command.command // => "zip"
 * ```
 *
 * @category constructors
 */
export const zipCommand = (options: ZipCommandOptions.Encoded): ChildProcess.StandardCommand => {
  const level = clampLevel(options.level)
  if (!options.windows) {
    return ChildProcess.make("zip", [`-${level}`, "-qr", options.destination, "--", ...options.files], {
      cwd: options.root
    })
  }
  const destination = pwshLiteral(options.destination)
  const root = pwshLiteral(options.root)
  const manifest = pwshLiteral(options.manifest)
  const compression = `[System.IO.Compression.CompressionLevel]::${dotnetCompressionLevel(level)}`

  return pwsh({
    script:
      "$ErrorActionPreference = 'Stop'; try { Add-Type -AssemblyName System.IO.Compression; Add-Type -AssemblyName System.IO.Compression.FileSystem; " +
      `[System.IO.File]::Delete(${destination}); ` +
      `$zip = [System.IO.Compression.ZipFile]::Open(${destination}, [System.IO.Compression.ZipArchiveMode]::Create); ` +
      `try { foreach ($rel in [System.IO.File]::ReadAllLines(${manifest})) { if ($rel -ne '') { ` +
      `$null = [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, [System.IO.Path]::Combine(${root}, $rel), $rel.Replace('\\', '/'), ${compression}) ` +
      "} } } finally { $zip.Dispose() } } " +
      "catch { [Console]::Error.WriteLine($_.Exception.ToString()); exit 1 }",
    options: { cwd: options.root }
  })
}

/**
 * Plain-object inputs for constructing an unzip command.
 *
 * **Example** (Validate unzip inputs)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { UnzipCommandOptions } from "./archiveCommands.ts"
 *
 * S.is(UnzipCommandOptions)({ windows: false, source: "/a.zip", destination: "/out" }) // => true
 * ```
 *
 * @see {@link UnzipCommandOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class UnzipCommandOptions extends S.Opaque<UnzipCommandOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    /** Whether the runner is Windows (`RUNNER_OS`), which selects the .NET `ZipFile` over `unzip`. */
    windows: S.Boolean.pipe(S.annotateKey({ description: "Selects the Windows .NET ZipFile command." })),
    /** The archive. */
    source: S.String.pipe(S.annotateKey({ description: "Source zip archive." })),
    /** The directory its contents land in; existing files are overwritten on both platforms. */
    destination: S.String.pipe(
      S.annotateKey({
        description: "Extraction directory; existing files are overwritten."
      })
    )
  }).pipe($I.annotate("UnzipCommandOptions", { description: "Plain-object inputs for constructing an unzip command." }))
) {}

export declare namespace UnzipCommandOptions {
  /**
   * {@link UnzipCommandOptions} as it is encoded.
   *
   * @see {@link UnzipCommandOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly windows: boolean
    readonly source: string
    readonly destination: string
  }
}

/**
 * Unpack a zip into `destination`, overwriting:
 * `unzip -oq -d <destination> -- <source>`, or the three-argument `ExtractToDirectory` overload under
 * `$ErrorActionPreference = 'Stop'` and a stderr-writing try/catch on
 * Windows, so an existing file is overwritten and a failure reaches stderr.
 *
 * **Example** (Construct a POSIX unzip command)
 *
 * ```ts
 * import { unzipCommand } from "./archiveCommands.ts"
 *
 * unzipCommand({ windows: false, source: "/work/archive.zip", destination: "/work/output" }).command // => "unzip"
 * ```
 *
 * @category constructors
 */
export const unzipCommand = (options: UnzipCommandOptions.Encoded): ChildProcess.StandardCommand =>
  options.windows
    ? pwsh({
        script:
          "$ErrorActionPreference = 'Stop'; try { Add-Type -AssemblyName System.IO.Compression.FileSystem; " +
          `[System.IO.Compression.ZipFile]::ExtractToDirectory(${pwshLiteral(options.source)}, ${pwshLiteral(options.destination)}, $true) } ` +
          "catch { [Console]::Error.WriteLine($_.Exception.ToString()); exit 1 }",
        options: {}
      })
    : ChildProcess.make("unzip", ["-oq", "-d", options.destination, "--", options.source])

/**
 * Plain-object inputs for constructing a tar extraction command.
 *
 * **Example** (Validate tar extraction inputs)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { TarExtractCommandOptions } from "./archiveCommands.ts"
 *
 * S.is(TarExtractCommandOptions)({ archive: "/a.tgz", destination: "/out" }) // => true
 * ```
 *
 * @see {@link TarExtractCommandOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class TarExtractCommandOptions extends S.Opaque<TarExtractCommandOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The tarball. */
    archive: S.String.pipe(S.annotateKey({ description: "Source tar archive." })),
    /** The directory its contents land in (`-C`). */
    destination: S.String.pipe(S.annotateKey({ description: "Extraction directory passed to -C." })),
    /** `tar`'s flags; absent or empty means `xzf`. */
    flags: S.String.pipe(S.Array, S.optionalKey, S.annotateKey({ description: "Tar flags; absent or empty uses xzf." }))
  }).pipe(
    $I.annotate("TarExtractCommandOptions", {
      description: "Plain-object inputs for constructing a tar extraction command."
    })
  )
) {}

export declare namespace TarExtractCommandOptions {
  /**
   * {@link TarExtractCommandOptions} as it is encoded.
   *
   * @see {@link TarExtractCommandOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly archive: string
    readonly destination: string
    readonly flags?: ReadonlyArray<string>
  }
}

/**
 * Extract a tarball: `tar <flags> <archive> -C <destination>`. The same on
 * every platform — bsdtar ships on the Windows runner image — so unlike the
 * zip pair there is no `windows` switch.
 *
 * **Example** (Construct a tar command)
 *
 * ```ts
 * import { tarExtractCommand } from "./archiveCommands.ts"
 *
 * tarExtractCommand({ archive: "/work/archive.tar.gz", destination: "/work/output" }).command // => "tar"
 * ```
 *
 * @category constructors
 */
export const tarExtractCommand = (options: TarExtractCommandOptions.Encoded): ChildProcess.StandardCommand => {
  const flags = P.isUndefined(options.flags) || A.isReadonlyArrayEmpty(options.flags) ? ["xzf"] : [...options.flags]
  return ChildProcess.make("tar", [...flags, options.archive, "-C", options.destination])
}
