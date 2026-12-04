/**
 * The resulting draft and ordered intents from one transition.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Intent } from "./Intent.value.ts"
import { State } from "./State.value.ts"

/**
 * A draft after one step of the machine, and what is to be done about it
 *
 * **Details**
 *
 * A transition's answer: the draft after it, and what to do.
 *
 * @category models
 */
export class Stepped extends S.Opaque<Stepped, { readonly brand: unique symbol }>()(
  S.Struct({
    state: State,
    intents: S.Array(Intent).pipe(
      S.annotateKey({ description: "What is to be done about the draft, in order: none for most steps" }),
      S.withConstructorDefault(Effect.succeed([]))
    )
  }).pipe(
    $I.annotate("Stepped", { description: "A draft after one step of the machine, and what is to be done about it" })
  )
) {}
export declare namespace Stepped {
  /**
   * A transition result with the draft and its ordered intents in their encoded forms.
   *
   * @category models
   */
  export interface Encoded {
    readonly state: State.Encoded
    readonly intents: ReadonlyArray<Intent.Encoded>
  }
}
