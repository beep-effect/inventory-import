/**
 * The port that reads one harness's own store on the machine: which sources the enrolled repositories have, which
 * files each holds, and the bytes of a file past what was captured before. It reads only what the enrollment lists,
 * and it never changes the store.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { SourceUnreadable } from "./AgentRecord.errors.ts"
import type { Enrollment } from "./Evidence.schema.ts"
import { Cursor, Source } from "./Evidence.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * One file of a source, and where its last capture ended
 *
 * **Details**
 *
 * One file of a source, and where the last capture of it ended, if it was captured before.
 *
 * @see {@link ReadRequest.Encoded} for fields such as `source` and `file`
 * @category models
 */
export class ReadRequest extends S.Opaque<ReadRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    source: Source.pipe(S.annotateKey({ description: "The source the file belongs to" })),
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The file, relative to the source's root" })),
    after: Cursor.pipe(
      S.annotateKey({ description: "Where the last capture ended, when there was one" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("ReadRequest", { description: "One file of a source, and where its last capture ended" }))
) {}

export declare namespace ReadRequest {
  /**
   * `ReadRequest` on the wire.
   *
   * @see {@link ReadRequest} for the schema that checks fields such as `source` and `file`
   * @category models
   */
  export interface Encoded {
    readonly source: Source.Encoded
    readonly file: string
    readonly after?: Cursor.Encoded
  }
}

/**
 * New bytes of a file
 *
 * **Details**
 *
 * New bytes of a file, as the harness wrote them, and the part of the file they are. A capture that asked again after
 * the last one would find what was written meanwhile, and start a range where no retry of the same capture starts one.
 *
 * @see {@link Chunk.Encoded} for fields such as `cursor` and `bytes`
 * @category models
 */
export class Chunk extends S.Opaque<Chunk, { readonly brand: unique symbol }>()(
  S.Struct({
    cursor: Cursor.pipe(S.annotateKey({ description: "Which part of the file the bytes are" })),
    bytes: S.Uint8Array.pipe(S.annotateKey({ description: "The bytes, before redaction" })),
    isLast: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the file held nothing more to capture when it was looked at" })
    ),
    changedAt: S.Finite.pipe(
      S.annotateKey({
        description: "When a file that is written whole had last changed, in milliseconds, where known"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("Chunk", { description: "New bytes of a file" }))
) {}

export declare namespace Chunk {
  /**
   * `Chunk` on the wire.
   *
   * @see {@link Chunk} for the schema that checks fields such as `cursor` and `bytes`
   * @category models
   */
  export interface Encoded {
    readonly cursor: Cursor.Encoded
    readonly bytes: Uint8Array
    readonly isLast: boolean
    readonly changedAt?: number
  }
}

/**
 * The files of a source that belong to an enrolled repository
 *
 * **Details**
 *
 * The files of a source that belong to an enrolled repository, and how many sessions it could not tell the
 * repository of. Those are left out and counted, never guessed. So are the sessions of a launcher whose words are kept
 * nowhere, those that hold the words of a session that is gone, and those that do not show yet which model runs them. One that cannot be read to tell is left out too, with
 * the reason, and the others are still listed.
 *
 * @see {@link SourceFiles.Encoded} for fields such as `files` and `unjudged`
 * @category models
 */
export class SourceFiles extends S.Opaque<SourceFiles, { readonly brand: unique symbol }>()(
  S.Struct({
    files: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({
        description: "The files, relative to the source's root, sub-agent and workflow files among them"
      })
    ),
    unjudged: S.Natural.pipe(
      S.annotateKey({ description: "Sessions left out because the reader could not tell their repository" })
    ),
    withheld: S.Natural.pipe(
      S.annotateKey({ description: "Sessions left out because a launcher ran them whose words are kept nowhere" }),
      S.withConstructorDefault(Effect.succeed(0))
    ),
    sourceGone: S.Natural.pipe(
      S.annotateKey({ description: "Sessions held back because one whose words they hold is not on the machine" }),
      S.withConstructorDefault(Effect.succeed(0))
    ),
    waiting: S.Natural.pipe(
      S.annotateKey({ description: "Sessions held back because no line of them names a model yet" }),
      S.withConstructorDefault(Effect.succeed(0))
    ),
    unread: S.Array(SourceUnreadable).pipe(
      S.annotateKey({
        description: "Why each session was held back that could not be read to tell which model runs it"
      }),
      S.withConstructorDefault(Effect.succeed([]))
    )
  }).pipe($I.annotate("SourceFiles", { description: "The files of a source that belong to an enrolled repository" }))
) {}

export declare namespace SourceFiles {
  /**
   * `SourceFiles` on the wire.
   *
   * @see {@link SourceFiles} for the schema that checks fields such as `files` and `unjudged`
   * @category models
   */
  export interface Encoded {
    readonly files: ReadonlyArray<string>
    readonly unjudged: number
    readonly withheld: number
    readonly sourceGone: number
    readonly waiting: number
    readonly unread: ReadonlyArray<SourceUnreadable.Encoded>
  }
}

/**
 * What a reader of one harness's store does.
 *
 * @category services
 */
export interface SourceReaderShape {
  /** The sources the enrolled repositories have on this machine; a repository not enrolled is never looked at. */
  readonly sources: (enrollment: Enrollment) => Effect.Effect<ReadonlyArray<Source>, SourceUnreadable>
  /** The files a source holds for its repository, and how many sessions could not be told apart. */
  readonly files: (source: Source) => Effect.Effect<SourceFiles, SourceUnreadable>
  /**
   * The bytes past the last capture, or none when the file holds nothing new. An append-only file gives whole lines
   * only; a file rewritten whole gives all of it, and the caller compares its hash with the last capture's.
   */
  readonly read: (request: ReadRequest) => Effect.Effect<O.Option<Chunk>, SourceUnreadable>
}

/**
 * The reader of one harness's own store.
 *
 * @category services
 */
export class SourceReader extends Context.Service<SourceReader, SourceReaderShape>()($I.id("SourceReader")) {}
