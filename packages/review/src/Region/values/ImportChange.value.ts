/**
 * Records how an imported cell value changed and who put the change into effect.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { AppliedHow, appliedFix } from "../../Draft/values/AppliedHow.value.ts"
import { CellMark } from "../../Draft/values/CellMark.value.ts"
import { ColumnKey } from "../../Draft/values/ColumnKey.value.ts"
import { MarkSource } from "../../Draft/values/MarkSource.value.ts"
import { $I } from "../../internal/identity.ts"
import { Confidence } from "./Confidence.value.ts"

/**
 * Where an imported value came from: a fix's source, or the person
 *
 * @see {@link ChangeSource.Encoded} for the input alternatives including `"Rule"` and `"Model"`
 * @see {@link MarkSource} for the source names, including `Unknown`
 * @category models
 */
export const ChangeSource = LiteralKit([...MarkSource.literals, "Person"]).pipe(
  $I.annotate("ChangeSource", { description: "Where an imported value came from: a fix's source, or the person" })
)

export type ChangeSource = typeof ChangeSource.Type
export declare namespace ChangeSource {
  /**
   * The encoded value of `ChangeSource`, written out.
   *
   * @see {@link ChangeSource} for the schema that distinguishes the cases including `"Rule"` and `"Model"`
   * @category models
   */
  export type Encoded = "Rule" | "Model" | "Unknown" | "Person"
}

/**
 * Who put a changed value in force: the person, or a rule
 *
 * **Details**
 *
 * Who put a changed value in force: the person, or a rule by itself.
 *
 * @see {@link ChangeDecider.Encoded} for the input alternatives `"Person"` and `"Rule"`
 * @category models
 */
export const ChangeDecider = LiteralKit(["Person", "Rule"]).pipe(
  $I.annotate("ChangeDecider", { description: "Who put a changed value in force: the person, or a rule" })
)

export type ChangeDecider = typeof ChangeDecider.Type
export declare namespace ChangeDecider {
  /**
   * The encoded value of `ChangeDecider`, written out.
   *
   * @see {@link ChangeDecider} for the schema that distinguishes the cases `"Person"` and `"Rule"`
   * @category models
   */
  export type Encoded = "Person" | "Rule"
}

/**
 * How a changed value came into force
 *
 * @see {@link ChangeHow.Encoded} for the input alternatives including `"AcceptedProposal"` and `"Typed"`
 * @category models
 */
export const ChangeHow = LiteralKit(["AcceptedProposal", "Typed", "AppliedByRule"]).pipe(
  $I.annotate("ChangeHow", { description: "How a changed value came into force" })
)

export type ChangeHow = typeof ChangeHow.Type
export declare namespace ChangeHow {
  /**
   * The encoded value of `ChangeHow`, written out.
   *
   * @see {@link ChangeHow} for the schema that distinguishes the cases including `"AcceptedProposal"` and `"Typed"`
   * @category models
   */
  export type Encoded = "AcceptedProposal" | "Typed" | "AppliedByRule"
}

/** What every changed value says, whoever put it in force. */
const changeFields = {
  column: ColumnKey.pipe(S.annotateKey({ description: "The column whose value changed" })),
  from: S.String.pipe(S.annotateKey({ description: "The file's value" })),
  to: S.String.pipe(S.annotateKey({ description: "The value imported" })),
  basis: S.String.pipe(
    S.annotateKey({ description: "The fix's `why.basis`" }),
    S.OptionFromOptionalKey,
    S.withConstructorDefault(Effect.succeedNone)
  ),
  confidence: S.Option(Confidence).pipe(S.annotateKey({ description: "The fix's `confidence`" }))
}

/** Where a proposal came from; `Unknown` when the caller did not say who prepared the fix. */
const proposedBy = ChangeSource.pick(MarkSource.literals).pipe(
  S.annotateKey({
    description: "Where the new value came from; `Unknown` when the caller did not say who prepared the fix."
  })
)

/** A value the person put in force. */
const byPerson = ChangeDecider.pick(["Person"]).pipe(S.annotateKey({ description: "The person put it in force" }))

/**
 * One changed value of an imported row, with who is behind it
 *
 * **Details**
 *
 * One changed value of an imported row, with who is behind it: ready to write as an Activity row. `how` says how it
 * came into force, and each way allows only its own `source` and `decidedBy`: a value the person typed or chose is
 * the person's on both; a proposal the person accepted came from a rule, the model or an unnamed caller and was put
 * in force by the person; a value a rule applied by itself came from where its fix did and was put in force by the
 * rule. `basis` and `confidence` are the fix's `why.basis` and `confidence`, under the names the agent-decisions
 * standard uses. `changeHowWords` gives the sentence a person reads for each `how`.
 *
 * @see {@link ImportChange.Encoded} for the input alternatives including `Typed.Encoded` and `Accepted.Encoded`
 * @category models
 */
export const ImportChange = ChangeHow.toTaggedUnion("how")({
  Typed: {
    ...changeFields,
    source: ChangeSource.pick(["Person"]).pipe(S.annotateKey({ description: "The person typed or chose the value" })),
    decidedBy: byPerson
  },
  AcceptedProposal: {
    ...changeFields,
    source: proposedBy,
    decidedBy: byPerson
  },
  AppliedByRule: {
    ...changeFields,
    source: proposedBy,
    decidedBy: ChangeDecider.pick(["Rule"]).pipe(S.annotateKey({ description: "A rule put it in force by itself" }))
  }
}).pipe(
  $I.annotate("ImportChange", {
    description: "One changed value of an imported row, with who is behind it"
  }),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    decodeUnknownOption: S.decodeUnknownOption(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

export type ImportChange = typeof ImportChange.Type
export declare namespace ImportChange {
  /**
   * A value the person typed or chose.
   *
   * @category models
   */
  export type Typed = Extract<ImportChange, { readonly how: "Typed" }>
  /**
   * A proposal the person accepted.
   *
   * @category models
   */
  export type Accepted = Extract<ImportChange, { readonly how: "AcceptedProposal" }>
  /**
   * A value a rule applied by itself.
   *
   * @category models
   */
  export type Ruled = Extract<ImportChange, { readonly how: "AppliedByRule" }>
  /**
   * The encoded form accepted by the `ImportChange` schema.
   *
   * @see {@link ImportChange} for the schema that distinguishes the cases including `Typed.Encoded` and `Accepted.Encoded`
   * @category models
   */
  export type Encoded = Typed.Encoded | Accepted.Encoded | Ruled.Encoded
  /**
   * What every case encodes beside its `how`, `source` and `decidedBy`.
   *
   * @category models
   */
  export interface Common {
    readonly column: ColumnKey.Encoded
    readonly from: string
    readonly to: string
    readonly basis?: string
    readonly confidence: O.Option<Confidence.Encoded>
  }
  /**
   * The serialized Typed case of ImportChange, available as `Encoded`.
   *
   * @category models
   */
  export namespace Typed {
    /**
     * The `Typed` case of `ImportChange` in its serialized form, with `how`, `source`, `decidedBy`.
     *
     * @category models
     */
    export interface Encoded extends Common {
      readonly how: "Typed"
      readonly source: "Person"
      readonly decidedBy: "Person"
    }
  }
  /**
   * The serialized Accepted case of ImportChange, available as `Encoded`.
   *
   * @category models
   */
  export namespace Accepted {
    /**
     * The `Accepted` case of `ImportChange` in its serialized form, with `how`, `source`, `decidedBy`.
     *
     * @category models
     */
    export interface Encoded extends Common {
      readonly how: "AcceptedProposal"
      readonly source: MarkSource.Encoded
      readonly decidedBy: "Person"
    }
  }
  /**
   * The serialized Ruled case of ImportChange, available as `Encoded`.
   *
   * @category models
   */
  export namespace Ruled {
    /**
     * The `Ruled` case of `ImportChange` in its serialized form, with `how`, `source`, `decidedBy`.
     *
     * @category models
     */
    export interface Encoded extends Common {
      readonly how: "AppliedByRule"
      readonly source: MarkSource.Encoded
      readonly decidedBy: "Rule"
    }
  }
}

/**
 * The provenance of an applied mark that actually changed its column; none for any other mark.
 *
 * @category converting
 */
export const changeFromMark: {
  /**
   * Data-first. Recording a changed cell as a manual decision.
   *
   * **Example** (Recording a changed cell as a manual decision)
   *
   * ```ts
   * import { changeFromMark } from "@inventory/review/Region/values/ImportChange.value"
   * import { typedMark } from "@inventory/review/Draft/values/CellMark.value"
   * import * as O from "effect/Option"
   *
   * O.map(changeFromMark("unit", typedMark("ea", "EA")), (change) => change.to) // => O.some("EA")
   * ```
   */
  (column: string, mark: CellMark): O.Option<ImportChange>
  /**
   * Data-last. Omitting manual edits that left the cell unchanged.
   *
   * **Example** (Omitting manual edits that left the cell unchanged)
   *
   * ```ts
   * import { changeFromMark } from "@inventory/review/Region/values/ImportChange.value"
   * import { typedMark } from "@inventory/review/Draft/values/CellMark.value"
   * import * as O from "effect/Option"
   *
   * O.isNone(changeFromMark(typedMark("EA", "EA"))("unit")) // => true
   * ```
   */
  (mark: CellMark): (column: string) => O.Option<ImportChange>
} = dual(2, (column: string, mark: CellMark): O.Option<ImportChange> => {
  if (!CellMark.guards.Applied(mark) || mark.from === mark.to) return O.none()
  const fix = appliedFix(mark.how)
  const common = {
    column,
    from: mark.from,
    to: mark.to,
    basis: O.map(fix, (fix) => fix.why.basis),
    confidence: O.flatMap(fix, (fix) => fix.confidence)
  }
  return O.some(
    AppliedHow.match(mark.how, {
      Typed: (): ImportChange => ImportChange.cases.Typed.make({ ...common, source: "Person", decidedBy: "Person" }),
      Accepted: (how): ImportChange =>
        ImportChange.cases.AcceptedProposal.make({ ...common, source: how.by, decidedBy: "Person" }),
      Ruled: (how): ImportChange =>
        ImportChange.cases.AppliedByRule.make({ ...common, source: how.by, decidedBy: "Rule" })
    })
  )
})
