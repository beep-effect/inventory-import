/** A tally whose transition is declared in the same module.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Domain from "@alchemy.run/domain"
import { Counted, CountOne } from "./Tally.aggregate.ts"
import { TallyState } from "./Tally.rules.ts"

const CountNeverFalls: (step: { readonly before: TallyState; readonly after: TallyState }) => boolean = ({
  before,
  after
}) => after.count >= before.count

/** A tally with a local shorthand transition. */
export class LocalTally extends Domain.Aggregate("LocalTally", {
  id: S.String,
  state: TallyState,
  initial: TallyState.make({ count: 0 }),
  commands: [CountOne],
  keyOf: (cmd) => cmd.tallyId,
  decide: { CountOne: (tally) => [Counted.make({ count: tally.count + 1 })] },
  evolve: { Counted: (_tally, event) => TallyState.make({ count: event.count }) },
  transitions: { CountNeverFalls }
}) {}
