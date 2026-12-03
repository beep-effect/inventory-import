/**
 * A value an import wrote that differs from its file: by a rule, by a proposal the person accepted, or typed. The
 * stored columns are read and written by the two mappers here.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Tuple from "effect/Tuple"

import type { Book, Catalog } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { Field } from "../../values/Field.value.ts"
import { storedEvidence } from "../ProposalEvidence.catalog.ts"
import { ChangeSource } from "./ChangeSource.value.ts"
import { Confidence } from "./Confidence.value.ts"
import { ProposalEvidence } from "./ProposalEvidence.value.ts"

/** The three ways a value that differs from the file came to stand. */
export const ChangeHow = LiteralKit(["appliedByRule", "acceptedProposal", "typed"]).annotate({
  identifier: "ChangeHow",
  description:
    "appliedByRule: a form-only rule wrote it and nobody undid it. acceptedProposal: the person accepted a rule's or a model's proposal. typed: the person typed or chose it"
})
/** The decoded value of `ChangeHow`. */
export type ChangeHow = typeof ChangeHow.Type
/** `ChangeHow` on the wire. */
export declare namespace ChangeHow {
  export type Encoded = "appliedByRule" | "acceptedProposal" | "typed"
}

// What every change says: the field, the file's value and the value written in its place.
const changed = {
  field: Field,
  from: S.String.pipe(S.annotateKey({ description: "The value as the file gives it", examples: ["bx"] })),
  to: S.String.pipe(S.annotateKey({ description: "The value the import wrote in its place", examples: ["BX"] }))
}
const proposalBasis = ProposalEvidence.pipe(
  S.annotateKey({ description: "What the proposal rested on, in a sentence" })
)
const proposalConfidence = Confidence.pipe(
  S.annotateKey({
    description:
      "How sure the proposal's source was. Left out for a proposal stored before confidence was kept: nothing is " +
      "claimed for it."
  }),
  S.OptionFromOptionalKey
)

class AppliedByRule extends S.Opaque<AppliedByRule, { readonly brand: unique symbol }>()(
  S.Struct({ how: S.tag("appliedByRule"), ...changed, basis: proposalBasis, confidence: proposalConfidence }).annotate({
    identifier: "AppliedByRule",
    description: "A form-only rule wrote the value, and nobody undid it"
  })
) {}

class AcceptedProposal extends S.Opaque<AcceptedProposal, { readonly brand: unique symbol }>()(
  S.Struct({
    how: S.tag("acceptedProposal"),
    ...changed,
    source: ChangeSource.pick(["rule", "model"]).pipe(
      S.annotateKey({ description: "Who proposed it: a rule, or a model's suggestion" })
    ),
    basis: proposalBasis,
    confidence: proposalConfidence
  }).annotate({ identifier: "AcceptedProposal", description: "The person accepted a rule's or a model's proposal" })
) {}

class TypedValue extends S.Opaque<TypedValue, { readonly brand: unique symbol }>()(
  S.Struct({ how: S.tag("typed"), ...changed }).annotate({
    identifier: "TypedValue",
    description: "The person typed or chose the value"
  })
) {}

/**
 * One value that differs from the file, by how it came to stand: a rule applied it, the person accepted a proposal,
 * or the person typed it. Only a value that came from a proposal has a basis and a confidence; `changeSource` and
 * `changeDecidedBy` answer who was behind it in each case.
 */
export const Change = ChangeHow.mapMembers(() => Tuple.make(AppliedByRule, AcceptedProposal, TypedValue))
  .annotate({
    identifier: "Change",
    description: "One value that differs from the file, and how it came to stand"
  })
  .pipe(
    S.toTaggedUnion("how"),
    withStatics((Cases) => {
      type Cases = typeof Cases.Type
      return {
        changeSource: (change: Cases): ChangeSource =>
          Cases.match(change, {
            appliedByRule: (): ChangeSource => "rule",
            acceptedProposal: (accepted): ChangeSource => accepted.source,
            typed: (): ChangeSource => "person"
          }),
        changeDecidedBy: (change: Cases): "rule" | "person" => (Cases.guards.appliedByRule(change) ? "rule" : "person"),
        changeBasis: (change: Cases): O.Option<ProposalEvidence> =>
          Cases.guards.typed(change) ? O.none() : O.some(change.basis),
        changeConfidence: (change: Cases): O.Option<Confidence> =>
          Cases.guards.typed(change) ? O.none() : change.confidence
      }
    })
  )
/** The decoded value of `Change`: one value that differs from the file, and how it came to stand. */
export type Change = typeof Change.Type
/** `Change` on the wire. */
export declare namespace Change {
  export type Encoded =
    | {
        readonly how: "appliedByRule"
        readonly field: Field.Encoded
        readonly from: string
        readonly to: string
        readonly basis: ProposalEvidence.Encoded
        readonly confidence?: Confidence.Encoded
      }
    | {
        readonly how: "acceptedProposal"
        readonly field: Field.Encoded
        readonly from: string
        readonly to: string
        readonly source: "rule" | "model"
        readonly basis: ProposalEvidence.Encoded
        readonly confidence?: Confidence.Encoded
      }
    | { readonly how: "typed"; readonly field: Field.Encoded; readonly from: string; readonly to: string }
}

/** Where the new value came from: a rule, a model's suggestion, or the person. */
export const changeSource = Change.changeSource

/** Who put the value in force: the rule that applied it, or the person who accepted or typed it. */
export const changeDecidedBy = Change.changeDecidedBy

/** What a proposal rested on; none for a value the person typed. */
export const changeBasis = Change.changeBasis

/** How sure a proposal's source was; none for a value the person typed. */
export const changeConfidence = Change.changeConfidence

/** The words `importChange.how` has always held, one for each way a change came to stand. */
export const ChangeHowWords = LiteralKit([
  "applied by a rule",
  "accepted a proposal",
  "typed or chose a value"
]).annotate({
  identifier: "ChangeHowWords",
  description: "How a change came to stand, in the words the importChange table stores"
})
/** The decoded value of `ChangeHowWords`. */
export type ChangeHowWords = typeof ChangeHowWords.Type
/** The encoded value of `ChangeHowWords`, written out. */
export declare namespace ChangeHowWords {
  export type Encoded = "applied by a rule" | "accepted a proposal" | "typed or chose a value"
}

/** The words `importChange.how` has always held for each case, and the activity view shows where there is no basis. */
export const changeHowWords = {
  appliedByRule: "applied by a rule",
  acceptedProposal: "accepted a proposal",
  typed: "typed or chose a value"
} as const satisfies Catalog<typeof ChangeHow>

/** The wording shared by the activity view and the stored change. */
const howBook = { cases: ChangeHow, en: changeHowWords, es: {}, "es-MX": {} } satisfies Book<typeof ChangeHow>
export const sayChangeHow = English.words.say(howBook)

/** A change as the columns of `importChange` store it; `basis` and `confidence` are null for a typed value. */
export type StoredChange = {
  readonly field: Field
  readonly from: string
  readonly to: string
  readonly source: ChangeSource
  readonly how: ChangeHowWords
  readonly basis: O.Option<string>
  readonly confidence: O.Option<Confidence>
}

/**
 * What a proposal stored by an older build, with no basis, reads as: no basis. Its confidence stays absent: a
 * proposal that recorded none claims none (Benjamin, 2026-11-26).
 */
const unrecordedBasis = ""

/** The change the stored columns say. */
export const changeFromStored = (stored: StoredChange): Change => {
  const core = { field: stored.field, from: stored.from, to: stored.to }
  const said = {
    basis: ProposalEvidence.cases.Legacy.make({ text: O.getOrElse(stored.basis, () => unrecordedBasis) }),
    confidence: stored.confidence
  }
  return ChangeHowWords.match(stored.how, {
    "typed or chose a value": () => TypedValue.make(core),
    "applied by a rule": () => AppliedByRule.make({ ...core, ...said }),
    "accepted a proposal": () =>
      AcceptedProposal.make({ ...core, source: stored.source === "model" ? "model" : "rule", ...said })
  })
}

/** A change as `importChange`'s columns: the inverse of `changeFromStored`, with who put it in force. */
export const changeToStored = (change: Change): StoredChange & { readonly decidedBy: "rule" | "person" } => ({
  field: change.field,
  from: change.from,
  to: change.to,
  source: changeSource(change),
  decidedBy: changeDecidedBy(change),
  how: changeHowWords[change.how],
  basis: O.map(changeBasis(change), storedEvidence),
  confidence: changeConfidence(change)
})

/** The same change through the English basis of existing D1 JSON records. */
const persistedBasis = S.String.pipe(
  S.decodeTo(
    ProposalEvidence,
    SchemaTransformation.transform({
      decode: (text): ProposalEvidence => ProposalEvidence.cases.Legacy.make({ text }),
      encode: storedEvidence
    })
  )
)
export const StoredJsonChange = S.Union([
  S.Struct({ ...AppliedByRule.fields, basis: persistedBasis }),
  S.Struct({ ...AcceptedProposal.fields, basis: persistedBasis }),
  TypedValue
]).pipe(S.toTaggedUnion("how"), S.decodeTo(S.toType(Change)))
export type StoredJsonChange = typeof StoredJsonChange.Type
export declare namespace StoredJsonChange {
  export type Encoded =
    | {
        readonly how: "appliedByRule"
        readonly field: Field.Encoded
        readonly from: string
        readonly to: string
        readonly basis: string
        readonly confidence?: Confidence.Encoded
      }
    | {
        readonly how: "acceptedProposal"
        readonly field: Field.Encoded
        readonly from: string
        readonly to: string
        readonly source: "rule" | "model"
        readonly basis: string
        readonly confidence?: Confidence.Encoded
      }
    | { readonly how: "typed"; readonly field: Field.Encoded; readonly from: string; readonly to: string }
}
