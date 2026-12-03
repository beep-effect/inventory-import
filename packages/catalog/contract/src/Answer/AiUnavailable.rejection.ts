/**
 * Why no model answered: the words for the five troubles the screens know (`AiTrouble`), and the failure an endpoint
 * answers with (503). Plain values first, so the browser can take the sentences without the schema.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { ModelTrouble } from "./values/AiTrouble.value.ts"
import { AiTrouble } from "./values/AiTrouble.value.ts"

/**
 * The five model failures, each with what happened and what to do: the one place they are worded. A refused key or an
 * empty credit is not "try again", since trying again will not help; the exact cause is in the server's log. The
 * server words every `AiUnavailable` with these, and so does the line that says the rules answered instead.
 *
 * @example modelSentences.busy // "The model is busy right now. Try again in a minute."
 */
export const modelSentences: Readonly<Record<ModelTrouble, string>> = {
  NoKey: "No AI key is set up, so the model was not asked. Everything else works without it.",
  Off: "AI is turned off, so the model was not asked. Everything else works without it.",
  Refused: "AI is not available on this copy of the app. Everything else works without it.",
  Busy: "The model is busy right now. Try again in a minute.",
  BadAnswer: "The model answered, but its answer could not be used. Nothing it said was kept; try again.",
  Down: "The model is not answering right now. Try again later."
}

/**
 * The model could not be used: no key, AI turned off, a provider that is down or busy, a timeout, or an answer that
 * did not fit. `reason` is `modelSentences[kind]`, a sentence for the person (`aiUnavailable` makes it); the
 * provider's own text goes to the log, never to the screen.
 */
export class AiUnavailable extends S.TaggedError<AiUnavailable, { readonly brand: unique symbol }>()(
  "AiUnavailable",
  {
    reason: S.String.annotateKey({ description: "What happened, in words for the person. No provider text." }),
    kind: AiTrouble,
    retryable: S.Boolean.annotateKey({
      description:
        "True when trying again may work: a busy or down provider, or a bad answer (the next answer may fit, and its sentence says try again). False for no key, AI turned off, a refused key."
    })
  },
  { httpApiStatus: 503, description: "No model could answer. Features fall back to their non-AI path." }
) {}
/** `AiUnavailable` on the wire. */
export declare namespace AiUnavailable {
  export interface Encoded {
    readonly _tag: "AiUnavailable"
    readonly reason: string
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
  AiUnavailable.make({ reason: modelSentences[input.kind], kind: input.kind, retryable: input.retryable })
