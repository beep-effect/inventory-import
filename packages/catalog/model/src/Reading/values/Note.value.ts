/**
 * Something the reader did, skipped or noticed, in a sentence the person can act on, never a console line.
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"
import { NoteKind } from "./NoteKind.value.ts"

/** Something the reader did, skipped or noticed, in a sentence the person can act on. */
export const Note = S.Struct({
  kind: NoteKind,
  level: S.Literals(["info", "warning"]).annotateKey({
    description: "warning: the person should look before importing. info: how the file was read."
  }),
  message: S.String.annotateKey({ description: "One sentence for the screen, written for the person." }),
  rows: S.Array(S.Int).annotateKey({ description: "The row numbers it concerns (as in Excel), if any." })
}).annotate({ description: "Something the reader did, skipped or noticed, in a sentence the person can act on." })
/** A decoded `Note`. */
export type Note = typeof Note.Type
