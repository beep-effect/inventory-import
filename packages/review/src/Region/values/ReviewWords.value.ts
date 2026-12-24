/**
 * Supplies the text the review region uses to explain row states and decisions.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * Every status and tab word the region shows
 *
 * **Details**
 *
 * Every status and tab word the region shows, in one place. The tabs say `needs`, `cannot`, `ready`, `out` and `all`;
 * a row's tag says `ready`, `out`, `stored` or what happened to it (`auto`, `accepted`, `kept`, `edited`, `chosen`).
 * `nothingNew` ends a review whose every row is already there, in place of the import button.
 *
 * @see {@link ReviewWords.Encoded} for fields such as `needs` and `cannot`
 * @category models
 */
export class ReviewWords extends S.Opaque<ReviewWords, { readonly brand: unique symbol }>()(
  S.Struct({
    needs: S.String.pipe(
      S.annotateKey({ description: "Rows that need the person" }),
      S.withConstructorDefault(Effect.succeed("Needs a decision")),
      S.withDecodingDefaultTypeKey(Effect.succeed("Needs a decision"))
    ),
    cannot: S.String.pipe(
      S.annotateKey({ description: "Rows that cannot be imported as written" }),
      S.withConstructorDefault(Effect.succeed("Cannot import")),
      S.withDecodingDefaultTypeKey(Effect.succeed("Cannot import"))
    ),
    ready: S.String.pipe(
      S.annotateKey({ description: "Rows that would be imported" }),
      S.withConstructorDefault(Effect.succeed("Ready")),
      S.withDecodingDefaultTypeKey(Effect.succeed("Ready"))
    ),
    out: S.String.pipe(
      S.annotateKey({ description: "Rows the person left out" }),
      S.withConstructorDefault(Effect.succeed("Left out")),
      S.withDecodingDefaultTypeKey(Effect.succeed("Left out"))
    ),
    all: S.String.pipe(
      S.annotateKey({ description: "Every row" }),
      S.withConstructorDefault(Effect.succeed("All")),
      S.withDecodingDefaultTypeKey(Effect.succeed("All"))
    ),
    stored: S.String.pipe(
      S.annotateKey({ description: "Rows already in the system" }),
      S.withConstructorDefault(Effect.succeed("Already there")),
      S.withDecodingDefaultTypeKey(Effect.succeed("Already there"))
    ),
    auto: S.String.pipe(
      S.annotateKey({ description: "A row the rules fixed" }),
      S.withConstructorDefault(Effect.succeed("Auto-fixed")),
      S.withDecodingDefaultTypeKey(Effect.succeed("Auto-fixed"))
    ),
    accepted: S.String.pipe(
      S.annotateKey({ description: "A row whose proposal the person took" }),
      S.withConstructorDefault(Effect.succeed("Accepted")),
      S.withDecodingDefaultTypeKey(Effect.succeed("Accepted"))
    ),
    kept: S.String.pipe(
      S.annotateKey({ description: "A row the person kept over its copies" }),
      S.withConstructorDefault(Effect.succeed("Kept")),
      S.withDecodingDefaultTypeKey(Effect.succeed("Kept"))
    ),
    edited: S.String.pipe(
      S.annotateKey({ description: "A row whose value the person typed" }),
      S.withConstructorDefault(Effect.succeed("Edited")),
      S.withDecodingDefaultTypeKey(Effect.succeed("Edited"))
    ),
    chosen: S.String.pipe(
      S.annotateKey({ description: "A row whose value the person picked" }),
      S.withConstructorDefault(Effect.succeed("Chosen")),
      S.withDecodingDefaultTypeKey(Effect.succeed("Chosen"))
    ),
    nothingNew: S.String.pipe(
      S.annotateKey({ description: "Ends a review whose every row is already there, in place of the import button" }),
      S.withConstructorDefault(Effect.succeed("Nothing new: this file is already in")),
      S.withDecodingDefaultTypeKey(Effect.succeed("Nothing new: this file is already in"))
    ),
    nothingToImport: S.String.pipe(
      S.annotateKey({ description: "Ends a review in which nothing can be imported" }),
      S.withConstructorDefault(Effect.succeed("Nothing here can be imported")),
      S.withDecodingDefaultTypeKey(Effect.succeed("Nothing here can be imported"))
    )
  }).pipe($I.annotate("ReviewWords", { description: "Every status and tab word the region shows" }))
) {}

export declare namespace ReviewWords {
  /**
   * The encoded value of `ReviewWords`, written out.
   *
   * @see {@link ReviewWords} for the schema that checks fields such as `needs` and `cannot`
   * @category models
   */
  export interface Encoded {
    readonly needs?: string
    readonly cannot?: string
    readonly ready?: string
    readonly out?: string
    readonly all?: string
    readonly stored?: string
    readonly auto?: string
    readonly accepted?: string
    readonly kept?: string
    readonly edited?: string
    readonly chosen?: string
    readonly nothingNew?: string
    readonly nothingToImport?: string
  }
}
