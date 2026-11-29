/** @packageDocumentation */
import * as Domain from "@alchemy.run/domain"
import * as S from "effect/Schema"
import { CountAllowsMinusOne, CountIsNonnegative, CountNeverFalls, CountersAreAllowed } from "./Counter.rules.ts"

/** The count increased by one. */
export class Incremented extends Domain.Event("Incremented", {}) {}

/** Increase the count. */
export class Increment extends Domain.Command("Increment", { input: { counterId: S.String }, events: [Incremented] }) {}

/** A counter incremented by a decision. */
export class Counter extends Domain.Aggregate("Counter", {
  id: S.String,
  state: S.Struct({ count: S.Int }),
  initial: { count: 0 },
  events: [Incremented],
  evolve: { Incremented: (counter) => ({ count: counter.count + 1 }) }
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
