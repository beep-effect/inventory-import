/**
 * Why no model answered: the words for the five troubles the screens know (`AiTrouble`), and the failure an endpoint
 * answers with (503). Plain values first, so the browser can take the sentences without the schema.
 *
 * @packageDocumentation
 */

import * as R from "effect/Record"
import * as S from "effect/Schema"

import type { Book, Catalog } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"

import { $I } from "../internal/identity.ts"
import { AiTrouble } from "./values/AiTrouble.value.ts"

/**
 * The five model failures, each with what happened and what to do: the one place they are worded. A refused key or an
 * empty credit is not "try again", since trying again will not help; the exact cause is in the server's log. The
 * server words every `AiUnavailable` with these, and so does the line that says the rules answered instead.
 *
 * @example modelSentences.busy // "The model is busy right now. Try again in a minute."
 */
const englishTroubles = {
  NoKey: "No AI key is set up, so the model was not asked. Everything else works without it.",
  Off: "AI is turned off, so the model was not asked. Everything else works without it.",
  Refused: "AI is not available on this copy of the app. Everything else works without it.",
  Busy: "The model is busy right now. Try again in a minute.",
  BadAnswer: "The model answered, but its answer could not be used. Nothing it said was kept; try again.",
  Down: "The model is not answering right now. Try again later."
} satisfies Catalog<typeof AiTrouble>

/** The model troubles, rendered by the active reader. */
export const modelTroubles = { cases: AiTrouble, en: englishTroubles, es: {}, "es-MX": {} } satisfies Book<
  typeof AiTrouble
>

/** The same catalog words that the app supplies to its shared failure presenter. */
export const modelSentences = R.map(englishTroubles, (_text, kind) => English.words.say(kind, modelTroubles))

/**
 * The model could not be used: no key, AI turned off, a provider that is down or busy, a timeout, or an answer that
 * did not fit. `reason` is `modelSentences[kind]`, a sentence for the person (`aiUnavailable` makes it); the
 * provider's own text goes to the log, never to the screen.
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
}
/** `AiUnavailable` on the wire. */
export declare namespace AiUnavailable {
  export interface Encoded {
    readonly _tag: "AiUnavailable"
    readonly kind: AiTrouble.Encoded
    readonly retryable: boolean
  }
}

/**
 * The failure of a model call of this kind, worded by `modelSentences`.
 *
 * @example
 * aiUnavailable({ kind: "busy", retryable: true }).reason // "The model is busy right now. Try again in a minute."
 */
export const aiUnavailable = (input: { readonly kind: AiTrouble; readonly retryable: boolean }): AiUnavailable =>
  AiUnavailable.make(input)
