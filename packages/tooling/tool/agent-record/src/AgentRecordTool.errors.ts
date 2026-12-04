/**
 * The errors the record's commands fail with on the machine, each naming the file and saying why in words. The one
 * thing not to break: a ledger or enrollment that cannot be read stops the run, never starts it over from nothing.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as CliError from "effect/cli/CliError"

import { $I } from "./internal/identity.ts"

/**
 * The enrollment file could not be read
 *
 * **Details**
 *
 * The enrollment file is missing or does not hold an enrollment.
 *
 * @category errors
 */
export class EnrollmentUnreadable extends S.TaggedError<EnrollmentUnreadable, { readonly brand: unique symbol }>(
  $I.id("EnrollmentUnreadable")
)(
  "EnrollmentUnreadable",
  {
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The enrollment file" })),
    reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why, in words" }))
  },
  { description: "The enrollment file could not be read" }
) {
  /** The file and the reason, in one sentence. */
  override get message(): string {
    return `The enrollment at ${this.file} could not be read: ${this.reason}`
  }

  /** The same sentence, which the command line prints once, with no stack. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}

/** `EnrollmentUnreadable` on the wire. */
export declare namespace EnrollmentUnreadable {
  export interface Encoded {
    readonly _tag: "EnrollmentUnreadable"
    readonly file: string
    readonly reason: string
  }
}

/**
 * The capture ledger could not be read
 *
 * **Details**
 *
 * The capture ledger is there and does not hold a ledger. The run stops rather than capture everything again.
 *
 * @category errors
 */
export class LedgerUnreadable extends S.TaggedError<LedgerUnreadable, { readonly brand: unique symbol }>(
  $I.id("LedgerUnreadable")
)(
  "LedgerUnreadable",
  {
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The ledger file" })),
    reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why, in words" }))
  },
  { description: "The capture ledger could not be read" }
) {
  /** The file and the reason, in one sentence. */
  override get message(): string {
    return `The capture ledger at ${this.file} could not be read, so nothing was captured: ${this.reason}`
  }

  /** The same sentence, which the command line prints once, with no stack. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}

/** `LedgerUnreadable` on the wire. */
export declare namespace LedgerUnreadable {
  export interface Encoded {
    readonly _tag: "LedgerUnreadable"
    readonly file: string
    readonly reason: string
  }
}

/**
 * The outbox could not be written
 *
 * **Details**
 *
 * The outbox or the ledger could not be written.
 *
 * @category errors
 */
export class OutboxUnwritable extends S.TaggedError<OutboxUnwritable, { readonly brand: unique symbol }>(
  $I.id("OutboxUnwritable")
)(
  "OutboxUnwritable",
  {
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The file that could not be written" })),
    reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why, in words" }))
  },
  { description: "The outbox could not be written" }
) {
  /** The file and the reason, in one sentence. */
  override get message(): string {
    return `Could not write ${this.file}: ${this.reason}`
  }

  /** The same sentence, which the command line prints once, with no stack. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}

/** `OutboxUnwritable` on the wire. */
export declare namespace OutboxUnwritable {
  export interface Encoded {
    readonly _tag: "OutboxUnwritable"
    readonly file: string
    readonly reason: string
  }
}

/**
 * A harness's store could not be listed
 *
 * **Details**
 *
 * A harness's store could not be listed, so the run captured nothing.
 *
 * @category errors
 */
export class CaptureStopped extends S.TaggedError<CaptureStopped, { readonly brand: unique symbol }>(
  $I.id("CaptureStopped")
)(
  "CaptureStopped",
  { reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why, in words" })) },
  { description: "A harness's store could not be listed" }
) {
  /** The reason, in one sentence. */
  override get message(): string {
    return `Nothing was captured: ${this.reason}`
  }

  /** The same sentence, which the command line prints once, with no stack. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}

/** `CaptureStopped` on the wire. */
export declare namespace CaptureStopped {
  export interface Encoded {
    readonly _tag: "CaptureStopped"
    readonly reason: string
  }
}

/**
 * A broken invariant of the capture's values
 *
 * **Details**
 *
 * A broken invariant of the capture's own values: a digest that is not a digest, or a record of ours that does not
 * encode. Right code rules it out, so it is a defect, said in words.
 *
 * @category errors
 */
export class CaptureInvariant extends S.TaggedError<CaptureInvariant, { readonly brand: unique symbol }>(
  $I.id("CaptureInvariant")
)(
  "CaptureInvariant",
  { message: S.NonEmptyString.pipe(S.annotateKey({ description: "What broke, in words" })) },
  { description: "A broken invariant of the capture's values" }
) {}

/** `CaptureInvariant` on the wire. */
export declare namespace CaptureInvariant {
  export interface Encoded {
    readonly _tag: "CaptureInvariant"
    readonly message: string
  }
}
/**
 * The transfer stopped
 *
 * **Details**
 *
 * The transfer failed before the Worker or the local filesystem acknowledged it.
 *
 * @category errors
 */
export class TransferStopped extends S.TaggedError<TransferStopped, { readonly brand: unique symbol }>(
  $I.id("TransferStopped")
)(
  "TransferStopped",
  { reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why, in words" })) },
  { description: "The transfer stopped" }
) {
  /** The reason, in one sentence. */
  override get message(): string {
    return this.reason
  }

  /** The same sentence, which the command line prints once, with no stack. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}

/** `TransferStopped` on the wire. */
export declare namespace TransferStopped {
  export interface Encoded {
    readonly _tag: "TransferStopped"
    readonly reason: string
  }
}

/**
 * The rebuild stopped
 *
 * **Details**
 *
 * The local engine could not write the replacement Witness tables.
 *
 * @category errors
 */
export class RebuildStopped extends S.TaggedError<RebuildStopped, { readonly brand: unique symbol }>(
  $I.id("RebuildStopped")
)(
  "RebuildStopped",
  { reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why, in words" })) },
  { description: "The rebuild stopped" }
) {
  /** The reason, in one sentence. */
  override get message(): string {
    return this.reason
  }

  /** The same sentence, which the command line prints once, with no stack. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}

/** `RebuildStopped` on the wire. */
export declare namespace RebuildStopped {
  export interface Encoded {
    readonly _tag: "RebuildStopped"
    readonly reason: string
  }
}

/**
 * The local viewer stopped
 *
 * **Details**
 *
 * The local viewer could not open the requested Witness session.
 *
 * @category errors
 */
export class ViewStopped extends S.TaggedError<ViewStopped, { readonly brand: unique symbol }>($I.id("ViewStopped"))(
  "ViewStopped",
  { reason: S.NonEmptyString.pipe(S.annotateKey({ description: "How to open the viewer" })) },
  { description: "The local viewer stopped" }
) {
  override get [CliError.userMessage](): string {
    return this.reason
  }
}

/** `ViewStopped` on the wire. */
export declare namespace ViewStopped {
  export interface Encoded {
    readonly _tag: "ViewStopped"
    readonly reason: string
  }
}
