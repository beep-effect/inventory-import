/**
 * Why no model answered: the words for the five troubles the screens know (`AiTrouble`), and the failure an endpoint
 * answers with (503). Plain values first, so the browser can take the sentences without the schema.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import type { Book, Catalog } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"
import { modelEntry } from "@beep/locale/Entry"

import { $I } from "../internal/identity.ts"
import { AiTrouble } from "./values/AiTrouble.value.ts"

/**
 * The five model failures, each with what happened and what to do: the one place they are worded. A refused key or an
 * empty credit is not "try again", since trying again will not help; the exact cause is in the server's log. The
 * server words every `AiUnavailable` with these, and so does the line that says the rules answered instead.
 *
 * **Example** (Explaining a temporary model outage)
 *
 * ```ts
 * import { modelSentences } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
 *
 * modelSentences.Busy // => "The model is busy right now. Try again in a minute."
 * ```
 */
const englishTroubles = {
  NoKey: "No AI key is set up, so the model was not asked. Everything else works without it.",
  Off: "AI is turned off, so the model was not asked. Everything else works without it.",
  Refused: "AI is not available on this copy of the app. Everything else works without it.",
  Busy: "The model is busy right now. Try again in a minute.",
  BadAnswer: "The model answered, but its answer could not be used. Nothing it said was kept; try again.",
  Down: "The model is not answering right now. Try again later."
} satisfies Catalog<typeof AiTrouble>

/**
 * The model troubles, rendered by the active reader.
 *
 * @category constants
 */
export const modelTroubles = {
  cases: AiTrouble,
  en: englishTroubles,
  es: {
    NoKey: modelEntry({
      text: "No hay una clave de IA configurada, así que no se consultó al modelo. Todo lo demás funciona sin ella.",
      sourceHash: "557bb13edfcc230443001179861ab57f08d9b13daa76fa8492ac7490cdfb15f4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Off: modelEntry({
      text: "La IA está desactivada, así que no se consultó al modelo. Todo lo demás funciona sin ella.",
      sourceHash: "f5e1cd52f7ca5fa9bb12fdc42d32cb33fd3a1944c75b941a276222ddb6fbc81a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Refused: modelEntry({
      text: "La IA no está disponible en esta copia de la aplicación. Todo lo demás funciona sin ella.",
      sourceHash: "7d16de3b2d2cf5e253965a174115d5456345ff74e6d258fd9b039b5b9b22e8b5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Busy: modelEntry({
      text: "El modelo está ocupado en este momento. Inténtalo de nuevo en un minuto.",
      sourceHash: "05e0c2df1e2e339ed279d79be735d5eb81621ab9ecb1820ac3dffc99bd7c0243",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    BadAnswer: modelEntry({
      text: "El modelo respondió, pero su respuesta no se pudo usar. No se conservó nada de lo que dijo; inténtalo de nuevo.",
      sourceHash: "fbdcee426a5f627f3da321259de7c9dc433cb9475caf79747eeebd7faafa0540",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Down: modelEntry({
      text: "El modelo no está respondiendo en este momento. Inténtalo más tarde.",
      sourceHash: "ba18f1fb87bc362f64cbd271f225c5f4371fac561511078928de3f09037ca031",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof AiTrouble>

/**
 * The same catalog words that the app supplies to its shared failure presenter.
 *
 * @category constants
 */
export const modelSentences = R.map(englishTroubles, (_text, kind) => English.words.say(kind, modelTroubles))

/**
 * No model could answer. Features fall back to their non-AI path.
 *
 * **Details**
 *
 * The model could not be used: no key, AI turned off, a provider that is down or busy, a timeout, or an answer that
 * did not fit. `reason` is what `modelTroubles` says for `kind`, a sentence for the person (`aiUnavailable` makes it); the
 * provider's own text goes to the log, never to the screen.
 *
 * @see {@link AiUnavailable.Encoded} for fields such as `_tag` and `kind`
 * @category errors
 */
export class AiUnavailable extends S.TaggedError<AiUnavailable, { readonly brand: unique symbol }>(
  $I.id("AiUnavailable")
)(
  "AiUnavailable",
  {
    kind: AiTrouble,
    retryable: S.Boolean.annotateKey({
      description:
        "True when trying again may work: a busy or down provider, or a bad answer (the next answer may fit, and its sentence says try again). False for no key, AI turned off, a refused key."
    })
  },
  { httpApiStatus: 503, description: "No model could answer. Features fall back to their non-AI path." }
) {
  get reason(): string {
    return English.words.say(this.kind, modelTroubles)
  }

  /**
   * Translate the model port's failure to the fields the contract exposes, through `aiUnavailable`, so a bad answer is
   * retryable whatever the driver says: the driver marks it not retryable, so its retry policy (`isTransient`) does
   * not ask again, but the person may ask again and the next answer may fit.
   */
  static readonly mapError = Effect.mapError(
    (error: {
      readonly _tag: "ModelUnavailable"
      readonly trouble: AiTrouble
      readonly retryable: boolean
    }): AiUnavailable => aiUnavailable({ kind: error.trouble, retryable: error.retryable })
  )

  static readonly is = S.is(this)
}
export declare namespace AiUnavailable {
  /**
   * `AiUnavailable` on the wire.
   *
   * @see {@link AiUnavailable} for the schema that checks fields such as `_tag` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "AiUnavailable"
    readonly kind: AiTrouble.Encoded
    readonly retryable: boolean
  }
}

/**
 * The failure of a model call of this kind, worded by `modelSentences`.
 *
 * **Details**
 *
 * A bad answer is always retryable, whatever `retryable` is given: the next answer may fit, and its sentence says try
 * again. Every adapter of a model port, live or scripted, makes its failure here, so they all say the same.
 *
 * **Example** (The failure of a model call of this kind, worded by modelSentences)
 *
 * ```ts
 * import { aiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
 *
 * aiUnavailable({ kind: "Busy", retryable: true }).reason // => "The model is busy right now. Try again in a minute."
 * ```
 *
 * @category constructors
 */
export const aiUnavailable = (input: { readonly kind: AiTrouble; readonly retryable: boolean }): AiUnavailable =>
  AiUnavailable.make({ kind: input.kind, retryable: AiTrouble.is.BadAnswer(input.kind) || input.retryable })
