/** @packageDocumentation */

import type * as Aggregate from "@alchemy.run/domain/Aggregate"

import type { Counter } from "./Counter.model.ts"

type CounterState = Aggregate.StateOf<typeof Counter>

/** The increment never reduces the count. */
export const CountNeverFalls: (step: {
  readonly before: { readonly counter: CounterState }
  readonly after: { readonly counter: CounterState }
}) => boolean = ({ before, after }) => after.counter.count >= before.counter.count

/** The model accepts every reachable collection of counters. */
export const CountersAreAllowed: () => boolean = () => true

/** An individual counter has a nonnegative count. */
export const CountIsNonnegative: (on: { readonly counter: { readonly state: CounterState } }) => boolean = ({
  counter
}) => counter.state.count >= 0

/** The weaker replacement allows a count of minus one. */
export const CountAllowsMinusOne: typeof CountIsNonnegative = ({ counter }) => counter.state.count >= -1
