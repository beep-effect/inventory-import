/**
 * The stable identifier, wording and expected answer of a question over the document graph.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * A saved question about the documents
 *
 * **Details**
 *
 * An empty answer can be required; an inventory answer is reported as it grows.
 *
 * @see {@link KnowledgeQuestion.Encoded} for fields such as `id` and `wording`
 * @category models
 */
export class KnowledgeQuestion extends S.Opaque<KnowledgeQuestion, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.NonEmptyString.pipe(S.annotateKey({ description: "The identifier printed with this question" })),
    wording: S.NonEmptyString.pipe(S.annotateKey({ description: "What the graph must answer" })),
    expectEmpty: S.Boolean.pipe(S.annotateKey({ description: "Whether a row in the answer fails the check" }))
  }).pipe($I.annotate("KnowledgeQuestion", { description: "A saved question about the documents" }))
) {}

export declare namespace KnowledgeQuestion {
  /**
   * The written form of a question.
   *
   * @see {@link KnowledgeQuestion} for the schema that checks fields such as `id` and `wording`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly wording: string
    readonly expectEmpty: boolean
  }
}
