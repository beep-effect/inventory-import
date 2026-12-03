/**
 * A fixed rule or model suggestion offered for one reviewed cell.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { SuggestionByKind } from "../../Suggestion/values/SuggestionBy.value.ts"
import { Field } from "../../values/Field.value.ts"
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
    field: Field,
    kind: ProblemKindId,
    to: S.String,
    by: SuggestionByKind,
    suggestionId: S.Option(S.String),
    lossless: S.Boolean,
    confidence: Confidence,
    basis: ProposalEvidence,
    alternatives: S.Array(S.String).pipe(S.withConstructorDefault(Effect.succeed([]))),
    labels: S.Array(ProposalEvidence).pipe(S.withConstructorDefault(Effect.succeed([]))),
    targets: S.Array(Field).pipe(S.withConstructorDefault(Effect.succeed([]))),
    group: S.String
  }).annotate({ identifier: "Proposal", description: "The review's Proposal record." })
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
    readonly suggestionId: O.Option<string>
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
