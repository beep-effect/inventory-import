/**
 * A completed claim founds one workspace, including across interrupted projection waits.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import type * as HttpBody from "effect/http/HttpBody"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import type * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as TestClock from "effect/testing/TestClock"

import * as InMemory from "@alchemy.run/domain/InMemory"

import { AccessMemberApi } from "@inventory/access-domain/AccessMember.api"
import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import { AccessServerApi, demoFoundingPath } from "@inventory/access-domain/AccessServer.api"
import { Actor, CurrentActor } from "@inventory/access-domain/Actor/Actor.context"
import { Session } from "@inventory/access-domain/Actor/Session.middleware"
import { Member as AccessMember } from "@inventory/access-domain/Member/Member.aggregate"
import type { MemberRowsMemoryShape } from "@inventory/access-domain/People/MemberRowStore.memory"
import { MemberAt, MemberRowsMemory } from "@inventory/access-domain/People/MemberRowStore.memory"
import * as AddMember from "@inventory/access-domain/People/commands/AddMember.command"
import * as RemoveMember from "@inventory/access-domain/People/commands/RemoveMember.command"
import { DemoEntryRefused } from "@inventory/access-domain/Session/DemoInvitations.port"
import { DemoGrant } from "@inventory/access-domain/Session/values/DemoGrant.value"
import { MemberId, RequestId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, noOperator, noVerdict } from "@inventory/kernel/SessionLookup"
import { KnowledgeModelStoresMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import { HostedModels, modelsOn, modelsWorker, processReceiptKey } from "@inventory/model-app/Models"

import { CatalogTwins } from "./support/binding.ts"

const grant = DemoGrant.make({
  invitationId: RequestId.make("618e71eb-3c4d-4b12-a297-891e6d3102e5"),
  userId: UserId.make("u_demo_fixture"),
  issuerId: UserId.make("u_issuer_fixture")
})
const { memberId, organizationId, name, userId } = DemoGrant.workspace(grant)

const fixture = ({
  hosted,
  ref,
  control
}: {
  readonly hosted: Context.Context<HostedModels>
  readonly ref: MemberRowsMemoryShape["ref"]
  readonly control: InMemory.Control
}) => {
  const { access, demoFounding } = Context.get(hosted, HostedModels)
  const members = Context.get(access, AccessMember)
  const founder = members.get(AccessMember.ref(`${organizationId}/${memberId}`))
  return { access, hosted, found: demoFounding.found, founder, roster: Ref.get(ref), control }
}

const setup = Effect.fnUntraced(function* (
  manual: boolean
): Effect.fn.Return<ReturnType<typeof fixture>, never, Scope.Scope> {
  const memory = InMemory.make({ manual })
  const stores = yield* Layer.build(AccessModelStoresMemory)
  const { ref } = Context.get(stores, MemberRowsMemory)
  const sessions = Layer.sync(SessionLookup, () => {
    const verdictOf: SessionLookupShape["verdictOf"] = noVerdict
    const operatorOf: SessionLookupShape["operatorOf"] = noOperator
    const memberNow: SessionLookupShape["memberNow"] = ({ id, organizationId }) =>
      Ref.get(ref).pipe(
        Effect.map((rows) =>
          HashMap.get(rows.members, MemberAt.make({ organizationId, memberId: id })).pipe(
            O.filter((row) => O.isSome(row.account)),
            O.map((row) => Member.make({ id, organizationId, organizationName: name, role: row.role, name: row.name }))
          )
        )
      )
    return SessionLookup.of({ verdictOf, operatorOf, memberNow })
  })
  const hosted = yield* Layer.build(
    modelsOn({
      platform: memory.layer,
      sessions,
      catalogStores: CatalogTwins,
      accessStores: Layer.succeedContext(stores),
      knowledgeStores: KnowledgeModelStoresMemory,
      receipts: processReceiptKey,
      demoClaims: {
        grant: (id) => (id === grant.invitationId ? Effect.succeedSome(grant) : Effect.succeedNone)
      }
    })
  )
  return fixture({ hosted, ref, control: memory.control })
})

it.live(
  "checks the completed claim before founding and deduplicates concurrent sends",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
    const { hosted, found, founder, roster } = yield* setup(false)
    const unknown = Struct.assign(grant, {
      invitationId: RequestId.make("f038f906-577a-4354-adec-5707e0debdaf")
    })
    const changedIssuer = Struct.assign(grant, { issuerId: UserId.make("u_wrong_issuer") })
    const changedAccount = Struct.assign(grant, { userId: UserId.make("u_wrong_account") })
    for (const asked of [unknown, changedIssuer, changedAccount]) {
      const refusal = yield* Effect.flip(found(asked))
      expect(refusal).toBeInstanceOf(DemoEntryRefused)
    }
    const worker = yield* modelsWorker.pipe(Effect.provideContext(hosted))
    const send = Effect.fnUntraced(function* (
      asked: DemoGrant
    ): Effect.fn.Return<
      HttpServerResponse.HttpServerResponse,
      S.SchemaError | HttpBody.HttpBodyError | HttpServerError.HttpServerError,
      Scope.Scope
    > {
      const body = yield* S.encodeEffect(S.fromJsonString(DemoGrant))(asked)
      const request = HttpServerRequest.fromWeb(
        new Request(`https://model.test${demoFoundingPath}`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-operator-id": grant.issuerId },
          body
        })
      )
      return yield* worker.fetch.pipe(Effect.provideService(HttpServerRequest.HttpServerRequest, request))
    })
    const refused = yield* send(changedAccount)
    const before = yield* founder
    const empty = yield* roster
    expect(refused.status).toBe(403)
    expect(before.status).toBe("Absent")
    expect(HashMap.size(empty.organizations)).toBe(0)

    const [answer] = yield* Effect.all([send(grant), found(grant)], { concurrency: "unbounded" })
    expect(answer.status).toBe(204)
    const after = yield* founder
    expect(after).toMatchObject({ status: "In", organizationId, memberId, userId, role: "admin" })
    const rows = yield* roster
    expect(A.fromIterable(HashMap.keys(rows.organizations))).toEqual([organizationId])
    expect(HashMap.size(rows.members)).toBe(1)
  })
)

it.effect(
  "reopening a claim waits for the original founding after a request is interrupted",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
    const { found, founder, roster, control } = yield* setup(true)
    const first = yield* found(grant).pipe(Effect.timeoutOption("200 millis"), Effect.forkChild)
    yield* TestClock.adjust("200 millis")
    const interrupted = yield* Fiber.join(first)
    const committed = yield* founder
    const pending = yield* roster
    expect(interrupted).toEqual(O.none())
    expect(committed.status).toBe("In")
    expect(HashMap.size(pending.organizations)).toBe(0)

    yield* control.drain
    yield* found(grant)
    const projected = yield* roster
    expect(HashMap.size(projected.members)).toBe(1)
  })
)

it.live(
  "reopening a claim cannot restore a removed founder",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
    const { access, found, founder, roster, control } = yield* setup(false)
    yield* found(grant)
    const other = { memberId: MemberId.make("m_successor_fixture"), userId: UserId.make("u_successor_fixture") }
    const firstAdmin = Actor.make({ organizationId, memberId, role: "admin", agent: O.none(), operator: "None" })
    const nextAdmin = Struct.assign(firstAdmin, { memberId: other.memberId })
    const server = yield* AccessServerApi.clientInProcess.pipe(
      Effect.provideService(
        Session,
        Session.of((effect) => Effect.provideService(effect, CurrentActor, firstAdmin))
      ),
      Effect.provideContext(access)
    )
    yield* server.AddMember(AddMember.Command.make({ organizationId, ...other, by: memberId, role: "admin" }))
    const member = yield* AccessMemberApi.clientInProcess.pipe(
      Effect.provideService(
        Session,
        Session.of((effect) => Effect.provideService(effect, CurrentActor, nextAdmin))
      ),
      Effect.provideContext(access)
    )
    yield* member.RemoveMember(RemoveMember.Command.make({ organizationId, memberId, userId, by: other.memberId }))

    const refusal = yield* Effect.flip(found(grant))
    expect(refusal).toBeInstanceOf(DemoEntryRefused)
    yield* control.drain
    const removed = yield* founder
    const current = yield* roster
    expect(removed.status).toBe("Removed")
    const row = yield* current.members.pipe(HashMap.get(MemberAt.make({ organizationId, memberId })), Effect.fromOption)
    expect(row.account).toEqual(O.none())
  })
)
