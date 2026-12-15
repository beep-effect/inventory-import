/**
 * JSON and JSONL encoders for file-processing manifests.
 *
 * **Details**
 *
 * Each encoder writes one JSON document (run.json, coverage.json) or one JSONL line (sources.jsonl, failures.jsonl,
 * the child artifact files) through the `FromJson` codec of its schema. Each is dual: call it with the value, or with
 * parse options only to get an encoder for a pipe.
 *
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import type * as S from "effect/Schema"
import type * as SchemaAST from "effect/SchemaAST"

import { isCodecDataFirst } from "@beep/schema/SchemaUtils/isCodecDataFirst"

import {
  ChildArtifactRecord,
  FileProcessingCoverageSummary,
  FileProcessingFailureRecord,
  ProcessRunManifest,
  SourceProcessingRecord
} from "./ExtractionManifest.schema.ts"

/**
 * Encode a run manifest as the JSON text of run.json.
 *
 * @category converting
 */
export const encodeProcessRunManifestJson: {
  /**
   * Data-last: fix the parse options, then encode a manifest.
   *
   * **Example** (Encode in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as R from "effect/Record"
   * import * as Str from "effect/String"
   * import { OperationId } from "@beep/file-processing/Artifact/Artifact"
   * import { encodeProcessRunManifestJson } from "@beep/file-processing/Extraction/ExtractionCodec"
   * import {
   *   FileProcessingCoverageSummary,
   *   ProcessRunManifest
   * } from "@beep/file-processing/Extraction/ExtractionManifest"
   * import { FileFormatFamily } from "@beep/file-processing/Strategy/Strategy"
   *
   * const counts = { Failed: 0, Skipped: 0, Succeeded: 0 }
   * const manifest = ProcessRunManifest.make({
   *   coverage: FileProcessingCoverageSummary.make({
   *     byFormat: R.fromIterableWith(FileFormatFamily.literals, (format) => [format, counts]),
   *     failedCount: 0,
   *     skippedCount: 0,
   *     sourceCount: 0,
   *     succeededCount: 0,
   *     textArtifactCount: 0
   *   }),
   *   engine: "beep-test",
   *   manifestVersion: "beep.file-processing.run.v1",
   *   outputRoot: ".",
   *   runId: Effect.runSync(
   *     OperationId.decodeUnknownEffect("operation:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855")
   *   ),
   *   sourceRootLabel: "input",
   *   strategies: []
   * })
   * const json = Effect.runSync(Effect.succeed(manifest).pipe(Effect.flatMap(encodeProcessRunManifestJson())))
   * Str.includes('"outputRoot":"."')(json) // => true
   * ```
   */
  (options?: SchemaAST.ParseOptions): (input: ProcessRunManifest) => Effect.Effect<string, S.SchemaError>
  /**
   * Data-first: the manifest and, if wanted, parse options.
   *
   * **Example** (Encode a manifest)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as R from "effect/Record"
   * import * as Str from "effect/String"
   * import { OperationId } from "@beep/file-processing/Artifact/Artifact"
   * import { encodeProcessRunManifestJson } from "@beep/file-processing/Extraction/ExtractionCodec"
   * import {
   *   FileProcessingCoverageSummary,
   *   ProcessRunManifest
   * } from "@beep/file-processing/Extraction/ExtractionManifest"
   * import { FileFormatFamily } from "@beep/file-processing/Strategy/Strategy"
   *
   * const counts = { Failed: 0, Skipped: 0, Succeeded: 0 }
   * const manifest = ProcessRunManifest.make({
   *   coverage: FileProcessingCoverageSummary.make({
   *     byFormat: R.fromIterableWith(FileFormatFamily.literals, (format) => [format, counts]),
   *     failedCount: 0,
   *     skippedCount: 0,
   *     sourceCount: 0,
   *     succeededCount: 0,
   *     textArtifactCount: 0
   *   }),
   *   engine: "beep-test",
   *   manifestVersion: "beep.file-processing.run.v1",
   *   outputRoot: ".",
   *   runId: Effect.runSync(
   *     OperationId.decodeUnknownEffect("operation:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855")
   *   ),
   *   sourceRootLabel: "input",
   *   strategies: []
   * })
   * Str.includes('"manifestVersion":"beep.file-processing.run.v1"')(
   *   Effect.runSync(encodeProcessRunManifestJson(manifest))
   * ) // => true
   * ```
   */
  (input: ProcessRunManifest, options?: SchemaAST.ParseOptions): Effect.Effect<string, S.SchemaError>
} = dual(isCodecDataFirst, ProcessRunManifest.FromJson.encodeUnknownEffect)

/**
 * Encode a coverage summary as the JSON text of coverage.json.
 *
 * @category converting
 */
export const encodeFileProcessingCoverageSummaryJson: {
  /**
   * Data-last: fix the parse options, then encode a summary.
   *
   * **Example** (Encode in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as R from "effect/Record"
   * import * as Str from "effect/String"
   * import { encodeFileProcessingCoverageSummaryJson } from "@beep/file-processing/Extraction/ExtractionCodec"
   * import { FileProcessingCoverageSummary } from "@beep/file-processing/Extraction/ExtractionManifest"
   * import { FileFormatFamily } from "@beep/file-processing/Strategy/Strategy"
   *
   * const counts = { Failed: 0, Skipped: 0, Succeeded: 0 }
   * const summary = FileProcessingCoverageSummary.make({
   *   byFormat: R.fromIterableWith(FileFormatFamily.literals, (format) => [format, counts]),
   *   failedCount: 0,
   *   skippedCount: 0,
   *   sourceCount: 0,
   *   succeededCount: 0,
   *   textArtifactCount: 0
   * })
   * const json = Effect.runSync(Effect.succeed(summary).pipe(Effect.flatMap(encodeFileProcessingCoverageSummaryJson())))
   * Str.includes('"sourceCount":0')(json) // => true
   * ```
   */
  (options?: SchemaAST.ParseOptions): (input: FileProcessingCoverageSummary) => Effect.Effect<string, S.SchemaError>
  /**
   * Data-first: the summary and, if wanted, parse options.
   *
   * **Example** (Encode a summary)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as R from "effect/Record"
   * import * as Str from "effect/String"
   * import { encodeFileProcessingCoverageSummaryJson } from "@beep/file-processing/Extraction/ExtractionCodec"
   * import { FileProcessingCoverageSummary } from "@beep/file-processing/Extraction/ExtractionManifest"
   * import { FileFormatFamily } from "@beep/file-processing/Strategy/Strategy"
   *
   * const counts = { Failed: 0, Skipped: 0, Succeeded: 0 }
   * const summary = FileProcessingCoverageSummary.make({
   *   byFormat: R.fromIterableWith(FileFormatFamily.literals, (format) => [format, counts]),
   *   failedCount: 0,
   *   skippedCount: 0,
   *   sourceCount: 0,
   *   succeededCount: 0,
   *   textArtifactCount: 0
   * })
   * Str.includes('"textArtifactCount":0')(Effect.runSync(encodeFileProcessingCoverageSummaryJson(summary))) // => true
   * ```
   */
  (input: FileProcessingCoverageSummary, options?: SchemaAST.ParseOptions): Effect.Effect<string, S.SchemaError>
} = dual(isCodecDataFirst, FileProcessingCoverageSummary.FromJson.encodeUnknownEffect)

/**
 * Encode a source processing record as one line of sources.jsonl.
 *
 * @category converting
 */
export const encodeSourceProcessingRecordJson: {
  /**
   * Data-last: fix the parse options, then encode a record.
   *
   * **Example** (Encode in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Str from "effect/String"
   * import { encodeSourceProcessingRecordJson } from "@beep/file-processing/Extraction/ExtractionCodec"
   * import { SourceProcessingRecord } from "@beep/file-processing/Extraction/ExtractionManifest"
   *
   * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
   * const line = JSON.stringify({
   *   artifactId: `artifact:${hex}`,
   *   digest: `sha256:${hex}`,
   *   format: "PlainText",
   *   operationId: `operation:${hex}`,
   *   relativePath: "note.txt",
   *   sizeBytes: 4,
   *   status: "Succeeded"
   * })
   * const json = Effect.runSync(
   *   SourceProcessingRecord.FromJson.decodeUnknownEffect(line).pipe(Effect.flatMap(encodeSourceProcessingRecordJson()))
   * )
   * Str.includes('"status":"Succeeded"')(json) // => true
   * ```
   */
  (options?: SchemaAST.ParseOptions): (input: SourceProcessingRecord) => Effect.Effect<string, S.SchemaError>
  /**
   * Data-first: the record and, if wanted, parse options.
   *
   * **Example** (Encode a record)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Str from "effect/String"
   * import { encodeSourceProcessingRecordJson } from "@beep/file-processing/Extraction/ExtractionCodec"
   * import { SourceProcessingRecord } from "@beep/file-processing/Extraction/ExtractionManifest"
   *
   * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
   * const line = JSON.stringify({
   *   artifactId: `artifact:${hex}`,
   *   digest: `sha256:${hex}`,
   *   format: "Xls",
   *   operationId: `operation:${hex}`,
   *   relativePath: "table.xls",
   *   sizeBytes: 64,
   *   skipReason: "FormatOutOfScope",
   *   status: "Skipped"
   * })
   * const record = Effect.runSync(SourceProcessingRecord.FromJson.decodeUnknownEffect(line))
   * Str.includes('"skipReason":"FormatOutOfScope"')(Effect.runSync(encodeSourceProcessingRecordJson(record))) // => true
   * ```
   */
  (input: SourceProcessingRecord, options?: SchemaAST.ParseOptions): Effect.Effect<string, S.SchemaError>
} = dual(isCodecDataFirst, SourceProcessingRecord.FromJson.encodeUnknownEffect)

/**
 * Encode a failure record as one line of failures.jsonl.
 *
 * @category converting
 */
export const encodeFileProcessingFailureRecordJson: {
  /**
   * Data-last: fix the parse options, then encode a record.
   *
   * **Example** (Encode in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Str from "effect/String"
   * import { encodeFileProcessingFailureRecordJson } from "@beep/file-processing/Extraction/ExtractionCodec"
   * import { FileProcessingFailureRecord } from "@beep/file-processing/Extraction/ExtractionManifest"
   *
   * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
   * const line = JSON.stringify({
   *   artifactId: `artifact:${hex}`,
   *   format: "Xls",
   *   message: "XLS is classified but extraction is deferred in V1.",
   *   operationId: `operation:${hex}`,
   *   reason: "FormatOutOfScope",
   *   relativePath: "table.xls",
   *   status: "Skipped"
   * })
   * const json = Effect.runSync(
   *   FileProcessingFailureRecord.FromJson.decodeUnknownEffect(line).pipe(
   *     Effect.flatMap(encodeFileProcessingFailureRecordJson())
   *   )
   * )
   * Str.includes('"status":"Skipped"')(json) // => true
   * ```
   */
  (options?: SchemaAST.ParseOptions): (input: FileProcessingFailureRecord) => Effect.Effect<string, S.SchemaError>
  /**
   * Data-first: the record and, if wanted, parse options.
   *
   * **Example** (Encode a record)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Str from "effect/String"
   * import { encodeFileProcessingFailureRecordJson } from "@beep/file-processing/Extraction/ExtractionCodec"
   * import { FileProcessingFailureRecord } from "@beep/file-processing/Extraction/ExtractionManifest"
   *
   * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
   * const line = JSON.stringify({
   *   artifactId: `artifact:${hex}`,
   *   message: "No engine could classify the source.",
   *   operationId: `operation:${hex}`,
   *   reason: "UnsupportedFileFormat",
   *   relativePath: "mystery.bin",
   *   status: "Failed"
   * })
   * const record = Effect.runSync(FileProcessingFailureRecord.FromJson.decodeUnknownEffect(line))
   * Str.includes('"reason":"UnsupportedFileFormat"')(Effect.runSync(encodeFileProcessingFailureRecordJson(record))) // => true
   * ```
   */
  (input: FileProcessingFailureRecord, options?: SchemaAST.ParseOptions): Effect.Effect<string, S.SchemaError>
} = dual(isCodecDataFirst, FileProcessingFailureRecord.FromJson.encodeUnknownEffect)

/**
 * Encode a child artifact record as one line of the child artifact file of its source.
 *
 * @category converting
 */
export const encodeChildArtifactRecordJson: {
  /**
   * Data-last: fix the parse options, then encode a record.
   *
   * **Example** (Encode in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Str from "effect/String"
   * import { encodeChildArtifactRecordJson } from "@beep/file-processing/Extraction/ExtractionCodec"
   * import { ChildArtifactRecord } from "@beep/file-processing/Extraction/ExtractionManifest"
   *
   * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
   * const line = JSON.stringify({
   *   child: { id: `artifact:${hex}`, relativePath: "children/message.txt" },
   *   sourceArtifactId: `artifact:${hex}`
   * })
   * const json = Effect.runSync(
   *   ChildArtifactRecord.FromJson.decodeUnknownEffect(line).pipe(Effect.flatMap(encodeChildArtifactRecordJson()))
   * )
   * Str.includes("children/message.txt")(json) // => true
   * ```
   */
  (options?: SchemaAST.ParseOptions): (input: ChildArtifactRecord) => Effect.Effect<string, S.SchemaError>
  /**
   * Data-first: the record and, if wanted, parse options.
   *
   * **Example** (Encode a record)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Str from "effect/String"
   * import { encodeChildArtifactRecordJson } from "@beep/file-processing/Extraction/ExtractionCodec"
   * import { ChildArtifactRecord } from "@beep/file-processing/Extraction/ExtractionManifest"
   *
   * const hex = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
   * const line = JSON.stringify({
   *   child: { id: `artifact:${hex}`, relativePath: "children/note.txt", sizeBytes: 12 },
   *   sourceArtifactId: `artifact:${hex}`
   * })
   * const record = Effect.runSync(ChildArtifactRecord.FromJson.decodeUnknownEffect(line))
   * Str.includes('"sizeBytes":12')(Effect.runSync(encodeChildArtifactRecordJson(record))) // => true
   * ```
   */
  (input: ChildArtifactRecord, options?: SchemaAST.ParseOptions): Effect.Effect<string, S.SchemaError>
} = dual(isCodecDataFirst, ChildArtifactRecord.FromJson.encodeUnknownEffect)
