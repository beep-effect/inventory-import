/**
 * A fixed rule or model suggestion offered for one reviewed cell.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { SuggestionByKind } from "../../Suggestion/values/SuggestionBy.value.ts"
import { $I } from "../../internal/identity.ts"
import { Field } from "../../values/Field.value.ts"
import { SuggestionId } from "../../values/SuggestionId.id.ts"
import { Confidence } from "./Confidence.value.ts"
import { ProblemKindId } from "./ProblemKindId.value.ts"
import { ProposalEvidence } from "./ProposalEvidence.value.ts"

/**
 * A change to one cell that a rule proposes, with who proposes it, how sure it is and the evidence.
 *
 * @category models
 */
export class Proposal extends S.Opaque<Proposal, { readonly brand: unique symbol }>()(
  S.Struct({
    field: Field.annotateKey({ description: "The field the suggestion would change" }),
    kind: ProblemKindId.annotateKey({ description: "The kind of problem the change would settle" }),
    to: S.String.annotateKey({ description: "The value proposed for the field" }),
    by: SuggestionByKind.annotateKey({ description: "The rule or model that proposed the change" }),
    suggestionId: S.OptionFromOptionalKey(SuggestionId).annotateKey({
      description: "The stored suggestion behind this proposal, if there is one"
    }),
    lossless: S.Boolean.annotateKey({ description: "Whether the change alters form alone and has only one reading" }),
    confidence: Confidence.annotateKey({ description: "How strongly the file supports the proposed change" }),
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
    group: S.String.annotateKey({ description: "Which changes a single acceptance can settle" })
  }).pipe($I.annotate("Proposal", { description: "The review's Proposal record." }))
) {}
export declare namespace Proposal {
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
