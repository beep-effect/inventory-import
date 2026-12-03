/**
 * The port that reads one harness's own store on the machine: which sources the enrolled repositories have, which
 * files each holds, and the bytes of a file past what was captured before. It reads only what the enrollment lists,
 * and it never changes the store.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import type { SourceUnreadable } from "./AgentRecord.errors.ts"
import type { Enrollment } from "./Evidence.schema.ts"
import { Cursor, Source } from "./Evidence.schema.ts"
import { $AgentRecordModelId } from "./internal/identity.ts"

const $I = $AgentRecordModelId.create("SourceReader")

/**
 * One file of a source, and where the last capture of it ended, if it was captured before.
 *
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
  }).pipe($I.annoteSchema("ReadRequest", { description: "One file of a source, and where its last capture ended" }))
) {}

/** `ReadRequest` on the wire. */
export declare namespace ReadRequest {
  export interface Encoded {
    readonly source: Source.Encoded
    readonly file: string
    readonly after?: Cursor.Encoded
  }
}

/**
 * New bytes of a file, as the harness wrote them, and the part of the file they are.
 *
 * @category models
 */
export class Chunk extends S.Opaque<Chunk, { readonly brand: unique symbol }>()(
  S.Struct({
    cursor: Cursor.pipe(S.annotateKey({ description: "Which part of the file the bytes are" })),
    bytes: S.Uint8Array.pipe(S.annotateKey({ description: "The bytes, before redaction" }))
  }).pipe($I.annoteSchema("Chunk", { description: "New bytes of a file" }))
) {}

/** `Chunk` on the wire. */
export declare namespace Chunk {
  export interface Encoded {
    readonly cursor: Cursor.Encoded
    readonly bytes: Uint8Array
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
  /** The files a source holds, sub-agent and workflow files among them, relative to its root. */
  readonly files: (source: Source) => Effect.Effect<ReadonlyArray<string>, SourceUnreadable>
  /** The bytes past the last capture, or none when the file holds nothing new. */
  readonly read: (request: ReadRequest) => Effect.Effect<O.Option<Chunk>, SourceUnreadable>
}

/**
 * The reader of one harness's own store.
 *
 * @category services
 */
export class SourceReader extends Context.Service<SourceReader, SourceReaderShape>()($I`SourceReader`) {}
