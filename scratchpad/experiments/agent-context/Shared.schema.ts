// What the five shapes share: the run of an agent, the one event, the one rejection and the ledger's state. A shape's
// file holds what differs: the request contexts, the command with its `decide`, the three rules and the aggregate.
// The prover reads this file through each shape's relative import.
import * as Domain from "@alchemy.run/domain"
import { Role } from "@inventory/kernel/Role"
import * as S from "effect/Schema"

/** A text bounded as the kernel bounds an id. */
export const IdText = S.String.check(S.isMaxLength(64))

/** An agent's run as a plain struct: its name and the most it may do. The kernel's `AgentRun` has the same two fields. */
export const Run = S.Struct({ agent: IdText, maxRole: Role })
/** The decoded value of `Run`. */
export type Run = typeof Run.Type

/** One ask was recorded: who acted, and the agent that acted for them, as a key left out when a person acted alone. */
export class AskRecorded extends Domain.Event("AskRecorded", { by: S.String, agent: S.optionalKey(S.String) }) {}

/** The person's role, or the agent's cap, is below the act. */
export class NotPermitted extends Domain.Rejection("NotPermitted", { required: Role }) {}

/** How many asks a ledger holds. */
export const State = S.Struct({ asks: S.Int.check(S.isGreaterThanOrEqualTo(0)) })
/** The decoded value of `State`. */
export type State = typeof State.Type

/** What a rule of a step is given. */
export type Step<Command> = {
  readonly before: State
  readonly after: State
  readonly command: Command
  readonly events: ReadonlyArray<AskRecorded>
}
