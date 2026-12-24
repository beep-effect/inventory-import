/**
 * A tally that keeps the last count it was given, and the decision that gives it one: the smallest model whose
 * `evolve` builds its state with a schema's `make`, from a value the decision's command already checked. The event
 * checks one field more than the state, so the two refusals are different tests. The `make` refuses no value any
 * input reaches, and the tally's rule is proved for every state and every input.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

/** Who gave a count: at most 64 characters. */
const Name = S.String.check(S.isMaxLength(64))

/** A count was given, by someone, with a note. */
export class Counted extends Domain.Event("Counted", {
  n: S.Natural,
  by: Name,
  note: S.NonEmptyString
}) {}

/**
 * The tally's state: the last count, never below 0, and who gave it.
 *
 * @see {@link Last.Encoded} for the input fields `n` and `by`
 */
export class Last extends S.Opaque<Last, { readonly brand: unique symbol }>()(S.Struct({ n: S.Natural, by: Name })) {}
/** `Last` on the wire. */
export declare namespace Last {
  /**
   * The input representation of `Last`.
   *
   * @see {@link Last} for the schema that checks the input fields `n` and `by`
   * @category models
   */
  export interface Encoded {
    readonly n: number
    readonly by: string
  }
}

/** One tally: the last count it was given. It has no command of its own: the decision below records on it. */
export class Tally extends Domain.Aggregate("Tally", {
  id: S.String,
  state: Last,
  initial: Last.make({ n: 0, by: "" }),
  invariants: {
    ATallyIsNeverNegative: (s) => s.n >= 0
  },
  events: [Counted],
  evolve: {
    Counted: (_s, e) => Last.make({ n: e.n, by: e.by })
  }
}) {}

/** Give a count. */
export class Count extends Domain.Command("Count", {
  input: { n: S.Natural, by: Name, note: S.NonEmptyString },
  events: [Counted],
  rejects: []
}) {}

/** The decision behind `Count`. */
export class Counting extends Domain.Decision(Count, {
  reads: { tally: Tally },
  keyOf: () => ({ tally: "tally" }),
  decide: ({ tally }, cmd) => [tally.record(Counted.make({ n: cmd.n, by: cmd.by, note: cmd.note }))]
}) {}

/** The tally as a model of its own. */
export class Tallies extends Domain.Model("Tallies", { aggregates: [Tally], decisions: [Counting] }) {}

/** What a client may send: a count. */
export class TallyApi extends Domain.Api("TallyApi", {
  model: Tallies,
  commands: ["Count"],
  views: [],
  streams: [],
  queries: []
}) {}
