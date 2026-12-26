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
import { modelEntry } from "@beep/locale/Entry"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../../internal/identity.ts"
import { Field } from "../../values/Field.value.ts"
import { storedEvidence } from "../ProposalEvidence.catalog.ts"
import { ChangeSource } from "./ChangeSource.value.ts"
import { Confidence } from "./Confidence.value.ts"
import { ProposalEvidence, recordedEvidence } from "./ProposalEvidence.value.ts"

/**
 * appliedByRule: a form-only rule wrote it and nobody undid it. AcceptedProposal: the person accepted a rule's or a model's proposal. Typed: the person typed or chose it
 *
 * **Details**
 *
 * The three ways a value that differs from the file came to stand.
 *
 * @see {@link ChangeHow.Encoded} for the input alternatives including `"AppliedByRule"` and `"AcceptedProposal"`
 * @category models
 */
export const ChangeHow = LiteralKit(["AppliedByRule", "AcceptedProposal", "Typed"]).pipe(
  $I.annotate("ChangeHow", {
    description:
      "appliedByRule: a form-only rule wrote it and nobody undid it. AcceptedProposal: the person accepted a rule's or a model's proposal. Typed: the person typed or chose it"
  })
)
export type ChangeHow = typeof ChangeHow.Type
export declare namespace ChangeHow {
  /**
   * `ChangeHow` on the wire.
   *
   * @see {@link ChangeHow} for the schema that distinguishes the cases including `"AppliedByRule"` and `"AcceptedProposal"`
   * @category models
   */
  export type Encoded = "AppliedByRule" | "AcceptedProposal" | "Typed"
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
  S.Struct({ how: S.tag("AppliedByRule"), ...changed, basis: proposalBasis, confidence: proposalConfidence }).pipe(
    $I.annotate("AppliedByRule", {
      description: "A form-only rule wrote the value, and nobody undid it"
    })
  )
) {}

class AcceptedProposal extends S.Opaque<AcceptedProposal, { readonly brand: unique symbol }>()(
  S.Struct({
    how: S.tag("AcceptedProposal"),
    ...changed,
    source: ChangeSource.pick(["Rule", "Model"]).pipe(
      S.annotateKey({ description: "Who proposed it: a rule, or a model's suggestion" })
    ),
    basis: proposalBasis,
    confidence: proposalConfidence
  }).pipe($I.annotate("AcceptedProposal", { description: "The person accepted a rule's or a model's proposal" }))
) {}

class TypedValue extends S.Opaque<TypedValue, { readonly brand: unique symbol }>()(
  S.Struct({ how: S.tag("Typed"), ...changed }).pipe(
    $I.annotate("TypedValue", {
      description: "The person typed or chose the value"
    })
  )
) {}

/**
 * One value that differs from the file, and how it came to stand
 *
 * **Details**
 *
 * One value that differs from the file, by how it came to stand: a rule applied it, the person accepted a proposal,
 * or the person typed it. Only a value the person typed has no basis and no confidence; `changeSource` and
 * `changeDecidedBy` answer who was behind it in each case.
 *
 * One value that differs from the file, and how it came to stand.
 *
 * {@link ChangeHow} records how the value came to stand. {@link ChangeSource} identifies who was behind it.
 *
 * @see {@link Change.Encoded} for input fields such as `how` and `field`
 * @category models
 */
export const Change = ChangeHow.mapMembers(() => Tuple.make(AppliedByRule, AcceptedProposal, TypedValue)).pipe(
  $I.annotate("Change", {
    description: "One value that differs from the file, and how it came to stand"
  }),
  S.toTaggedUnion("how"),
  withStatics((Cases) => {
    type Cases = typeof Cases.Type
    return {
      changeSource: (change: Cases): ChangeSource =>
        Cases.match(change, {
          AppliedByRule: (): ChangeSource => "Rule",
          AcceptedProposal: (accepted): ChangeSource => accepted.source,
          Typed: (): ChangeSource => "Person"
        }),
      changeDecidedBy: (change: Cases): "Rule" | "Person" => (Cases.guards.AppliedByRule(change) ? "Rule" : "Person"),
      changeBasis: (change: Cases): O.Option<ProposalEvidence> =>
        Cases.guards.Typed(change) ? O.none() : O.some(change.basis),
      changeConfidence: (change: Cases): O.Option<Confidence> =>
        Cases.guards.Typed(change) ? O.none() : change.confidence
    }
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)
export type Change = typeof Change.Type
export declare namespace Change {
  /**
   * `Change` on the wire.
   *
   * @see {@link Change} for the schema that checks input fields such as `how` and `field`
   * @category models
   */
  export type Encoded =
    | {
        readonly how: "AppliedByRule"
        readonly field: Field.Encoded
        readonly from: string
        readonly to: string
        readonly basis: ProposalEvidence.Encoded
        readonly confidence?: Confidence.Encoded
      }
    | {
        readonly how: "AcceptedProposal"
        readonly field: Field.Encoded
        readonly from: string
        readonly to: string
        readonly source: "Rule" | "Model"
        readonly basis: ProposalEvidence.Encoded
        readonly confidence?: Confidence.Encoded
      }
    | { readonly how: "Typed"; readonly field: Field.Encoded; readonly from: string; readonly to: string }
}

/**
 * Where the new value came from: a rule, a model's suggestion, or the person.
 *
 * @category getters
 */
export const changeSource = Change.changeSource

/**
 * Who put the value in force: the rule that applied it, or the person who accepted or typed it.
 *
 * @category getters
 */
export const changeDecidedBy = Change.changeDecidedBy

/**
 * What a proposal rested on; none for a value the person typed.
 *
 * @category getters
 */
export const changeBasis = Change.changeBasis

/**
 * How sure a proposal's source was; none for a value the person typed.
 *
 * @category getters
 */
export const changeConfidence = Change.changeConfidence

/**
 * The words Activity shows for each change without a basis.
 *
 * @category constants
 */
export const changeHowWords = {
  AppliedByRule: "applied by a rule",
  AcceptedProposal: "accepted a proposal",
  Typed: "typed or chose a value"
} as const satisfies Catalog<typeof ChangeHow>

/**
 * The English action labels persisted before PascalCase storage.
 *
 * @see {@link ChangeHowWords.Encoded} for the words assigned to each change method
 * @see {@link ChangeHow} for the current names for the stored methods
 * @category models
 */
export const ChangeHowWords = S.Literals([
  changeHowWords.AppliedByRule,
  changeHowWords.AcceptedProposal,
  changeHowWords.Typed
]).pipe(
  $I.annotate("ChangeHowWords", { description: "The English action labels persisted before PascalCase storage." }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type ChangeHowWords = typeof ChangeHowWords.Type
export declare namespace ChangeHowWords {
  /**
   * The historical wording retained for how a change was made.
   *
   * @see {@link ChangeHowWords} for the schema that checks the words assigned to each change method
   * @category models
   */
  export type Encoded = (typeof changeHowWords)[ChangeHow]
}

/**
 * The wording shared by the activity view and the stored change.
 *
 * @category constants
 */
export const changeHowBook = {
  cases: ChangeHow,
  en: changeHowWords,
  es: {
    AppliedByRule: modelEntry({
      text: "aplicado por una regla",
      sourceHash: "d1c923e2bbb1f229312db3236417f3b8137144c2f5f8a10d84d68406d8709f80",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    AcceptedProposal: modelEntry({
      text: "aceptó una propuesta",
      sourceHash: "86e88be1987754de134cd0986097d49a80588d9b253e47f76161fd96f03d909b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Typed: modelEntry({
      text: "escribió o eligió un valor",
      sourceHash: "f53c26e351740d2eb3c93f85957c625c2a3c82c151686f49e90a7401516c1d12",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof ChangeHow>
/**
 * Render the change action for the English activity view.
 *
 * @category formatting
 */
export const sayChangeHow = English.words.say(changeHowBook)

/**
 * A stored change read as flat fields, one for each part of it; `basis` and `confidence` are null for a typed value.
 *
 * @category models
 */
export type StoredChange = {
  readonly field: Field
  readonly from: string
  readonly to: string
  readonly source: ChangeSource
  readonly how: ChangeHow | ChangeHowWords
  readonly basis: O.Option<string | ProposalEvidence>
  readonly confidence: O.Option<Confidence>
}

/**
 * What a proposal stored by an older build, with no basis, reads as: no basis. Its confidence stays absent: a
 * proposal that recorded none claims none.
 *
 * **Details**
 *
 * decision: 2026-11-26-missing-proposal-confidence
 */
const unrecordedBasis = ""

const oldAction = {
  "typed or chose a value": "Typed",
  "applied by a rule": "AppliedByRule",
  "accepted a proposal": "AcceptedProposal"
} as const satisfies Record<ChangeHowWords, ChangeHow>

/**
 * The old action is an English label and its basis is always literal, even when it looks like JSON.
 *
 * @category converting
 */
export const changeFromStored = (stored: StoredChange): Change => {
  const core = { field: stored.field, from: stored.from, to: stored.to }
  const { how: action } = stored
  const legacy = ChangeHowWords.is(action)
  const how = legacy ? oldAction[action] : action
  if (how === "Typed") return TypedValue.make(core)
  const basis = O.match(stored.basis, {
    onNone: () => ProposalEvidence.cases.Legacy.make({ text: unrecordedBasis }),
    onSome: (value) => (typeof value === "string" ? ProposalEvidence.cases.Legacy.make({ text: value }) : value)
  })
  const said = { ...core, basis, confidence: stored.confidence }
  return how === "AppliedByRule"
    ? AppliedByRule.make(said)
    : AcceptedProposal.make({ ...said, source: stored.source === "Model" ? "Model" : "Rule" })
}

/**
 * A new change keeps its action code and its evidence parameters through the flat SQL columns.
 *
 * @category converting
 */
export const changeToStored = (change: Change) => ({
  field: change.field,
  from: change.from,
  to: change.to,
  source: changeSource(change),
  decidedBy: changeDecidedBy(change),
  how: change.how,
  basis: O.map(changeBasis(change), recordedEvidence),
  confidence: changeConfidence(change)
})

/** An older JSON record carries the exact English basis that was written. */
const legacyBasis = S.String.pipe(
  S.decodeTo(
    S.toType(ProposalEvidence),
    SchemaTransformation.transform({
      decode: (text): ProposalEvidence => ProposalEvidence.cases.Legacy.make({ text }),
      encode: storedEvidence
    })
  )
)
// The object codec comes first so a new plan keeps the evidence and its parameters.
const persistedBasis = S.Union([ProposalEvidence, legacyBasis]).pipe(
  S.decodeTo(
    S.toType(ProposalEvidence),
    SchemaTransformation.transform({ decode: (basis) => basis, encode: recordedEvidence })
  )
)
/**
 * A change decoded from its stored JSON representation.
 *
 * @see {@link StoredJsonChange.Encoded} for input fields such as `how` and `field`
 * @see {@link Change} for the record decoded from the stored JSON
 * @category models
 */
export const StoredJsonChange = S.Union([
  S.Struct({ ...AppliedByRule.fields, basis: persistedBasis }),
  S.Struct({ ...AcceptedProposal.fields, basis: persistedBasis }),
  TypedValue
]).pipe(
  S.toTaggedUnion("how"),
  S.decodeTo(S.toType(Change)),
  $I.annotate("StoredJsonChange", { description: "A change decoded from its stored JSON representation." }),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)
export type StoredJsonChange = typeof StoredJsonChange.Type
export declare namespace StoredJsonChange {
  /**
   * The encoded form accepted by the `StoredJsonChange` schema.
   *
   * @see {@link StoredJsonChange} for the schema that checks input fields such as `how` and `field`
   * @category models
   */
  export type Encoded =
    | {
        readonly how: "AppliedByRule"
        readonly field: Field.Encoded
        readonly from: string
        readonly to: string
        readonly basis: ProposalEvidence.Encoded | string
        readonly confidence?: Confidence.Encoded
      }
    | {
        readonly how: "AcceptedProposal"
        readonly field: Field.Encoded
        readonly from: string
        readonly to: string
        readonly source: "Rule" | "Model"
        readonly basis: ProposalEvidence.Encoded | string
        readonly confidence?: Confidence.Encoded
      }
    | { readonly how: "Typed"; readonly field: Field.Encoded; readonly from: string; readonly to: string }
}
