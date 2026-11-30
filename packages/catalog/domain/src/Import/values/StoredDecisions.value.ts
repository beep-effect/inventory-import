/**
 * The saved draft of a review as the store holds it, and the draft with nothing stored.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"

/**
 * The saved draft of a review, who last decided each row, and the revision that decision was saved at: a row decided
 * again, even to the same decision by way of another, has a later one (0 for a row saved before this was kept).
 * `authors` holds names, for the screen and the confirm's words; `deciders` holds the members' ids, which tell people
 * apart: a row that waited is judged by whose decision is stored, and a name is not unique.
 */
export class StoredDecisions extends S.Opaque<StoredDecisions, { readonly brand: unique symbol }>()(
  S.Struct({
    decisions: SavedDecisions.pipe(S.withConstructorDefault(Effect.succeed({}))),
    authors: S.Record(S.String, S.String).pipe(S.withConstructorDefault(Effect.succeed({}))),
    deciders: S.Record(S.String, S.String).pipe(S.withConstructorDefault(Effect.succeed({}))),
    savedAt: S.Record(S.String, S.Finite).pipe(S.withConstructorDefault(Effect.succeed({}))),
    lastSavedBy: S.Record(S.String, S.String)
      .annotateKey({
        description:
          "Who last saved each row (member id), even when that save changed nothing. A row stored before this was kept has no entry; never the sender by default."
      })
      .pipe(S.withConstructorDefault(Effect.succeed({}))),
    lastSavedOn: S.Record(S.String, S.Finite)
      .annotateKey({
        description:
          "The draft revision each row's last save was made on, before that save moved it: a later screen is from after it."
      })
      .pipe(S.withConstructorDefault(Effect.succeed({}))),
    saves: S.Int.pipe(
      S.annotateKey({ description: "How many saves have named a row; none for an import that is not stored." }),
      S.withDecodingDefaultKey(Effect.succeed(0)),
      S.withConstructorDefault(Effect.succeed(0))
    )
  }).annotate({ description: "The saved draft, its authors and save revisions." })
) {}
/** `StoredDecisions` on the wire. */
export declare namespace StoredDecisions {
  export interface Encoded {
    readonly decisions: SavedDecisions.Encoded
    readonly authors: { readonly [x: string]: string }
    readonly deciders: { readonly [x: string]: string }
    readonly savedAt: { readonly [x: string]: number }
    readonly lastSavedBy: { readonly [x: string]: string }
    readonly lastSavedOn: { readonly [x: string]: number }
    readonly saves?: number
  }
}

/** Nothing stored: a draft with no decision, read by nobody. */
export const noStoredDecisions: StoredDecisions = StoredDecisions.make({})
