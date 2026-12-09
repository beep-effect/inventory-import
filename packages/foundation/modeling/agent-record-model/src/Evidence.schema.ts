/**
 * The Evidence layer, the only layer that is the record: a source (one harness's store on one machine) and how it is
 * captured, a captured segment of its bytes, a manifest for each upload, a receipt for each source on each run, and a
 * tombstone for what was erased. Every other layer is rebuilt from these.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { GitHubLogin, MachineName, RepositoryName, Sha256, StoredHarness, Writer } from "./Common.schema.ts"
import { $I } from "./internal/identity.ts"
import { storedTag } from "./internal/storedTag.ts"

const CaptureKind = LiteralKit(["AppendOnly", "Rewritten", "SqliteChanges"]).pipe(
  $I.annotate("CaptureKind", { description: "How a source's store is captured" })
)

/**
 * A file appended to, captured by byte offset
 *
 * **Details**
 *
 * A file the harness only ever appends to, captured by byte offset: a session transcript.
 *
 * @category models
 */
export class AppendOnly extends S.Opaque<AppendOnly, { readonly brand: unique symbol }>()(
  S.Struct({ kind: storedTag(CaptureKind.Enum.AppendOnly)("appendOnly") }).pipe(
    $I.annotate("AppendOnly", { description: "A file appended to, captured by byte offset" })
  )
) {}

export declare namespace AppendOnly {
  /**
   * `AppendOnly` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "AppendOnly" | "appendOnly"
  }
}

/**
 * A file rewritten whole, captured when its hash changes
 *
 * **Details**
 *
 * A file the harness rewrites whole, captured whole when its hash changes: a workflow's state file.
 *
 * @category models
 */
export class Rewritten extends S.Opaque<Rewritten, { readonly brand: unique symbol }>()(
  S.Struct({ kind: storedTag(CaptureKind.Enum.Rewritten)("rewritten") }).pipe(
    $I.annotate("Rewritten", { description: "A file rewritten whole, captured when its hash changes" })
  )
) {}

export declare namespace Rewritten {
  /**
   * `Rewritten` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Rewritten" | "rewritten"
  }
}

/**
 * A SQLite store, captured by its change column
 *
 * **Details**
 *
 * A SQLite store, captured by the rows whose change column moved past the last capture.
 *
 * @category models
 */
export class SqliteChanges extends S.Opaque<SqliteChanges, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: storedTag(CaptureKind.Enum.SqliteChanges)("sqliteChanges"),
    table: S.NonEmptyString.pipe(S.annotateKey({ description: "The table read" })),
    column: S.NonEmptyString.pipe(S.annotateKey({ description: "The column that grows with each change" }))
  }).pipe($I.annotate("SqliteChanges", { description: "A SQLite store, captured by its change column" }))
) {}

export declare namespace SqliteChanges {
  /**
   * `SqliteChanges` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "SqliteChanges" | "sqliteChanges"
    readonly table: string
    readonly column: string
  }
}

/**
 * How a source's store is captured
 *
 * **Details**
 *
 * How a source's store is captured, declared by the source.
 *
 * @category models
 */
export const CaptureMethod = CaptureKind.mapMembers(() => Tuple.make(AppendOnly, Rewritten, SqliteChanges)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("CaptureMethod", { description: "How a source's store is captured" })
)
export type CaptureMethod = typeof CaptureMethod.Type
export declare namespace CaptureMethod {
  /**
   * The encoded form accepted by the `CaptureMethod` schema.
   *
   * @category models
   */
  export type Encoded = AppendOnly.Encoded | Rewritten.Encoded | SqliteChanges.Encoded
}

/**
 * One harness's store on one machine
 *
 * **Details**
 *
 * A source: one harness's store on one machine, for one enrolled repository, and how it is captured.
 *
 * @category models
 */
export class Source extends S.Opaque<Source, { readonly brand: unique symbol }>()(
  S.Struct({
    harness: StoredHarness.pipe(S.annotateKey({ description: "The harness whose store this is" })),
    repository: RepositoryName.pipe(S.annotateKey({ description: "The enrolled repository its sessions worked in" })),
    root: S.NonEmptyString.pipe(S.annotateKey({ description: "Where the store sits on the machine" })),
    capture: CaptureMethod.pipe(S.annotateKey({ description: "How the store is captured" }))
  }).pipe($I.annotate("Source", { description: "One harness's store on one machine" }))
) {}

export declare namespace Source {
  /**
   * `Source` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly harness: StoredHarness.Encoded
    readonly repository: string
    readonly root: string
    readonly capture: CaptureMethod.Encoded
  }
}

const CursorKind = LiteralKit(["Bytes", "Whole", "Changes"]).pipe(
  $I.annotate("CursorKind", { description: "Which part of a file a segment holds" })
)

/**
 * A range of bytes of an append-only file
 *
 * **Details**
 *
 * The bytes from one offset up to another of an append-only file.
 *
 * @category models
 */
export class ByteRange extends S.Opaque<ByteRange, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: storedTag(CursorKind.Enum.Bytes)("bytes"),
    from: S.Natural.pipe(S.annotateKey({ description: "The first byte, counted from 0" })),
    to: S.Natural.pipe(S.annotateKey({ description: "The byte after the last one" }))
  }).pipe($I.annotate("ByteRange", { description: "A range of bytes of an append-only file" }))
) {}

export declare namespace ByteRange {
  /**
   * `ByteRange` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Bytes" | "bytes"
    readonly from: number
    readonly to: number
  }
}

/**
 * A file captured whole
 *
 * @category models
 */
export class WholeFile extends S.Opaque<WholeFile, { readonly brand: unique symbol }>()(
  S.Struct({ kind: storedTag(CursorKind.Enum.Whole)("whole") }).pipe(
    $I.annotate("WholeFile", { description: "A file captured whole" })
  )
) {}

export declare namespace WholeFile {
  /**
   * `WholeFile` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Whole" | "whole"
  }
}

/**
 * The rows changed between two values of a change column
 *
 * **Details**
 *
 * The rows of a SQLite store whose change column lies past one value up to another.
 *
 * @category models
 */
export class ChangeRange extends S.Opaque<ChangeRange, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: storedTag(CursorKind.Enum.Changes)("changes"),
    after: S.Natural.pipe(S.annotateKey({ description: "The last change already captured" })),
    through: S.Natural.pipe(S.annotateKey({ description: "The last change in this segment" }))
  }).pipe($I.annotate("ChangeRange", { description: "The rows changed between two values of a change column" }))
) {}

export declare namespace ChangeRange {
  /**
   * `ChangeRange` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Changes" | "changes"
    readonly after: number
    readonly through: number
  }
}

/**
 * Which part of a source's file a segment holds
 *
 * @category models
 */
export const Cursor = CursorKind.mapMembers(() => Tuple.make(ByteRange, WholeFile, ChangeRange)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("Cursor", { description: "Which part of a source's file a segment holds" })
)
export type Cursor = typeof Cursor.Type
export declare namespace Cursor {
  /**
   * The encoded form accepted by the `Cursor` schema.
   *
   * @category models
   */
  export type Encoded = ByteRange.Encoded | WholeFile.Encoded | ChangeRange.Encoded
}

/**
 * A captured segment of a harness's own bytes
 *
 * **Details**
 *
 * A captured segment: the harness's own bytes of one file, after redaction, named by their hash.
 *
 * @category models
 */
export class Segment extends S.Opaque<Segment, { readonly brand: unique symbol }>()(
  S.Struct({
    source: Source.pipe(S.annotateKey({ description: "The source the bytes came from" })),
    writer: Writer.pipe(S.annotateKey({ description: "Who captured them" })),
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The file, relative to the source's root" })),
    cursor: Cursor.pipe(S.annotateKey({ description: "Which part of the file" })),
    sha256: Sha256.pipe(S.annotateKey({ description: "The hash of the bytes kept, after redaction" })),
    size: S.ByteSizeFromNumber.pipe(S.annotateKey({ description: "How many bytes were kept" })),
    capturedAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When they were captured" }))
  }).pipe($I.annotate("Segment", { description: "A captured segment of a harness's own bytes" }))
) {
  static readonly decodeEffect = S.decodeEffect(Segment)
  static readonly equivalence = S.toEquivalence(Segment)
}

export declare namespace Segment {
  /**
   * `Segment` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly source: Source.Encoded
    readonly writer: Writer.Encoded
    readonly file: string
    readonly cursor: Cursor.Encoded
    readonly sha256: string
    readonly size: number
    readonly capturedAt: string
  }
}

/**
 * A kind of secret the redactor replaces
 *
 * **Details**
 *
 * The kinds of secret the redactor replaces, each its own typed placeholder: a known format, a high-entropy string,
 * or a value the machine holds as a secret.
 *
 * @category models
 */
export const SecretKind = LiteralKit([
  "AnthropicKey",
  "OpenAiKey",
  "GitHubToken",
  "AwsAccessKey",
  "SlackToken",
  "OnePasswordToken",
  "PrivateKey",
  "Jwt",
  "HighEntropy",
  "MachineSecret"
]).pipe($I.annotate("SecretKind", { description: "A kind of secret the redactor replaces" }))
export type SecretKind = typeof SecretKind.Type
export declare namespace SecretKind {
  /**
   * The encoded form accepted by the `SecretKind` schema.
   *
   * @category models
   */
  export type Encoded = SecretKind
}

const earlierSecretKindWords = [
  "anthropicKey",
  "openaiKey",
  "githubToken",
  "awsAccessKey",
  "slackToken",
  "onePasswordToken",
  "privateKey",
  "jwt",
  "highEntropy",
  "machineSecret"
] as const
type StoredSecretKindWord = SecretKind | (typeof earlierSecretKindWords)[number]
// literal-case: redaction kinds in immutable manifests written before the rename
const EarlierSecretKind = S.Literals(earlierSecretKindWords).transform([
  "AnthropicKey",
  "OpenAiKey",
  "GitHubToken",
  "AwsAccessKey",
  "SlackToken",
  "OnePasswordToken",
  "PrivateKey",
  "Jwt",
  "HighEntropy",
  "MachineSecret"
])
const StoredSecretKind = S.Union([SecretKind, EarlierSecretKind])

/**
 * How many secrets of one kind were replaced
 *
 * **Details**
 *
 * How many secrets of one kind the redactor replaced.
 *
 * @category models
 */
export class RedactionCount extends S.Opaque<RedactionCount, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: StoredSecretKind.pipe(S.annotateKey({ description: "The kind of secret" })),
    count: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(S.annotateKey({ description: "How many were replaced" }))
  }).pipe($I.annotate("RedactionCount", { description: "How many secrets of one kind were replaced" }))
) {}

export declare namespace RedactionCount {
  /**
   * `RedactionCount` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: StoredSecretKindWord
    readonly count: number
  }
}

/**
 * A manifest for one upload
 *
 * **Details**
 *
 * A manifest for one upload: its segments and how many secrets of each kind were replaced in them.
 *
 * @category models
 */
export class Manifest extends S.Opaque<Manifest, { readonly brand: unique symbol }>()(
  S.Struct({
    writer: Writer.pipe(S.annotateKey({ description: "Who sent the upload" })),
    createdAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the upload was put together" })),
    segments: S.NonEmptyArray(Segment).pipe(S.annotateKey({ description: "The segments the upload carries" })),
    redactions: S.Array(RedactionCount).pipe(
      S.annotateKey({ description: "The secrets replaced, by kind; a kind not listed had none" })
    )
  }).pipe($I.annotate("Manifest", { description: "A manifest for one upload" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(Manifest)
  static readonly encodeEffect = S.encodeEffect(Manifest)
  static readonly equivalence = S.toEquivalence(Manifest)
  static readonly FromJson = S.fromJsonString(Manifest).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace Manifest {
  /**
   * `Manifest` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly writer: Writer.Encoded
    readonly createdAt: string
    readonly segments: A.NonEmptyReadonlyArray<Segment.Encoded>
    readonly redactions: ReadonlyArray<RedactionCount.Encoded>
  }
}

const CoverageKind = LiteralKit(["Covered", "Idle", "Unparsed", "Absent"]).pipe(
  $I.annotate("CoverageKind", { description: "What a run found at a source" })
)

/**
 * The run captured new bytes
 *
 * **Details**
 *
 * The run captured new bytes from the source.
 *
 * @category models
 */
export class Covered extends S.Opaque<Covered, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: storedTag(CoverageKind.Enum.Covered)("covered"),
    segments: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(S.annotateKey({ description: "Segments written" })),
    size: S.ByteSizeFromNumber.pipe(S.annotateKey({ description: "Bytes kept, after redaction" }))
  }).pipe($I.annotate("Covered", { description: "The run captured new bytes" }))
) {}

export declare namespace Covered {
  /**
   * `Covered` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Covered" | "covered"
    readonly segments: number
    readonly size: number
  }
}

/**
 * The source held nothing new
 *
 * **Details**
 *
 * The source was read and held nothing new: silence that was looked at, not assumed.
 *
 * @category models
 */
export class Idle extends S.Opaque<Idle, { readonly brand: unique symbol }>()(
  S.Struct({ kind: storedTag(CoverageKind.Enum.Idle)("idle") }).pipe(
    $I.annotate("Idle", { description: "The source held nothing new" })
  )
) {}

export declare namespace Idle {
  /**
   * `Idle` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Idle" | "idle"
  }
}

/**
 * The source could not be read
 *
 * **Details**
 *
 * The source was there and could not be read, with the reason in words.
 *
 * @category models
 */
export class Unparsed extends S.Opaque<Unparsed, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: storedTag(CoverageKind.Enum.Unparsed)("unparsed"),
    reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why it could not be read" }))
  }).pipe($I.annotate("Unparsed", { description: "The source could not be read" }))
) {}

export declare namespace Unparsed {
  /**
   * `Unparsed` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Unparsed" | "unparsed"
    readonly reason: string
  }
}

/**
 * The source was not on the machine
 *
 * @category models
 */
export class Absent extends S.Opaque<Absent, { readonly brand: unique symbol }>()(
  S.Struct({ kind: storedTag(CoverageKind.Enum.Absent)("absent") }).pipe(
    $I.annotate("Absent", { description: "The source was not on the machine" })
  )
) {}

export declare namespace Absent {
  /**
   * `Absent` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Absent" | "absent"
  }
}

/**
 * What one run found at one source
 *
 * @category models
 */
export const Coverage = CoverageKind.mapMembers(() => Tuple.make(Covered, Idle, Unparsed, Absent)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("Coverage", { description: "What one run found at one source" })
)
export type Coverage = typeof Coverage.Type
export declare namespace Coverage {
  /**
   * The encoded form accepted by the `Coverage` schema.
   *
   * @category models
   */
  export type Encoded = Covered.Encoded | Idle.Encoded | Unparsed.Encoded | Absent.Encoded
}

/**
 * What one collector run found at one source
 *
 * **Details**
 *
 * A receipt: what one collector run found at one source. Every run writes one for every source, so silence is never
 * read as zero.
 *
 * @category models
 */
export class Receipt extends S.Opaque<Receipt, { readonly brand: unique symbol }>()(
  S.Struct({
    source: Source.pipe(S.annotateKey({ description: "The source looked at" })),
    writer: Writer.pipe(S.annotateKey({ description: "Who ran the collector" })),
    ranAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the run looked" })),
    coverage: Coverage.pipe(S.annotateKey({ description: "What it found" }))
  }).pipe($I.annotate("Receipt", { description: "What one collector run found at one source" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(Receipt)
  static readonly encodeEffect = S.encodeEffect(Receipt)

  static readonly Collection = S.Array(Receipt).pipe(
    withStatics((collection) => ({
      FromJson: S.fromJsonString(collection).pipe(
        withStatics((codec) => ({
          decodeEffect: S.decodeEffect(codec),
          encodeEffect: S.encodeEffect(codec)
        }))
      )
    }))
  )
}

export declare namespace Receipt {
  /**
   * `Receipt` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly source: Source.Encoded
    readonly writer: Writer.Encoded
    readonly ranAt: string
    readonly coverage: Coverage.Encoded
  }
}

const ErasedKind = LiteralKit(["Session", "Secret"]).pipe(
  $I.annotate("ErasedKind", { description: "What an erase removed" })
)

/**
 * The stamped owner of an evidence object
 *
 * **Details**
 *
 * The authenticated person and machine stamped on an evidence object key.
 *
 * @category models
 */
export class EvidenceSender extends S.Opaque<EvidenceSender, { readonly brand: unique symbol }>()(
  S.Struct({
    person: GitHubLogin.pipe(S.annotateKey({ description: "The person stamped by the Worker" })),
    machine: MachineName.pipe(S.annotateKey({ description: "The machine stamped by the Worker" }))
  }).pipe($I.annotate("EvidenceSender", { description: "The stamped owner of an evidence object" }))
) {
  static readonly decodeEffect = S.decodeEffect(EvidenceSender)
  static readonly equivalence = S.toEquivalence(EvidenceSender)
}

export declare namespace EvidenceSender {
  /**
   * The person and machine names recorded for an evidence sender in stored data.
   *
   * @category models
   */
  export interface Encoded {
    readonly person: string
    readonly machine: string
  }
}

/**
 * A whole session erased
 *
 * **Details**
 *
 * A whole session, named by its harness and the harness's own id.
 *
 * @category models
 */
export class ErasedSession extends S.Opaque<ErasedSession, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: storedTag(ErasedKind.Enum.Session)("session"),
    harness: StoredHarness.pipe(S.annotateKey({ description: "The harness of the session" })),
    sender: S.optionalKey(EvidenceSender).pipe(
      S.annotateKey({ description: "The selected sender, absent on older tombstones" })
    ),
    sessionId: S.NonEmptyString.pipe(S.annotateKey({ description: "The harness's own id of the session" }))
  }).pipe($I.annotate("ErasedSession", { description: "A whole session erased" }))
) {}

export declare namespace ErasedSession {
  /**
   * `ErasedSession` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Session" | "session"
    readonly harness: StoredHarness.Encoded
    readonly sender?: EvidenceSender.Encoded
    readonly sessionId: string
  }
}

/**
 * A secret erased, named by its fingerprint
 *
 * **Details**
 *
 * A secret, named by its fingerprint and never by its value.
 *
 * @category models
 */
export class ErasedSecret extends S.Opaque<ErasedSecret, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: storedTag(ErasedKind.Enum.Secret)("secret"),
    fingerprint: Sha256.pipe(S.annotateKey({ description: "The SHA-256 of the secret's value" }))
  }).pipe($I.annotate("ErasedSecret", { description: "A secret erased, named by its fingerprint" }))
) {}

export declare namespace ErasedSecret {
  /**
   * `ErasedSecret` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Secret" | "secret"
    readonly fingerprint: string
  }
}

/**
 * What an erase removed
 *
 * @category models
 */
export const Erased = ErasedKind.mapMembers(() => Tuple.make(ErasedSession, ErasedSecret)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("Erased", { description: "What an erase removed" })
)
export type Erased = typeof Erased.Type
export declare namespace Erased {
  /**
   * The encoded form accepted by the `Erased` schema.
   *
   * @category models
   */
  export type Encoded = ErasedSession.Encoded | ErasedSecret.Encoded
}

/**
 * What was erased and why, never the value
 *
 * **Details**
 *
 * A tombstone: what was erased, why, by whom and how many objects went, never the value.
 *
 * @category models
 */
export class Tombstone extends S.Opaque<Tombstone, { readonly brand: unique symbol }>()(
  S.Struct({
    erased: Erased.pipe(S.annotateKey({ description: "What was erased" })),
    reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why, in the eraser's words" })),
    by: Writer.pipe(S.annotateKey({ description: "Who erased it" })),
    erasedAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When" })),
    objects: S.Natural.pipe(S.annotateKey({ description: "How many stored objects were deleted" })),
    candidates: S.optionalKey(S.Natural).pipe(
      S.annotateKey({
        description: "How many of the loop's replay candidates were deleted, absent on older tombstones"
      })
    )
  }).pipe($I.annotate("Tombstone", { description: "What was erased and why, never the value" }))
) {
  static readonly encodeEffect = S.encodeEffect(Tombstone)
  static readonly FromJson = S.fromJsonString(Tombstone).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace Tombstone {
  /**
   * `Tombstone` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly erased: Erased.Encoded
    readonly reason: string
    readonly by: Writer.Encoded
    readonly erasedAt: string
    readonly objects: number
    readonly candidates?: number
  }
}

/**
 * The key of one stored object
 *
 * **Details**
 *
 * The key of one stored object, under the evidence prefix: a segment's bytes, a manifest, a receipt or a tombstone.
 *
 * @category models
 */
export const ObjectKey = S.String.check(
  S.isPattern(/^[a-z]+\/[A-Za-z0-9._/=-]+$/, { expected: "an object key: a prefix, a slash and a path" })
).pipe(
  S.brand("ObjectKey"),
  $I.annotate("ObjectKey", { description: "The key of one stored object" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  })),
  withStatics((schema) => ({
    Collection: S.Array(schema).pipe(withStatics((collection) => ({ decodeEffect: S.decodeEffect(collection) })))
  }))
)
export type ObjectKey = typeof ObjectKey.Type
export declare namespace ObjectKey {
  /**
   * The encoded form accepted by the `ObjectKey` schema.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * A machine's enrollment
 *
 * **Details**
 *
 * A machine's enrollment: who it sends as, and the repositories whose sessions it may read. A session of any other
 * repository is never read past this list.
 *
 * @category models
 */
export class Enrollment extends S.Opaque<Enrollment, { readonly brand: unique symbol }>()(
  S.Struct({
    person: GitHubLogin.pipe(S.annotateKey({ description: "The person the machine's token names" })),
    machine: MachineName.pipe(S.annotateKey({ description: "The machine" })),
    repositories: S.NonEmptyArray(RepositoryName).pipe(
      S.annotateKey({ description: "The repositories whose sessions the machine may read" })
    )
  }).pipe($I.annotate("Enrollment", { description: "A machine's enrollment" }))
) {}

export declare namespace Enrollment {
  /**
   * `Enrollment` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly person: string
    readonly machine: string
    readonly repositories: A.NonEmptyReadonlyArray<string>
  }
}
