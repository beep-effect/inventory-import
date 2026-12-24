/**
 * Sets a counter to zero from a decision, whose own rule asks who sent the command. The decision does not ask, on
 * purpose, so its rule is broken too.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { Counter, Desk, Operator, Zeroed } from "./Counter.aggregate.ts"

/** Sweep a counter, whoever asks. */
export class Sweep extends Domain.Command("Sweep", {
  input: { counterId: S.String },
  events: [Zeroed],
  middleware: [Desk]
}) {}

/** The decision behind `Sweep`. */
export class Sweeping extends Domain.Decision(Sweep, {
  reads: { counter: Counter },
  keyOf: (cmd) => ({ counter: cmd.counterId }),
  decide: ({ counter }) => (counter.state.count === 0 ? [] : [counter.record(Zeroed.make({}))]),
  transitions: {
    OnlyAnAdminSweeps: Effect.fnUntraced(function* ({ after, before }): Effect.fn.Return<boolean, never, Operator> {
      return after.counter.count === before.counter.count || (yield* Operator).admin
    })
  }
}) {}
