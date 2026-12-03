/**
 * Something the reader did, skipped or noticed, in a sentence the person can act on, never a console line.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { NoteKind } from "./NoteKind.value.ts"

/** Something the reader did, skipped or noticed, in a sentence the person can act on. */
export class Note extends S.Opaque<Note, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: NoteKind,
    level: S.Literals(["info", "warning"]).annotateKey({
      description: "warning: the person should look before importing. info: how the file was read."
    }),
    message: S.String.annotateKey({ description: "One sentence for the screen, written for the person." }),
    rows: S.Array(S.Int).pipe(
      S.annotateKey({ description: "The row numbers it concerns (as in Excel), if any." }),
      S.withConstructorDefault(Effect.succeed([]))
    )
  }).pipe($I.annotate("Note", { description: "Something the reader did, skipped or noticed, in a sentence the person can act on." }))
) {}
/** `Note` on the wire. */
export declare namespace Note {
  export interface Encoded {
    readonly kind: NoteKind.Encoded
    readonly level: "info" | "warning"
    readonly message: string
    readonly rows: ReadonlyArray<number>
  }
}
