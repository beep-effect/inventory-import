/**
 * The errors the record's ports fail with, each saying in words what went wrong and where.
 *
 * @packageDocumentation
 */

import * as Formatter from "effect/Formatter"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { ObjectKey } from "./Evidence.schema.ts"
import { WitnessTable } from "./Witness.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * A harness's store could not be read: missing permission, a file that vanished mid-read, a store locked by its
 * harness.
 *
 * @category errors
 */
export class SourceUnreadable extends S.TaggedError<SourceUnreadable, { readonly brand: unique symbol }>(
  $I.id("SourceUnreadable")
)(
  "SourceUnreadable",
  {
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The file or store that could not be read" })),
    reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why, in words" }))
  },
  { description: "A harness's store could not be read" }
) {
  /** Name the source file, including the platform diagnosis when available. */
  static readonly fromError = (file: string) => (error: PlatformError.PlatformError) =>
    SourceUnreadable.make({
      file,
      reason: Str.isNonEmpty(error.message) ? error.message : "the platform said nothing"
    })

  /** The file and the reason, in one sentence. */
  override get message(): string {
    return `Could not read ${this.file}: ${this.reason}`
  }
}

/** `SourceUnreadable` on the wire. */
export declare namespace SourceUnreadable {
  export interface Encoded {
    readonly _tag: "SourceUnreadable"
    readonly file: string
    readonly reason: string
  }
}

/**
 * Why the store of evidence refused a write: the key already holds an object (the record is append only), or the
 * writer's token may not do it.
 *
 * @category models
 */
export const RefusalReason = LiteralKit(["Exists", "Forbidden"]).pipe(
  $I.annotate("RefusalReason", { description: "Why the store of evidence refused a write" })
)
export type RefusalReason = typeof RefusalReason.Type
export declare namespace RefusalReason {
  export type Encoded = RefusalReason
}

/**
 * The store of evidence refused a write or a delete.
 *
 * @category errors
 */
export class EvidenceRefused extends S.TaggedError<EvidenceRefused, { readonly brand: unique symbol }>(
  $I.id("EvidenceRefused")
)(
  "EvidenceRefused",
  {
    key: ObjectKey.pipe(S.annotateKey({ description: "The object refused" })),
    reason: RefusalReason.pipe(S.annotateKey({ description: "Why" }))
  },
  { description: "The store of evidence refused a write" }
) {
  /** The key and the reason, in one sentence. */
  override get message(): string {
    return RefusalReason.match(this.reason, {
      Exists: () => `${this.key} is already stored, and the record is never overwritten`,
      Forbidden: () => `${this.key} may not be changed under this token`
    })
  }
}

/** `EvidenceRefused` on the wire. */
export declare namespace EvidenceRefused {
  export interface Encoded {
    readonly _tag: "EvidenceRefused"
    readonly key: string
    readonly reason: RefusalReason.Encoded
  }
}

/**
 * The store of evidence holds no object under a key.
 *
 * @category errors
 */
export class EvidenceMissing extends S.TaggedError<EvidenceMissing, { readonly brand: unique symbol }>(
  $I.id("EvidenceMissing")
)(
  "EvidenceMissing",
  { key: ObjectKey.pipe(S.annotateKey({ description: "The key asked for" })) },
  { description: "No object is stored under a key" }
) {
  /** The key, in one sentence. */
  override get message(): string {
    return `Nothing is stored under ${this.key}`
  }
}

/** `EvidenceMissing` on the wire. */
export declare namespace EvidenceMissing {
  export interface Encoded {
    readonly _tag: "EvidenceMissing"
    readonly key: string
  }
}

/**
 * A Witness table could not be read.
 *
 * @category errors
 */
export class TableUnreadable extends S.TaggedError<TableUnreadable, { readonly brand: unique symbol }>(
  $I.id("TableUnreadable")
)(
  "TableUnreadable",
  {
    table: WitnessTable.pipe(S.annotateKey({ description: "The table" })),
    reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why, in words" }))
  },
  { description: "A Witness table could not be read" }
) {
  /** Preserve the query engine's diagnostic. */
  static readonly fromQueryError = (table: WitnessTable) => (cause: unknown) =>
    TableUnreadable.make({ table, reason: P.isString(cause) ? cause : Formatter.format(cause) })

  /** Report an invalid row without including its private contents. */
  static readonly fromRowDecodeError = (table: WitnessTable) => (_cause: S.SchemaError) =>
    TableUnreadable.make({ table, reason: "invalid Witness row" })

  /** The table and the reason, in one sentence. */
  override get message(): string {
    return `Could not read the ${this.table} table: ${this.reason}`
  }
}

/** `TableUnreadable` on the wire. */
export declare namespace TableUnreadable {
  export interface Encoded {
    readonly _tag: "TableUnreadable"
    readonly table: WitnessTable.Encoded
    readonly reason: string
  }
}

/**
 * The store of replay candidates could not be read or written
 *
 * **Details**
 *
 * The bucket did not answer, a key lies outside the loop's own prefix, or a stored candidate does not decode.
 *
 * @category errors
 */
export class CandidateStoreFailed extends S.TaggedError<CandidateStoreFailed, { readonly brand: unique symbol }>(
  $I.id("CandidateStoreFailed")
)(
  "CandidateStoreFailed",
  {
    key: S.NonEmptyString.pipe(S.annotateKey({ description: "The key or prefix the store was asked for" })),
    reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why, in words" }))
  },
  { description: "The store of replay candidates could not be read or written" }
) {
  /** Retain the codec diagnosis for a stored candidate. */
  static readonly fromError = (key: string) => (error: S.SchemaError) =>
    CandidateStoreFailed.make({ key, reason: error.message })

  /** The key and the reason, in one sentence. */
  override get message(): string {
    return `The store of replay candidates failed at ${this.key}: ${this.reason}`
  }
}

export declare namespace CandidateStoreFailed {
  /**
   * A failure of the candidate store, as stored.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CandidateStoreFailed"
    readonly key: string
    readonly reason: string
  }
}
