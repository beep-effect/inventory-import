// Shape (b): one request context, whose value holds an `Option` of the run.
import * as Domain from "@alchemy.run/domain"
import { NotSignedIn } from "@inventory/kernel/AccessError"
import { Role } from "@inventory/kernel/Role"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as RpcMiddleware from "effect/rpc/RpcMiddleware"
import * as S from "effect/Schema"
import { AskRecorded, IdText, NotPermitted, Run, State, type Step } from "../Shared.schema.ts"

export const Actor = S.Struct({ memberId: IdText, role: Role, agent: S.Option(Run) })

export class CurrentActor extends Domain.RequestContext<CurrentActor>()(
  "@inventory/scratchpad/agent-context/OptionInActor/CurrentActor",
  Actor
) {}

export class Session extends RpcMiddleware.Service<Session, { readonly provides: CurrentActor }>()(
  "@inventory/scratchpad/agent-context/OptionInActor/Session",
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
  return O.isNone(actor.agent) || actor.agent.value.maxRole !== "viewer"
})

export const TheRecordNamesWhoActed = Effect.fn("Ledger.TheRecordNamesWhoActed")(function* ({
  events
}: Step<RecordAsk>) {
  const actor = yield* CurrentActor
  return A.every(
    events,
    (event) =>
      event.by === actor.memberId && event.agent === (O.isSome(actor.agent) ? actor.agent.value.agent : undefined)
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
      if (actor.role === "viewer" || (O.isSome(actor.agent) && actor.agent.value.maxRole === "viewer")) {
        return yield* NotPermitted.make({ required: "editor" })
      }
      return [
        AskRecorded.make(
          O.isSome(actor.agent) ? { by: actor.memberId, agent: actor.agent.value.agent } : { by: actor.memberId }
        )
      ]
    })
  },
  evolve: { AskRecorded: (state) => ({ asks: state.asks + 1 }) }
}) {}

export class Trial extends Domain.Model("AgentContextOptionInActor", { aggregates: [Ledger] }) {}
