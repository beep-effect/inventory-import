/**
 * What one row of an import's review holds, and the rules that hold of every state of it. Read as a namespace named
 * `RowState`: `RowState.State`, `RowState.Decided`, `RowState.guards.Decided`.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"
import { SealedHistoryText } from "../values/Below.value.ts"
import { Change } from "../values/Change.value.ts"
import { ImportKey } from "../values/ImportKey.id.ts"
import { Level, decision } from "../values/Level.value.ts"
import { Undone } from "./values/Undone.value.ts"

/**
 * The flags of a row with nothing decided: an act that says it on such a row changes nothing.
 *
 * @category constants
 */
export const NO_DECISION = "{}"

/** What every row an act has reached names: its import and that import's organization. */
const reached = {
  importId: ImportKey.pipe(S.annotateKey({ description: "The import the row belongs to" })),
  organizationId: S.String.pipe(S.annotateKey({ description: "The organization of that import" }))
}

/**
 * A row no act has reached
 *
 * **Details**
 *
 * It holds the last undo the row took, none, so a decision carries it on.
 *
 * @see {@link Untouched.Encoded} for the `status` and `undone` fields
 * @category models
 */
export class Untouched extends S.Opaque<Untouched, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Untouched"),
    undone: Undone
  }).pipe($I.annotate("Untouched", { description: "A row no act has reached" }))
) {}
export declare namespace Untouched {
  /**
   * The `Untouched` shape as it is encoded.
   *
   * @see {@link Untouched} for the schema that checks the `status` and `undone` fields
   * @category models
   */
  export interface Encoded {
    readonly status: "Untouched"
    readonly undone: Undone.Encoded
  }
}

/**
 * A row whose only decision was taken back
 *
 * @see {@link Undecided.Encoded} for fields such as `status` and `importId`
 * @category models
 */
export class Undecided extends S.Opaque<Undecided, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Undecided"),
    ...reached,
    undone: Undone
  }).pipe($I.annotate("Undecided", { description: "A row whose only decision was taken back" }))
) {}
export declare namespace Undecided {
  /**
   * The `Undecided` shape as it is encoded.
   *
   * @see {@link Undecided} for the schema that checks fields such as `status` and `importId`
   * @category models
   */
  export interface Encoded {
    readonly status: "Undecided"
    readonly importId: ImportKey.Encoded
    readonly organizationId: string
    readonly undone: Undone.Encoded
  }
}

const decidedFields = {
  status: S.tag("Decided"),
  ...reached,
  ...decision,
  change: Change.pipe(S.annotateKey({ description: "The change of its import that recorded the decision" })),
  under: Level,
  below: SealedHistoryText.pipe(S.annotateKey({ description: "Every decision below that one, sealed into one text" })),
  belowSize: S.Int.pipe(S.annotateKey({ description: "How long `below` is" })),
  undone: Undone
}

/**
 * A row that holds a decision
 *
 * **Details**
 *
 * It holds the decision under the current one in full, as `under`, and the ones below that sealed into one text, as
 * `below`, with that text's length as `belowSize`. The prover uses the number to decide when to cut the history.
 * The codec fills in the length when reading a snapshot written before the field existed.
 *
 * @see {@link Decided.Encoded} for fields such as `status` and `importId`
 * @category models
 */
export class Decided extends S.Opaque<Decided, { readonly brand: unique symbol }>()(
  S.Struct({ ...decidedFields, belowSize: S.OptionFromOptionalKey(decidedFields.belowSize) }).pipe(
    S.decodeTo(S.toType(S.Struct(decidedFields)), {
      decode: SchemaGetter.transform((row) => ({
        ...row,
        belowSize: O.match(row.belowSize, { onNone: () => row.below.length, onSome: identity })
      })),
      encode: SchemaGetter.transform((row) => ({ ...row, belowSize: O.some(row.belowSize) }))
    }),
    $I.annotate("RowStateDecided", { description: "A row that holds a decision" })
  )
) {}
export declare namespace Decided {
  /**
   * The `Decided` shape as it is encoded.
   *
   * @see {@link Decided} for the schema that checks fields such as `status` and `importId`
   * @category models
   */
  export interface Encoded {
    readonly status: "Decided"
    readonly importId: ImportKey.Encoded
    readonly organizationId: string
    readonly change: Change.Encoded
    readonly by: string
    readonly step: string
    readonly flags: string
    readonly madeOn: number
    readonly label: string
    readonly under: Level.Encoded
    readonly below: string
    readonly belowSize?: number
    readonly undone: Undone.Encoded
  }
}

/**
 * What one row of an import's review holds
 *
 * **Details**
 *
 * A row holds nothing yet, nothing again after an undo, or a decision with the one under it in full and the ones below
 * that sealed into one text. Each case also holds the last undo the row took (none, for a row no act has reached: it
 * is there so a decision carries it on without asking which case it replaces).
 *
 * @see {@link State.Encoded} for the input alternatives including `Untouched.Encoded` and `Undecided.Encoded`
 * @category models
 */
export const State = S.Union([Untouched, Undecided, Decided]).pipe(
  $I.annotate("State", { description: "What one row of an import's review holds" }),
  S.toTaggedUnion("status"),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type State = typeof State.Type
export declare namespace State {
  /**
   * The `State` shape as it is encoded.
   *
   * @see {@link State} for the schema that distinguishes the cases including `Untouched.Encoded` and `Undecided.Encoded`
   * @category models
   */
  export type Encoded = Untouched.Encoded | Undecided.Encoded | Decided.Encoded
}
/**
 * The guards of `State`, one per case: the file read as a namespace reads as the state does.
 *
 * @category predicates
 */
export const guards = State.guards
/**
 * The schemas of `State`'s cases, by status.
 *
 * @category models
 */
export const cases = State.cases
/**
 * Whether a state is any of the cases named.
 *
 * @category predicates
 */
export const isAnyOf = State.isAnyOf

/**
 * A decision's text with the matching it was made on, as one text: the matching's number ends at the first colon, so
 * two are equal only when both the matching and the flags are. One text, because the prover takes both sides of every
 * comparison it cannot settle, and "the same text on the same matching" is then one question and not two.
 *
 * **Example** (The same text on two matchings)
 *
 * ```ts
 * import * as RowState from "@inventory/catalog-domain/Row/Row.state"
 *
 * RowState.onItsMatching({ flags: '{"kept":true}', madeOn: 1 }) // => '1:{"kept":true}'
 * RowState.onItsMatching({ flags: '{"kept":true}', madeOn: 2 }) // => '2:{"kept":true}'
 * ```
 *
 * @category converting
 */
export const onItsMatching = (decision: { readonly flags: string; readonly madeOn: number }): string =>
  // BigInt writes the same decimal text while keeping the prover's uninterpreted integer-to-string term
  // instead of str.from_int in string concatenation.
  `${BigInt(decision.madeOn)}:${decision.flags}`

/**
 * Taking these flags on this matching would leave the row as it is: it holds them already, made on the same matching,
 * or it holds nothing and they decide nothing. Such an act records nothing, whoever decided what is there. The same
 * text made again on a newer matching is a change: the row's decision is then on the matching now.
 *
 * **Example** (No change, and a change)
 *
 * ```ts
 * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
 * import * as Level from "@inventory/catalog-domain/values/Level.value"
 * import * as RowState from "@inventory/catalog-domain/Row/Row.state"
 * import * as Undone from "@inventory/catalog-domain/Row/values/Undone.value"
 *
 * const untouched = RowState.Untouched.make({ undone: Undone.noUndo })
 * const decided = RowState.Decided.make({
 *   importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
 *   organizationId: "org-1",
 *   change: 4,
 *   by: "dana",
 *   step: "s-1",
 *   flags: '{"kept":true}',
 *   madeOn: 1,
 *   label: "Keep",
 *   under: Level.noLevel,
 *   below: "",
 *   belowSize: 0,
 *   undone: Undone.noUndo
 * })
 *
 * RowState.leavesAsItIs({ row: untouched, flags: RowState.NO_DECISION, madeOn: 1 }) // => true
 * RowState.leavesAsItIs({ row: decided, flags: '{"kept":true}', madeOn: 1 }) // => true
 * RowState.leavesAsItIs({ row: decided, flags: '{"kept":true}', madeOn: 2 }) // => false
 * ```
 *
 * @category predicates
 */
export const leavesAsItIs = (act: { readonly row: State; readonly flags: string; readonly madeOn: number }): boolean =>
  State.guards.Decided(act.row) ? onItsMatching(act.row) === onItsMatching(act) : act.flags === NO_DECISION

/**
 * The act's sender has seen what the row holds: its decision, by the number of the change, or that it has none.
 *
 * **Example** (By the number of the change)
 *
 * ```ts
 * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
 * import * as Level from "@inventory/catalog-domain/values/Level.value"
 * import * as RowState from "@inventory/catalog-domain/Row/Row.state"
 * import * as Undone from "@inventory/catalog-domain/Row/values/Undone.value"
 *
 * const row = RowState.Decided.make({
 *   importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
 *   organizationId: "org-1",
 *   change: 4,
 *   by: "dana",
 *   step: "s-1",
 *   flags: '{"kept":true}',
 *   madeOn: 1,
 *   label: "Keep",
 *   under: Level.noLevel,
 *   below: "",
 *   belowSize: 0,
 *   undone: Undone.noUndo
 * })
 * const untouched = RowState.Untouched.make({ undone: Undone.noUndo })
 *
 * RowState.sawIt({ row, command: { saw: 4 } }) // => true
 * RowState.sawIt({ row, command: { saw: 3 } }) // => false
 * RowState.sawIt({ row: untouched, command: { saw: 0 } }) // => true
 * ```
 *
 * @category predicates
 */
export const sawIt = (act: { readonly row: State; readonly command: { readonly saw: number } }): boolean =>
  State.guards.Decided(act.row) ? act.command.saw === act.row.change : act.command.saw === 0

/**
 * The row holds this very act already: this step, from this person, with this text on the matching it was made on. A
 * copy of a press that was recorded is known by it, and is answered as the first time, with nothing new.
 *
 * **Example** (A copy of the press, and another press)
 *
 * ```ts
 * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
 * import * as Level from "@inventory/catalog-domain/values/Level.value"
 * import * as RowState from "@inventory/catalog-domain/Row/Row.state"
 * import * as Undone from "@inventory/catalog-domain/Row/values/Undone.value"
 *
 * const row = RowState.Decided.make({
 *   importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
 *   organizationId: "org-1",
 *   change: 4,
 *   by: "dana",
 *   step: "s-1",
 *   flags: '{"kept":true}',
 *   madeOn: 1,
 *   label: "Keep",
 *   under: Level.noLevel,
 *   below: "",
 *   belowSize: 0,
 *   undone: Undone.noUndo
 * })
 *
 * RowState.holdsThisAct({ row, step: "s-1", by: "dana", flags: '{"kept":true}', madeOn: 1 }) // => true
 * RowState.holdsThisAct({ row, step: "s-2", by: "dana", flags: '{"kept":true}', madeOn: 1 }) // => false
 * RowState.holdsThisAct({ row, step: "s-1", by: "ana", flags: '{"kept":true}', madeOn: 1 }) // => false
 * ```
 *
 * @category predicates
 */
export const holdsThisAct = (act: {
  readonly row: State
  readonly step: string
  readonly by: string
  readonly flags: string
  readonly madeOn: number
}): boolean =>
  State.guards.Decided(act.row) &&
  act.row.step === act.step &&
  act.row.by === act.by &&
  onItsMatching(act.row) === onItsMatching(act)

/**
 * The row's last undo is this one: the same change taken back, in the same step, by the same person. A copy of an undo
 * that was recorded is known by it, and is answered as the first time, with nothing new.
 *
 * **Example** (A copy of the undo, and another undo)
 *
 * ```ts
 * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
 * import * as RowState from "@inventory/catalog-domain/Row/Row.state"
 * import * as Undone from "@inventory/catalog-domain/Row/values/Undone.value"
 *
 * const row = RowState.Undecided.make({
 *   importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
 *   organizationId: "org-1",
 *   undone: Undone.Undone.make({ change: 4, step: "s-3", by: "dana" })
 * })
 *
 * RowState.tookThisUndo({ row, undo: 4, step: "s-3", by: "dana" }) // => true
 * RowState.tookThisUndo({ row, undo: 4, step: "s-5", by: "dana" }) // => false
 * ```
 *
 * @category predicates
 */
export const tookThisUndo = (act: {
  readonly row: State
  readonly undo: number
  readonly step: string
  readonly by: string
}): boolean => act.row.undone.change === act.undo && act.row.undone.step === act.step && act.row.undone.by === act.by

// The sizes kept beside the decision under the current one are its texts' own: one comparison a rule.
/**
 * On a decided row, the size of `by` that the decision under the current one keeps is that text's length.
 *
 * @category predicates
 */
export const TheSizeOfByIsTrue = (s: State): boolean => !State.guards.Decided(s) || s.under.bySize === s.under.by.length

/**
 * On a decided row, the size of `step` that the decision under the current one keeps is that text's length.
 *
 * @category predicates
 */
export const TheSizeOfStepIsTrue = (s: State): boolean =>
  !State.guards.Decided(s) || s.under.stepSize === s.under.step.length

/**
 * On a decided row, the size of `flags` that the decision under the current one keeps is that text's length.
 *
 * @category predicates
 */
export const TheSizeOfFlagsIsTrue = (s: State): boolean =>
  !State.guards.Decided(s) || s.under.flagsSize === s.under.flags.length

/**
 * On a decided row, the size of `label` that the decision under the current one keeps is that text's length.
 *
 * @category predicates
 */
export const TheSizeOfLabelIsTrue = (s: State): boolean =>
  !State.guards.Decided(s) || s.under.labelSize === s.under.label.length
