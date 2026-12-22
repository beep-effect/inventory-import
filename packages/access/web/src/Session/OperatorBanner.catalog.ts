/**
 * Words shown while an operator is signed in as another person.
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"

import { $I } from "../internal/identity.ts"

/**
 * The operator's session notice and return action
 *
 * **Details**
 *
 * {@link operatorBannerBook} supplies the wording for each case.
 *
 * @see {@link OperatorBannerCopy.Encoded} for the encoded message tags
 * @category models
 */
export const OperatorBannerCopy = S.TaggedUnion({
  ActingAs: {},
  Stop: {},
  Stopping: {},
  Failed: {}
}).pipe($I.annotate("OperatorBannerCopy", { description: "The operator's session notice and return action" }))

export type OperatorBannerCopy = typeof OperatorBannerCopy.Type
export declare namespace OperatorBannerCopy {
  /**
   * The operator notice messages and their parameters.
   *
   * @see {@link OperatorBannerCopy} for the messages the banner accepts
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "ActingAs" }
    | { readonly _tag: "Stop" }
    | { readonly _tag: "Stopping" }
    | { readonly _tag: "Failed" }
}

/**
 * The words keyed by {@link OperatorBannerCopy} for returning to the operator's own session.
 * This {@link Book} pairs the English messages with their Spanish translations.
 * @category constants
 */
export const operatorBannerBook = {
  cases: OperatorBannerCopy,
  en: {
    ActingAs:
      "You’re acting on behalf of this account. You can’t change how this person signs in. They can do that in their own session.",
    Stop: "Stop",
    Stopping: "Stopping…",
    Failed: "We couldn’t confirm the switch back to your account. Reload to check who’s signed in."
  },
  es: {
    ActingAs: modelEntry({
      text: "Está actuando en nombre de esta cuenta. No puede cambiar la forma en que esta persona inicia sesión. La persona puede hacerlo en su propia sesión.",
      sourceHash: "a47e15f3b03be73df78a9be6b171ab504b98fea9e84a5b53f7af4a9b8af30f52",
      model: "openai/gpt-6.3-astra",
      on: "2026-12-22",
      reviewed: false
    }),
    Stop: modelEntry({
      text: "Detener",
      sourceHash: "cae7d57bc067a514b8e34c9589631a95c7dc051638ddd2a190773269279a99df",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Stopping: modelEntry({
      text: "Deteniendo…",
      sourceHash: "bbe8574175aba84f29afa398a91f00ad7598ff0b98e3ae1ddc5473d1b8c0b0ee",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    }),
    Failed: modelEntry({
      text: "No pudimos confirmar el cambio de vuelta a su cuenta. Recargue la página para comprobar quién ha iniciado sesión.",
      sourceHash: "91600173a2e9bcac4c21742d9197fadfc575adecab162aee962a4e421b8a7bab",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-17",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof OperatorBannerCopy>
