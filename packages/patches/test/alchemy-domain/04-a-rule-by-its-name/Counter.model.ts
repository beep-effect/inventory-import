/** @packageDocumentation */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { CountAllowsMinusOne, CountIsNonnegative, CountNeverFalls, CountersAreAllowed } from "./Counter.rules.ts"

/** The count increased by one. */
export class Incremented extends Domain.Event("Incremented", {}) {}

/** Increase the count. */
export class Increment extends Domain.Command("Increment", { input: { counterId: S.String }, events: [Incremented] }) {}

/**
 * The count held by a counter.
 *
 * @see {@link CounterState.Encoded} for the input field `count`
 */
export class CounterState extends S.Opaque<CounterState, { readonly brand: unique symbol }>()(
  S.Struct({
    count: S.Int.pipe(S.annotateKey({ description: "The current count" }))
  }).annotate({ identifier: "CounterState", description: "The count held by a counter" })
) {}
/** `CounterState` on the wire. */
export declare namespace CounterState {
  /**
   * The input representation of `CounterState`.
   *
   * @see {@link CounterState} for the schema that checks the input field `count`
   * @category models
   */
  export interface Encoded {
    readonly count: number
  }
}

/** A counter incremented by a decision. */
export class Counter extends Domain.Aggregate("Counter", {
  id: S.String,
  state: CounterState,
  initial: CounterState.make({ count: 0 }),
  events: [Incremented],
  evolve: { Incremented: (counter) => CounterState.make({ count: counter.count + 1 }) }
}) {}

/** The decision with an imported transition. */
export class Incrementing extends Domain.Decision(Increment, {
  reads: { counter: Counter },
  keyOf: (cmd: Increment) => ({ counter: cmd.counterId }),
  decide: ({ counter }) => [counter.record(Incremented.make({}))],
  transitions: { CountNeverFalls }
}) {}

/** The model with imported rules. */
export class Counters extends Domain.Model("Counters", {
  aggregates: [Counter],
  decisions: [Incrementing],
  invariants: { CountersAreAllowed },
  relations: {
    CountIsNonnegative: Domain.Relation({ over: { counter: Counter }, holds: CountIsNonnegative })
  }
}) {}

/** The same relations with a weaker count rule under the same rule name. */
export class RelaxedCounters extends Domain.Model("RelaxedCounters", {
  aggregates: [Counter],
  decisions: [Incrementing],
  invariants: { CountersAreAllowed },
  relations: {
    CountIsNonnegative: Domain.Relation({ over: { counter: Counter }, holds: CountAllowsMinusOne })
  }
}) {}

/** Commands of the locked model. */
export class CounterApi extends Domain.Api("CounterApi", {
  model: Counters,
  commands: ["Increment"],
  views: [],
  streams: [],
  queries: []
}) {}

/** Commands of the model with the changed rule. */
export class RelaxedCounterApi extends Domain.Api("RelaxedCounterApi", {
  model: RelaxedCounters,
  commands: ["Increment"],
  views: [],
  streams: [],
  queries: []
}) {}
