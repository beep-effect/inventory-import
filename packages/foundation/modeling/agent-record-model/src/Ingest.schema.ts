/**
 * Only the authenticated enrollment contributes sender components to an evidence key.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { Harness, StoredHarness } from "./Common.schema.ts"
import { Enrollment, ObjectKey } from "./Evidence.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * An opaque writer credential
 *
 * **Details**
 *
 * The issued credential stays redacted until it crosses the transport or the private token file.
 *
 * @see {@link WriterToken.Encoded} for the writer token supplied as a string
 * @category models
 */
export const WriterToken = S.RedactedFromValue(S.String.check(S.isPattern(/^[a-f0-9]{64}$/))).pipe(
  $I.annotate("WriterToken", { description: "An opaque writer credential" })
)
export type WriterToken = typeof WriterToken.Type
export declare namespace WriterToken {
  /**
   * The encoded form accepted by the `WriterToken` schema.
   *
   * @see {@link WriterToken} for the schema that checks the writer token supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The name of one capture run
 *
 * **Details**
 *
 * The folder name emitted by capture.
 *
 * @see {@link RunName.Encoded} for the run name supplied as a string
 * @category models
 */
export const RunName = S.String.check(S.isPattern(/^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z-[0-9a-f]{6}$/)).pipe(
  S.brand("RunName"),
  $I.annotate("RunName", { description: "The name of one capture run" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)
export type RunName = typeof RunName.Type
export declare namespace RunName {
  /**
   * The encoded form accepted by the `RunName` schema.
   *
   * @see {@link RunName} for the schema that checks the run name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * An evidence file within a run
 *
 * **Details**
 *
 * The complete set of files a writer can append.
 *
 * @see {@link EvidenceFile.Encoded} for the evidence file supplied as a string
 * @category models
 */
export const EvidenceFile = S.String.check(
  S.isPattern(/^(?:manifest\.json|receipts\.json|segments\/[a-f0-9]{64}\.seg)$/)
).pipe(
  S.brand("EvidenceFile"),
  $I.annotate("EvidenceFile", { description: "An evidence file within a run" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)
export type EvidenceFile = typeof EvidenceFile.Type
export declare namespace EvidenceFile {
  /**
   * The encoded form accepted by the `EvidenceFile` schema.
   *
   * @see {@link EvidenceFile} for the schema that checks the evidence file supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A writer credential's active grant
 *
 * **Details**
 *
 * The credential digest names this record. Its presence authorizes the enrollment.
 *
 * @see {@link WriterGrant.Encoded} for fields such as `enrollment` and `harnesses`
 * @category models
 */
export class WriterGrant extends S.Opaque<WriterGrant, { readonly brand: unique symbol }>()(
  S.Struct({
    enrollment: Enrollment.pipe(S.annotateKey({ description: "The identity and repositories authorized to send" })),
    harnesses: S.NonEmptyArray(StoredHarness).pipe(
      S.annotateKey({ description: "The harnesses this machine enrolled" }),
      S.withDecodingDefaultTypeKey(Effect.succeed([Harness.Enum.ClaudeCode] as const))
    ),
    issuedAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the Worker issued this credential" }))
  }).pipe($I.annotate("WriterGrant", { description: "A writer credential's active grant" }))
) {
  static readonly FromJson = S.fromJsonString(WriterGrant).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}
export declare namespace WriterGrant {
  /**
   * The encoded form accepted by the `WriterGrant` schema, with `enrollment`, `harnesses`, `issuedAt`.
   *
   * @see {@link WriterGrant} for the schema that checks fields such as `enrollment` and `harnesses`
   * @category models
   */
  export interface Encoded {
    readonly enrollment: Enrollment.Encoded
    readonly harnesses?: A.NonEmptyReadonlyArray<StoredHarness.Encoded>
    readonly issuedAt: string
  }
}

/** Construct an evidence key from a verified enrollment and the two validated request fields.
 *
 * @category constructors
 */
export const evidenceKey = (input: {
  readonly sender: Enrollment
  readonly run: RunName
  readonly file: EvidenceFile
}): ObjectKey => ObjectKey.make(`evidence/${input.sender.person}/${input.sender.machine}/${input.run}/${input.file}`)
