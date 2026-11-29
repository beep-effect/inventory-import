// Shape (b''): one request context with two plain fields: the agent's name, "" when a person acts alone (as a change
// number's 0 is "none" in the catalog's state), and its cap, which then says nothing.
import * as Domain from "@alchemy.run/domain"
import { NotSignedIn } from "@inventory/kernel/AccessError"
import { Role } from "@inventory/kernel/Role"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as RpcMiddleware from "effect/rpc/RpcMiddleware"
import * as S from "effect/Schema"
import { AskRecorded, IdText, NotPermitted, State, type Step } from "../Shared.schema.ts"

export const Actor = S.Struct({ memberId: IdText, role: Role, agent: IdText, agentMaxRole: Role })

export class CurrentActor extends Domain.RequestContext<CurrentActor>()(
  "@inventory/scratchpad/agent-context/FlatInActor/CurrentActor",
  Actor
) {}

export class Session extends RpcMiddleware.Service<Session, { readonly provides: CurrentActor }>()(
  "@inventory/scratchpad/agent-context/FlatInActor/Session",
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
  return actor.agent === "" || actor.agentMaxRole !== "viewer"
})

export const TheRecordNamesWhoActed = Effect.fn("Ledger.TheRecordNamesWhoActed")(function* ({
  events
}: Step<RecordAsk>) {
  const actor = yield* CurrentActor
  return A.every(
    events,
    (event) => event.by === actor.memberId && event.agent === (actor.agent === "" ? undefined : actor.agent)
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
      if (actor.role === "viewer" || (actor.agent !== "" && actor.agentMaxRole === "viewer")) {
        return yield* NotPermitted.make({ required: "editor" })
      }
      return [
        AskRecorded.make(actor.agent === "" ? { by: actor.memberId } : { by: actor.memberId, agent: actor.agent })
      ]
    })
  },
  evolve: { AskRecorded: (state) => ({ asks: state.asks + 1 }) }
}) {}

export class Trial extends Domain.Model("AgentContextFlatInActor", { aggregates: [Ledger] }) {}
