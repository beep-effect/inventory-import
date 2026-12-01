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

/**
 * One changed value of an imported row, with who is behind it: ready to write as an Activity row.
 * `source` is where the new value came from; `decidedBy` is who put it in force. `basis` and `confidence` are the
 * fix's `why.basis` and `confidence`, under the names the agent-decisions standard uses.
 */
export class ImportChange extends S.Opaque<ImportChange, { readonly brand: unique symbol }>()(
  S.Struct({
    column: ColumnKey.pipe(S.annotateKey({ description: "The column whose value changed" })),
    from: S.String.pipe(S.annotateKey({ description: "The file's value" })),
    to: S.String.pipe(S.annotateKey({ description: "The value imported" })),
    source: ChangeSource.pipe(
      S.annotateKey({
        description: "Where the new value came from; `unknown` when the caller did not say who prepared the fix."
      })
    ),
    decidedBy: ChangeDecider.pipe(S.annotateKey({ description: "Who put it in force" })),
    how: ChangeHow.pipe(S.annotateKey({ description: "How it came into force" })),
    basis: S.String.pipe(
      S.annotateKey({ description: "The fix's `why.basis`" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    confidence: S.Option(Confidence).pipe(S.annotateKey({ description: "The fix's `confidence`" }))
  }).pipe(
    $I.annoteSchema("ImportChange", {
      description: "One changed value of an imported row, with who is behind it"
    })
  )
) {
  /** The provenance of an applied mark that actually changed its column. */
  static readonly fromMark: {
    (column: string, mark: CellMark): O.Option<ImportChange>
    (mark: CellMark): (column: string) => O.Option<ImportChange>
  } = dual(2, (column: string, mark: CellMark): O.Option<ImportChange> => {
    if (!CellMark.guards.applied(mark) || mark.from === mark.to) return O.none()
    const fix = appliedFix(mark.how)
    return O.some(
      ImportChange.make({
        column,
        from: mark.from,
        to: mark.to,
        ...AppliedHow.match(mark.how, {
          typed: () => ({ source: "person", decidedBy: "person", how: "typed or chose a value" }) as const,
          accepted: (how) => ({ source: how.by, decidedBy: "person", how: "accepted a proposal" }) as const,
          ruled: (how) => ({ source: how.by, decidedBy: "rule", how: "applied by a rule" }) as const
        }),
        basis: O.map(fix, (fix) => fix.why.basis),
        confidence: O.flatMap(fix, (fix) => fix.confidence)
      })
    )
  })
}
/** `ImportChange` as it is encoded. */
export declare namespace ImportChange {
  export interface Encoded {
    readonly column: ColumnKey.Encoded
    readonly from: string
    readonly to: string
    readonly source: ChangeSource.Encoded
    readonly decidedBy: ChangeDecider.Encoded
    readonly how: ChangeHow.Encoded
    readonly basis?: string
    readonly confidence: O.Option<Confidence.Encoded>
  }
}
