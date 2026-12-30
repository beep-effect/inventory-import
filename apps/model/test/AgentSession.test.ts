/**
 * The session an agent's tools are served behind, on the Worker's own models in memory: the signed-in member's session
 * with the agent acting for them. A command sent through it reaches the import with the lower of the person's role and
 * the run's cap, so what the person may do and their agent may not is refused, and a recorded suggestion names both.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import type { ClientOf } from "@alchemy.run/domain/Api"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import type { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
import { ActingAgent, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import type * as StageImport from "@inventory/catalog-domain/Import/commands/StageImport.command"
import * as SuggestionRecorded from "@inventory/catalog-domain/Import/events/SuggestionRecorded.event"
import { AgentRun } from "@inventory/kernel/AgentRun"
import { HostedModels } from "@inventory/model-app/Models"
import type { Actor as Person } from "@inventory/usage-domain/Actor/Actor.context"

import { agentSession } from "../src/Session.layer.ts"
import { ana, as, hal, stageRequest } from "./support/binding.ts"
import { Hosted } from "./support/catalog.ts"

const editorAtMost = AgentRun.make({ agent: "Suggestions", maxRole: "editor" })
const viewerAtMost = AgentRun.make({ agent: "Suggestions", maxRole: "viewer" })

/** What `person` staged themselves, through the Worker's own session and with no agent. */
const stagedBy = Effect.fnUntraced(function* (input: {
  readonly person: Person
  readonly importId: ImportId
}): Effect.fn.Return<StageImport.Command, S.SchemaError, HostedModels | Scope.Scope> {
  const models = yield* HostedModels
  const server = yield* CatalogServerApi.clientInProcess.pipe(Effect.provideContext(models.catalog))
  const request = yield* stageRequest(input.importId)
  yield* server.BeginUpload({ uploadId: input.importId, rows: 3, pieces: 1 }, as(input.person)).pipe(Effect.orDie)
  yield* server.StageImport(request, { ...as(input.person), consistency: "strong" }).pipe(Effect.orDie)
  return request
})

/** The member Api behind `run`'s session, and every actor that session gave a call, in order. */
const servedThrough = Effect.fnUntraced(function* (run: AgentRun): Effect.fn.Return<
  {
    readonly member: ClientOf<typeof CatalogMemberApi>
    readonly acted: Ref.Ref<ReadonlyArray<Actor>>
  },
  never,
  HostedModels | Scope.Scope
> {
  const models = yield* HostedModels
  const acted = yield* Ref.make<ReadonlyArray<Actor>>([])
  const note = Effect.fnUntraced(function* (): Effect.fn.Return<void, never, CurrentActor> {
    const actor = yield* CurrentActor
    yield* Ref.update(acted, A.append(actor))
  })
  const session = agentSession({ session: Context.get(models.catalog, Session), run })
  const noted = Session.of((effect, call) => session(note().pipe(Effect.andThen(effect)), call))
  const member = yield* CatalogMemberApi.clientInProcess.pipe(
    Effect.provideContext(Context.add(models.catalog, Session, noted))
  )
  return { member, acted }
})

layer(Hosted)("an agent's session", (it) => {
  it.effect(
    "an editor's agent held at viewer is refused a row's decision and a column's match, and changes nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, HostedModels | Scope.Scope> {
      const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c81")
      const { columns } = yield* stagedBy({ person: ana, importId })
      const { member, acted } = yield* servedThrough(viewerAtMost)
      const decided = yield* member
        .DecideRow(
          {
            importId,
            row: RowId.make("row-3"),
            step: "a1",
            saw: 0,
            sawGroup: 0,
            covered: false,
            asItReads: false,
            opening: 0,
            sawUndone: 0,
            flags: '{"kept":true}',
            madeOn: 0,
            label: "Decide",
            notice: "",
            redoes: O.none()
          },
          as(ana)
        )
        .pipe(Effect.flip, Effect.orDie)
      expect(decided).toEqual(NotPermitted.make({ required: "editor" }))
      const matched = yield* member
        .MatchColumn({ importId, columns, saw: 0, opening: 0, step: O.none() }, as(ana))
        .pipe(Effect.flip, Effect.orDie)
      expect(matched).toEqual(NotPermitted.make({ required: "editor" }))
      const actors = yield* Ref.get(acted)
      expect(A.map(actors, (actor) => actor.role)).toEqual(["viewer", "viewer"])
      const read = yield* member.ImportStatus.get(importId, as(ana)).pipe(Effect.orDie)
      expect(read).toMatchObject({ status: "Open", changes: 0, matching: 0 })
    })
  )

  it.effect.each([
    { who: "an editor", person: ana, role: "editor", importId: "0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c82" },
    { who: "an admin", person: hal, role: "admin", importId: "0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c83" }
  ] as const)(
    "the agent of $who, held at editor, acts as an editor, and its suggestion names it, the person and their own role",
    Effect.fnUntraced(function* ({
      person,
      role,
      importId: id
    }): Effect.fn.Return<void, S.SchemaError, HostedModels | Scope.Scope> {
      const importId = ImportId.make(id)
      yield* stagedBy({ person, importId })
      const { member, acted } = yield* servedThrough(editorAtMost)
      yield* member.RecordSuggestion({ importId }, { ...as(person), consistency: "strong" }).pipe(Effect.orDie)
      const actors = yield* Ref.get(acted)
      expect(actors).toMatchObject([
        {
          organizationId: person.organizationId,
          memberId: person.memberId,
          role: "editor",
          agent: O.some(ActingAgent.make({ agent: "Suggestions", maxRole: "editor", personRole: role }))
        }
      ])
      const history = yield* member.ImportStatus.list(importId, { ...as(person), after: 0 }).pipe(Effect.orDie)
      const events = A.map(history.entries, ({ event }) => event)
      expect(A.filter(events, SuggestionRecorded.Event.is)).toMatchObject([
        {
          by: person.memberId,
          byName: O.some(`Member ${person.memberId}`),
          agent: O.some("Suggestions"),
          role: O.some(role)
        }
      ])
    })
  )
})
