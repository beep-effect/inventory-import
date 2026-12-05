/**
 * `CellMark`, as `ReviewRegion.schema.ts` and `internal/schema/vocabulary.ts` first wrote it.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Fix } from "../../Region/values/Fix.value.ts"
import { $I } from "../../internal/identity.ts"
import { AppliedHow } from "./AppliedHow.value.ts"
import { MarkSource } from "./MarkSource.value.ts"

/**
 * A change that waits for the person, or one in force
 *
 * **Details**
 *
 * The two ways a cell differs from the file: a change that waits, or one in force.
 *
 * @category models
 */
export const CellMarkState = LiteralKit(["Proposed", "Applied"]).pipe(
  $I.annotate("CellMarkState", { description: "A change that waits for the person, or one in force" })
)

export type CellMarkState = typeof CellMarkState.Type
export declare namespace CellMarkState {
  /**
   * The encoded value of `CellMarkState`, written out.
   *
   * @category models
   */
  export type Encoded = "Proposed" | "Applied"
}

const ProposedMark = S.Struct({
  state: S.tag("Proposed"),
  from: S.String.pipe(S.annotateKey({ description: "The file's value" })),
  to: S.String.pipe(S.annotateKey({ description: "The value proposed" })),
  by: MarkSource.pipe(S.annotateKey({ description: "Who prepared the fix" })),
  fix: Fix
}).pipe($I.annotate("ProposedMark", { description: "A change that waits for the person" }))

const AppliedMark = S.Struct({
  state: S.tag("Applied"),
  from: S.String.pipe(S.annotateKey({ description: "The file's value" })),
  to: S.String.pipe(S.annotateKey({ description: "The value in force" })),
  how: AppliedHow.pipe(S.annotateKey({ description: "How it came into force: typed, accepted or a rule's" }))
}).pipe($I.annotate("AppliedMark", { description: "A change in force" }))

/**
 * How one cell differs from the file
 *
 * **Details**
 *
 * How one cell differs from the file. `Proposed` waits for the person; `Applied` is in force. Branch with
 * `CellMark.match`.
 *
 * @category models
 */
export const CellMark = CellMarkState.mapMembers(() => Tuple.make(ProposedMark, AppliedMark)).pipe(
  S.toTaggedUnion("state"),
  $I.annotate("CellMark", { description: "How one cell differs from the file" })
)

export type CellMark = typeof CellMark.Type
/**
 * The mark a fix leaves when it is in force, retaining the original fix as evidence.
 *
 * @category constructors
 */
export const appliedMark: {
  (from: string, accepted: boolean): (fix: Fix) => CellMark.Applied
  (fix: Fix, from: string, accepted: boolean): CellMark.Applied
} = dual(3, (fix: Fix, from: string, accepted: boolean): CellMark.Applied => ({
  state: "Applied",
  from,
  to: fix.to,
  how: accepted
    ? { kind: "Accepted", by: fixSourceOrUnknown(fix), fix }
    : { kind: "Ruled", by: fixSourceOrUnknown(fix), fix }
}))

const typedHow: AppliedHow = { kind: "Typed" }

/**
 * The mark a value the person typed or picked leaves.
 *
 * @category constructors
 */
export const typedMark: {
  (to: string): (from: string) => CellMark.Applied
  (from: string, to: string): CellMark.Applied
} = dual(2, (from: string, to: string): CellMark.Applied => ({ state: "Applied", from, to, how: typedHow }))

/**
 * True when the person typed or picked the value in force: no fix stands behind it.
 *
 * @category predicates
 */
export const isTypedMark = (mark: CellMark): boolean =>
  CellMark.guards.Applied(mark) && AppliedHow.guards.Typed(mark.how)

/**
 * Who a mark's change came from: a fix's source; none on a value the person typed or picked.
 *
 * @category getters
 */
export const markSourceOf = (mark: CellMark): O.Option<MarkSource> =>
  CellMark.match(mark, {
    Proposed: (mark) => O.some(mark.by),
    Applied: (mark) =>
      AppliedHow.match(mark.how, {
        Typed: () => O.none(),
        Accepted: (how) => O.some(how.by),
        Ruled: (how) => O.some(how.by)
      })
  })

/**
 * The mark a fix that waits for the person leaves on its cell.
 *
 * @category constructors
 */
export const proposalMark: {
  (from: string): (fix: Fix) => CellMark.Proposed
  (fix: Fix, from: string): CellMark.Proposed
} = dual(2, (fix: Fix, from: string): CellMark.Proposed => ({
  state: "Proposed",
  from,
  to: fix.to,
  by: fixSourceOrUnknown(fix),
  fix
}))

/**
 * The source a mark shows when a fix has no named author.
 *
 * @category getters
 */
export const fixSourceOrUnknown = (fix: Fix): MarkSource =>
  O.match(fix.by, { onNone: (): MarkSource => "Unknown", onSome: (by) => by })

export declare namespace CellMark {
  /**
   * A change that waits for the person.
   *
   * @category models
   */
  export type Proposed = Extract<CellMark, { readonly state: "Proposed" }>
  /**
   * A change in force.
   *
   * @category models
   */
  export type Applied = Extract<CellMark, { readonly state: "Applied" }>
  /**
   * The encoded form accepted by the `CellMark` schema.
   *
   * @category models
   */
  export type Encoded = Proposed.Encoded | Applied.Encoded
  /**
   * The serialized Proposed case of CellMark, available as `Encoded`.
   *
   * @category models
   */
  export namespace Proposed {
    /**
     * The `Proposed` case of `CellMark` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly state: "Proposed"
      readonly from: string
      readonly to: string
      readonly by: MarkSource.Encoded
      readonly fix: Fix.Encoded
    }
  }
  /**
   * The serialized Applied case of CellMark, available as `Encoded`.
   *
   * @category models
   */
  export namespace Applied {
    /**
     * The `Applied` case of `CellMark` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly state: "Applied"
      readonly from: string
      readonly to: string
      readonly how: AppliedHow.Encoded
    }
  }
}
