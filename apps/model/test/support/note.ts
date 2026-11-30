/** A note used to check the D1 statement codec. */

import * as S from "effect/Schema"

const NoteId = S.NonEmptyString.pipe(S.brand("NoteId"))
class Note extends S.Opaque<Note, { readonly brand: unique symbol }>()(
  S.Struct({
    id: NoteId.pipe(S.annotateKey({ description: "The note's primary key" })),
    body: S.String.pipe(
      S.annotateKey({ description: "Allows empty text so the rollback test reaches the SQL constraint" })
    ),
    writtenAt: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "When the note was written, stored as ISO text" })
    )
  }).annotate({ description: "A note written to and read from the fixture database" })
) {}

/** The same note and key schemas are used for D1 integration and codec tests. */
export const noteFixture = { Note, NoteId }
