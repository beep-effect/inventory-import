/**
 * JSONL metadata records for items exported by pffexport.
 *
 * **Details**
 *
 * The pffexport engine writes one record per exported item directory, so the folder, message, body and attachment
 * relationships survive into the file-processing manifest tree as data.
 *
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import type * as SchemaAST from "effect/SchemaAST"

import { ArtifactReference } from "@beep/file-processing/Artifact/Artifact"
import { PosixPath } from "@beep/schema/PosixPath"
import { isCodecDataFirst } from "@beep/schema/SchemaUtils/isCodecDataFirst"

import { $I } from "./internal/identity.ts"

/**
 * File-name suffix of the per-archive messages JSONL artifact.
 *
 * **Details**
 *
 * The pffexport engine writes `<source-artifact-id><suffix>` beside the exported target trees under the export root.
 *
 * **Example** (Read the suffix)
 *
 * ```ts
 * import { PFFEXPORT_MESSAGES_SUFFIX } from "@beep/libpff/LibpffMessages"
 *
 * PFFEXPORT_MESSAGES_SUFFIX // => ".messages.jsonl"
 * ```
 *
 * @category constants
 */
export const PFFEXPORT_MESSAGES_SUFFIX = ".messages.jsonl"

/**
 * JSONL-safe pffexport item record preserving folder, message, body, EML, and attachment relationships.
 *
 * **Details**
 *
 * `folderPath` is the item's folder chain relative to its target tree root, `messagePath` locates the item directory
 * relative to the export root (so it also says which target tree the item came from), and `body`, `eml` and
 * `attachments` reference the same child artifacts reported on the archive export result.
 *
 * @see {@link PffexportMessageRecord.Encoded} for fields such as `attachments` and `body`
 * @category models
 */
export class PffexportMessageRecord extends S.Opaque<PffexportMessageRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    attachments: S.Array(ArtifactReference),
    body: S.optionalKey(ArtifactReference),
    eml: S.optionalKey(ArtifactReference),
    folderPath: PosixPath,
    headers: S.Record(S.String, S.String),
    messagePath: PosixPath
  }).pipe(
    $I.annotate("PffexportMessageRecord", {
      description:
        "JSONL-safe pffexport item record preserving folder, message, body, EML, and attachment relationships."
    })
  )
) {
  /**
   * Encode a message record as one JSON line.
   *
   * @category converting
   */
  static readonly encodeJson: {
    /**
     * Data-last: fix the parse options, then encode a record.
     *
     * **Example** (Encode in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as S from "effect/Schema"
     * import * as Str from "effect/String"
     * import { PffexportMessageRecord } from "@beep/libpff/LibpffMessages"
     *
     * const record = Effect.runSync(
     *   S.decodeEffect(PffexportMessageRecord)({
     *     attachments: [],
     *     folderPath: "Top of Personal Folders/Inbox",
     *     headers: {},
     *     messagePath: "mailbox.export/Top of Personal Folders/Inbox/Message00001"
     *   })
     * )
     * const encode = PffexportMessageRecord.encodeJson({ errors: "all" })
     * const json = Effect.runSync(Effect.succeed(record).pipe(Effect.flatMap(encode)))
     * Str.includes("Message00001")(json) // => true
     * ```
     */
    (options?: SchemaAST.ParseOptions): (input: PffexportMessageRecord) => Effect.Effect<string, S.SchemaError>
    /**
     * Data-first: the record and, if wanted, parse options.
     *
     * **Example** (Encode a record)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as S from "effect/Schema"
     * import * as Str from "effect/String"
     * import { PffexportMessageRecord } from "@beep/libpff/LibpffMessages"
     *
     * const record = Effect.runSync(
     *   S.decodeEffect(PffexportMessageRecord)({
     *     attachments: [],
     *     folderPath: "Top of Personal Folders/Inbox",
     *     headers: { Subject: "Quarterly report" },
     *     messagePath: "mailbox.export/Top of Personal Folders/Inbox/Message00001"
     *   })
     * )
     * const json = Effect.runSync(PffexportMessageRecord.encodeJson(record, { errors: "all" }))
     * Str.includes("Quarterly report")(json) // => true
     * ```
     */
    (input: PffexportMessageRecord, options?: SchemaAST.ParseOptions): Effect.Effect<string, S.SchemaError>
  } = dual(isCodecDataFirst, S.encodeUnknownEffect(S.fromJsonString(PffexportMessageRecord)))
}

export declare namespace PffexportMessageRecord {
  /**
   * Encoded representation of {@link PffexportMessageRecord}.
   *
   * @see {@link PffexportMessageRecord} for the schema that checks fields such as `attachments` and `body`
   * @category models
   */
  export interface Encoded {
    readonly attachments: ReadonlyArray<ArtifactReference.Encoded>
    readonly body?: ArtifactReference.Encoded
    readonly eml?: ArtifactReference.Encoded
    readonly folderPath: string
    readonly headers: { readonly [key: string]: string }
    readonly messagePath: string
  }
}

/**
 * Encode a pffexport message record as one JSON line.
 *
 * @category converting
 */
export const encodePffexportMessageRecordJson: {
  /**
   * Data-last: fix the parse options, then encode a record.
   *
   * **Example** (Encode in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   * import * as Str from "effect/String"
   * import { encodePffexportMessageRecordJson, PffexportMessageRecord } from "@beep/libpff/LibpffMessages"
   *
   * const record = Effect.runSync(
   *   S.decodeEffect(PffexportMessageRecord)({
   *     attachments: [],
   *     folderPath: "Inbox",
   *     headers: {},
   *     messagePath: "mailbox.export/Inbox/Message00002"
   *   })
   * )
   * const json = Effect.runSync(Effect.succeed(record).pipe(Effect.flatMap(encodePffexportMessageRecordJson())))
   * Str.includes("Message00002")(json) // => true
   * ```
   */
  (options?: SchemaAST.ParseOptions): (input: PffexportMessageRecord) => Effect.Effect<string, S.SchemaError>
  /**
   * Data-first: the record and, if wanted, parse options.
   *
   * **Example** (Encode a record)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   * import * as Str from "effect/String"
   * import { encodePffexportMessageRecordJson, PffexportMessageRecord } from "@beep/libpff/LibpffMessages"
   *
   * const record = Effect.runSync(
   *   S.decodeEffect(PffexportMessageRecord)({
   *     attachments: [],
   *     folderPath: "Inbox",
   *     headers: {},
   *     messagePath: "mailbox.export/Inbox/Message00003"
   *   })
   * )
   * const json = Effect.runSync(encodePffexportMessageRecordJson(record))
   * Str.includes("Message00003")(json) // => true
   * ```
   */
  (input: PffexportMessageRecord, options?: SchemaAST.ParseOptions): Effect.Effect<string, S.SchemaError>
} = PffexportMessageRecord.encodeJson
