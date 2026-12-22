/**
 * Stored note rows shared by the schema and SQL tests.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../src/internal/identity.ts"
import { NoteId, NoteInput } from "./NoteInput.ts"

/**
 * A note read from the test database
 *
 * @see {@link Note.Encoded} for input fields such as `id` and `body`
 */
export class Note extends S.Opaque<Note, { readonly brand: unique symbol }>()(
  S.Struct({
    id: NoteInput.fields.id,
    body: S.NonEmptyString.pipe(S.annotateKey({ description: "The stored note text" })),
    tag: S.String.pipe(S.annotateKey({ description: "The tag used to select a group of notes" }))
  }).pipe($I.annotate("Note", { description: "A note read from the test database" }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

/** The note row returned by SQL. */
export declare namespace Note {
  /**
   * The input representation of `Note`.
   *
   * @see {@link Note} for the schema that checks input fields such as `id` and `body`
   * @category models
   */
  export interface Encoded {
    readonly id: NoteId.Encoded
    readonly body: string
    readonly tag: string
  }
}

/**
 * The identifier of one fixture note
 *
 * @see {@link NoteKey.Encoded} for the input field `id`
 */
export class NoteKey extends S.Opaque<NoteKey, { readonly brand: unique symbol }>()(
  S.Struct({ id: Note.fields.id }).pipe($I.annotate("NoteKey", { description: "The identifier of one fixture note" }))
) {}

/** The identifier-only row returned by SQL. */
export declare namespace NoteKey {
  /**
   * The input representation of `NoteKey`.
   *
   * @see {@link NoteKey} for the schema that checks the input field `id`
   * @category models
   */
  export interface Encoded {
    readonly id: NoteId.Encoded
  }
}
