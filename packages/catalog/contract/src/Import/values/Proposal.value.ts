/**
 * A fixed rule or model suggestion offered for one reviewed cell.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Struct from "effect/Struct"

import { absentAsNone } from "@beep/schema/Wire"

import { SuggestionByKind } from "../../Suggestion/values/SuggestionBy.value.ts"
import { SuggestionScore } from "../../Suggestion/values/SuggestionScore.value.ts"
import { $I } from "../../internal/identity.ts"
import { Field } from "../../values/Field.value.ts"
import { SuggestionId } from "../../values/SuggestionId.id.ts"
import { Confidence } from "./Confidence.value.ts"
import { ProblemKindId } from "./ProblemKindId.value.ts"
import { ProposalEvidence } from "./ProposalEvidence.value.ts"
import { ProposalGroupKey } from "./ProposalGroup.value.ts"

const proposalWireFields = {
  field: Field.annotateKey({ description: "The field the suggestion would change" }),
  kind: ProblemKindId.annotateKey({ description: "The kind of problem the change would settle" }),
  to: S.String.annotateKey({ description: "The value proposed for the field" }),
  by: SuggestionByKind.annotateKey({ description: "The rule or model that proposed the change" }),
  suggestionId: S.OptionFromOptionalKey(SuggestionId).annotateKey({
    description: "The stored suggestion behind this proposal, if there is one"
  }),
  lossless: S.Boolean.annotateKey({ description: "Whether the change alters form alone and has only one reading" }),
  confidence: Confidence.annotateKey({ description: "How strongly the file supports the proposed change" }),
  score: SuggestionScore.pipe(
    absentAsNone({
      description: "The probability that the proposed change is right, when its model suggestion was scored"
    }),
    S.withConstructorDefault(Effect.succeedNone)
  ),
  basis: ProposalEvidence.annotateKey({ description: "The evidence for proposing the change" }),
  alternatives: S.Array(S.String.annotateKey({ description: "Another possible value for the field" })).pipe(
    S.withConstructorDefault(Effect.succeed([])),
    S.annotateKey({ description: "The other readings a person may choose" })
  ),
  labels: S.Array(ProposalEvidence.annotateKey({ description: "Evidence to render as a choice label" })).pipe(
    S.withConstructorDefault(Effect.succeed([])),
    S.annotateKey({ description: "Choice labels in order, when the values alone are unclear" })
  ),
  targets: S.Array(Field.annotateKey({ description: "The field one choice changes" })).pipe(
    S.withConstructorDefault(Effect.succeed([])),
    S.annotateKey({ description: "Choice targets in order, when the choices affect different fields" })
  ),
  group: ProposalGroupKey.annotateKey({ description: "Which changes a single acceptance can settle" })
}

const picks = Struct.pick(proposalWireFields, ["alternatives", "labels", "targets"])

/**
 * How a proposed change should be read.
 *
 * **Details**
 *
 * A proposal can fix its form, offer one likely reading, ask, or come from a stored suggestion.
 *
 * @see {@link ProposalReading.Encoded} for the cases tagged `Form` and `Likely` among others
 * @category models
 */
export const ProposalReading = S.TaggedUnion({
  Form: {},
  Likely: {},
  Question: picks,
  Suggested: { suggestionId: SuggestionId, confidence: Confidence },
  Legacy: {
    ...picks,
    suggestionId: S.Option(SuggestionId),
    confidence: Confidence,
    lossless: S.Boolean
  }
}).pipe($I.annotate("ProposalReading", { description: "How a proposed change should be read." }))
export type ProposalReading = typeof ProposalReading.Type
export declare namespace ProposalReading {
  interface EncodedPicks {
    readonly alternatives: ReadonlyArray<string>
    readonly labels: ReadonlyArray<ProposalEvidence.Encoded>
    readonly targets: ReadonlyArray<Field.Encoded>
  }
  interface EncodedQuestion extends EncodedPicks {
    readonly _tag: "Question"
  }
  interface EncodedLegacy extends EncodedPicks {
    readonly _tag: "Legacy"
    readonly suggestionId: O.Option<string>
    readonly confidence: Confidence.Encoded
    readonly lossless: boolean
  }
  /**
   * The cases interpreted from the established wire fields.
   *
   * @see {@link ProposalReading} for the schema that checks the cases tagged `Form` and `Likely` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Form" }
    | { readonly _tag: "Likely" }
    | EncodedQuestion
    | { readonly _tag: "Suggested"; readonly suggestionId: string; readonly confidence: Confidence.Encoded }
    | EncodedLegacy
}

const emptyPicks = { alternatives: [], labels: [], targets: [] }
const noSuggestion = { suggestionId: O.none<SuggestionId>(), lossless: false }

interface ReadingFields {
  readonly suggestionId: O.Option<SuggestionId>
  readonly confidence: Confidence
  readonly lossless: boolean
  readonly alternatives: ReadonlyArray<string>
  readonly labels: ReadonlyArray<ProposalEvidence>
  readonly targets: ReadonlyArray<Field>
}

/**
 * The established flags and pick lists derived from the proposal's reading.
 *
 * @category converting
 */
export const proposalTraits: (reading: ProposalReading) => ReadingFields = ProposalReading.match({
  Form: () => ({ ...emptyPicks, ...noSuggestion, confidence: Confidence.Enum.High, lossless: true }),
  Likely: () => ({ ...emptyPicks, ...noSuggestion, confidence: Confidence.Enum.Medium }),
  Question: ({ alternatives, labels, targets }) => ({
    ...noSuggestion,
    confidence: Confidence.Enum.Low,
    alternatives,
    labels,
    targets
  }),
  Suggested: ({ suggestionId, confidence }) => ({
    ...emptyPicks,
    lossless: false,
    suggestionId: O.some(suggestionId),
    confidence
  }),
  Legacy: ({ suggestionId, confidence, lossless, alternatives, labels, targets }) => ({
    suggestionId,
    confidence,
    lossless,
    alternatives,
    labels,
    targets
  })
})

const chooseReading = (fields: ReadingFields): ProposalReading => {
  const reading = ProposalReading.cases
  const single = fields.alternatives.length + fields.labels.length + fields.targets.length === 0
  if (O.isSome(fields.suggestionId)) {
    return !fields.lossless && single
      ? reading.Suggested.make({ suggestionId: fields.suggestionId.value, confidence: fields.confidence })
      : reading.Legacy.make(fields)
  }
  return Confidence.match(fields.confidence, {
    High: () => (fields.lossless && single ? reading.Form.make({}) : reading.Legacy.make(fields)),
    Medium: () => (!fields.lossless && single ? reading.Likely.make({}) : reading.Legacy.make(fields)),
    Low: () => (fields.lossless ? reading.Legacy.make(fields) : reading.Question.make(fields))
  })
}

/**
 * The review's Proposal record
 *
 * **Details**
 *
 * A change offered for one cell, with its source, evidence and possible readings.
 * A scored model suggestion also carries its probability alongside the guard's reading.
 *
 * @see {@link Proposal.Encoded} for the flat proposal on the wire
 * @category models
 */
export class Proposal extends S.Opaque<Proposal, { readonly brand: unique symbol }>()(
  S.Struct(proposalWireFields).pipe(
    S.decodeTo(
      S.toType(
        S.Struct({
          ...Struct.pick(proposalWireFields, ["field", "kind", "to", "by", "basis", "group", "score"]),
          reading: ProposalReading
        })
      ),
      SchemaTransformation.transform({
        decode: ({ suggestionId, confidence, lossless, alternatives, labels, targets, ...data }) => ({
          ...data,
          reading: chooseReading({ suggestionId, confidence, lossless, alternatives, labels, targets })
        }),
        encode: ({ reading, ...data }) => ({ ...data, ...proposalTraits(reading) })
      })
    ),
    $I.annotate("Proposal", { description: "The review's Proposal record" })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}
export declare namespace Proposal {
  /**
   * The encoded form accepted by the `Proposal` schema.
   *
   * @see {@link Proposal} for the decoded reading and score
   * @category models
   */
  export interface Encoded {
    readonly field: Field.Encoded
    /** The kind of problem this change settles. */
    readonly kind: ProblemKindId.Encoded
    readonly to: string
    /** Who proposes it: a fixed rule, or a language model whose suggestion the guard checked and stored. */
    readonly by: SuggestionByKind.Encoded
    /**
     * The id of the stored suggestion behind it (`Suggestion.id`), when it came from one. Such a proposal is a guess
     * at a value the file does not hold: it never changes the row's outcome until the person accepts it.
     */
    readonly suggestionId?: string
    /**
     * True when the change is one of form only and has one reading: another way of writing the same value. Only these
     * are in force without the person (with `ruleFixes` "apply"), and only these are "safe" to take all at once.
     */
    readonly lossless: boolean
    /** high: form only, one reading. medium: a likely reading to accept or reject. low: a question, nothing preselected. */
    readonly confidence: Confidence.Encoded
    readonly score?: SuggestionScore.Encoded
    /** One sentence of evidence, with counts from the file's rows. */
    readonly basis: ProposalEvidence.Encoded
    /** The other values the person may pick when the proposal is a question (`confidence` low). */
    readonly alternatives: ReadonlyArray<string>
    /**
     * Words for `to` and then each of `alternatives`, in that order, when the values do not speak for themselves
     * ("a date (month first)", "Acme Industrial preferred"); empty when they do.
     */
    readonly labels: ReadonlyArray<ProposalEvidence.Encoded>
    /**
     * The field each pick writes, for `to` and then each of `alternatives`, in that order, when a question's readings
     * are not all values of `field`: a row discontinued yet active is settled by Active false or by an empty
     * Discontinued on. Empty when every pick is a value of `field`.
     */
    readonly targets: ReadonlyArray<Field.Encoded>
    /** Changes of one kind share a group, so one accept can settle them all. */
    readonly group: string
  }
}
