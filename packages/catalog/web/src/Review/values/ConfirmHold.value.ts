/**
 * Where one import's confirm stands in this tab: out or not, the revision it was pressed on, and why the last one was held
 * back.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { HeldBack } from "../../Draft/values/HeldBack.value.ts"
import { MemberRef } from "../../Draft/values/MemberRef.value.ts"
import { $I } from "../../internal/identity.ts"

/**
 * Where one import's confirm stands in this tab
 *
 * **Details**
 *
 * Sent and not answered yet (`out`), the revision of the screen it was pressed on (`confirmOn`), the revision a held-back
 * confirm waits for the screen to have read (`heldUntil`) and why it was held back, whether the Review step is drawn (`onScreen`), and the
 * member the review was opened or last pressed for (`owner`).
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
    confirmOn: S.Int.pipe(
      S.annotateKey({ description: "The revision of the screen the last confirm was pressed on" }),
      S.withConstructorDefault(Effect.succeed(0))
    ),
    heldUntil: S.Int.pipe(
      S.annotateKey({ description: "The revision a held-back confirm waits for the screen to have read" }),
      S.withConstructorDefault(Effect.succeed(0))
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
    readonly confirmOn: number
    readonly heldUntil: number
    readonly heldBack: O.Option<HeldBack.Encoded>
    readonly onScreen: boolean
    readonly owner: O.Option<MemberRef.Encoded>
  }
}
