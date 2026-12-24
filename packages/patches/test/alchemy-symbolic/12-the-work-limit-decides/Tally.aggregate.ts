/**
 * A tally that only goes up, with one rule: its proof starts the solver and asks it little.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

/** One more was counted. */
export class Counted extends Domain.Event("Counted", { count: S.Int }) {}

/** Count one more. */
export class CountOne extends Domain.Command("CountOne", { input: { tallyId: S.String }, events: [Counted] }) {}

/** One tally: how many were counted. */
export class Tally extends Domain.Aggregate("Tally", {
  id: S.String,
  state: S.Struct({ count: S.Int }),
  initial: { count: 0 },
  invariants: { ATallyIsNeverNegative: ({ count }) => count >= 0 },
  commands: [CountOne],
  keyOf: (cmd) => cmd.tallyId,
  decide: { CountOne: (tally) => [Counted.make({ count: tally.count + 1 })] },
  evolve: { Counted: (_tally, event) => ({ count: event.count }) }
}) {}
