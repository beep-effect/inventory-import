/**
 * What was read of each transcript, in a form that can be kept on this machine, so that a run opens only the files that
 * changed since the last one.
 *
 * **Details**
 *
 * The one thing not to break: a file that may be private is remembered by what a run computes of it, and nothing more.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { Sha256 } from "@beep/agent-record-model/Common"
import { withStatics } from "@beep/schema/SchemaUtils"

import { Beginning } from "./ClaudeLine.schema.ts"
import { Shown } from "./ThreadSigns.rules.ts"
import { $I } from "./internal/identity.ts"

/**
 * What one transcript shows of whether its session may be kept
 *
 * @see {@link Looked.Encoded} for fields such as `isPrivate` and `holds`
 * @category models
 */
export class Looked extends S.Opaque<Looked, { readonly brand: unique symbol }>()(
  S.Struct({
    isPrivate: S.Boolean.pipe(
      S.OptionFromNullOr,
      S.annotateKey({ description: "Whether a private model ran in it, or null where it names no model" })
    ),
    isAnswered: S.Boolean.pipe(
      S.OptionFromNullOr,
      S.annotateKey({ description: "Whether a model answered the last message in it, or null where it holds neither" })
    ),
    isLaterHalf: S.Boolean.pipe(
      S.annotateKey({ description: "Whether it begins with a summary of what came before it" })
    ),
    holds: S.Array(S.String).pipe(
      S.annotateKey({ description: "The other sessions whose words it holds, by what its own lines say" })
    ),
    hidesSource: S.Boolean.pipe(
      S.annotateKey({ description: "Whether a line says that it holds the words of another session, and not which" })
    ),
    goesOnIn: S.Array(S.String).pipe(S.annotateKey({ description: "The other sessions that it says it goes on in" })),
    marks: S.Array(S.String).pipe(S.annotateKey({ description: "The marks of the compactions made in it" })),
    beginsAt: S.String.pipe(
      S.OptionFromNullOr,
      S.annotateKey({ description: "The mark of the compaction that it begins at" })
    ),
    end: S.Natural.pipe(S.annotateKey({ description: "The offset right after the last whole line that was looked at" }))
  }).pipe($I.annotate("Looked", { description: "What one transcript shows of whether its session may be kept" }))
) {}

export declare namespace Looked {
  /**
   * What a transcript shows of whether its session may be kept, as plain data.
   *
   * @see {@link Looked} for the schema that checks fields such as `isPrivate` and `holds`
   * @category models
   */
  export interface Encoded {
    readonly isPrivate: boolean | null
    readonly isAnswered: boolean | null
    readonly isLaterHalf: boolean
    readonly holds: ReadonlyArray<string>
    readonly hidesSource: boolean
    readonly goesOnIn: ReadonlyArray<string>
    readonly marks: ReadonlyArray<string>
    readonly beginsAt: string | null
    readonly end: number
  }
}

/**
 * How much of a file was read, and the hash of that
 *
 * @see {@link FileProof.Encoded} for the `size` and `hash` fields
 * @category models
 */
export class FileProof extends S.Opaque<FileProof, { readonly brand: unique symbol }>()(
  S.Struct({
    size: S.ByteSizeFromNumber.pipe(S.annotateKey({ description: "How many of its first bytes count" })),
    hash: Sha256.pipe(S.annotateKey({ description: "The hash of the hashes of its windows" }))
  }).pipe($I.annotate("FileProof", { description: "How much of a file was read, and the hash of that" }))
) {}

export declare namespace FileProof {
  /**
   * How much of a file was read and the hash of that, as plain data.
   *
   * @see {@link FileProof} for the schema that checks the `size` and `hash` fields
   * @category models
   */
  export interface Encoded {
    readonly size: number
    readonly hash: string
  }
}

/**
 * What the reading of a file gave. Only a session's own transcript has a beginning that counts
 *
 * @see {@link FileRead.Encoded} for fields such as `shown` and `beginning`
 * @category models
 */
export class FileRead extends S.Opaque<FileRead, { readonly brand: unique symbol }>()(
  S.Struct({
    shown: Shown,
    beginning: Beginning.pipe(
      S.OptionFromNullOr,
      S.annotateKey({ description: "How it begins, or null where it holds no message" })
    ),
    isPrivate: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether a line names a private model. Then nothing else that the file holds is looked into"
      })
    ),
    proof: S.OptionFromOptionalKey(FileProof).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "What it held when it was read. Nothing is kept of a file with a private model" })
    )
  }).pipe(
    $I.annotate("FileRead", {
      description: "What the reading of a file gave. Only a session's own transcript has a beginning that counts"
    })
  )
) {}

export declare namespace FileRead {
  /**
   * What the reading of a file gave, with {@link Shown.Encoded} and {@link Beginning.Encoded}.
   *
   * @see {@link FileRead} for the schema that checks fields such as `shown` and `beginning`
   * @category models
   */
  export interface Encoded {
    readonly shown: Shown.Encoded
    readonly beginning: Beginning.Encoded | null
    readonly isPrivate: boolean
    readonly proof?: FileProof.Encoded
  }
}

/**
 * What runs read of one file while it had one size and one time of change
 *
 * **Details**
 *
 * Each of the three is there once a run computed it.
 *
 * @see {@link FileReading.Encoded} for fields such as `file` and `size`
 * @category models
 */
export class FileReading extends S.Opaque<FileReading, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The file's whole path" })),
    size: S.ByteSizeFromNumber.pipe(S.annotateKey({ description: "Its size in bytes before it was read" })),
    changedAt: S.Finite.pipe(
      S.annotateKey({ description: "When it had last changed then, in milliseconds since 1970" })
    ),
    model: S.Boolean.pipe(
      S.OptionFromNullOr,
      S.annotateKey({ description: "Whether the first model it names is private, or null where it names none" }),
      S.OptionFromOptionalKey
    ),
    looked: S.OptionFromOptionalKey(Looked).pipe(
      S.annotateKey({ description: "What it shows of whether its session may be kept" })
    ),
    read: S.OptionFromOptionalKey(FileRead).pipe(S.annotateKey({ description: "What it shows of whose thread it is" }))
  }).pipe(
    $I.annotate("FileReading", {
      description: "What runs read of one file while it had one size and one time of change"
    })
  )
) {}

export declare namespace FileReading {
  /**
   * What runs read of one file, as plain data.
   *
   * @see {@link FileReading} for the schema that checks fields such as `file` and `size`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly size: number
    readonly changedAt: number
    readonly model?: boolean | null
    readonly looked?: Looked.Encoded
    readonly read?: FileRead.Encoded
  }
}

/**
 * What was read of some files, and by what rules
 *
 * @see {@link ReadingShelf.Encoded} for the `madeBy` and `readings` fields
 * @category models
 */
export class ReadingShelf extends S.Opaque<ReadingShelf, { readonly brand: unique symbol }>()(
  S.Struct({
    madeBy: S.NonEmptyString.pipe(
      S.annotateKey({
        description: "The hash of the code and settings they were read by. Under another one they are read again"
      })
    ),
    readings: S.Array(FileReading).pipe(S.annotateKey({ description: "One for each file" }))
  }).pipe($I.annotate("ReadingShelf", { description: "What was read of some files, and by what rules" }))
) {
  /** The text that is kept, compressed. */
  static readonly FromJson = S.fromJsonString(ReadingShelf).pipe(
    $I.annotate("ReadingShelfFromJson", { description: "The text that is kept, compressed" }),
    withStatics((schema) => ({
      decodeOption: S.decodeOption(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )
}

export declare namespace ReadingShelf {
  /**
   * An array of {@link FileReading.Encoded} records, and the hash of what they were read by.
   *
   * @see {@link ReadingShelf} for the schema that checks the `madeBy` and `readings` fields
   * @category models
   */
  export interface Encoded {
    readonly madeBy: string
    readonly readings: ReadonlyArray<FileReading.Encoded>
  }
}
