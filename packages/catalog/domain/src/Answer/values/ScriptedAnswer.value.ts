/**
 * Scripted replies shared by the view reader and suggestion test layers.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { AiTrouble } from "@inventory/catalog-contract/Answer/values/AiTrouble.value"

import { $I } from "../../internal/identity.ts"

const ScriptedAnswerKind = LiteralKit(["Answer", "Trouble"]).pipe(
  $I.annotate("ScriptedAnswerKind", {
    description: "Whether the model twin gives an answer or reports trouble."
  })
)

class ScriptedValue extends S.Opaque<ScriptedValue, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag(ScriptedAnswerKind.Enum.Answer), value: S.Unknown }).pipe(
    $I.annotate("ScriptedValue", {
      description: "A model twin's answer before the question's schema decodes it."
    })
  )
) {}

class ScriptedTrouble extends S.Opaque<ScriptedTrouble, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(ScriptedAnswerKind.Enum.Trouble),
    trouble: AiTrouble,
    retryable: S.Boolean
  }).pipe($I.annotate("ScriptedTrouble", { description: "The trouble reported by the model twin." }))
) {}

/**
 * An answer or a model trouble supplied to the model twin.
 *
 * **Details**
 *
 * What a twin answers one question with: a value (decoded through the question's schema), or a trouble.
 *
 * @see {@link ScriptedAnswer.Encoded} for the answer or provider trouble a test supplies to the model twin
 * @category models
 */
export const ScriptedAnswer = ScriptedAnswerKind.mapMembers(() => Tuple.make(ScriptedValue, ScriptedTrouble)).pipe(
  $I.annotate("ScriptedAnswer", { description: "An answer or a model trouble supplied to the model twin." }),
  S.toTaggedUnion("kind")
)
export type ScriptedAnswer = typeof ScriptedAnswer.Type
export declare namespace ScriptedAnswer {
  /**
   * The `ScriptedAnswer` shape as it is encoded.
   *
   * @see {@link ScriptedAnswer} for the schema that reads the reply kind and checks the trouble and retry flag
   * @category models
   */
  export type Encoded =
    | { readonly kind: "Answer"; readonly value: unknown }
    | { readonly kind: "Trouble"; readonly trouble: AiTrouble.Encoded; readonly retryable: boolean }
}
