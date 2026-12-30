/**
 * Why the last confirm was not made, as the screen says it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * A confirm held until its newer picture has been read
 *
 * **Details**
 *
 * Why the last confirm was not made, as the screen says it: nothing was imported, and the newer picture is being
 * read (`read` false: the button waits for it) or has been read, with how many rows it decides otherwise (`apart`; a
 * match changes no row). The server's sentence (`said`) is there in two cases: the import had not changed but a stored
 * item the confirm compares with had, and the sentence names it (`samePlace`), or the import had changed and no newer
 * picture came in time. Where the rows on screen were the newest already (`ahead`), nothing changed under the person
 * and neither is said: the import was still being read.
 *
 * @see {@link HeldBack.Encoded} for fields such as `read` and `apart`
 * @category models
 */
export class HeldBack extends S.Opaque<HeldBack, { readonly brand: unique symbol }>()(
  S.Struct({
    read: S.Boolean.pipe(
      S.annotateKey({ description: "The newer picture has been read" }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    apart: S.Int.pipe(
      S.annotateKey({ description: "Rows decided otherwise since the press" }),
      S.withConstructorDefault(Effect.succeed(0))
    ),
    said: S.Option(S.String).pipe(
      S.annotateKey({
        description:
          "The server's words: a stored item the confirm compares with changed, or the import did and no newer picture came in time"
      }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    samePlace: S.Boolean.pipe(
      S.annotateKey({
        description:
          "The import is still where the press named it, so what changed is a stored item: the screen lists what the confirm would replace"
      }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    ahead: S.Boolean.pipe(
      S.annotateKey({
        description: "The rows on screen are the newest already, and only the import's own view was behind them"
      }),
      S.withConstructorDefault(Effect.succeed(false))
    )
  }).pipe($I.annotate("HeldBack", { description: "A confirm held until its newer picture has been read" }))
) {}
export declare namespace HeldBack {
  /**
   * The encoded form accepted by the `HeldBack` schema.
   *
   * @see {@link HeldBack} for the schema that checks fields such as `read` and `apart`
   * @category models
   */
  export interface Encoded {
    readonly read: boolean
    readonly apart: number
    readonly said: O.Option<string>
    readonly samePlace: boolean
    readonly ahead: boolean
  }
}
