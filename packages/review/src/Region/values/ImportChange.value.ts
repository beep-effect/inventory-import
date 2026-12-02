/**
 * `ImportChange`, as `ReviewRegion.schema.ts` and `internal/schema/vocabulary.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { AppliedHow, appliedFix } from "../../Draft/values/AppliedHow.value.ts"
import { CellMark } from "../../Draft/values/CellMark.value.ts"
import { ColumnKey } from "../../Draft/values/ColumnKey.value.ts"
import { MarkSource } from "../../Draft/values/MarkSource.value.ts"
import { $ReviewId } from "../../internal/identity.ts"
import { Confidence } from "./Confidence.value.ts"

const $I = $ReviewId.create("ReviewRegion")

/** Where an imported value came from: a fix's source, or the person. */
export const ChangeSource = LiteralKit([...MarkSource.literals, "person"]).pipe(
  $I.annoteSchema("ChangeSource", { description: "Where an imported value came from: a fix's source, or the person" })
)

/** The decoded value of `ChangeSource`. */
export type ChangeSource = typeof ChangeSource.Type
/** The encoded value of `ChangeSource`, written out. */
export declare namespace ChangeSource {
  export type Encoded = "rule" | "model" | "unknown" | "person"
}

/** Who put a changed value in force: the person, or a rule by itself. */
export const ChangeDecider = LiteralKit(["person", "rule"]).pipe(
  $I.annoteSchema("ChangeDecider", { description: "Who put a changed value in force: the person, or a rule" })
)

/** The decoded value of `ChangeDecider`. */
export type ChangeDecider = typeof ChangeDecider.Type
/** The encoded value of `ChangeDecider`, written out. */
export declare namespace ChangeDecider {
  export type Encoded = "person" | "rule"
}

/** How a changed value came into force. */
export const ChangeHow = LiteralKit(["accepted a proposal", "typed or chose a value", "applied by a rule"]).pipe(
  $I.annoteSchema("ChangeHow", { description: "How a changed value came into force" })
)

/** The decoded value of `ChangeHow`. */
export type ChangeHow = typeof ChangeHow.Type
/** The encoded value of `ChangeHow`, written out. */
export declare namespace ChangeHow {
  export type Encoded = "accepted a proposal" | "typed or chose a value" | "applied by a rule"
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

/** Where a proposal came from; `unknown` when the caller did not say who prepared the fix. */
const proposedBy = ChangeSource.pick(MarkSource.literals).pipe(
  S.annotateKey({
    description: "Where the new value came from; `unknown` when the caller did not say who prepared the fix."
  })
)

/** A value the person put in force. */
const byPerson = ChangeDecider.pick(["person"]).pipe(S.annotateKey({ description: "The person put it in force" }))

/**
 * One changed value of an imported row, with who is behind it: ready to write as an Activity row. `how` says how it
 * came into force, and each way allows only its own `source` and `decidedBy`: a value the person typed or chose is
 * the person's on both; a proposal the person accepted came from a rule, the model or an unnamed caller and was put
 * in force by the person; a value a rule applied by itself came from where its fix did and was put in force by the
 * rule. `basis` and `confidence` are the fix's `why.basis` and `confidence`, under the names the agent-decisions
 * standard uses. The encoded fields are the ones written before the cases, so a stored change still reads.
 */
export const ImportChange = ChangeHow.toTaggedUnion("how")({
  "typed or chose a value": {
    ...changeFields,
    source: ChangeSource.pick(["person"]).pipe(S.annotateKey({ description: "The person typed or chose the value" })),
    decidedBy: byPerson
  },
  "accepted a proposal": {
    ...changeFields,
    source: proposedBy,
    decidedBy: byPerson
  },
  "applied by a rule": {
    ...changeFields,
    source: proposedBy,
    decidedBy: ChangeDecider.pick(["rule"]).pipe(S.annotateKey({ description: "A rule put it in force by itself" }))
  }
}).pipe(
  $I.annoteSchema("ImportChange", {
    description: "One changed value of an imported row, with who is behind it"
  })
)

/** The decoded value of `ImportChange`. */
export type ImportChange = typeof ImportChange.Type
/** Each case of `ImportChange`, and `ImportChange` as it is encoded. */
export declare namespace ImportChange {
  /** A value the person typed or chose. */
  export type Typed = Extract<ImportChange, { readonly how: "typed or chose a value" }>
  /** A proposal the person accepted. */
  export type Accepted = Extract<ImportChange, { readonly how: "accepted a proposal" }>
  /** A value a rule applied by itself. */
  export type Ruled = Extract<ImportChange, { readonly how: "applied by a rule" }>
  export type Encoded = Typed.Encoded | Accepted.Encoded | Ruled.Encoded
  /** What every case encodes beside its `how`, `source` and `decidedBy`. */
  export interface Common {
    readonly column: ColumnKey.Encoded
    readonly from: string
    readonly to: string
    readonly basis?: string
    readonly confidence: O.Option<Confidence.Encoded>
  }
  export namespace Typed {
    export interface Encoded extends Common {
      readonly how: "typed or chose a value"
      readonly source: "person"
      readonly decidedBy: "person"
    }
  }
  export namespace Accepted {
    export interface Encoded extends Common {
      readonly how: "accepted a proposal"
      readonly source: MarkSource.Encoded
      readonly decidedBy: "person"
    }
  }
  export namespace Ruled {
    export interface Encoded extends Common {
      readonly how: "applied by a rule"
      readonly source: MarkSource.Encoded
      readonly decidedBy: "rule"
    }
  }
}

/** The provenance of an applied mark that actually changed its column; none for any other mark. */
export const changeFromMark: {
  (column: string, mark: CellMark): O.Option<ImportChange>
  (mark: CellMark): (column: string) => O.Option<ImportChange>
} = dual(2, (column: string, mark: CellMark): O.Option<ImportChange> => {
  if (!CellMark.guards.applied(mark) || mark.from === mark.to) return O.none()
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
      typed: (): ImportChange =>
        ImportChange.cases["typed or chose a value"].make({ ...common, source: "person", decidedBy: "person" }),
      accepted: (how): ImportChange =>
        ImportChange.cases["accepted a proposal"].make({ ...common, source: how.by, decidedBy: "person" }),
      ruled: (how): ImportChange =>
        ImportChange.cases["applied by a rule"].make({ ...common, source: how.by, decidedBy: "rule" })
    })
  )
})
