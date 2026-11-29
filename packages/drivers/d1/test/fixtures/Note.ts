/**
 * Stored note rows shared by the schema and SQL tests.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $D1Id } from "../../src/internal/identity.ts"
import { NoteId, NoteInput } from "./NoteInput.ts"

const $I = $D1Id.create("D1TestFixtures")

/** A note read from the test database. */
export class Note extends S.Opaque<Note, { readonly brand: unique symbol }>()(
  S.Struct({
    id: NoteInput.fields.id,
    body: S.NonEmptyString.pipe(S.annotateKey({ description: "The stored note text" })),
    tag: S.String.pipe(S.annotateKey({ description: "The tag used to select a group of notes" }))
  }).pipe($I.annoteSchema("Note", { description: "A note read from the test database" }))
) {}

/** The note row returned by SQL. */
export declare namespace Note {
  export interface Encoded {
    readonly id: NoteId.Encoded
    readonly body: string
    readonly tag: string
  }
}

/** The identifier of one fixture note. */
export class NoteKey extends S.Opaque<NoteKey, { readonly brand: unique symbol }>()(
  S.Struct({ id: Note.fields.id }).pipe(
    $I.annoteSchema("NoteKey", { description: "The identifier of one fixture note" })
  )
) {}

/** The identifier-only row returned by SQL. */
export declare namespace NoteKey {
  export interface Encoded {
    readonly id: NoteId.Encoded
  }
}
