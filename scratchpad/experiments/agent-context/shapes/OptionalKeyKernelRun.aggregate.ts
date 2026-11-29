// Shape (b') with the kernel's own `AgentRun` as the run's schema: an opaque class whose name is a `DisplayName`, which
// has a pattern the prover does not read.
import * as Domain from "@alchemy.run/domain"
import { NotSignedIn } from "@inventory/kernel/AccessError"
import { AgentRun } from "@inventory/kernel/AgentRun"
import { Role } from "@inventory/kernel/Role"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as RpcMiddleware from "effect/rpc/RpcMiddleware"
import * as S from "effect/Schema"
import { AskRecorded, IdText, NotPermitted, State, type Step } from "../Shared.schema.ts"

export const Actor = S.Struct({ memberId: IdText, role: Role, agent: S.optionalKey(AgentRun) })

export class CurrentActor extends Domain.RequestContext<CurrentActor>()(
  "@inventory/scratchpad/agent-context/OptionalKeyKernelRun/CurrentActor",
  Actor
) {}

export class Session extends RpcMiddleware.Service<Session, { readonly provides: CurrentActor }>()(
  "@inventory/scratchpad/agent-context/OptionalKeyKernelRun/Session",
  { error: NotSignedIn }
) {}

export class RecordAsk extends Domain.Command("RecordAsk", {
  middleware: [Session],
  input: { ledgerId: S.String },
  events: [AskRecorded],
  rejects: [NotPermitted]
}) {}

export const AViewerChangesNothing = Effect.fn("Ledger.AViewerChangesNothing")(function* () {
  const actor = yield* CurrentActor
  return actor.role !== "viewer"
})

export const AnAgentActsNoHigherThanItsRole = Effect.fn("Ledger.AnAgentActsNoHigherThanItsRole")(function* () {
  const actor = yield* CurrentActor
  return actor.agent === undefined || actor.agent.maxRole !== "viewer"
})

export const TheRecordNamesWhoActed = Effect.fn("Ledger.TheRecordNamesWhoActed")(function* ({
  events
}: Step<RecordAsk>) {
  const actor = yield* CurrentActor
  return A.every(
    events,
    (event) => event.by === actor.memberId && event.agent === (actor.agent === undefined ? undefined : actor.agent.agent)
  )
})

export class Ledger extends Domain.Aggregate("Ledger", {
  id: S.String,
  state: State,
  initial: { asks: 0 },
  transitions: { AViewerChangesNothing, AnAgentActsNoHigherThanItsRole, TheRecordNamesWhoActed },
  commands: [RecordAsk],
  keyOf: (command) => command.ledgerId,
  decide: {
    RecordAsk: Effect.fn("Ledger.RecordAsk")(function* () {
      const actor = yield* CurrentActor
      if (actor.role === "viewer" || (actor.agent !== undefined && actor.agent.maxRole === "viewer")) {
        return yield* NotPermitted.make({ required: "editor" })
      }
      return [
        AskRecorded.make(
          actor.agent === undefined ? { by: actor.memberId } : { by: actor.memberId, agent: actor.agent.agent }
        )
      ]
    })
  },
  evolve: { AskRecorded: (state) => ({ asks: state.asks + 1 }) }
}) {}

export class Trial extends Domain.Model("AgentContextOptionalKeyKernelRun", { aggregates: [Ledger] }) {}
