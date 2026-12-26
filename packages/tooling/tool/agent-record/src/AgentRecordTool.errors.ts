/**
 * The errors the record's commands fail with on the machine, each naming the file and saying why in words. The one
 * thing not to break: a ledger or enrollment that cannot be read stops the run, never starts it over from nothing.
 *
 * @packageDocumentation
 */

import * as Formatter from "effect/Formatter"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as CliError from "effect/cli/CliError"

import { $I } from "./internal/identity.ts"

/**
 * The enrollment file could not be read
 *
 * **Details**
 *
 * The enrollment file is missing or does not hold an enrollment.
 *
 * @see {@link EnrollmentUnreadable.Encoded} for fields such as `_tag` and `file`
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
  /** Preserve the diagnosis from the enrollment file read or its codec. */
  static readonly fromError = (file: string) => (error: PlatformError.PlatformError | S.SchemaError) =>
    EnrollmentUnreadable.make({ file, reason: error.message })

  /** The file and the reason, in one sentence. */
  override get message(): string {
    return `The enrollment at ${this.file} could not be read: ${this.reason}`
  }

  /** The same sentence, which the command line prints once, with no stack. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}

export declare namespace EnrollmentUnreadable {
  /**
   * The enrollment file that failed to load and the reason.
   *
   * @see {@link EnrollmentUnreadable} for the schema that checks fields such as `_tag` and `file`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "EnrollmentUnreadable"
    readonly file: string
    readonly reason: string
  }
}

/**
 * The list of private models could not be read
 *
 * **Details**
 *
 * The file is missing or does not hold a list. Without it nobody can say which sessions must not be kept.
 *
 * @see {@link PrivateModelsUnreadable.Encoded} for fields such as `_tag` and `file`
 * @category errors
 */
export class PrivateModelsUnreadable extends S.TaggedError<PrivateModelsUnreadable, { readonly brand: unique symbol }>(
  $I.id("PrivateModelsUnreadable")
)(
  "PrivateModelsUnreadable",
  { file: S.NonEmptyString.pipe(S.annotateKey({ description: "The file that lists the private models" })) },
  { description: "The list of private models could not be read" }
) {
  /** What to write in the file. What it held is not told, since the names in it are private. */
  override get message(): string {
    return `No session was looked into: ${this.file} is missing or holds no list. Write in it how the names of the models begin whose sessions must not be kept, as {"prefixes":["example/"]}, or {"prefixes":[]} where there are none.`
  }

  /** The same sentence, which the command line prints once, with no stack. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}

export declare namespace PrivateModelsUnreadable {
  /**
   * The file that did not give the private models.
   *
   * @see {@link PrivateModelsUnreadable} for the schema that checks fields such as `_tag` and `file`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "PrivateModelsUnreadable"
    readonly file: string
  }
}

/**
 * The capture ledger could not be read
 *
 * **Details**
 *
 * The capture ledger is there and does not hold a ledger. The run stops rather than capture everything again.
 *
 * @see {@link LedgerUnreadable.Encoded} for fields such as `_tag` and `file`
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

  /** Preserve the diagnosis when the capture ledger fails to read or decode. */
  static readonly fromError = (file: string) => (error: PlatformError.PlatformError | S.SchemaError) =>
    LedgerUnreadable.make({ file, reason: error.message })

  static readonly is = S.is(LedgerUnreadable)
}

export declare namespace LedgerUnreadable {
  /**
   * The capture ledger that failed to load and the reason.
   *
   * @see {@link LedgerUnreadable} for the schema that checks fields such as `_tag` and `file`
   * @category models
   */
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
 * @see {@link OutboxUnwritable.Encoded} for fields such as `_tag` and `file`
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
  /** Name the affected outbox path and preserve the platform diagnosis. */
  static readonly fromError = (file: string) => (error: PlatformError.PlatformError) =>
    OutboxUnwritable.make({
      file,
      reason: Str.isNonEmpty(error.message) ? error.message : "the platform said nothing"
    })

  /** The file and the reason, in one sentence. */
  override get message(): string {
    return `Could not write ${this.file}: ${this.reason}`
  }

  /** The same sentence, which the command line prints once, with no stack. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}

export declare namespace OutboxUnwritable {
  /**
   * The outbox path that could not be written and the reason.
   *
   * @see {@link OutboxUnwritable} for the schema that checks fields such as `_tag` and `file`
   * @category models
   */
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
 * @see {@link CaptureStopped.Encoded} for the `_tag` and `reason` fields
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

export declare namespace CaptureStopped {
  /**
   * The reason the command could not list a harness's source store.
   *
   * @see {@link CaptureStopped} for the schema that checks the `_tag` and `reason` fields
   * @category models
   */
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
 * @see {@link CaptureInvariant.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class CaptureInvariant extends S.TaggedError<CaptureInvariant, { readonly brand: unique symbol }>(
  $I.id("CaptureInvariant")
)(
  "CaptureInvariant",
  { message: S.NonEmptyString.pipe(S.annotateKey({ description: "What broke, in words" })) },
  { description: "A broken invariant of the capture's values" }
) {}

export declare namespace CaptureInvariant {
  /**
   * The violated capture invariant's diagnostic message.
   *
   * @see {@link CaptureInvariant} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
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
 * @see {@link TransferStopped.Encoded} for the `_tag` and `reason` fields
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

export declare namespace TransferStopped {
  /**
   * The reason an evidence transfer did not finish.
   *
   * @see {@link TransferStopped} for the schema that checks the `_tag` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TransferStopped"
    readonly reason: string
  }
}

/**
 * The list of erased sessions could not be read or written
 *
 * **Details**
 *
 * A store has a list of erased sessions and this machine could not read or write it. Nothing may go on as though the
 * list were empty.
 *
 * @see {@link RefusalsStopped.Encoded} for the `_tag` and `reason` fields
 * @category errors
 */
export class RefusalsStopped extends S.TaggedError<RefusalsStopped, { readonly brand: unique symbol }>(
  $I.id("RefusalsStopped")
)(
  "RefusalsStopped",
  { reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why, in words" })) },
  { description: "The list of erased sessions could not be read or written" }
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

export declare namespace RefusalsStopped {
  /**
   * The reason the list of erased sessions could not be read or written.
   *
   * @see {@link RefusalsStopped} for the schema that checks the `_tag` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "RefusalsStopped"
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
 * @see {@link RebuildStopped.Encoded} for the `_tag` and `reason` fields
 * @category errors
 */
export class RebuildStopped extends S.TaggedError<RebuildStopped, { readonly brand: unique symbol }>(
  $I.id("RebuildStopped")
)(
  "RebuildStopped",
  { reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why, in words" })) },
  { description: "The rebuild stopped" }
) {
  /** Name the destination when the local Witness engine fails. */
  static readonly fromError = (where: string) => (error: unknown) =>
    RebuildStopped.make({ reason: `Could not write ${where}: ${P.isString(error) ? error : Formatter.format(error)}` })

  /** The reason, in one sentence. */
  override get message(): string {
    return this.reason
  }

  /** The same sentence, which the command line prints once, with no stack. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}

export declare namespace RebuildStopped {
  /**
   * The reason the derived evidence tables could not be rebuilt.
   *
   * @see {@link RebuildStopped} for the schema that checks the `_tag` and `reason` fields
   * @category models
   */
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
 * @see {@link ViewStopped.Encoded} for the `_tag` and `reason` fields
 * @category errors
 */
export class ViewStopped extends S.TaggedError<ViewStopped, { readonly brand: unique symbol }>($I.id("ViewStopped"))(
  "ViewStopped",
  { reason: S.NonEmptyString.pipe(S.annotateKey({ description: "How to open the viewer" })) },
  { description: "The local viewer stopped" }
) {
  /** The reason, which a run that stops for it says too. */
  override get message(): string {
    return this.reason
  }

  override get [CliError.userMessage](): string {
    return this.reason
  }
}

export declare namespace ViewStopped {
  /**
   * The reason the local evidence viewer could not start or display a trace.
   *
   * @see {@link ViewStopped} for the schema that checks the `_tag` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ViewStopped"
    readonly reason: string
  }
}

/**
 * Restoring a stored session stopped
 *
 * @see {@link RestoreStopped.Encoded} for the `_tag` and `reason` fields
 * @category errors
 */
export class RestoreStopped extends S.TaggedError<RestoreStopped, { readonly brand: unique symbol }>(
  $I.id("RestoreStopped")
)(
  "RestoreStopped",
  { reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why, in words" })) },
  { description: "Restoring a stored session stopped" }
) {
  static readonly is = S.is(RestoreStopped)

  /** The reason, in one sentence. */
  override get message(): string {
    return this.reason
  }

  /** The same sentence, which the command line prints once, with no stack. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}

export declare namespace RestoreStopped {
  /**
   * The reason that restoring a session stopped.
   *
   * @see {@link RestoreStopped} for the schema that checks the `_tag` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "RestoreStopped"
    readonly reason: string
  }
}
