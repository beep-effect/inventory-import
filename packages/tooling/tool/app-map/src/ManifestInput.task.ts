/**
 * Read the completed recorder output and build the scrub input from the same bytes whose hashes were checked.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex } from "@noble/hashes/utils.js"

import { FileType } from "@beep/schema/FileType"
import { withStatics } from "@beep/schema/SchemaUtils"

import { outsideGit, rawRoot } from "./RawFolder.task.ts"
import { CaptureInput, RecordedStreamKind } from "./Scrub.schema.ts"
import type { Target } from "./Target.schema.ts"
import { CaptureManifest } from "./Target.schema.ts"

const StreamRowFromJson = S.fromJsonString(
  S.Struct({
    kind: RecordedStreamKind,
    url: S.NonEmptyString,
    data: S.String
  })
).pipe(withStatics((codec) => ({ decodeOption: S.decodeOption(codec) })))

const readText = Effect.fn("Map.readCheckedArtifact")(function* (
  entry: CaptureManifest["files"][number]
): Effect.fn.Return<string, string | PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  if ((yield* fs.realPath(entry.path)) !== entry.path || !FileType.is.File((yield* fs.stat(entry.path)).type))
    return yield* Effect.fail("Expected a regular capture artifact at its recorded location.")
  const bytes = yield* fs.readFile(entry.path)
  if (bytesToHex(sha256(bytes)) !== entry.sha256)
    return yield* Effect.fail("Capture artifact SHA-256 differs from the manifest.")
  return yield* Effect.try({
    try: () => new TextDecoder("utf-8", { fatal: true }).decode(bytes),
    catch: () => "Capture artifact is not UTF-8 text."
  })
})

/** The manifest's two artifacts, the HTTP archive and the stream lines; any other set of files fails. */
const capturePair = Effect.fnUntraced(function* (
  files: CaptureManifest["files"]
): Effect.fn.Return<
  { readonly har: CaptureManifest["files"][number]; readonly streams: CaptureManifest["files"][number] },
  string,
  Path.Path
> {
  const paths = yield* Path.Path
  const har = A.findFirst(files, (entry) => paths.basename(entry.path) === "requests.har")
  const streams = A.findFirst(files, (entry) => paths.basename(entry.path) === "streams.jsonl")
  if (files.length !== 2 || O.isNone(har) || O.isNone(streams))
    return yield* Effect.fail("Expected one requests.har and one streams.jsonl in the recorded manifest.")
  return { har: har.value, streams: streams.value }
})

/** The run directory both artifacts share, which must lie strictly inside the target's raw folder. */
const sharedRun = Effect.fnUntraced(function* (input: {
  readonly physicalRoot: string
  readonly har: CaptureManifest["files"][number]
  readonly streams: CaptureManifest["files"][number]
}): Effect.fn.Return<string, string, Path.Path> {
  const paths = yield* Path.Path
  const run = paths.dirname(input.har.path)
  const relative = paths.relative(input.physicalRoot, run)
  if (
    Str.isEmpty(relative) ||
    relative === ".." ||
    Str.startsWith(relative, ".." + paths.sep) ||
    paths.isAbsolute(relative) ||
    paths.dirname(input.streams.path) !== run
  )
    return yield* Effect.fail("The capture artifacts must share a run directory inside the target raw folder.")
  return run
})

/** Fails unless every line of the recorded streams decodes as a stream row; no lines at all pass. */
const checkStreamRows = Effect.fnUntraced(function* (rows: string): Effect.fn.Return<void, string> {
  const lines = Str.trimEnd(rows)
  if (
    Str.isNonEmpty(lines) &&
    !A.every(Str.split(lines, "\n"), (line) => O.isSome(StreamRowFromJson.decodeOption(line)))
  )
    return yield* Effect.fail("Invalid stream JSONL in the recorded capture.")
})

/** Load the completed network recording for a single target with its in-memory secret inventory.
 * @category programs
 */
export const readManifestInput = Effect.fn("Map.readManifestInput")(function* (input: {
  readonly target: Target
  readonly targetDirectory: string
  readonly manifestPath: string
  readonly inventory: string
}): Effect.fn.Return<CaptureInput, string | PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const inventory = yield* CaptureInput.SecretInventoryFromJson.decodeEffect(input.inventory, {
    onExcessProperty: "error"
  }).pipe(Effect.mapError(() => "Expected the session secret inventory on stdin."))
  if (!FileType.is.File((yield* fs.stat(input.manifestPath)).type))
    return yield* Effect.fail("Expected a capture manifest file.")
  const text = yield* fs.readFileString(input.manifestPath)
  const manifest = yield* CaptureManifest.FromJson.decodeEffect(text).pipe(
    Effect.mapError(() => "Invalid capture manifest.")
  )
  if (manifest.target !== input.target.id) return yield* Effect.fail("Capture manifest belongs to another target.")
  const root = yield* rawRoot({ raw: input.target.folders.raw, targetDirectory: input.targetDirectory })
  const physicalRoot = yield* fs.realPath(root)
  const { har, streams } = yield* capturePair(manifest.files)
  const run = yield* sharedRun({ physicalRoot, har, streams })
  yield* outsideGit(run)
  const harText = yield* readText(har)
  const http = yield* CaptureInput.HarFromJson.decodeEffect(harText).pipe(
    Effect.mapError(() => "Invalid HTTP archive.")
  )
  const rows = yield* readText(streams)
  yield* checkStreamRows(rows)
  return CaptureInput.make({ har: http, streams: [rows], secrets: inventory.secrets })
})
