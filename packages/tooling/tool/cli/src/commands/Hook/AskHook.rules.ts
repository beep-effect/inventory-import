/**
 * What `hook ask` refuses: a question whose first option is not the one recommended. Every question put through
 * Claude Code's `AskUserQuestion` carries exactly one option whose label ends "(Recommended)", and it is the first.
 *
 * **Details**
 *
 * decision: 2026-12-05-a-hook-refuses-a-question-without-a-recommendation
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * One option of a question, by the label the person reads
 *
 * **Details**
 *
 * The rest of the option (its description, its preview) is not read.
 *
 * @see {@link AskOption.Encoded} for the `label` field
 * @category models
 */
export class AskOption extends S.Opaque<AskOption, { readonly brand: unique symbol }>()(
  S.Struct({
    label: S.String.pipe(S.annotateKey({ description: "The words of the option" }))
  }).pipe($I.annotate("AskOption", { description: "One option of a question, by the label the person reads" }))
) {}
export declare namespace AskOption {
  /**
   * `AskOption` on the wire.
   *
   * @see {@link AskOption} for the schema that checks the `label` field
   * @category models
   */
  export interface Encoded {
    readonly label: string
  }
}

/**
 * One question of an AskUserQuestion call
 *
 * **Details**
 *
 * The question's words and its options, in the order the person sees them.
 *
 * @see {@link AskQuestion.Encoded} for the `question` and `options` fields
 * @category models
 */
export class AskQuestion extends S.Opaque<AskQuestion, { readonly brand: unique symbol }>()(
  S.Struct({
    question: S.String.pipe(S.annotateKey({ description: "The words of the question" })),
    options: S.Array(AskOption).pipe(S.annotateKey({ description: "The options, in the order they are shown" }))
  }).pipe($I.annotate("AskQuestion", { description: "One question of an AskUserQuestion call" }))
) {}
export declare namespace AskQuestion {
  /**
   * `AskQuestion` on the wire.
   *
   * @see {@link AskQuestion} for the schema that checks the `question` and `options` fields
   * @category models
   */
  export interface Encoded {
    readonly question: string
    readonly options: ReadonlyArray<AskOption.Encoded>
  }
}

/**
 * The PreToolUse payload of an AskUserQuestion call
 *
 * **Details**
 *
 * Claude Code writes it on the hook's standard input; only the questions are read.
 *
 * @see {@link AskPayload.Encoded} for the `tool_input` field
 * @category models
 */
export class AskPayload extends S.Opaque<AskPayload, { readonly brand: unique symbol }>()(
  S.Struct({
    tool_input: S.Struct({
      questions: S.Array(AskQuestion).pipe(S.annotateKey({ description: "The questions of the call" }))
    }).pipe(S.annotateKey({ description: "What the agent asked" }))
  }).pipe($I.annotate("AskPayload", { description: "The PreToolUse payload of an AskUserQuestion call" }))
) {
  static readonly FromJson = S.fromJsonString(AskPayload).pipe(
    withStatics((codec) => ({ decodeUnknownOption: S.decodeUnknownOption(codec) }))
  )
}
export declare namespace AskPayload {
  /**
   * `AskPayload` on the wire.
   *
   * @see {@link AskPayload} for the schema that checks the `tool_input` field
   * @category models
   */
  export interface Encoded {
    readonly tool_input: { readonly questions: ReadonlyArray<AskQuestion.Encoded> }
  }
}

/** The mark a recommended option's label ends with. */
const recommendedMark = "(Recommended)"

/**
 * Whether an option is marked as the one recommended.
 *
 * @category predicates
 */
export const isRecommended = (option: AskOption): boolean => Str.endsWith(recommendedMark)(Str.trim(option.label))

/** What is wrong with one question, if anything. */
const questionFault = (question: AskQuestion): O.Option<string> => {
  const marked = A.filter(question.options, isRecommended)
  const first = A.head(question.options)
  if (A.isReadonlyArrayEmpty(marked))
    return O.some(`"${question.question}": no option's label ends "${recommendedMark}".`)
  if (marked.length > 1)
    return O.some(`"${question.question}": ${marked.length} options are marked "${recommendedMark}"; mark one.`)
  if (!O.exists(first, isRecommended))
    return O.some(`"${question.question}": the option marked "${recommendedMark}" is not the first.`)
  return O.none()
}

/**
 * The refusal for an AskUserQuestion payload, or none: each question must have exactly one option whose label ends
 * "(Recommended)", and it must be the first. A payload that cannot be read is let through, as every hook does.
 *
 * @category getters
 */
export const askRefusal = (payload: string): O.Option<string> =>
  O.flatMap(AskPayload.FromJson.decodeUnknownOption(payload), (decoded) => {
    const faults = A.filterMap(decoded.tool_input.questions, Filter.fromPredicateOption(questionFault))
    return A.isReadonlyArrayEmpty(faults)
      ? O.none()
      : O.some(
          A.join(
            [
              'Every question to Benjamin puts your recommended option first, its label ending "(Recommended)", and marks no other (CLAUDE.md, "Decisions by dialog"; the grilling skill). Ask again with:',
              ...A.map(faults, (fault) => `- ${fault}`)
            ],
            "\n"
          )
        )
  })
