/**
 * PST archive export engine backed by the real pffexport program.
 *
 * **Details**
 *
 * Runs the pffexport command, walks every target tree its mode writes, assembles a deterministic EML child per
 * message, and writes one JSONL metadata record per exported item, so folder, message and attachment relationships
 * survive into the file-processing manifest tree.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { identity, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import type * as Digest from "effect/crypto/Digest"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { ArtifactLocatorKind, ArtifactReference } from "@beep/file-processing/Artifact/Artifact"
import { deriveArtifactId } from "@beep/file-processing/Artifact/ArtifactConstructors"
import { ArchiveExportResult } from "@beep/file-processing/Extraction/Extraction"
import { FileProcessingOperationError } from "@beep/file-processing/Operation/Operation"
import type { ExportArchiveOperation } from "@beep/file-processing/Operation/OperationSchema"
import type { FileProcessingEngineShape } from "@beep/file-processing/Service/FileProcessingService"
import { FileProcessingEngineDescriptor } from "@beep/file-processing/Strategy/Strategy"
import { FileType } from "@beep/schema/FileType"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { PosInt } from "@beep/schema/PosInt"
import { PosixPath } from "@beep/schema/PosixPath"

import type { LibpffError, LibpffErrorReason, LibpffProcessClassification } from "./Libpff.errors.ts"
import { LibpffErrorOptions, makeLibpffError } from "./Libpff.errors.ts"
import { LibpffFileProcessingEngine, LibpffFileProcessingEngineDescriptor } from "./Libpff.service.ts"
import {
  EmlAssemblyInput,
  EmlAttachmentPart,
  EmlBodyPart,
  PFFEXPORT_EML_FILE_NAME,
  assembleEml,
  parseOutlookHeaders,
  stripMimeStructuralHeaders,
  synthesizeEmlHeaderBlock
} from "./LibpffEml.rules.ts"
import { LibpffOperationErrorWording, libpffOperationError } from "./LibpffErrorTranslation.rules.ts"
import { PFFEXPORT_MESSAGES_SUFFIX, PffexportMessageRecord } from "./LibpffMessages.schema.ts"
import { requirePstArchive } from "./internal/archiveFormat.ts"
import { $I } from "./internal/identity.ts"

const decodePosixPath = S.decodeEffect(PosixPath)

const PffexportNameComponent = S.NonEmptyString.pipe(
  S.decodeTo(PosixPath, SchemaTransformation.transform({ decode: Str.replaceAll("\\", "%5C"), encode: identity })),
  $I.annotate("PffexportNameComponent", {
    description: "Escapes backslash name bytes in engine output without interpreting them as path separators."
  })
)
const decodePffexportNameComponent = S.decodeEffect(PffexportNameComponent)

const defaultPffexportPath = "pffexport"
const defaultSystemdRunPath = "systemd-run"
const defaultForceKillAfterMillis = 10_000
const sandboxMemoryHeadroomBytes = 512 * 1024 * 1024
const sandboxOutputEntryLimit = 65_536
const sandboxOutputLimitExitCode = 97
const sandboxOutputEntryLimitExitCode = 98
const sandboxUnexpectedEntryExitCode = 99
const sandboxRuntimeRoots: ReadonlyArray<string> = ["/usr", "/bin", "/sbin", "/lib", "/lib64", "/etc", "/var"]
const envOptionOperands: ReadonlyArray<string> = ["-C", "-a", "--argv0", "--chdir", "--unset", "-u"]
const surroundingWhitespacePattern = /^\s+|\s+$/g
const trimSurroundingWhitespace = Str.replace(surroundingWhitespacePattern, "")

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()
const versionOutputPattern = /^pffexport\s+(\S+)/
const artifactIdPrefixLength = "artifact:".length
const emlBoundaryHexLength = 40
const processTextLimit = 4_096

const quotaExportScript = `set -eu
"$@" 1>&2
set +e
/usr/bin/find /output -mindepth 1 -printf '%y\\t%s\\n' | /usr/bin/awk \
  -v max_bytes="$BEEP_PFFEXPORT_MAX_BYTES" \
  -v max_entries="$BEEP_PFFEXPORT_MAX_ENTRIES" '
    { entries += 1; if ($1 == "f") bytes += $2; else if ($1 != "d") unexpected = 1 }
    END {
      if (unexpected) exit 99
      if (entries > max_entries) exit 98
      if (bytes > max_bytes) exit 97
    }
  '
quota_status=$?
set -e
case "$quota_status" in
  0) ;;
  97|98|99) exit "$quota_status" ;;
  *) exit 96 ;;
esac
/usr/bin/tar --format=posix --sort=name --numeric-owner --owner=0 --group=0 -C /output -cf - .
`

const pffexportTreeSuffixesAllModes: ReadonlyArray<string> = [".export", ".orphans", ".recovered"]

const PFFEXPORT_CLAIM_SUFFIX = ".claim"

const outlookHeadersFileName = "OutlookHeaders.txt"
const internetHeadersFileName = "InternetHeaders.txt"
const itemMetadataFileNames: ReadonlyArray<string> = [
  outlookHeadersFileName,
  internetHeadersFileName,
  "Recipients.txt",
  "ConversationIndex.txt",
  "ItemValues.txt",
  PFFEXPORT_EML_FILE_NAME
]
const bodyFileNamePrecedence: ReadonlyArray<string> = [
  "Message.txt",
  "Message.html",
  "Message.rtf",
  "Contact.txt",
  "Appointment.txt",
  "Task.txt",
  "Meeting.txt",
  "Note.txt"
]
const emlBodyFileNames: ReadonlyArray<string> = ["Message.txt", "Message.html", "Message.rtf"]
const attachmentDirectoryPattern = /^Attachment\d/

const bodyContentTypeFor = (fileName: string): string =>
  fileName === "Message.html"
    ? "text/html; charset=utf-8"
    : fileName === "Message.rtf"
      ? "application/rtf"
      : "text/plain; charset=utf-8"

const nonPortablePathWarning = (sizeBytes: number): string =>
  `Skipped one exported child with a non-portable path (${sizeBytes} bytes).`

const budgetSkippedWarning =
  "Skipped EML assembly for one exported item because the materialization budget was exceeded."
const defaultMaxMaterializedBytes = 64 * 1024 * 1024
const itemRecordSkippedWarning = "Skipped one exported item record with a non-portable path."
const emlNameCollisionWarning =
  "Skipped EML assembly for one exported item because the export tree already contains Message.eml."
const claimReleaseFailedWarning =
  "Failed to release the export target claim; remove the stale .claim path before re-exporting this source."
const noChildrenWarning = "pffexport produced no exported children for this archive."

const liveErrorWording = LibpffOperationErrorWording.make({})

const libpffFailure =
  (reason: LibpffErrorReason) =>
  (cause: string): LibpffError =>
    makeLibpffError(reason, LibpffErrorOptions.make({ cause }))

const configFailure = libpffFailure("Config")
const processFailure = libpffFailure("Process")
const unavailableFailure = libpffFailure("EngineUnavailable")
const outputLimitFailure = libpffFailure("OutputLimit")

/**
 * pffexport -m export mode: regular items, recovered (deleted) items, or both.
 *
 * **Example** (Check a mode)
 *
 * ```ts
 * import { PffexportMode } from "@beep/libpff/LibpffPffexport"
 *
 * PffexportMode.is.items("items") // => true
 * ```
 *
 * @see {@link PffexportMode.Encoded} for the input alternatives including `"all"` and `"items"`
 * @category models
 */
export const PffexportMode =
  // literal-case: pffexport's -m argument takes these words as written
  LiteralKit(["all", "items", "recovered"]).pipe(
    $I.annotate("PffexportMode", {
      description: "pffexport -m export mode: regular items, recovered (deleted) items, or both."
    })
  )

export type PffexportMode = typeof PffexportMode.Type

export declare namespace PffexportMode {
  /**
   * Encoded representation of {@link PffexportMode}.
   *
   * @see {@link PffexportMode} for the schema that distinguishes the cases including `"all"` and `"items"`
   * @category models
   */
  export type Encoded = "all" | "items" | "recovered"
}

/**
 * pffexport -f preferred message body export format.
 *
 * **Example** (Check a format)
 *
 * ```ts
 * import { PffexportFormat } from "@beep/libpff/LibpffPffexport"
 *
 * PffexportFormat.is.html("html") // => true
 * ```
 *
 * @see {@link PffexportFormat.Encoded} for the input alternatives including `"all"` and `"html"`
 * @category models
 */
export const PffexportFormat =
  // literal-case: pffexport's -f argument takes these words as written
  LiteralKit(["all", "html", "rtf", "text"]).pipe(
    $I.annotate("PffexportFormat", {
      description: "pffexport -f preferred message body export format."
    })
  )

export type PffexportFormat = typeof PffexportFormat.Type

export declare namespace PffexportFormat {
  /**
   * Encoded representation of {@link PffexportFormat}.
   *
   * @see {@link PffexportFormat} for the schema that distinguishes the cases including `"all"` and `"html"`
   * @category models
   */
  export type Encoded = "all" | "html" | "rtf" | "text"
}

/**
 * What an export does when a prior export tree or messages JSONL already exists for the source: fail with a typed
 * config error, or replace the stale outputs.
 *
 * **Example** (Check a policy)
 *
 * ```ts
 * import { PffexportExistingExportPolicy } from "@beep/libpff/LibpffPffexport"
 *
 * PffexportExistingExportPolicy.is.Replace("Replace") // => true
 * ```
 *
 * @see {@link PffexportExistingExportPolicy.Encoded} for the input alternatives `"Fail"` and `"Replace"`
 * @category models
 */
export const PffexportExistingExportPolicy = LiteralKit(["Fail", "Replace"]).pipe(
  $I.annotate("PffexportExistingExportPolicy", {
    description:
      "What an export does when a prior export tree or messages JSONL already exists for the source: fail with a typed config error, or replace the stale outputs."
  })
)

export type PffexportExistingExportPolicy = typeof PffexportExistingExportPolicy.Type

export declare namespace PffexportExistingExportPolicy {
  /**
   * Encoded representation of {@link PffexportExistingExportPolicy}.
   *
   * @see {@link PffexportExistingExportPolicy} for the schema that distinguishes the cases `"Fail"` and `"Replace"`
   * @category models
   */
  export type Encoded = "Fail" | "Replace"
}

/**
 * Configuration for the pffexport engine: export root, program path, mode, format, existing-export policy, optional
 * sandbox, optional output ceiling and optional per-archive timeout.
 *
 * **Details**
 *
 * {@link PffexportFormat} selects the output format. {@link PffexportExistingExportPolicy} controls how to handle a previous export.
 *
 * **Example** (Take the defaults)
 *
 * ```ts
 * import { PffexportEngineConfig } from "@beep/libpff/LibpffPffexport"
 *
 * const config = PffexportEngineConfig.make({ exportRoot: "/tmp/pst-out" })
 * config.exportMode // => "items"
 * config.existingExportPolicy // => "Fail"
 * ```
 *
 * @see {@link PffexportEngineConfig.Encoded} for fields such as `bwrapPath` and `existingExportPolicy`
 * @see {@link PffexportMode} for which items the engine exports
 * @category models
 */
export class PffexportEngineConfig extends S.Opaque<PffexportEngineConfig, { readonly brand: unique symbol }>()(
  S.Struct({
    bwrapPath: S.NonEmptyString.pipe(
      S.annotateKey({
        description:
          "Optional bubblewrap executable used to isolate untrusted archive parsing from the network, parent environment, and writable host filesystem."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    existingExportPolicy: PffexportExistingExportPolicy.pipe(
      S.annotateKey({
        description:
          "Behavior when any prior export tree (.export, .orphans, .recovered) or messages JSONL already exists for this source."
      }),
      S.withConstructorDefault(Effect.succeed<PffexportExistingExportPolicy>("Fail")),
      S.withDecodingDefaultTypeKey(Effect.succeed<PffexportExistingExportPolicy>("Fail"))
    ),
    exportFormat: PffexportFormat.pipe(
      S.annotateKey({ description: "pffexport message body format passed to the `-f` flag." }),
      S.withConstructorDefault(Effect.succeed<PffexportFormat>("text")),
      S.withDecodingDefaultTypeKey(Effect.succeed<PffexportFormat>("text"))
    ),
    exportMode: PffexportMode.pipe(
      S.annotateKey({ description: "pffexport item selection mode passed to the `-m` flag." }),
      S.withConstructorDefault(Effect.succeed<PffexportMode>("items")),
      S.withDecodingDefaultTypeKey(Effect.succeed<PffexportMode>("items"))
    ),
    exportRoot: S.String.pipe(
      S.annotateKey({ description: "Host filesystem directory where pffexport materializes archive children." })
    ),
    maxOutputBytes: PosInt.pipe(
      S.annotateKey({
        description: "Positive hard ceiling for all raw and derived bytes retained by one archive export."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    pffexportPath: S.String.pipe(
      S.annotateKey({ description: "Executable path or command name used to spawn pffexport." }),
      S.withConstructorDefault(Effect.succeed(defaultPffexportPath)),
      S.withDecodingDefaultTypeKey(Effect.succeed(defaultPffexportPath))
    ),
    systemdRunPath: S.String.pipe(
      S.annotateKey({
        description: "systemd-run executable used to apply a hard memory cgroup around quota-limited sandbox exports."
      }),
      S.withConstructorDefault(Effect.succeed(defaultSystemdRunPath)),
      S.withDecodingDefaultTypeKey(Effect.succeed(defaultSystemdRunPath))
    ),
    timeoutMillis: PosInt.pipe(
      S.annotateKey({ description: "Positive per-archive subprocess timeout in milliseconds when configured." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("PffexportEngineConfig", {
      description:
        "Configuration for the pffexport engine: export root, program path, mode, format, existing-export policy, optional sandbox, optional output ceiling and optional per-archive timeout."
    })
  )
) {}

export declare namespace PffexportEngineConfig {
  /**
   * Encoded representation of {@link PffexportEngineConfig}.
   *
   * @see {@link PffexportEngineConfig} for the schema that checks fields such as `bwrapPath` and `existingExportPolicy`
   * @category models
   */
  export interface Encoded {
    readonly bwrapPath?: string
    readonly existingExportPolicy?: PffexportExistingExportPolicy.Encoded
    readonly exportFormat?: PffexportFormat.Encoded
    readonly exportMode?: PffexportMode.Encoded
    readonly exportRoot: string
    readonly maxOutputBytes?: number
    readonly pffexportPath?: string
    readonly systemdRunPath?: string
    readonly timeoutMillis?: number
  }
}

const ItemFileRole = LiteralKit(["Attachment", "Body", "Ignored", "InternetHeaders"]).pipe(
  $I.annotate("ItemFileRole", {
    description: "What one exported file is to the item directory that owns it."
  })
)

type ItemFileRole = typeof ItemFileRole.Type

const targetTreeSuffixesFor = (mode: PffexportMode): ReadonlyArray<string> =>
  PffexportMode.match(mode, {
    all: () => pffexportTreeSuffixesAllModes,
    items: (): ReadonlyArray<string> => [".export"],
    recovered: (): ReadonlyArray<string> => [".orphans", ".recovered"]
  })

const posixDirname = (path: string): string =>
  O.match(Str.lastIndexOf("/")(path), {
    onNone: () => "",
    onSome: (separator) => pipe(path, Str.slice(0, separator))
  })

const posixBasename = (path: string): string =>
  O.match(Str.lastIndexOf("/")(path), {
    onNone: () => path,
    onSome: (separator) => pipe(path, Str.slice(separator + 1))
  })

interface WalkedFile {
  readonly absolutePath: string
  readonly relativePath: string
  readonly sizeBytes: number
}

interface ExportedEntry {
  readonly absolutePath: string
  readonly originalName: string
  readonly ref: ArtifactReference
}

interface ItemSeed {
  readonly directoryPath: string
  readonly outlookHeaders: ExportedEntry
}

interface ItemFile {
  readonly entry: ExportedEntry
  readonly owner: string
  readonly role: ItemFileRole
}

interface ExportedItemDirectory {
  readonly attachments: ReadonlyArray<ExportedEntry>
  readonly body: O.Option<ExportedEntry>
  readonly directoryPath: string
  readonly folderPath: string
  readonly internetHeaders: O.Option<ExportedEntry>
  readonly outlookHeaders: ExportedEntry
}

interface ResolvedExportedMessage {
  readonly emlRef: O.Option<ArtifactReference>
  readonly record: PffexportMessageRecord
}

interface PffexportProcessResult {
  readonly exitCode: number
  readonly stderr: string
}

interface ExportRun {
  readonly materialized: Ref.Ref<number>
  readonly operation: ExportArchiveOperation
  readonly warnings: Ref.Ref<ReadonlyArray<string>>
}

const warn = (notice: { readonly message: string; readonly run: ExportRun }): Effect.Effect<void> =>
  Ref.update(notice.run.warnings, A.append(notice.message))

const byRelativePath = Order.mapInput(Str.Order, (file: WalkedFile) => file.relativePath)
const byReferencePath = Order.mapInput(Str.Order, (reference: ArtifactReference) => reference.relativePath)
const byEntryPath = Order.mapInput(Str.Order, (entry: ExportedEntry) => entry.ref.relativePath)

const knownSizeBytes = (reference: ArtifactReference): number =>
  O.fromUndefinedOr(reference.sizeBytes).pipe(O.toArray, Num.sumAll)

const itemFolderPath = (item: {
  readonly directoryPath: string
  readonly treeRootNames: ReadonlyArray<string>
}): string => {
  const parent = posixDirname(item.directoryPath)
  return O.match(
    A.findFirst(item.treeRootNames, (name) => parent === name || pipe(parent, Str.startsWith(`${name}/`))),
    {
      onNone: () => parent,
      onSome: (name) => (parent === name ? "" : pipe(parent, Str.slice(name.length + 1)))
    }
  )
}

const isItemHeadersEntry = (entry: ExportedEntry): boolean => {
  const directoryName = posixBasename(posixDirname(entry.ref.relativePath))
  return (
    posixBasename(entry.ref.relativePath) === outlookHeadersFileName &&
    directoryName !== "Attachments" &&
    !attachmentDirectoryPattern.test(directoryName)
  )
}

const collectItemSeeds = (entries: ReadonlyArray<ExportedEntry>): R.ReadonlyRecord<string, ItemSeed> =>
  R.fromIterableWith(A.filter(entries, isItemHeadersEntry), (entry) => {
    const directoryPath = posixDirname(entry.ref.relativePath)
    return [directoryPath, { directoryPath, outlookHeaders: entry }]
  })

const findOwnerItemDirectory = (search: {
  readonly directory: string
  readonly seeds: R.ReadonlyRecord<string, ItemSeed>
}): O.Option<string> =>
  Str.isEmpty(search.directory)
    ? O.none()
    : R.has(search.seeds, search.directory)
      ? O.some(search.directory)
      : findOwnerItemDirectory({ directory: posixDirname(search.directory), seeds: search.seeds })

const roleInOwnDirectory = (baseName: string): ItemFileRole =>
  baseName === internetHeadersFileName
    ? "InternetHeaders"
    : A.contains(itemMetadataFileNames, baseName)
      ? "Ignored"
      : A.contains(bodyFileNamePrecedence, baseName)
        ? "Body"
        : "Attachment"

const attributeItemFile = (attribution: {
  readonly entry: ExportedEntry
  readonly seeds: R.ReadonlyRecord<string, ItemSeed>
}): O.Option<ItemFile> => {
  const parent = posixDirname(attribution.entry.ref.relativePath)
  const definesItem = posixBasename(attribution.entry.ref.relativePath) === outlookHeadersFileName
  return definesItem && R.has(attribution.seeds, parent)
    ? O.none()
    : O.map(findOwnerItemDirectory({ directory: parent, seeds: attribution.seeds }), (owner) => ({
        entry: attribution.entry,
        owner,
        role: parent === owner ? roleInOwnDirectory(posixBasename(attribution.entry.ref.relativePath)) : "Attachment"
      }))
}

const filesWithRole = (selection: {
  readonly files: ReadonlyArray<ItemFile>
  readonly owner: string
  readonly role: ItemFileRole
}): ReadonlyArray<ExportedEntry> =>
  A.map(
    A.filter(selection.files, (file) => file.owner === selection.owner && file.role === selection.role),
    (file) => file.entry
  )

const finalizeItem = (item: {
  readonly files: ReadonlyArray<ItemFile>
  readonly seed: ItemSeed
  readonly treeRootNames: ReadonlyArray<string>
}): ExportedItemDirectory => {
  const owner = item.seed.directoryPath
  const bodies = filesWithRole({ files: item.files, owner, role: "Body" })
  return {
    attachments: A.sort(filesWithRole({ files: item.files, owner, role: "Attachment" }), byEntryPath),
    body: A.findFirst(bodyFileNamePrecedence, (name) =>
      A.findFirst(bodies, (entry) => posixBasename(entry.ref.relativePath) === name)
    ),
    directoryPath: owner,
    folderPath: itemFolderPath({ directoryPath: owner, treeRootNames: item.treeRootNames }),
    internetHeaders: A.last(filesWithRole({ files: item.files, owner, role: "InternetHeaders" })),
    outlookHeaders: item.seed.outlookHeaders
  }
}

const classifyExportedItems = (classification: {
  readonly entries: ReadonlyArray<ExportedEntry>
  readonly treeRootNames: ReadonlyArray<string>
}): ReadonlyArray<ExportedItemDirectory> => {
  const seeds = collectItemSeeds(classification.entries)
  const files = A.getSomes(A.map(classification.entries, (entry) => attributeItemFile({ entry, seeds })))
  return A.map(
    A.sort(
      R.values(seeds),
      Order.mapInput(Str.Order, (seed: ItemSeed) => seed.directoryPath)
    ),
    (seed) => finalizeItem({ files, seed, treeRootNames: classification.treeRootNames })
  )
}

const drainStream = <E>(stream: Stream.Stream<Uint8Array, E>): Effect.Effect<void, E> => Stream.runDrain(stream)

const captureBoundedProcessText = <E>(stream: Stream.Stream<Uint8Array, E>): Effect.Effect<string, E> =>
  stream.pipe(
    Stream.decodeText(),
    Stream.runFold(
      () => "",
      (captured, chunk) => Str.takeLeft(processTextLimit)(`${captured}${chunk}`)
    )
  )

const classifyProcessFailure = (stderr: string): O.Option<LibpffProcessClassification> =>
  /password|encrypted/i.test(stderr)
    ? O.some<LibpffProcessClassification>("Password")
    : /codepage|code page/i.test(stderr)
      ? O.some<LibpffProcessClassification>("Codepage")
      : /corrupt|invalid/i.test(stderr)
        ? O.some<LibpffProcessClassification>("Corrupt")
        : O.none()

const processExitFailure = (result: PffexportProcessResult): O.Option<LibpffError> =>
  result.exitCode === sandboxOutputLimitExitCode || result.exitCode === sandboxOutputEntryLimitExitCode
    ? O.some(outputLimitFailure("pffexport quota-limited output ceiling exceeded"))
    : result.exitCode === sandboxUnexpectedEntryExitCode
      ? O.some(processFailure("pffexport emitted a non-regular output entry"))
      : result.exitCode === 0
        ? O.none()
        : O.some(
            makeLibpffError(
              "Process",
              LibpffErrorOptions.make({
                exitCode: S.Natural.make(Math.max(0, result.exitCode)),
                ...O.match(classifyProcessFailure(result.stderr), {
                  onNone: () => ({}),
                  onSome: (processClassification) => ({ processClassification })
                })
              })
            )
          )

const splitShebangWords = (value: string): ReadonlyArray<string> =>
  Str.match(/(?:[^\s'"]+|'[^']*'|"[^"]*")+/gu)(value).pipe(O.toArray, A.flatten)

const envShebangInvocation = (
  shebangArgument: string
): { readonly commandParts: ReadonlyArray<string>; readonly envArguments: ReadonlyArray<string> } => {
  const trimmedArgument = trimSurroundingWhitespace(shebangArgument)
  if (Str.startsWith("-S ")(trimmedArgument)) {
    const splitString = trimSurroundingWhitespace(Str.slice(3)(trimmedArgument))
    return { commandParts: splitShebangWords(splitString), envArguments: ["-S", splitString] }
  }
  if (Str.startsWith("--split-string=")(trimmedArgument)) {
    const splitString = Str.slice("--split-string=".length)(trimmedArgument)
    return { commandParts: splitShebangWords(splitString), envArguments: ["-S", splitString] }
  }
  const envArguments = Str.split(trimmedArgument, /\s+/u)
  return { commandParts: envArguments, envArguments }
}

const envShebangCommand = (commandParts: ReadonlyArray<string>): O.Option<string> =>
  A.matchLeft(commandParts, {
    onEmpty: () => O.none(),
    onNonEmpty: (part, rest) =>
      A.contains(envOptionOperands, part)
        ? envShebangCommand(A.drop(rest, 1))
        : Str.startsWith("-")(part) || Str.includes("=")(part)
          ? envShebangCommand(rest)
          : O.some(Str.replace(/^(?:'([^']+)'|"([^"]+)")$/u, "$1$2")(part))
  })

const supportedEnvCommandPattern = /^[A-Za-z0-9._+ -]+$/u

/**
 * Make the file-processing engine that exports PST archives with the real pffexport program.
 *
 * **Details**
 *
 * The engine captures the file system, path and process-spawner services when made, and probes `pffexport -V` once
 * for `descriptor.version`; a failed probe leaves the version unset. Its `exportArchive` needs the
 * `effect/crypto/Digest` service, to derive child artifact ids. A file-backed source is passed to pffexport by path;
 * an in-memory source goes through a private temporary copy. Exported file and folder names escape backslashes to
 * `%5C` before child references are built; an escaped name that would collide leaves a non-portable-path warning and
 * overwrites nothing, and the assembled EML keeps the original attachment names.
 *
 * An item is a directory that directly holds `OutlookHeaders.txt`, outside attachment folders. Each file belongs to
 * its deepest enclosing item, so an embedded message is its own item. The EML body is the first body file present,
 * in the order Message.txt, Message.html, Message.rtf, then the contact, appointment, task, meeting and note texts.
 *
 * **Gotchas**
 *
 * An export owns its target through a `<target>.claim` directory for the whole run. A claim left by a crashed run
 * fails every later export of that source, under every existing-export policy, until the `.claim` path is removed.
 * A claim that cannot be released after a successful export becomes a result warning. A pffexport that starts and then
 * dies (libpff raises a signal on some corrupt PSTs) fails as a process failure, never as a missing engine. An item
 * whose export already holds a `Message.eml` gets no assembled EML, and an item whose parts alone would pass the
 * materialization budget is skipped before any part is read; both leave a result warning.
 *
 * **Example** (Make an engine)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { makePffexportFileProcessingEngine, PffexportEngineConfig } from "@beep/libpff/LibpffPffexport"
 *
 * const program = makePffexportFileProcessingEngine(PffexportEngineConfig.make({ exportRoot: "/tmp/pst-out" }))
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category constructors
 */
export const makePffexportFileProcessingEngine = Effect.fn("Libpff.makePffexportFileProcessingEngine")(function* (
  config: PffexportEngineConfig
): Effect.fn.Return<
  FileProcessingEngineShape,
  never,
  ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path
> {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { exportFormat, exportMode, pffexportPath } = config

  const spawnOptions: ChildProcess.CommandOptions = {
    forceKillAfter: `${defaultForceKillAfterMillis} millis`,
    stdin: "ignore",
    stderr: "pipe",
    stdout: "pipe"
  }

  const escapesRoot = (relative: string): boolean =>
    path.isAbsolute(relative) || relative === ".." || Str.startsWith(`..${path.sep}`)(relative)

  const isHostRoot = (prefix: string): boolean => prefix === path.parse(prefix).root

  const commandOnPath = Effect.fn("Libpff.pffexport.commandOnPath")(function* (lookup: {
    readonly command: string
    readonly failure: LibpffError
    readonly label: string
  }): Effect.fn.Return<string, LibpffError> {
    const resolved = yield* Effect.scoped(
      Effect.gen(function* () {
        const handle = yield* spawner.spawn(
          ChildProcess.make("/bin/sh", ["-c", 'command -v -- "$1"', lookup.label, lookup.command], spawnOptions)
        )
        const [stdout, , exitCode] = yield* Effect.all(
          [captureBoundedProcessText(handle.stdout), drainStream(handle.stderr), handle.exitCode],
          { concurrency: "unbounded" }
        )
        const found = trimSurroundingWhitespace(stdout)
        return exitCode === 0 && Str.isNonEmpty(found) && !Str.includes("\n")(found) ? O.some(found) : O.none()
      })
    ).pipe(Effect.mapError(() => lookup.failure))
    return yield* Effect.fromOption(resolved).pipe(Effect.mapError(() => lookup.failure))
  })

  const requireRegularFile = Effect.fn("Libpff.pffexport.requireRegularFile")(function* (check: {
    readonly candidate: string
    readonly failure: LibpffError
    readonly notFile: LibpffError
  }): Effect.fn.Return<string, LibpffError> {
    const canonical = yield* fs.realPath(check.candidate).pipe(Effect.mapError(() => check.failure))
    const info = yield* fs.stat(canonical).pipe(Effect.mapError(() => check.failure))
    return FileType.is.File(info.type) ? canonical : yield* check.notFile
  })

  const resolvePffexportExecutable = Effect.fn("Libpff.pffexport.resolveExecutable")(function* (): Effect.fn.Return<
    string,
    LibpffError
  > {
    const failure = unavailableFailure("pffexport resolution failed")
    const candidate = path.isAbsolute(pffexportPath)
      ? pffexportPath
      : yield* commandOnPath({ command: pffexportPath, failure, label: "pffexport-resolver" })
    return yield* requireRegularFile({
      candidate: path.isAbsolute(candidate) ? candidate : path.resolve(candidate),
      failure,
      notFile: unavailableFailure("pffexport is not a regular file")
    })
  })

  const hostPffexportPath = yield* resolvePffexportExecutable().pipe(Effect.orElseSucceed(() => pffexportPath))

  const sandboxRuntimeBinds = Effect.fn("Libpff.pffexport.sandboxRuntimeBinds")(function* (): Effect.fn.Return<
    ReadonlyArray<string>
  > {
    const present = yield* Effect.forEach(
      sandboxRuntimeRoots,
      (root) =>
        fs.exists(root).pipe(
          Effect.orElseSucceed(() => false),
          Effect.map((exists): ReadonlyArray<string> => (exists ? ["--ro-bind", root, root] : []))
        ),
      { concurrency: 1 }
    )
    return A.flatten(present)
  })

  const sandboxRuntimeCovers = (candidate: string): boolean =>
    A.some(sandboxRuntimeRoots, (root) => !escapesRoot(path.relative(root, candidate)))

  const runtimePrefixFor = (executable: string): string => {
    const executableDirectory = path.dirname(executable)
    return A.contains(["bin", "sbin"], path.basename(executableDirectory))
      ? path.dirname(executableDirectory)
      : executableDirectory
  }

  const interpreterPrefixes = Effect.fn("Libpff.pffexport.interpreterPrefixes")(function* (binding: {
    readonly interpreters: ReadonlyArray<string>
    readonly rootFailure: LibpffError
  }): Effect.fn.Return<ReadonlyArray<string>, LibpffError> {
    const prefixes = A.dedupe(
      A.map(
        A.filter(binding.interpreters, (interpreter) => !sandboxRuntimeCovers(interpreter)),
        runtimePrefixFor
      )
    )
    return A.some(prefixes, isHostRoot) ? yield* binding.rootFailure : prefixes
  })

  const roBindArguments = (prefixes: ReadonlyArray<string>): ReadonlyArray<string> =>
    A.flatMap(prefixes, (prefix) => ["--ro-bind", prefix, prefix])

  const sandboxEnvShebangPlan = Effect.fn("Libpff.pffexport.sandboxEnvShebangPlan")(function* (
    shebangArgument: string
  ): Effect.fn.Return<
    {
      readonly bindArguments: ReadonlyArray<string>
      readonly envArguments: ReadonlyArray<string>
      readonly searchPath: string
    },
    LibpffError
  > {
    const { commandParts, envArguments } = envShebangInvocation(shebangArgument)
    const envCommand = yield* envShebangCommand(commandParts).pipe(
      O.filter((command) => supportedEnvCommandPattern.test(command)),
      Effect.fromOption,
      Effect.mapError(() => configFailure("sandbox env shebang command is unsupported"))
    )
    const failure = unavailableFailure("env shebang interpreter resolution failed")
    const resolvedEnvInterpreter = yield* commandOnPath({
      command: envCommand,
      failure,
      label: "shebang-interpreter-resolver"
    })
    const canonicalEnvInterpreter = yield* requireRegularFile({
      candidate: resolvedEnvInterpreter,
      failure,
      notFile: unavailableFailure("env shebang interpreter is not a regular file")
    })
    const prefixes = yield* interpreterPrefixes({
      interpreters: [resolvedEnvInterpreter, canonicalEnvInterpreter],
      rootFailure: configFailure("sandbox env interpreter bind cannot expose the host root")
    })
    return {
      bindArguments: roBindArguments(prefixes),
      envArguments,
      searchPath: A.join(A.dedupe([path.dirname(resolvedEnvInterpreter), "/usr/bin", "/bin"]), ":")
    }
  })

  const readShebang = Effect.fn("Libpff.pffexport.readShebang")(function* (
    executable: string
  ): Effect.fn.Return<{ readonly argument: string; readonly prefix: string }, LibpffError> {
    const firstBytes = yield* Effect.scoped(
      fs.open(executable, { flag: "r" }).pipe(Effect.flatMap((handle) => handle.readAlloc(4096)))
    ).pipe(Effect.mapError(() => unavailableFailure("pffexport interpreter inspection failed")))
    const contents = O.match(firstBytes, { onNone: () => "", onSome: (bytes) => textDecoder.decode(bytes) })
    const firstLine = A.headNonEmpty(Str.split(contents, "\n"))
    const shebang = Str.startsWith("#!")(firstLine) ? trimSurroundingWhitespace(Str.slice(2)(firstLine)) : ""
    const separatorIndex = Str.search(/\s/u)(shebang)
    return {
      argument: O.match(separatorIndex, {
        onNone: () => "",
        onSome: (index) => trimSurroundingWhitespace(Str.slice(index)(shebang))
      }),
      prefix: O.match(separatorIndex, { onNone: () => shebang, onSome: (index) => Str.slice(0, index)(shebang) })
    }
  })

  const sandboxShebangPlan = Effect.fn("Libpff.pffexport.sandboxShebangPlan")(function* (
    executable: string
  ): Effect.fn.Return<
    {
      readonly bindArguments: ReadonlyArray<string>
      readonly command: string
      readonly commandArguments: ReadonlyArray<string>
      readonly searchPath: string
    },
    LibpffError
  > {
    const shebang = yield* readShebang(executable)
    if (Str.isEmpty(shebang.prefix) || !path.isAbsolute(shebang.prefix)) {
      return { bindArguments: [], command: executable, commandArguments: [], searchPath: "/usr/bin:/bin" }
    }
    const canonicalInterpreter = yield* requireRegularFile({
      candidate: shebang.prefix,
      failure: unavailableFailure("pffexport interpreter resolution failed"),
      notFile: unavailableFailure("pffexport interpreter is not a regular file")
    })
    const interpreterBindPrefixes = yield* interpreterPrefixes({
      interpreters: [shebang.prefix, canonicalInterpreter],
      rootFailure: configFailure("sandbox runtime bind cannot expose the host root")
    })
    const bindArguments = roBindArguments(interpreterBindPrefixes)
    if (path.basename(shebang.prefix) !== "env") {
      return { bindArguments, command: executable, commandArguments: [], searchPath: "/usr/bin:/bin" }
    }
    const envPlan = yield* sandboxEnvShebangPlan(shebang.argument)
    return {
      bindArguments: [...bindArguments, ...envPlan.bindArguments],
      command: canonicalInterpreter,
      commandArguments: [...envPlan.envArguments, executable],
      searchPath: envPlan.searchPath
    }
  })

  const sandboxPreflight = Effect.fn("Libpff.pffexport.sandboxPreflight")(function* (
    targetBase: string
  ): Effect.fn.Return<{ readonly executableBind: ReadonlyArray<string>; readonly sandboxTarget: string }, LibpffError> {
    const relativeTarget = path.relative(config.exportRoot, targetBase)
    if (escapesRoot(relativeTarget)) {
      return yield* configFailure("sandbox target escaped export root")
    }
    if (!path.isAbsolute(hostPffexportPath)) {
      return yield* unavailableFailure("sandboxed pffexport executable could not be resolved")
    }
    const prefixes = yield* interpreterPrefixes({
      interpreters: [hostPffexportPath],
      rootFailure: configFailure("sandbox executable bind cannot expose the host root")
    })
    return {
      executableBind: roBindArguments(prefixes),
      sandboxTarget: `/output/${A.join(Str.split(relativeTarget, path.sep), "/")}`
    }
  })

  const outputMountArguments = (): ReadonlyArray<string> =>
    O.match(config.maxOutputBytes, {
      onNone: (): ReadonlyArray<string> => ["--dir", "/output", "--bind", config.exportRoot, "/output"],
      onSome: (limit): ReadonlyArray<string> => [
        "--size",
        `${limit}`,
        "--tmpfs",
        "/output",
        "--setenv",
        "BEEP_PFFEXPORT_MAX_BYTES",
        `${limit}`,
        "--setenv",
        "BEEP_PFFEXPORT_MAX_ENTRIES",
        `${sandboxOutputEntryLimit}`
      ]
    })

  const sandboxedPffexportCommand = Effect.fn("Libpff.pffexport.sandboxedCommand")(function* (sandbox: {
    readonly bwrapPath: string
    readonly sourcePath: string
    readonly targetBase: string
  }): Effect.fn.Return<ChildProcess.Command, LibpffError> {
    const preflight = yield* sandboxPreflight(sandbox.targetBase)
    const shebangPlan = yield* sandboxShebangPlan(hostPffexportPath)
    const pffexportArguments = [
      shebangPlan.command,
      ...shebangPlan.commandArguments,
      "-f",
      exportFormat,
      "-m",
      exportMode,
      "-q",
      "-t",
      preflight.sandboxTarget,
      "/input/source.pst"
    ]
    const bwrapArguments = [
      "--die-with-parent",
      "--new-session",
      "--unshare-all",
      "--clearenv",
      ...(yield* sandboxRuntimeBinds()),
      "--proc",
      "/proc",
      "--dev",
      "/dev",
      "--tmpfs",
      "/tmp",
      "--dir",
      "/input",
      ...outputMountArguments(),
      ...preflight.executableBind,
      "--setenv",
      "PATH",
      shebangPlan.searchPath,
      ...shebangPlan.bindArguments,
      "--ro-bind",
      sandbox.sourcePath,
      "/input/source.pst",
      "--setenv",
      "HOME",
      "/tmp",
      "--setenv",
      "LANG",
      "C.UTF-8",
      "--",
      ...(O.isSome(config.maxOutputBytes)
        ? ["/bin/sh", "-c", quotaExportScript, "pffexport-quota", ...pffexportArguments]
        : pffexportArguments)
    ]
    return O.match(config.maxOutputBytes, {
      onNone: () => ChildProcess.make(sandbox.bwrapPath, bwrapArguments, spawnOptions),
      onSome: (limit) =>
        ChildProcess.make(
          config.systemdRunPath,
          [
            "--user",
            "--scope",
            "--collect",
            "--quiet",
            `--property=MemoryMax=${Num.sum(limit, sandboxMemoryHeadroomBytes)}`,
            "--property=MemorySwapMax=0",
            "--property=TasksMax=64",
            "--",
            sandbox.bwrapPath,
            ...bwrapArguments
          ],
          spawnOptions
        )
    })
  })

  const pffexportCommand = Effect.fn("Libpff.pffexport.command")(function* (target: {
    readonly sourcePath: string
    readonly targetBase: string
  }): Effect.fn.Return<ChildProcess.Command, LibpffError> {
    if (O.isSome(config.maxOutputBytes) && O.isNone(config.bwrapPath)) {
      return yield* configFailure(
        "maxOutputBytes requires bubblewrap so pffexport writes only to a quota-limited tmpfs"
      )
    }
    return yield* O.match(config.bwrapPath, {
      onNone: () =>
        Effect.succeed(
          ChildProcess.make(
            hostPffexportPath,
            ["-f", exportFormat, "-m", exportMode, "-q", "-t", target.targetBase, target.sourcePath],
            spawnOptions
          )
        ),
      onSome: (bwrapPath) =>
        sandboxedPffexportCommand({ bwrapPath, sourcePath: target.sourcePath, targetBase: target.targetBase })
    })
  })

  const version = yield* Effect.scoped(
    Effect.gen(function* () {
      const handle = yield* spawner.spawn(ChildProcess.make(hostPffexportPath, ["-V"], spawnOptions))
      const [stdout, , exitCode] = yield* Effect.all(
        [handle.stdout.pipe(Stream.decodeText(), Stream.mkString), drainStream(handle.stderr), handle.exitCode],
        { concurrency: "unbounded" }
      )
      return exitCode === 0 ? O.some(stdout) : O.none<string>()
    })
  ).pipe(
    Effect.timeoutOrElse({
      duration: `${defaultForceKillAfterMillis} millis`,
      orElse: () => Effect.succeed(O.none<string>())
    }),
    Effect.option,
    Effect.map((probed) =>
      pipe(
        O.flatten(probed),
        O.flatMap(Str.match(versionOutputPattern)),
        O.flatMap((matched) => A.get(matched, 1)),
        O.map(trimSurroundingWhitespace),
        O.filter(Str.isNonEmpty)
      )
    )
  )

  const resolveExportEntry: (absolutePath: string) => Effect.Effect<string, LibpffError> = Effect.fn(
    "Libpff.pffexport.resolveExportEntry"
  )(function* (absolutePath: string): Effect.fn.Return<string, LibpffError> {
    const isLink = yield* fs.readLink(absolutePath).pipe(
      Effect.as(true),
      Effect.orElseSucceed(() => false)
    )
    if (isLink) {
      return yield* processFailure("export tree contains a symbolic link")
    }
    // The runtime's realPath rewrites a backslash in a name, so such a path is resolved through its parent.
    if (Str.includes("\\")(absolutePath)) {
      const parent = yield* resolveExportEntry(path.dirname(absolutePath))
      return path.join(parent, path.basename(absolutePath))
    }
    return yield* fs
      .realPath(absolutePath)
      .pipe(Effect.mapError(() => processFailure("export entry resolution failed")))
  })

  const requireCanonicalExportEntry = Effect.fn("Libpff.pffexport.requireCanonicalExportEntry")(function* (entry: {
    readonly absolutePath: string
    readonly canonicalRoot: string
  }): Effect.fn.Return<FileSystem.File.Info, LibpffError> {
    const canonicalPath = yield* resolveExportEntry(entry.absolutePath)
    if (escapesRoot(path.relative(entry.canonicalRoot, canonicalPath))) {
      return yield* processFailure("export entry escaped the export root")
    }
    return yield* fs.stat(entry.absolutePath).pipe(Effect.mapError(() => processFailure("export tree stat failed")))
  })

  const walkFilesWithin: (walk: {
    readonly canonicalRoot: string
    readonly directory: string
    readonly root: string
  }) => Effect.Effect<ReadonlyArray<WalkedFile>, LibpffError> = Effect.fn("Libpff.pffexport.walkFilesWithin")(
    function* (walk: {
      readonly canonicalRoot: string
      readonly directory: string
      readonly root: string
    }): Effect.fn.Return<ReadonlyArray<WalkedFile>, LibpffError> {
      const entries = yield* fs
        .readDirectory(walk.directory)
        .pipe(Effect.mapError(() => processFailure("export tree read failed")))
      const nested = yield* Effect.forEach(
        A.sort(entries, Str.Order),
        (entry) => walkEntry({ ...walk, absolutePath: path.join(walk.directory, entry) }),
        { concurrency: 1 }
      )
      return A.flatten(nested)
    }
  )

  const walkEntry = Effect.fn("Libpff.pffexport.walkEntry")(function* (walk: {
    readonly absolutePath: string
    readonly canonicalRoot: string
    readonly root: string
  }): Effect.fn.Return<ReadonlyArray<WalkedFile>, LibpffError> {
    const info = yield* requireCanonicalExportEntry({
      absolutePath: walk.absolutePath,
      canonicalRoot: walk.canonicalRoot
    })
    if (FileType.is.Directory(info.type)) {
      return yield* walkFilesWithin({
        canonicalRoot: walk.canonicalRoot,
        directory: walk.absolutePath,
        root: walk.root
      })
    }
    if (FileType.is.File(info.type)) {
      return [
        {
          absolutePath: walk.absolutePath,
          relativePath: A.join(Str.split(path.relative(walk.root, walk.absolutePath), path.sep), "/"),
          sizeBytes: Number(info.size)
        }
      ]
    }
    return yield* processFailure("export tree contains a non-regular entry")
  })

  const walkFiles = Effect.fn("Libpff.pffexport.walkFiles")(function* (walk: {
    readonly directory: string
    readonly root: string
  }): Effect.fn.Return<ReadonlyArray<WalkedFile>, LibpffError> {
    const canonicalRoot = yield* fs
      .realPath(walk.root)
      .pipe(Effect.mapError(() => processFailure("export root resolution failed")))
    return yield* walkFilesWithin({ canonicalRoot, directory: walk.directory, root: walk.root })
  })

  const inspectQuotaHandoff = Effect.fn("Libpff.pffexport.inspectQuotaHandoff")(function* (handoff: {
    readonly stagingRoot: string
    readonly targetBase: string
  }): Effect.fn.Return<ReadonlyArray<string>, LibpffError> {
    const targetName = path.basename(handoff.targetBase)
    const permittedNames = A.map(targetTreeSuffixesFor(exportMode), (suffix) => `${targetName}${suffix}`)
    const stagedNames = yield* fs
      .readDirectory(handoff.stagingRoot)
      .pipe(Effect.mapError(() => processFailure("quota handoff inspection failed")))
    if (A.some(stagedNames, (name) => !A.contains(permittedNames, name))) {
      return yield* processFailure("quota handoff contained an unexpected entry")
    }
    yield* Effect.forEach(
      stagedNames,
      Effect.fnUntraced(function* (name): Effect.fn.Return<void, LibpffError> {
        const stagedTree = path.join(handoff.stagingRoot, name)
        const info = yield* requireCanonicalExportEntry({
          absolutePath: stagedTree,
          canonicalRoot: handoff.stagingRoot
        })
        if (!FileType.is.Directory(info.type)) {
          return yield* processFailure("quota handoff tree was not a directory")
        }
        yield* walkFiles({ directory: stagedTree, root: handoff.stagingRoot })
      }),
      { concurrency: 1, discard: true }
    )
    return stagedNames
  })

  const publishQuotaHandoff = Effect.fn("Libpff.pffexport.publishQuotaHandoff")(function* (handoff: {
    readonly stagedNames: ReadonlyArray<string>
    readonly stagingRoot: string
  }): Effect.fn.Return<void, LibpffError> {
    yield* Effect.reduce(
      handoff.stagedNames,
      () => A.empty<string>(),
      (published, name) => {
        const destination = path.join(config.exportRoot, name)
        return fs.rename(path.join(handoff.stagingRoot, name), destination).pipe(
          Effect.as(A.append(published, destination)),
          Effect.catch(() =>
            Effect.forEach(
              published,
              (publishedPath) =>
                fs
                  .remove(publishedPath, { recursive: true })
                  .pipe(
                    Effect.ignore({ log: "Warn", message: "A published quota handoff tree could not be rolled back" })
                  ),
              { concurrency: 1, discard: true }
            ).pipe(Effect.andThen(Effect.fail(processFailure("quota handoff publish failed"))))
          )
        )
      }
    )
  })

  const directProcessResult = (
    handle: ChildProcessSpawner.ChildProcessHandle
  ): Effect.Effect<PffexportProcessResult, LibpffError> =>
    Effect.all([drainStream(handle.stdout), captureBoundedProcessText(handle.stderr), handle.exitCode], {
      concurrency: "unbounded"
    }).pipe(
      Effect.mapBoth({
        onFailure: () => processFailure("pffexport terminated abnormally"),
        onSuccess: ([, stderr, exitCode]) => ({ exitCode, stderr })
      })
    )

  const quotaProcessResult = Effect.fn("Libpff.pffexport.quotaProcessResult")(function* (quota: {
    readonly handle: ChildProcessSpawner.ChildProcessHandle
    readonly targetBase: string
  }): Effect.fn.Return<PffexportProcessResult, LibpffError, Scope.Scope> {
    const stagingRoot = yield* fs
      .makeTempDirectoryScoped({ directory: config.exportRoot, prefix: ".pffexport-quota-" })
      .pipe(Effect.mapError(() => processFailure("quota handoff directory creation failed")))
    const extractor = yield* spawner
      .spawn(
        ChildProcess.make(
          "/usr/bin/tar",
          [
            "--extract",
            "--file",
            "-",
            "--directory",
            stagingRoot,
            "--no-same-owner",
            "--no-same-permissions",
            "--delay-directory-restore"
          ],
          { ...spawnOptions, stdin: "pipe" }
        )
      )
      .pipe(Effect.mapError(() => unavailableFailure("tar extraction spawn failed")))
    const stdoutPipedUntilTarExits = Effect.raceFirst(
      quota.handle.stdout.pipe(Stream.run(extractor.stdin)),
      extractor.exitCode.pipe(Effect.asVoid)
    )
    const [, stderr, exitCode, , tarStderr, tarExitCode] = yield* Effect.all(
      [
        stdoutPipedUntilTarExits,
        captureBoundedProcessText(quota.handle.stderr),
        quota.handle.exitCode,
        drainStream(extractor.stdout),
        captureBoundedProcessText(extractor.stderr),
        extractor.exitCode
      ],
      { concurrency: "unbounded" }
    ).pipe(Effect.mapError(() => processFailure("pffexport terminated abnormally")))
    if (exitCode !== 0) {
      return { exitCode, stderr }
    }
    if (tarExitCode !== 0) {
      return yield* processFailure(Str.isNonEmpty(tarStderr) ? tarStderr : "quota handoff extraction failed")
    }
    const stagedNames = yield* inspectQuotaHandoff({ stagingRoot, targetBase: quota.targetBase })
    yield* publishQuotaHandoff({ stagedNames, stagingRoot })
    return { exitCode, stderr }
  })

  const awaitPffexport = Effect.fn("Libpff.pffexport.awaitProcess")(function* (target: {
    readonly command: ChildProcess.Command
    readonly targetBase: string
  }): Effect.fn.Return<PffexportProcessResult, LibpffError, Scope.Scope> {
    const handle = yield* spawner
      .spawn(target.command)
      .pipe(Effect.mapError(() => unavailableFailure("pffexport spawn failed")))
    const processResult = O.isNone(config.maxOutputBytes)
      ? directProcessResult(handle)
      : quotaProcessResult({ handle, targetBase: target.targetBase }).pipe(
          Effect.mapError(() => processFailure("pffexport terminated abnormally"))
        )
    const stopProcess = handle
      .kill({ forceKillAfter: "1 second" })
      .pipe(Effect.ignore({ log: "Warn", message: "A pffexport process could not be stopped" }))
    const timedProcess = O.match(config.timeoutMillis, {
      onNone: () => processResult,
      onSome: (timeoutMillis) =>
        processResult.pipe(
          Effect.timeoutOrElse({
            duration: `${timeoutMillis} millis`,
            orElse: () => Effect.fail(makeLibpffError("Timeout", LibpffErrorOptions.make({})))
          })
        )
    })
    return yield* timedProcess.pipe(
      Effect.onError(() => stopProcess),
      Effect.onInterrupt(() => stopProcess)
    )
  })

  const runPffexport = Effect.fn("Libpff.pffexport.run")(function* (target: {
    readonly sourcePath: string
    readonly targetBase: string
  }): Effect.fn.Return<void, LibpffError> {
    const command = yield* pffexportCommand(target)
    const result = yield* Effect.scoped(awaitPffexport({ command, targetBase: target.targetBase }))
    return yield* O.match(processExitFailure(result), { onNone: () => Effect.void, onSome: Effect.fail })
  })

  const enforceExistingExportPolicy = Effect.fn("Libpff.pffexport.enforceExistingExportPolicy")(function* (target: {
    readonly messagesJsonlPath: string
    readonly targetBase: string
  }): Effect.fn.Return<void, LibpffError> {
    const candidates = A.append(
      A.map(pffexportTreeSuffixesAllModes, (suffix) => `${target.targetBase}${suffix}`),
      target.messagesJsonlPath
    )
    yield* Effect.forEach(
      candidates,
      Effect.fnUntraced(function* (candidate): Effect.fn.Return<void, LibpffError> {
        const exists = yield* fs
          .exists(candidate)
          .pipe(Effect.mapError(() => configFailure("export target check failed")))
        if (!exists) {
          return
        }
        yield* PffexportExistingExportPolicy.match(config.existingExportPolicy, {
          Fail: () => Effect.fail(configFailure("export target already exists")),
          Replace: () =>
            fs
              .remove(candidate, { recursive: true })
              .pipe(Effect.mapError(() => configFailure("stale export removal failed")))
        })
      }),
      { concurrency: 1, discard: true }
    )
  })

  const readItemText = (absolutePath: string): Effect.Effect<string, LibpffError> =>
    fs.readFileString(absolutePath).pipe(Effect.mapError(() => processFailure("export item read failed")))

  const readItemBytes = (absolutePath: string): Effect.Effect<Uint8Array, LibpffError> =>
    fs.readFile(absolutePath).pipe(Effect.mapError(() => processFailure("export item read failed")))

  const decodeChildPath = (value: string): Effect.Effect<O.Option<PosixPath>> =>
    decodePosixPath(value).pipe(Effect.option)

  const deriveChildId = (parts: ReadonlyArray<string>) =>
    deriveArtifactId(parts).pipe(Effect.mapError(() => processFailure("child artifact id derivation failed")))

  const treeExists = (treeRoot: string): Effect.Effect<boolean, LibpffError> =>
    fs.exists(treeRoot).pipe(Effect.mapError(() => processFailure("export tree check failed")))

  const collectExportedFiles = Effect.fn("Libpff.pffexport.collectExportedFiles")(function* (target: {
    readonly targetBase: string
    readonly treeSuffixes: ReadonlyArray<string>
  }): Effect.fn.Return<ReadonlyArray<WalkedFile>, LibpffError> {
    const trees = yield* Effect.forEach(
      target.treeSuffixes,
      Effect.fnUntraced(function* (suffix): Effect.fn.Return<ReadonlyArray<WalkedFile>, LibpffError> {
        const treeRoot = `${target.targetBase}${suffix}`
        return (yield* treeExists(treeRoot)) ? yield* walkFiles({ directory: treeRoot, root: config.exportRoot }) : []
      }),
      { concurrency: 1 }
    )
    return A.flatten(trees)
  })

  const placeEscapedEntry = Effect.fn("Libpff.pffexport.placeEscapedEntry")(function* (placement: {
    readonly escaped: string
    readonly info: FileSystem.File.Info
    readonly run: ExportRun
    readonly source: string
  }): Effect.fn.Return<O.Option<string>, LibpffError> {
    const destination = path.join(path.dirname(placement.source), placement.escaped)
    if (destination === placement.source) {
      return O.some(placement.source)
    }
    const collision = yield* fs
      .exists(destination)
      .pipe(Effect.mapError(() => processFailure("escaped export name inspection failed")))
    if (collision) {
      yield* warn({ message: nonPortablePathWarning(Number(placement.info.size)), run: placement.run })
      return O.none()
    }
    yield* fs
      .rename(placement.source, destination)
      .pipe(Effect.mapError(() => processFailure("export name escape rename failed")))
    return O.some(destination)
  })

  const escapeExportDirectory: (escape: {
    readonly canonicalRoot: string
    readonly directory: string
    readonly originalNames: HashMap.HashMap<string, string>
    readonly run: ExportRun
  }) => Effect.Effect<HashMap.HashMap<string, string>, LibpffError> = Effect.fn(
    "Libpff.pffexport.escapeExportDirectory"
  )(function* (escape: {
    readonly canonicalRoot: string
    readonly directory: string
    readonly originalNames: HashMap.HashMap<string, string>
    readonly run: ExportRun
  }): Effect.fn.Return<HashMap.HashMap<string, string>, LibpffError> {
    const names = yield* fs
      .readDirectory(escape.directory)
      .pipe(Effect.mapError(() => processFailure("export name inspection failed")))
    return yield* Effect.reduce(
      A.sort(names, Str.Order),
      () => escape.originalNames,
      (retained, name) => escapeExportEntry({ ...escape, name, originalNames: retained })
    )
  })

  const escapeExportEntry = Effect.fn("Libpff.pffexport.escapeExportEntry")(function* (escape: {
    readonly canonicalRoot: string
    readonly directory: string
    readonly name: string
    readonly originalNames: HashMap.HashMap<string, string>
    readonly run: ExportRun
  }): Effect.fn.Return<HashMap.HashMap<string, string>, LibpffError> {
    const source = path.join(escape.directory, escape.name)
    const info = yield* requireCanonicalExportEntry({ absolutePath: source, canonicalRoot: escape.canonicalRoot })
    const escaped = yield* decodePffexportNameComponent(escape.name).pipe(
      Effect.mapError(() => processFailure("export name escape failed"))
    )
    const placed = yield* placeEscapedEntry({ escaped, info, run: escape.run, source })
    if (O.isNone(placed)) {
      return escape.originalNames
    }
    if (FileType.is.Directory(info.type)) {
      return yield* escapeExportDirectory({ ...escape, directory: placed.value })
    }
    if (FileType.is.File(info.type)) {
      return HashMap.set(escape.originalNames, path.relative(config.exportRoot, placed.value), escape.name)
    }
    return yield* processFailure("export tree contains a non-regular entry")
  })

  const escapeExportNames = Effect.fn("Libpff.pffexport.escapeExportNames")(function* (target: {
    readonly run: ExportRun
    readonly targetBase: string
    readonly treeSuffixes: ReadonlyArray<string>
  }): Effect.fn.Return<HashMap.HashMap<string, string>, LibpffError> {
    const canonicalRoot = yield* fs
      .realPath(config.exportRoot)
      .pipe(Effect.mapError(() => processFailure("export root resolution failed")))
    return yield* Effect.reduce(
      target.treeSuffixes,
      () => HashMap.empty<string, string>(),
      Effect.fnUntraced(function* (originalNames, suffix): Effect.fn.Return<
        HashMap.HashMap<string, string>,
        LibpffError
      > {
        const root = `${target.targetBase}${suffix}`
        return (yield* treeExists(root))
          ? yield* escapeExportDirectory({ canonicalRoot, directory: root, originalNames, run: target.run })
          : originalNames
      })
    )
  })

  const buildChildEntries = Effect.fn("Libpff.pffexport.buildChildEntries")(function* (build: {
    readonly files: ReadonlyArray<WalkedFile>
    readonly originalNames: HashMap.HashMap<string, string>
    readonly run: ExportRun
  }): Effect.fn.Return<ReadonlyArray<ExportedEntry>, LibpffError, Digest.Digest> {
    const entries = yield* Effect.forEach(
      A.sort(build.files, byRelativePath),
      Effect.fnUntraced(function* (file): Effect.fn.Return<O.Option<ExportedEntry>, LibpffError, Digest.Digest> {
        const decoded = yield* decodeChildPath(file.relativePath)
        if (O.isNone(decoded)) {
          yield* warn({ message: nonPortablePathWarning(file.sizeBytes), run: build.run })
          return O.none()
        }
        const childId = yield* deriveChildId([build.run.operation.source.id, decoded.value])
        return O.some({
          absolutePath: file.absolutePath,
          originalName: build.originalNames.pipe(
            HashMap.get(file.relativePath),
            O.toArray,
            A.append(path.basename(file.absolutePath)),
            A.headNonEmpty
          ),
          ref: ArtifactReference.make({
            id: childId,
            relativePath: decoded.value,
            sizeBytes: S.Natural.make(file.sizeBytes)
          })
        })
      }),
      { concurrency: 1 }
    )
    return A.getSomes(entries)
  })

  const assembleItemEmlBytes = Effect.fn("Libpff.pffexport.assembleItemEmlBytes")(function* (assembly: {
    readonly item: ExportedItemDirectory
    readonly outlookHeaders: R.ReadonlyRecord<string, string>
    readonly run: ExportRun
  }): Effect.fn.Return<Uint8Array, LibpffError, Digest.Digest> {
    const headerBlock = yield* O.match(assembly.item.internetHeaders, {
      onNone: () => Effect.succeed(synthesizeEmlHeaderBlock(assembly.outlookHeaders)),
      onSome: (entry) => readItemText(entry.absolutePath).pipe(Effect.map(stripMimeStructuralHeaders))
    })
    const bodyEntries = assembly.item.body.pipe(O.toArray)
    const body = yield* Effect.forEach(
      bodyEntries,
      (entry) =>
        readItemText(entry.absolutePath).pipe(
          Effect.map((content) =>
            EmlBodyPart.make({ content, contentType: bodyContentTypeFor(posixBasename(entry.ref.relativePath)) })
          )
        ),
      { concurrency: 1 }
    )
    const attachments = yield* Effect.forEach(
      assembly.item.attachments,
      (entry) =>
        readItemBytes(entry.absolutePath).pipe(
          Effect.map((bytes) => EmlAttachmentPart.make({ bytes, fileName: entry.originalName }))
        ),
      { concurrency: 1 }
    )
    const boundaryId = yield* deriveChildId([assembly.run.operation.source.id, assembly.item.directoryPath, "boundary"])
    const boundary = `=_beep-${pipe(boundaryId, Str.slice(artifactIdPrefixLength, artifactIdPrefixLength + emlBoundaryHexLength))}`
    return textEncoder.encode(
      assembleEml(EmlAssemblyInput.make({ attachments, body: A.head(body), boundary, headerBlock }))
    )
  })

  const writeEmlArtifact = Effect.fn("Libpff.pffexport.writeEmlArtifact")(function* (write: {
    readonly emlBytes: Uint8Array
    readonly item: ExportedItemDirectory
    readonly run: ExportRun
  }): Effect.fn.Return<O.Option<ArtifactReference>, LibpffError, Digest.Digest> {
    const emlRelativePath = yield* decodeChildPath(`${write.item.directoryPath}/${PFFEXPORT_EML_FILE_NAME}`)
    if (O.isNone(emlRelativePath)) {
      yield* warn({ message: nonPortablePathWarning(write.emlBytes.length), run: write.run })
      return O.none()
    }
    yield* fs
      .writeFile(path.join(config.exportRoot, write.item.directoryPath, PFFEXPORT_EML_FILE_NAME), write.emlBytes)
      .pipe(Effect.mapError(() => processFailure("eml artifact write failed")))
    const emlId = yield* deriveChildId([write.run.operation.source.id, emlRelativePath.value])
    return ArtifactReference.makeOption({
      id: emlId,
      mediaType: "message/rfc822",
      relativePath: emlRelativePath.value,
      sizeBytes: S.Natural.make(write.emlBytes.length)
    })
  })

  const qualifiesForEml = (item: ExportedItemDirectory): boolean =>
    O.isSome(item.internetHeaders) ||
    O.exists(item.body, (entry) => A.contains(emlBodyFileNames, posixBasename(entry.ref.relativePath)))

  const emlSkipWarning = (check: {
    readonly budget: O.Option<number>
    readonly entryPaths: HashSet.HashSet<string>
    readonly item: ExportedItemDirectory
    readonly materializedBytes: number
  }): O.Option<string> => {
    const lowerBoundBytes =
      check.item.body.pipe(
        O.toArray,
        A.reduce(0, (total, entry) => total + knownSizeBytes(entry.ref))
      ) + A.reduce(check.item.attachments, 0, (total, entry) => total + knownSizeBytes(entry.ref))
    return HashSet.has(check.entryPaths, `${check.item.directoryPath}/${PFFEXPORT_EML_FILE_NAME}`)
      ? O.some(emlNameCollisionWarning)
      : O.exists(check.budget, (limit) => check.materializedBytes + lowerBoundBytes > limit)
        ? O.some(budgetSkippedWarning)
        : O.none()
  }

  const resolveItemEml = Effect.fn("Libpff.pffexport.resolveItemEml")(function* (resolution: {
    readonly budget: O.Option<number>
    readonly entryPaths: HashSet.HashSet<string>
    readonly item: ExportedItemDirectory
    readonly outlookHeaders: R.ReadonlyRecord<string, string>
    readonly run: ExportRun
  }): Effect.fn.Return<O.Option<ArtifactReference>, LibpffError, Digest.Digest> {
    if (!qualifiesForEml(resolution.item)) {
      return O.none()
    }
    const materializedBytes = yield* Ref.get(resolution.run.materialized)
    const skipped = emlSkipWarning({ ...resolution, materializedBytes })
    if (O.isSome(skipped)) {
      yield* warn({ message: skipped.value, run: resolution.run })
      return O.none()
    }
    const emlBytes = yield* assembleItemEmlBytes(resolution)
    if (O.exists(resolution.budget, (limit) => materializedBytes + emlBytes.length > limit)) {
      yield* warn({ message: budgetSkippedWarning, run: resolution.run })
      return O.none()
    }
    yield* Ref.update(resolution.run.materialized, Num.sum(emlBytes.length))
    return yield* writeEmlArtifact({ emlBytes, item: resolution.item, run: resolution.run })
  })

  const writeMessagesJsonl = Effect.fn("Libpff.pffexport.writeMessagesJsonl")(function* (jsonl: {
    readonly budget: O.Option<number>
    readonly messagesJsonlName: string
    readonly messagesJsonlPath: string
    readonly records: ReadonlyArray<PffexportMessageRecord>
    readonly run: ExportRun
  }): Effect.fn.Return<O.Option<ArtifactReference>, LibpffError, Digest.Digest> {
    if (A.isReadonlyArrayEmpty(jsonl.records)) {
      return O.none()
    }
    const lines = yield* Effect.forEach(jsonl.records, (record) => PffexportMessageRecord.encodeJson(record), {
      concurrency: 1
    }).pipe(Effect.mapError(() => processFailure("message record encoding failed")))
    const jsonlBytes = textEncoder.encode(`${A.join(lines, "\n")}\n`)
    const materializedBytes = yield* Ref.get(jsonl.run.materialized)
    if (O.exists(jsonl.budget, (limit) => materializedBytes + jsonlBytes.length > limit)) {
      return yield* outputLimitFailure("messages metadata exceeds export output ceiling")
    }
    yield* fs
      .writeFile(jsonl.messagesJsonlPath, jsonlBytes)
      .pipe(Effect.mapError(() => processFailure("messages jsonl write failed")))
    yield* Ref.update(jsonl.run.materialized, Num.sum(jsonlBytes.length))
    const jsonlRelativePath = yield* decodeChildPath(jsonl.messagesJsonlName)
    if (O.isNone(jsonlRelativePath)) {
      yield* warn({ message: nonPortablePathWarning(jsonlBytes.length), run: jsonl.run })
      return O.none()
    }
    const jsonlId = yield* deriveChildId([jsonl.run.operation.source.id, jsonlRelativePath.value])
    return ArtifactReference.makeOption({
      id: jsonlId,
      relativePath: jsonlRelativePath.value,
      sizeBytes: S.Natural.make(jsonlBytes.length)
    })
  })

  // Creating the claim directory is atomic, so two exports of one source cannot both own its target.
  const acquireExportClaim = (claimPath: string): Effect.Effect<void, LibpffError> =>
    fs.makeDirectory(claimPath).pipe(
      Effect.catchReason(
        "PlatformError",
        "AlreadyExists",
        () => Effect.fail(configFailure("export target is claimed by another export")),
        () => Effect.fail(configFailure("export claim could not be created"))
      )
    )

  const resolveExportedMessage = Effect.fn("Libpff.pffexport.resolveExportedMessage")(function* (message: {
    readonly budget: O.Option<number>
    readonly entryPaths: HashSet.HashSet<string>
    readonly item: ExportedItemDirectory
    readonly run: ExportRun
  }): Effect.fn.Return<O.Option<ResolvedExportedMessage>, LibpffError, Digest.Digest> {
    const outlookHeadersText = yield* readItemText(message.item.outlookHeaders.absolutePath)
    const outlookHeaders = parseOutlookHeaders(outlookHeadersText)
    const folderPath = yield* decodeChildPath(message.item.folderPath)
    const messagePath = yield* decodeChildPath(message.item.directoryPath)
    const paths = O.all({ folderPath, messagePath })
    if (O.isNone(paths)) {
      yield* warn({ message: itemRecordSkippedWarning, run: message.run })
      return O.none()
    }
    const emlRef = yield* resolveItemEml({ ...message, outlookHeaders })
    return O.some({
      emlRef,
      record: PffexportMessageRecord.make({
        attachments: A.map(message.item.attachments, (entry) => entry.ref),
        folderPath: paths.value.folderPath,
        headers: outlookHeaders,
        messagePath: paths.value.messagePath,
        ...O.match(message.item.body, { onNone: () => ({}), onSome: (entry) => ({ body: entry.ref }) }),
        ...O.match(emlRef, { onNone: () => ({}), onSome: (eml) => ({ eml }) })
      })
    })
  })

  const releaseSuccessfulExportClaim = Effect.fn("Libpff.pffexport.releaseSuccessfulClaim")(function* (release: {
    readonly claimPath: string
    readonly run: ExportRun
  }): Effect.fn.Return<void> {
    const released = yield* fs.remove(release.claimPath, { recursive: true }).pipe(
      Effect.as(true),
      Effect.orElseSucceed(() => false)
    )
    if (!released) {
      yield* warn({ message: claimReleaseFailedWarning, run: release.run })
    }
  })

  const materializeDerivedChildren = Effect.fn("Libpff.pffexport.materializeDerivedChildren")(function* (derive: {
    readonly entries: ReadonlyArray<ExportedEntry>
    readonly messagesJsonlName: string
    readonly messagesJsonlPath: string
    readonly rawOutputBytes: number
    readonly run: ExportRun
    readonly treeRootNames: ReadonlyArray<string>
  }): Effect.fn.Return<ReadonlyArray<ArtifactReference>, LibpffError, Digest.Digest> {
    const operationBudget = O.fromUndefinedOr(derive.run.operation.maxMaterializedBytes).pipe(
      O.toArray,
      A.append(defaultMaxMaterializedBytes),
      A.headNonEmpty
    )
    const totalDerivedBudget = O.map(config.maxOutputBytes, (limit) => limit - derive.rawOutputBytes)
    const emlBudget = totalDerivedBudget.pipe(
      O.match({
        onNone: () => operationBudget,
        onSome: (remaining) => Math.min(operationBudget, remaining)
      }),
      O.some
    )
    const entryPaths = HashSet.fromIterable(A.map(derive.entries, (entry) => entry.ref.relativePath))
    const resolvedMessages = yield* Effect.forEach(
      classifyExportedItems({ entries: derive.entries, treeRootNames: derive.treeRootNames }),
      (item) => resolveExportedMessage({ budget: emlBudget, entryPaths, item, run: derive.run }),
      { concurrency: 1 }
    )
    const resolved = A.getSomes(resolvedMessages)
    const jsonlRef = yield* writeMessagesJsonl({
      budget: totalDerivedBudget,
      messagesJsonlName: derive.messagesJsonlName,
      messagesJsonlPath: derive.messagesJsonlPath,
      records: A.map(resolved, (message) => message.record),
      run: derive.run
    })
    return [...A.getSomes(A.map(resolved, (message) => message.emlRef)), ...O.toArray(jsonlRef)]
  })

  const performExport = Effect.fn("LibpffPffexportEngine.performExport")(function* (target: {
    readonly claimPath: string
    readonly messagesJsonlName: string
    readonly messagesJsonlPath: string
    readonly operation: ExportArchiveOperation
    readonly sourcePath: string
    readonly targetBase: string
  }): Effect.fn.Return<ArchiveExportResult, LibpffError, Digest.Digest> {
    const treeSuffixes = targetTreeSuffixesFor(exportMode)
    const treeRootNames = A.map(treeSuffixes, (suffix) => `${target.operation.source.id}${suffix}`)

    yield* enforceExistingExportPolicy(target)
    yield* runPffexport(target)

    const run: ExportRun = {
      materialized: yield* Ref.make(0),
      operation: target.operation,
      warnings: yield* Ref.make<ReadonlyArray<string>>([])
    }
    const originalNames = yield* escapeExportNames({ run, targetBase: target.targetBase, treeSuffixes })
    const files = yield* collectExportedFiles({ targetBase: target.targetBase, treeSuffixes })
    const rawOutputBytes = A.reduce(files, 0, (bytes, file) => bytes + file.sizeBytes)
    if (O.exists(config.maxOutputBytes, (limit) => rawOutputBytes > limit)) {
      return yield* outputLimitFailure("pffexport output ceiling exceeded")
    }
    const entries = yield* buildChildEntries({ files, originalNames, run })
    const derived = yield* materializeDerivedChildren({ ...target, entries, rawOutputBytes, run, treeRootNames })
    const children = [...A.map(entries, (entry) => entry.ref), ...derived]
    if (A.isReadonlyArrayEmpty(children)) {
      yield* warn({ message: noChildrenWarning, run })
    }
    yield* releaseSuccessfulExportClaim({ claimPath: target.claimPath, run })
    const warnings = yield* Ref.get(run.warnings)

    return ArchiveExportResult.make({
      children: A.sort(children, byReferencePath),
      engine: LibpffFileProcessingEngineDescriptor.name,
      operationId: target.operation.operationId,
      sourceArtifactId: target.operation.source.id,
      warnings
    })
  })

  const exportArchiveFrom = Effect.fn("LibpffPffexportEngine.exportArchiveFrom")(function* (source: {
    readonly operation: ExportArchiveOperation
    readonly sourcePath: string
  }): Effect.fn.Return<ArchiveExportResult, LibpffError, Digest.Digest> {
    const targetBase = path.join(config.exportRoot, source.operation.source.id)
    const claimPath = `${targetBase}${PFFEXPORT_CLAIM_SUFFIX}`
    const messagesJsonlName = `${source.operation.source.id}${PFFEXPORT_MESSAGES_SUFFIX}`

    yield* fs
      .makeDirectory(config.exportRoot, { recursive: true })
      .pipe(Effect.mapError(() => configFailure("export root could not be created")))

    yield* acquireExportClaim(claimPath)
    return yield* performExport({
      claimPath,
      messagesJsonlName,
      messagesJsonlPath: path.join(config.exportRoot, messagesJsonlName),
      operation: source.operation,
      sourcePath: source.sourcePath,
      targetBase
    }).pipe(
      Effect.ensuring(
        fs
          .remove(claimPath, { force: true, recursive: true })
          .pipe(Effect.ignore({ log: "Warn", message: "The export target claim could not be removed" }))
      )
    )
  })

  const exportArchiveFromSnapshot = Effect.fn("LibpffPffexportEngine.exportArchiveFromSnapshot")(function* (snapshot: {
    readonly bytes: Uint8Array
    readonly operation: ExportArchiveOperation
  }): Effect.fn.Return<ArchiveExportResult, LibpffError, Digest.Digest | Scope.Scope> {
    const directory = yield* fs
      .makeTempDirectoryScoped({ prefix: "beep-pffexport-source-" })
      .pipe(Effect.mapError(() => processFailure("source snapshot directory failed")))
    const sourcePath = path.join(
      directory,
      O.match(O.fromUndefinedOr(snapshot.operation.source.extension), {
        onNone: () => "source",
        onSome: (extension) => `source.${extension}`
      })
    )
    yield* fs
      .writeFile(sourcePath, snapshot.bytes, { flag: "wx", mode: 0o600 })
      .pipe(Effect.mapError(() => processFailure("source snapshot write failed")))
    return yield* exportArchiveFrom({ operation: snapshot.operation, sourcePath })
  })

  const descriptor: FileProcessingEngineShape["descriptor"] = FileProcessingEngineDescriptor.make({
    capabilities: LibpffFileProcessingEngineDescriptor.capabilities,
    engine: LibpffFileProcessingEngineDescriptor.engine,
    name: LibpffFileProcessingEngineDescriptor.name,
    supportedFormats: LibpffFileProcessingEngineDescriptor.supportedFormats,
    ...O.match(version, { onNone: () => ({}), onSome: (probed) => ({ version: probed }) })
  })

  const detect: FileProcessingEngineShape["detect"] = LibpffFileProcessingEngine.detect

  const exportArchive: FileProcessingEngineShape["exportArchive"] = Effect.fn("LibpffPffexportEngine.exportArchive")(
    function* (operation): Effect.fn.Return<ArchiveExportResult, FileProcessingOperationError, Digest.Digest> {
      yield* requirePstArchive({ engine: LibpffFileProcessingEngineDescriptor.name, operation, tool: "pffexport" })
      const sourceBytes = O.fromUndefinedOr(operation.source.bytes)
      if (O.isNone(sourceBytes) && !ArtifactLocatorKind.is.File(operation.source.locator.kind)) {
        return yield* FileProcessingOperationError.fromReason("ArchiveExportFailed", {
          artifactId: operation.source.id,
          engine: LibpffFileProcessingEngineDescriptor.name,
          format: operation.format,
          message: "pffexport requires source bytes or a file locator.",
          operationId: operation.operationId
        })
      }
      const exported: Effect.Effect<ArchiveExportResult, LibpffError, Digest.Digest | Scope.Scope> = O.match(
        sourceBytes,
        {
          onNone: () => exportArchiveFrom({ operation, sourcePath: operation.source.locator.value }),
          onSome: (bytes) => exportArchiveFromSnapshot({ bytes, operation })
        }
      )
      return yield* exported.pipe(
        Effect.scoped,
        Effect.mapError((error) => libpffOperationError(operation, { error, wording: liveErrorWording }))
      )
    }
  )

  const extract: FileProcessingEngineShape["extract"] = Effect.fn("LibpffPffexportEngine.extract")(
    function* (operation): Effect.fn.Return<never, FileProcessingOperationError> {
      return yield* FileProcessingOperationError.fromReason("UnsupportedFileFormat", {
        artifactId: operation.source.id,
        engine: LibpffFileProcessingEngineDescriptor.name,
        format: operation.format,
        message: "pffexport does not expose direct text extraction; export archive children instead.",
        operationId: operation.operationId
      })
    }
  )

  return { descriptor, detect, exportArchive, extract }
})
