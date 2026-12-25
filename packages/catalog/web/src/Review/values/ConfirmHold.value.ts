/**
 * Where one import's confirm stands in this tab: out or not, the place of the picture it was pressed on, and why the
 * last one was held back.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { ImportPlace } from "@inventory/catalog-contract/Import/values/ImportPlace.value"

import { HeldBack } from "../../Draft/values/HeldBack.value.ts"
import { MemberRef } from "../../Draft/values/MemberRef.value.ts"
import { $I } from "../../internal/identity.ts"

/** Before the first press: earlier than any picture a screen reads. */
const nowhere = ImportPlace.make({ change: 0, revision: 0 })

/**
 * Where one import's confirm stands in this tab
 *
 * **Details**
 *
 * Sent and not answered yet (`out`), the place of the picture it was pressed on (`confirmOn`), the place a held-back
 * confirm waits for the screen to have read (`heldUntil`) and why it was held back, whether the Review step is drawn
 * (`onScreen`), and the member the review was opened or last pressed for (`owner`).
 *
 * @see {@link ConfirmHold.Encoded} for fields such as `out` and `confirmOn`
 * @category models
 */
export class ConfirmHold extends S.Opaque<ConfirmHold, { readonly brand: unique symbol }>()(
  S.Struct({
    out: S.Boolean.pipe(
      S.annotateKey({ description: "A confirm was sent and not answered yet" }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    confirmOn: ImportPlace.pipe(
      S.annotateKey({ description: "The place of the picture the last confirm was pressed on" }),
      S.withConstructorDefault(Effect.succeed(nowhere))
    ),
    heldUntil: ImportPlace.pipe(
      S.annotateKey({ description: "The place a held-back confirm waits for the screen to have read" }),
      S.withConstructorDefault(Effect.succeed(nowhere))
    ),
    heldBack: S.Option(HeldBack).pipe(
      S.annotateKey({ description: "Why the last confirm was not made, until the person presses again" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    onScreen: S.Boolean.pipe(
      S.annotateKey({ description: "The Review step is drawn" }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    owner: S.Option(MemberRef).pipe(
      S.annotateKey({ description: "The member the review was opened or last pressed for" }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("ConfirmHold", { description: "Where one import's confirm stands in this tab" }))
) {}
export declare namespace ConfirmHold {
  /**
   * Where one import's confirm stands in this tab, in its encoded form.
   *
   * @see {@link ConfirmHold} for the schema that checks fields such as `out` and `confirmOn`
   * @category models
   */
  export interface Encoded {
    readonly out: boolean
    readonly confirmOn: ImportPlace.Encoded
    readonly heldUntil: ImportPlace.Encoded
    readonly heldBack: O.Option<HeldBack.Encoded>
    readonly onScreen: boolean
    readonly owner: O.Option<MemberRef.Encoded>
  }
}
