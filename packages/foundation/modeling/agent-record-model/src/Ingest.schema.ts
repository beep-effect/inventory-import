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

/** The issued credential stays redacted until it crosses the transport or the private token file. */
export const WriterToken = S.RedactedFromValue(S.String.check(S.isPattern(/^[a-f0-9]{64}$/))).pipe(
  $I.annotate("WriterToken", { description: "An opaque writer credential" })
)
export type WriterToken = typeof WriterToken.Type
export declare namespace WriterToken {
  export type Encoded = string
}

/** The folder name emitted by capture. */
export const RunName = S.String.check(S.isPattern(/^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z-[0-9a-f]{6}$/)).pipe(
  S.brand("RunName"),
  $I.annotate("RunName", { description: "The name of one capture run" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)
export type RunName = typeof RunName.Type
export declare namespace RunName {
  export type Encoded = string
}

/** The complete set of files a writer can append. */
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
  export type Encoded = string
}

/** The credential digest names this record. Its presence authorizes the enrollment. */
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
  export interface Encoded {
    readonly enrollment: Enrollment.Encoded
    readonly harnesses?: A.NonEmptyReadonlyArray<StoredHarness.Encoded>
    readonly issuedAt: string
  }
}

/** Construct an evidence key from a verified enrollment and the two validated request fields. */
export const evidenceKey = (input: {
  readonly sender: Enrollment
  readonly run: RunName
  readonly file: EvidenceFile
}): ObjectKey => ObjectKey.make(`evidence/${input.sender.person}/${input.sender.machine}/${input.run}/${input.file}`)
