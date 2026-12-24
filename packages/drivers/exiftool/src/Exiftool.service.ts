/**
 * The native ExifTool driver: reads a file's tags, writes tag assignments into an image through a staged copy, embeds
 * the beep QA provenance packet and reports the installed version, each through the spawned `exiftool` executable.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { CommandOutput } from "@beep/commands/Run"
import { Run } from "@beep/commands/Run"
import { FileType } from "@beep/schema/FileType"
import { Fn } from "@beep/schema/Fn"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { ExiftoolError } from "./Exiftool.errors.ts"
import {
  RenderBeepQaConfigOptions,
  provenanceTagAssignments,
  renderBeepQaExiftoolConfig
} from "./ExiftoolConfig.rules.ts"
import {
  ExifMetadata,
  ExiftoolConfig,
  ExiftoolConfigInput,
  ExiftoolWritableExtension,
  ReadTagsRequest,
  ReadTagsResult,
  TagAssignment,
  WriteTagsRequest,
  WriteTagsResult,
  WriteXmpPacketRequest
} from "./ExiftoolModels.rules.ts"
import { $I } from "./internal/identity.ts"
import { finiteNumberOf, textOf } from "./internal/tagValues.ts"
import { WritableExtensionText, stripEdges } from "./internal/text.ts"

/** The temporary `-config` file the service writes could not be made, so the service cannot be built. */
class ExiftoolConfigDefect extends S.TaggedError<ExiftoolConfigDefect, { readonly brand: unique symbol }>(
  $I.id("ExiftoolConfigDefect")
)(
  "ExiftoolConfigDefect",
  { message: S.String },
  { description: "The temporary exiftool -config file could not be written while the service was built." }
) {}

/** The records of exiftool's `-j` output, read from its JSON text. */
const RawRecords = S.fromJsonString(S.Record(S.String, S.Unknown).pipe(S.Array)).pipe(
  $I.annotate("RawRecords", { description: "The records of exiftool's -j output, read from its JSON text." }),
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
)

/** A read-tags request checked again on its type side, so a value built without checks is still refused. */
const CheckedReadTagsRequest = S.toType(ReadTagsRequest).pipe(
  $I.annotate("CheckedReadTagsRequest", { description: "A read-tags request checked again on its type side." }),
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

/** A write-tags request checked again on its type side, so an unsafe tag name is refused before any process runs. */
const CheckedWriteTagsRequest = S.toType(WriteTagsRequest).pipe(
  $I.annotate("CheckedWriteTagsRequest", { description: "A write-tags request checked again on its type side." }),
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

/** A write-XMP-packet request checked again on its type side. */
const CheckedWriteXmpPacketRequest = S.toType(WriteXmpPacketRequest).pipe(
  $I.annotate("CheckedWriteXmpPacketRequest", {
    description: "A write-XMP-packet request checked again on its type side."
  }),
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

/** The endings exiftool may write, as the refusal of any other ending lists them. */
const writableExtensionsText = A.join(ExiftoolWritableExtension.literals, ", ")

/** The most bytes of each output stream a run captures: a large `-j` read batch passes the command kit's default. */
const exiftoolMaxOutputBytes = 128 * 1024 * 1024

/** What a run that could not start or could not be read says. */
const runFailureMessage = "Failed to run exiftool. Install exiftool or configure exiftoolPath."

/**
 * The runtime shape of the {@link Exiftool} service.
 *
 * **Example** (Stub the shape)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import type { ExiftoolShape } from "@beep/exiftool/Exiftool"
 *
 * const service: ExiftoolShape = {
 *   readTags: () => Effect.die("not implemented"),
 *   version: Effect.succeed("13.10"),
 *   writeTags: () => Effect.die("not implemented"),
 *   writeXmpPacket: () => Effect.die("not implemented")
 * }
 * Effect.runSync(service.version) // => "13.10"
 * ```
 *
 * @category services
 */
export interface ExiftoolShape {
  /**
   * Reads the tags of one file as group-qualified `-j -G1` JSON, with the common fields projected.
   */
  readonly readTags: (request: ReadTagsRequest) => Effect.Effect<ReadTagsResult, ExiftoolError>
  /**
   * The version the installed exiftool reports.
   */
  readonly version: Effect.Effect<string, ExiftoolError>
  /**
   * Writes tag assignments into an image through a staged copy that replaces the file only when exiftool succeeded.
   */
  readonly writeTags: (request: WriteTagsRequest) => Effect.Effect<WriteTagsResult, ExiftoolError>
  /**
   * Embeds a beep QA provenance packet into an image as XMP-beepQA tags.
   */
  readonly writeXmpPacket: (request: WriteXmpPacketRequest) => Effect.Effect<WriteTagsResult, ExiftoolError>
}

/** The value of a tag in a `-j -G1` record, under its bare name or under any `<group>:<tag>` key. */
const tagAt =
  (tagName: string) =>
  (raw: R.ReadonlyRecord<string, unknown>): O.Option<unknown> =>
    pipe(
      R.get(raw, tagName),
      O.orElse(() =>
        O.map(
          R.findFirst(raw, (_, key) => Str.endsWith(`:${tagName}`)(key)),
          ([, value]) => value
        )
      )
    )

/** The text of a tag in a `-j -G1` record. */
const textTag =
  (tagName: string) =>
  (raw: R.ReadonlyRecord<string, unknown>): O.Option<string> =>
    O.flatMap(tagAt(tagName)(raw), textOf)

/** The finite number of a tag in a `-j -G1` record, written as a JSON number or as text. */
const numberTag =
  (tagName: string) =>
  (raw: R.ReadonlyRecord<string, unknown>): O.Option<number> =>
    O.flatMap(tagAt(tagName)(raw), finiteNumberOf)

/** The orientation of a `-j -G1` record: its words without `-n`, its number with it. */
const orientationOf = (raw: R.ReadonlyRecord<string, unknown>): O.Option<number | string> =>
  O.flatMap(tagAt("Orientation")(raw), (value): O.Option<number | string> =>
    P.isString(value) ? O.some(value) : finiteNumberOf(value)
  )

/** The common fields of one raw exiftool record, with the record itself kept whole. */
const metadataFromRaw = (raw: R.ReadonlyRecord<string, unknown>): ExifMetadata =>
  ExifMetadata.make({
    createDate: textTag("CreateDate")(raw),
    dateTimeOriginal: textTag("DateTimeOriginal")(raw),
    fileName: textTag("FileName")(raw),
    fileSize: textTag("FileSize")(raw),
    fileType: textTag("FileType")(raw),
    gpsAltitude: numberTag("GPSAltitude")(raw),
    gpsLatitude: numberTag("GPSLatitude")(raw),
    gpsLongitude: numberTag("GPSLongitude")(raw),
    imageHeight: numberTag("ImageHeight")(raw),
    imageWidth: numberTag("ImageWidth")(raw),
    make: textTag("Make")(raw),
    mimeType: textTag("MIMEType")(raw),
    model: textTag("Model")(raw),
    modifyDate: textTag("ModifyDate")(raw),
    orientation: orientationOf(raw),
    raw,
    software: textTag("Software")(raw)
  })

/**
 * The options the read-tags arguments are built from.
 *
 * **Example** (Read without -n)
 *
 * ```ts
 * import { BuildReadTagsArgsOptions } from "@beep/exiftool/Exiftool"
 *
 * BuildReadTagsArgsOptions.make({ configPath: "/tmp/beepqa.config", filePath: "./frame.png", numeric: false }).numeric
 * // => false
 * ```
 *
 * @see {@link BuildReadTagsArgsOptions.Encoded} for fields such as `configPath` and `filePath`
 * @category models
 */
export class BuildReadTagsArgsOptions extends S.Opaque<BuildReadTagsArgsOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    configPath: S.String.pipe(
      S.annotateKey({ description: "Materialized -config file path passed as the FIRST exiftool argument." })
    ),
    filePath: S.String.pipe(S.annotateKey({ description: "File path whose tags are read." })),
    numeric: S.Boolean.pipe(S.annotateKey({ description: "Whether to pass -n for numeric tag values." }))
  }).pipe(
    $I.annotate("BuildReadTagsArgsOptions", {
      description: "The options the read-tags arguments are built from."
    })
  )
) {}

export declare namespace BuildReadTagsArgsOptions {
  /**
   * {@link BuildReadTagsArgsOptions} as it is encoded.
   *
   * @see {@link BuildReadTagsArgsOptions} for the schema that checks fields such as `configPath` and `filePath`
   * @category models
   */
  export interface Encoded {
    readonly configPath: string
    readonly filePath: string
    readonly numeric: boolean
  }
}

/** The function schema the read-tags arguments are built through: its input is decoded and its output checked. */
const BuildReadTagsArgs = Fn({ input: BuildReadTagsArgsOptions, output: S.Array(S.String) }).pipe(
  $I.annotate("BuildReadTagsArgs", {
    description: "Schema-backed builder for native exiftool read-tags arguments."
  })
)

/**
 * Build the exiftool arguments of the read-tags operation.
 *
 * **Gotchas**
 *
 * `-config` stays the first argument because exiftool reads it before any other option. `-G1` prefixes every
 * output key with its family-1 group (`File:FileType`), so readers match the bare tag name or a `:<tag>` suffix.
 *
 * **Example** (Build read-tags args)
 *
 * ```ts
 * import { BuildReadTagsArgsOptions, buildReadTagsArgs } from "@beep/exiftool/Exiftool"
 *
 * buildReadTagsArgs(
 *   BuildReadTagsArgsOptions.make({ configPath: "/tmp/beepqa.config", filePath: "./frame.png", numeric: true })
 * )
 * // => ["-config", "/tmp/beepqa.config", "-j", "-G1", "-n", "./frame.png"]
 * ```
 *
 * @category constructors
 */
export const buildReadTagsArgs: (options: BuildReadTagsArgsOptions) => ReadonlyArray<string> =
  BuildReadTagsArgs.implementSync((options) => [
    "-config",
    options.configPath,
    "-j",
    "-G1",
    ...(options.numeric ? ["-n"] : []),
    options.filePath
  ])

/**
 * The options the write-tags arguments are built from.
 *
 * **Example** (Stage one assignment)
 *
 * ```ts
 * import { BuildWriteTagsArgsOptions } from "@beep/exiftool/Exiftool"
 * import { TagAssignment } from "@beep/exiftool/ExiftoolModels"
 *
 * const options = BuildWriteTagsArgsOptions.make({
 *   assignments: [TagAssignment.make({ tagName: "XMP-beepQA:sessionId", value: "qa-round-1" })],
 *   configPath: "/tmp/beepqa.config",
 *   outputPath: "./frames/.tmp/frame.png",
 *   sourcePath: "./frames/frame.png"
 * })
 * options.assignments.length // => 1
 * ```
 *
 * @see {@link BuildWriteTagsArgsOptions.Encoded} for fields such as `assignments` and `configPath`
 * @see {@link TagAssignment} for the tag name and value supplied for each assignment
 * @category models
 */
export class BuildWriteTagsArgsOptions extends S.Opaque<BuildWriteTagsArgsOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    assignments: S.Array(TagAssignment).pipe(
      S.annotateKey({ description: "Tag assignments rendered as -TAG=VALUE argv entries." })
    ),
    configPath: S.String.pipe(
      S.annotateKey({ description: "Materialized -config file path passed as the FIRST exiftool argument." })
    ),
    outputPath: S.String.pipe(
      S.annotateKey({ description: "Temporary -o output path the rewritten file is staged into." })
    ),
    sourcePath: S.String.pipe(S.annotateKey({ description: "Source file whose metadata is rewritten." }))
  }).pipe(
    $I.annotate("BuildWriteTagsArgsOptions", {
      description: "The options the write-tags arguments are built from."
    })
  )
) {}

export declare namespace BuildWriteTagsArgsOptions {
  /**
   * {@link BuildWriteTagsArgsOptions} as it is encoded.
   *
   * @see {@link BuildWriteTagsArgsOptions} for the schema that checks fields such as `assignments` and `configPath`
   * @see {@link TagAssignment.Encoded} for the input shape of each assignment
   * @category models
   */
  export interface Encoded {
    readonly assignments: ReadonlyArray<TagAssignment.Encoded>
    readonly configPath: string
    readonly outputPath: string
    readonly sourcePath: string
  }
}

/** The function schema the write-tags arguments are built through: its input is decoded and its output checked. */
const BuildWriteTagsArgs = Fn({ input: BuildWriteTagsArgsOptions, output: S.Array(S.String) }).pipe(
  $I.annotate("BuildWriteTagsArgs", {
    description: "Schema-backed builder for native exiftool write-tags arguments."
  })
)

/**
 * Build the exiftool arguments of the staged write-tags operation.
 *
 * **Gotchas**
 *
 * `-config` stays the first argument because exiftool reads it before any other option. Each assignment is one
 * `-TAG=VALUE` argument, so a value is never split or read as a flag.
 *
 * **Example** (Build write-tags args)
 *
 * ```ts
 * import { BuildWriteTagsArgsOptions, buildWriteTagsArgs } from "@beep/exiftool/Exiftool"
 * import { TagAssignment } from "@beep/exiftool/ExiftoolModels"
 *
 * buildWriteTagsArgs(
 *   BuildWriteTagsArgsOptions.make({
 *     assignments: [TagAssignment.make({ tagName: "XMP-beepQA:sessionId", value: "qa-round-1" })],
 *     configPath: "/tmp/beepqa.config",
 *     outputPath: "/frames/.tmp/frame.png",
 *     sourcePath: "/frames/frame.png"
 *   })
 * )
 * // => ["-config", "/tmp/beepqa.config", "-XMP-beepQA:sessionId=qa-round-1", "-o", "/frames/.tmp/frame.png", "/frames/frame.png"]
 * ```
 *
 * @category constructors
 */
export const buildWriteTagsArgs: (options: BuildWriteTagsArgsOptions) => ReadonlyArray<string> =
  BuildWriteTagsArgs.implementSync((options) => [
    "-config",
    options.configPath,
    ...A.map(options.assignments, (assignment) => `-${assignment.tagName}=${assignment.value}`),
    "-o",
    options.outputPath,
    options.sourcePath
  ])

/**
 * The arguments of the exiftool version probe.
 *
 * **Example** (Inspect the version probe)
 *
 * ```ts
 * import { exiftoolVersionArgs } from "@beep/exiftool/Exiftool"
 *
 * exiftoolVersionArgs // => ["-ver"]
 * ```
 *
 * @category constants
 */
export const exiftoolVersionArgs: ReadonlyArray<string> = ["-ver"]

/** The failure of a run that exited non-zero, with its exit code and its trimmed output. */
const exitFailure = (failure: {
  readonly command: string
  readonly message: string
  readonly operation: string
  readonly result: CommandOutput
}): ExiftoolError =>
  ExiftoolError.make({
    command: O.some(failure.command),
    exitCode: O.some(failure.result.exitCode),
    message: failure.message,
    operation: failure.operation,
    stderr: O.some(stripEdges(failure.result.stderr)),
    stdout: O.some(stripEdges(failure.result.stdout))
  })

/** Fails unless the path names a regular file. */
const ensureFile = Effect.fn("Exiftool.ensureFile")(function* (check: {
  readonly fs: FileSystem.FileSystem
  readonly filePath: string
  readonly label: string
  readonly operation: string
}): Effect.fn.Return<void, ExiftoolError> {
  const stat = yield* check.fs
    .stat(check.filePath)
    .pipe(
      Effect.mapError((cause) =>
        ExiftoolError.fromUnknown(check.operation, `Failed to stat ${check.label}: "${check.filePath}"`, { cause })
      )
    )
  if (!FileType.is.File(stat.type)) {
    return yield* ExiftoolError.make({
      message: `Expected ${check.label} to be a file: "${check.filePath}"`,
      operation: check.operation
    })
  }
})

/** The service over one resolved configuration, with its `-config` file written for the life of its scope. */
const makeService = Effect.fn("Exiftool.make")(function* (
  config: ExiftoolConfig
): Effect.fn.Return<
  ExiftoolShape,
  never,
  ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

  const configPath = yield* fs.makeTempFileScoped({ prefix: "beep-exiftool-config-" }).pipe(
    Effect.tap((file) => fs.writeFileString(file, renderBeepQaExiftoolConfig(RenderBeepQaConfigOptions.make({})))),
    Effect.catchTag("PlatformError", (error) =>
      Effect.die(
        ExiftoolConfigDefect.make({ message: `The exiftool -config file could not be written: ${error.message}` })
      )
    )
  )

  const runExiftool = (run: {
    readonly operation: string
    readonly args: ReadonlyArray<string>
  }): Effect.Effect<CommandOutput, ExiftoolError> =>
    Run.collect(
      ChildProcess.make(config.exiftoolPath, run.args, {
        forceKillAfter: Duration.millis(config.forceKillAfterMillis),
        stdin: "ignore",
        stderr: "pipe",
        stdout: "pipe"
      }),
      { maxOutputBytes: exiftoolMaxOutputBytes }
    ).pipe(
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
      Effect.catchTags({
        CommandFailedError: (error) =>
          Effect.fail(ExiftoolError.fromUnknown(run.operation, runFailureMessage, { cause: error.cause })),
        CommandOutputError: (error) =>
          Effect.fail(ExiftoolError.fromUnknown(run.operation, runFailureMessage, { cause: error }))
      })
    )

  const readTags: ExiftoolShape["readTags"] = Effect.fn("Exiftool.readTags")(function* (
    rawRequest: ReadTagsRequest
  ): Effect.fn.Return<ReadTagsResult, ExiftoolError> {
    const request = yield* CheckedReadTagsRequest.decodeUnknownEffect(rawRequest).pipe(
      Effect.mapError((cause) => ExiftoolError.fromUnknown("readTags", "Invalid read-tags request.", { cause }))
    )
    const filePath = path.resolve(request.filePath)
    yield* ensureFile({ fs, filePath, label: "metadata input", operation: "readTags" })

    const args = buildReadTagsArgs(BuildReadTagsArgsOptions.make({ configPath, filePath, numeric: request.numeric }))
    const result = yield* runExiftool({ operation: "readTags", args })
    if (!result.succeeded) {
      return yield* exitFailure({
        command: config.exiftoolPath,
        message: `exiftool could not read tags for "${filePath}".`,
        operation: "readTags",
        result
      })
    }

    const records = yield* RawRecords.decodeEffect(result.stdout).pipe(
      Effect.mapError((cause) =>
        ExiftoolError.fromUnknown("readTags", `Failed to decode exiftool JSON for "${filePath}".`, {
          cause,
          command: config.exiftoolPath,
          stdout: result.stdout
        })
      )
    )
    const raw = A.match(records, {
      onEmpty: (): R.ReadonlyRecord<string, unknown> => R.empty(),
      onNonEmpty: A.headNonEmpty
    })

    return ReadTagsResult.make({ filePath, metadata: metadataFromRaw(raw) })
  })

  const stageAndCommit = Effect.fn("Exiftool.stageAndCommit")(function* (write: {
    readonly operation: string
    readonly filePath: string
    readonly assignments: ReadonlyArray<TagAssignment>
    readonly tempDir: string
  }): Effect.fn.Return<WriteTagsResult, ExiftoolError> {
    const { assignments, filePath, operation } = write
    const outputPath = path.join(write.tempDir, path.basename(filePath))
    const args = buildWriteTagsArgs(
      BuildWriteTagsArgsOptions.make({ assignments, configPath, outputPath, sourcePath: filePath })
    )
    const result = yield* runExiftool({ operation, args })
    if (!result.succeeded) {
      return yield* exitFailure({
        command: config.exiftoolPath,
        message: `exiftool could not write tags into "${filePath}".`,
        operation,
        result
      })
    }

    yield* ensureFile({ fs, filePath: outputPath, label: "staged write output", operation })
    yield* fs.rename(outputPath, filePath).pipe(
      Effect.mapError((cause) =>
        ExiftoolError.fromUnknown(operation, `Failed to commit metadata output: "${filePath}"`, { cause })
      ),
      Effect.uninterruptible
    )

    return WriteTagsResult.make({ filePath, tagsWritten: A.length(assignments) })
  })

  const writeTagsCore = Effect.fn("Exiftool.writeTagsCore")(function* (write: {
    readonly operation: string
    readonly filePath: string
    readonly assignments: ReadonlyArray<TagAssignment>
  }): Effect.fn.Return<WriteTagsResult, ExiftoolError> {
    const { assignments, operation } = write
    const filePath = path.resolve(write.filePath)
    const extensionText = Str.slice(1)(path.extname(filePath))

    if (O.isNone(WritableExtensionText.decodeOption(extensionText))) {
      return yield* ExiftoolError.make({
        message:
          `exiftool cannot write metadata into "${filePath}": extension "${extensionText}" is not writable ` +
          `(writable: ${writableExtensionsText}). For video containers use FFmpeg.writeContainerMetadata from @beep/ffmpeg.`,
        operation
      })
    }

    if (A.isReadonlyArrayEmpty(assignments)) {
      return yield* ExiftoolError.make({
        message: `Expected at least one tag assignment for "${filePath}".`,
        operation
      })
    }

    yield* ensureFile({ fs, filePath, label: "metadata target", operation })

    return yield* Effect.acquireUseRelease(
      fs.makeTempDirectory({ directory: path.dirname(filePath), prefix: ".beep-exiftool-write-" }).pipe(
        Effect.mapError((cause) =>
          ExiftoolError.fromUnknown(operation, `Failed to create temporary write directory next to "${filePath}".`, {
            cause
          })
        )
      ),
      (tempDir) => stageAndCommit({ assignments, filePath, operation, tempDir }),
      (tempDir) =>
        fs
          .remove(tempDir, { recursive: true, force: true })
          .pipe(Effect.ignore({ log: "Debug", message: "The staged exiftool write directory was not removed" }))
    )
  })

  const writeTags: ExiftoolShape["writeTags"] = Effect.fn("Exiftool.writeTags")(function* (
    rawRequest: WriteTagsRequest
  ): Effect.fn.Return<WriteTagsResult, ExiftoolError> {
    const request = yield* CheckedWriteTagsRequest.decodeUnknownEffect(rawRequest).pipe(
      Effect.mapError((cause) => ExiftoolError.fromUnknown("writeTags", "Invalid write-tags request.", { cause }))
    )
    return yield* writeTagsCore({
      assignments: request.assignments,
      filePath: request.filePath,
      operation: "writeTags"
    })
  })

  const writeXmpPacket: ExiftoolShape["writeXmpPacket"] = Effect.fn("Exiftool.writeXmpPacket")(function* (
    rawRequest: WriteXmpPacketRequest
  ): Effect.fn.Return<WriteTagsResult, ExiftoolError> {
    const request = yield* CheckedWriteXmpPacketRequest.decodeUnknownEffect(rawRequest).pipe(
      Effect.mapError((cause) =>
        ExiftoolError.fromUnknown("writeXmpPacket", "Invalid write-XMP-packet request.", { cause })
      )
    )
    return yield* writeTagsCore({
      assignments: provenanceTagAssignments(request.provenance),
      filePath: request.filePath,
      operation: "writeXmpPacket"
    })
  })

  const version: ExiftoolShape["version"] = runExiftool({ operation: "version", args: exiftoolVersionArgs }).pipe(
    Effect.flatMap((result) =>
      result.succeeded
        ? Effect.succeed(stripEdges(result.stdout))
        : Effect.fail(
            exitFailure({
              command: config.exiftoolPath,
              message: "exiftool could not report its version.",
              operation: "version",
              result
            })
          )
    )
  )

  return Exiftool.of({ readTags, version, writeTags, writeXmpPacket })
})

/**
 * The native ExifTool driver service.
 *
 * **Example** (Read a file's tags)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { Exiftool } from "@beep/exiftool/Exiftool"
 * import { ReadTagsRequest } from "@beep/exiftool/ExiftoolModels"
 *
 * const program = Effect.gen(function* () {
 *   const exiftool = yield* Exiftool
 *   return yield* exiftool.readTags(ReadTagsRequest.make({ filePath: "./frame.png" }))
 * })
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category services
 */
export class Exiftool extends Context.Service<Exiftool, ExiftoolShape>()($I.id("Exiftool")) {
  /**
   * Build the native ExifTool service layer.
   *
   * **Details**
   *
   * The layer never probes the exiftool binary when it is built; a missing binary surfaces as an actionable
   * {@link ExiftoolError} on the first call. Each exiftool output stream is captured up to 128 MiB, above the command
   * kit's 16 MiB default, so large `-j` read batches fit; a stream past that bound fails the call as a run failure.
   *
   * **Gotchas**
   *
   * A `forceKillAfterMillis` that is not a positive finite number is refused when the layer is made, not when it is
   * built.
   *
   * **Example** (Make the layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { Exiftool } from "@beep/exiftool/Exiftool"
   *
   * Layer.isLayer(Exiftool.makeLayer({ exiftoolPath: "/usr/bin/exiftool" })) // => true
   * ```
   *
   * @category layers
   */
  static readonly makeLayer = (
    config?: ExiftoolConfigInput.Encoded
  ): Layer.Layer<Exiftool, never, ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path> => {
    const input = ExiftoolConfigInput.make({ ...config })
    return Layer.effect(
      Exiftool,
      makeService(
        ExiftoolConfig.make({ exiftoolPath: input.exiftoolPath, forceKillAfterMillis: input.forceKillAfterMillis })
      )
    )
  }
}
