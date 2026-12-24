/**
 * A counter with two commands that set it to zero. `Reset` asks who sent it and `Clear`, on purpose, does not, so the
 * rule that only an admin does so holds of the first and is broken by the second.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as RpcMiddleware from "effect/rpc/RpcMiddleware"

import * as Domain from "@alchemy.run/domain"

/** Who sent the command. */
export class Operator extends Domain.RequestContext<Operator>()(
  "RuleReadsSender/Operator",
  S.Struct({ admin: S.Boolean })
) {}

/** Provides the operator to each command. */
export class Desk extends RpcMiddleware.Service<Desk, { readonly provides: Operator }>()("RuleReadsSender/Desk") {}

/** The counter was set to zero. */
export class Zeroed extends Domain.Event("Zeroed", {}) {}

/** Set the counter to zero, which this fixture lets anybody do. */
export class Clear extends Domain.Command("Clear", {
  input: { counterId: S.String },
  events: [Zeroed],
  middleware: [Desk]
}) {}

/** Set the counter to zero, which only an admin does. */
export class Reset extends Domain.Command("Reset", {
  input: { counterId: S.String },
  events: [Zeroed],
  middleware: [Desk]
}) {}

/** One counter. */
export class Counter extends Domain.Aggregate("Counter", {
  id: S.String,
  state: S.Struct({ count: S.Int }),
  initial: { count: 0 },
  commands: [Clear, Reset],
  keyOf: (cmd) => cmd.counterId,
  decide: {
    Clear: (counter) => (counter.count === 0 ? [] : [Zeroed.make({})]),
    Reset: Effect.fnUntraced(function* (counter): Effect.fn.Return<ReadonlyArray<Zeroed>, never, Operator> {
      const operator = yield* Operator
      return operator.admin && counter.count !== 0 ? [Zeroed.make({})] : []
    })
  },
  evolve: { Zeroed: () => ({ count: 0 }) },
  transitions: {
    OnlyAnAdminSetsItToZero: Effect.fnUntraced(function* ({
      after,
      before
    }): Effect.fn.Return<boolean, never, Operator> {
      return after.count === before.count || (yield* Operator).admin
    })
  }
}) {}
