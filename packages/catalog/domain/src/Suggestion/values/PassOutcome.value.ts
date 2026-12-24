/**
 * What a pass that worked out suggestions for an import did, as the import keeps it and a screen reads it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { SuggestionAnswer } from "@inventory/catalog-contract/Import/values/SuggestionAnswer.value"
import { SuggestionLine } from "@inventory/catalog-contract/Import/values/SuggestionLine.value"

import { $I } from "../../internal/identity.ts"

/**
 * What one pass did: the suggestions it made, or that it made none because the store was not reached
 *
 * **Details**
 *
 * `Done` carries how many suggestions the pass stored, who answered (a model, or the rules with the reason) and the
 * lines the person reads. `Failed` is a pass whose suggestions could not be read or stored after its tries: nothing
 * was made, and the person can ask again.
 *
 * @see {@link PassOutcome.Encoded} for the cases tagged `Done` and `Failed`
 * @category models
 */
export const PassOutcome = S.TaggedUnion({
  Done: {
    made: S.Natural.annotateKey({ description: "How many suggestions this pass stored" }),
    answeredBy: SuggestionAnswer.pipe(S.annotateKey({ description: "The model that answered, or the rules and why" })),
    lines: S.NonEmptyArray(SuggestionLine).annotateKey({ description: "What happened, in the lines the person reads" })
  },
  Failed: {}
}).pipe(
  $I.annotate("PassOutcome", {
    description: "What one pass did: the suggestions it made, or that it made none because the store was not reached"
  })
)
export type PassOutcome = typeof PassOutcome.Type
export declare namespace PassOutcome {
  /**
   * The `PassOutcome` shape as it is encoded.
   *
   * @see {@link PassOutcome} for the schema that checks the cases tagged `Done` and `Failed`
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "Done"
        readonly made: number
        readonly answeredBy: SuggestionAnswer.Encoded
        readonly lines: readonly [SuggestionLine.Encoded, ...ReadonlyArray<SuggestionLine.Encoded>]
      }
    | { readonly _tag: "Failed" }
}

/**
 * A pass's outcome as the one text an import's event and state hold
 *
 * **Details**
 *
 * The import's state holds no structure of a pass: it keeps the text, and a reader decodes it here. The empty text of
 * an import no pass has ended on decodes to nothing.
 *
 * **Example** (Read what the last pass did)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 *
 * import { PassOutcome, PassOutcomeText } from "@inventory/catalog-domain/Suggestion/values/PassOutcome.value"
 *
 * const text = Effect.runSync(PassOutcomeText.encodeEffect(PassOutcome.cases.Failed.make({})))
 *
 * O.isSome(PassOutcomeText.decodeOption(text)) // => true
 * O.isNone(PassOutcomeText.decodeOption("")) // => true
 * ```
 *
 * @see {@link PassOutcomeText.Encoded} for the pass outcome text supplied as a string
 * @see {@link PassOutcome} for the result decoded from the text
 * @category models
 */
export const PassOutcomeText = S.fromJsonString(PassOutcome).pipe(
  $I.annotate("PassOutcomeText", {
    description: "A pass's outcome as the one text an import's event and state hold"
  }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)
export type PassOutcomeText = typeof PassOutcomeText.Type
export declare namespace PassOutcomeText {
  /**
   * The `PassOutcomeText` shape as it is encoded.
   *
   * @see {@link PassOutcomeText} for the schema that checks the pass outcome text supplied as a string
   * @category models
   */
  export type Encoded = string
}
