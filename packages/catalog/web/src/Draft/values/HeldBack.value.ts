/**
 * Why the last confirm was not made, as the screen says it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"

import { $I } from "../../internal/identity.ts"

/**
 * A confirm held until its newer picture has been read
 *
 * **Details**
 *
 * Why the last confirm was not made, as the screen says it: nothing was imported, and the newer picture is being
 * read (`read` false: the button waits for it) or has been read, with how many rows it decides otherwise (`apart`; a
 * match changes no row) and the accepts the server took back because their column was matched again. Where the import
 * had not changed but a stored item the confirm compares with had, the server's sentence naming it (`said`).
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
    accepts: S.Array(StaleAccept).pipe(
      S.annotateKey({ description: "Decisions refused because columns moved" }),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    said: S.Option(S.String).pipe(
      S.annotateKey({
        description: "The server's words when a stored item the confirm compares with changed, not the import"
      }),
      S.withConstructorDefault(Effect.succeedNone)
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
    readonly accepts: ReadonlyArray<StaleAccept.Encoded>
    readonly said: O.Option<string>
  }
}
