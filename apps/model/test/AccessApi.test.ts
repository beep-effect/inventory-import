/**
 * The access model as the Worker hosts it (`modelsOn`), called through its three Apis in process. Walk each
 * served entry with the Worker's middleware and check the event log after every call. A member can read
 * their own people and activity. An admin's change of role is read back once `MemberRows` wrote it, never
 * before, and only within the reader's own organization. The platform is the memory host run by hand, so a read sent
 * with a receipt is seen waiting, on the test clock, until the projection's deliveries are drained. A command's spans
 * and the library's count of it are recorded as an exporter would see them.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as Tracer from "effect/Tracer"
import * as Command from "effect/cli/Command"
import * as Headers from "effect/http/Headers"
import * as TestClock from "effect/testing/TestClock"
import * as TestConsole from "effect/testing/TestConsole"

import * as Domain from "@alchemy.run/domain"
import type { ClientOf, Servable } from "@alchemy.run/domain/Api"
import { CallRejected, toCli } from "@alchemy.run/domain/Cli"
import * as InMemory from "@alchemy.run/domain/InMemory"

import { AccessAdminApi } from "@inventory/access-domain/AccessAdmin.api"
import { AccessMemberApi } from "@inventory/access-domain/AccessMember.api"
import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import { AccessServerApi } from "@inventory/access-domain/AccessServer.api"
import { AdminSession } from "@inventory/access-domain/Actor/AdminSession.middleware"
import { CurrentOperator, Operator } from "@inventory/access-domain/Actor/Operator.context"
import { NotAnOperator } from "@inventory/access-domain/Actor/Operator.rejection"
import { Founded } from "@inventory/access-domain/Organization/Organization.state"
import * as RemoveOrganization from "@inventory/access-domain/Organization/commands/RemoveOrganization.command"
import { NotPermitted, PersonNotFound } from "@inventory/access-domain/People/Membership.rejection"
import * as AddMember from "@inventory/access-domain/People/commands/AddMember.command"
import * as ChangeRole from "@inventory/access-domain/People/commands/ChangeRole.command"
import * as FoundOrganization from "@inventory/access-domain/People/commands/FoundOrganization.command"
import * as RemoveMember from "@inventory/access-domain/People/commands/RemoveMember.command"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { KnowledgeModelStoresMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import type { HostedModelsShape } from "@inventory/model-app/Models"
import { HostedModels, modelsOn, processReceiptKey } from "@inventory/model-app/Models"
import { Actor } from "@inventory/usage-domain/Actor/Actor.context"

import { CatalogTwins, PeopleStillIn, ana, as, hal, sessionsForMembers } from "./support/binding.ts"
import { commandCount, recordInto, seenOf, spanFixture } from "./support/spans.ts"

/** The operator who founds both organizations. */
const operator = Operator.make({ userId: UserId.make("u-op") })

/** The operator's session, given outright: every founding sent through the admin Api is the operator's. */
const asOperator = AdminSession.of((effect) => Effect.provideService(effect, CurrentOperator, operator))

/** Harbor's editor, added by Hal and made a viewer in the session cases. */
const ivy = { memberId: MemberId.make("ivy"), userId: UserId.make("u-ivy") }

/** The founding of `who`'s organization with `who` as its first admin, under `name`. */
const foundingOf = ({ who, name }: { readonly who: typeof hal; readonly name: string }) =>
  FoundOrganization.Command.make({
    organizationId: who.organizationId,
    name,
    memberId: who.memberId,
    userId: UserId.make(`u-${who.memberId}`)
  })

/** Hal's change of ivy's role in Harbor to admin. */
const ivyMadeAdmin = ChangeRole.Command.make({
  organizationId: hal.organizationId,
  memberId: ivy.memberId,
  by: hal.memberId,
  role: "admin"
})

/** All three clients use the Worker's middleware after setup. */
interface Hosted {
  readonly member: ClientOf<typeof AccessMemberApi>
  readonly server: ClientOf<typeof AccessServerApi>
  readonly admin: ClientOf<typeof AccessAdminApi>
  readonly control: InMemory.Control
}

/** Keep the Worker's own admin middleware until a test explicitly supplies an operator. */
const accessOn = Effect.fnUntraced(function* ({
  memory,
  sessions
}: {
  readonly memory: ReturnType<typeof InMemory.make>
  readonly sessions: Layer.Layer<SessionLookup>
}): Effect.fn.Return<HostedModelsShape["access"], never, Scope.Scope> {
  const built = yield* Layer.build(
    modelsOn({
      platform: memory.layer,
      sessions,
      catalogStores: CatalogTwins,
      accessStores: AccessModelStoresMemory,
      knowledgeStores: KnowledgeModelStoresMemory,
      receipts: processReceiptKey
    })
  )
  const models = Context.get(built, HostedModels)
  return models.access
})

/**
 * The Worker's models on a memory host run by hand, Harbor founded with hal and Prairie with ana through the admin
 * Api, and ivy added to Harbor by hal through the server Api, every delivery drained.
 */
const hosted = Effect.fnUntraced(function* (
  sessions: Layer.Layer<SessionLookup>
): Effect.fn.Return<Hosted, never, Scope.Scope> {
  const memory = InMemory.make({ manual: true })
  const access = yield* accessOn({ memory, sessions })
  const admin = yield* AccessAdminApi.clientInProcess.pipe(
    Effect.provideService(AdminSession, asOperator),
    Effect.provideContext(access)
  )
  yield* admin.FoundOrganization(foundingOf({ who: hal, name: "Harbor Goods" })).pipe(Effect.orDie)
  yield* admin.FoundOrganization(foundingOf({ who: ana, name: "Prairie Supply" })).pipe(Effect.orDie)
  const member = yield* AccessMemberApi.clientInProcess.pipe(Effect.provideContext(access))
  const server = yield* AccessServerApi.clientInProcess.pipe(Effect.provideContext(access))
  yield* server
    .AddMember(
      AddMember.Command.make({
        organizationId: hal.organizationId,
        memberId: ivy.memberId,
        by: hal.memberId,
        userId: ivy.userId,
        role: "editor"
      }),
      as(hal)
    )
    .pipe(Effect.orDie)
  yield* memory.control.drain
  const adminClient = yield* AccessAdminApi.clientInProcess.pipe(Effect.provideContext(access))
  return { member, server, admin: adminClient, control: memory.control }
})

/** How many adds the library has counted so far: accepted, and refused for the sender's role. */
const addsCounted = Effect.all(
  {
    accepted: commandCount({ decider: "AddMember", command: "AddMember", outcome: "accepted" }),
    refused: commandCount({ decider: "AddMember", command: "AddMember", outcome: "NotPermitted" })
  },
  { concurrency: 1 }
)

describe("the access model on the model's Worker", () => {
  it.live.each([
    { scenario: "no credential", sent: Headers.empty },
    { scenario: "a refused bearer", sent: Headers.fromInput({ authorization: "Bearer refused-test-operator" }) }
  ])(
    "the domain CLI exposes only founding and prints the refusal as JSON with $scenario",
    Effect.fnUntraced(function* ({
      sent
    }: {
      readonly sent: Headers.Headers
    }): Effect.fn.Return<void, never, Scope.Scope> {
      const sessions = Layer.effect(
        SessionLookup,
        Effect.gen(function* () {
          const lookup = yield* SessionLookup
          const verdictOf: SessionLookupShape["verdictOf"] = lookup.verdictOf
          const memberNow: SessionLookupShape["memberNow"] = lookup.memberNow
          const operatorOf: SessionLookupShape["operatorOf"] = Effect.fn("SessionLookup.operatorOf")((headers) => {
            expect(Headers.get(headers, "authorization")).toEqual(Headers.get(sent, "authorization"))
            return lookup.operatorOf(headers)
          })
          return SessionLookup.of({ verdictOf, memberNow, operatorOf })
        })
      ).pipe(Layer.provide(PeopleStillIn))
      const access = yield* accessOn({ memory: InMemory.make({ manual: true }), sessions })
      const services = yield* Layer.build(
        Layer.mergeAll(Domain.protocolInProcess(AccessAdminApi), NodeServices.layer, Layer.fresh(TestConsole.layer))
      ).pipe(Effect.provideContext(access))
      const cli = toCli(AccessAdminApi, {
        name: "admin",
        expose: ["FoundOrganization"],
        headers: sent
      })
      expect(A.flatMap(cli.subcommands, ({ commands }) => A.map(commands, (command) => command.name))).toEqual([
        "found-organization"
      ])
      const run = Command.runWith(cli, { version: "0.0.0", renderErrors: false })
      yield* Effect.gen(function* () {
        yield* run(["--help"]).pipe(Effect.orDie)
        const help = yield* TestConsole.logLines
        expect(A.join(A.map(help, String), " ")).toContain("found-organization")
        const rejected = yield* run([
          "found-organization",
          "--organization-id",
          hal.organizationId,
          "--member-id",
          hal.memberId,
          "--user-id",
          "u-hal",
          "--name",
          "Harbor Goods"
        ]).pipe(Effect.flip, Effect.orDie)
        assertTrue(rejected instanceof CallRejected)
        expect(rejected.rpc).toBe("FoundOrganization")
        assertSome(NotAnOperator.decodeUnknownOption(rejected.error), NotAnOperator.make({}))
        const errors = yield* TestConsole.errorLines
        expect(errors).toHaveLength(1)
        assertSome(NotAnOperator.FromJson.decodeOption(A.join(A.map(errors, String), "")), NotAnOperator.make({}))
        const out = yield* TestConsole.logLines
        expect(out).toEqual(help)
      }).pipe(Effect.provideContext(services))
    })
  )

  it.live(
    "refuses an editor's change of role, naming the role it needs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { member } = yield* hosted(PeopleStillIn)
      const refused = yield* member
        .ChangeRole(
          ChangeRole.Command.make({
            organizationId: ana.organizationId,
            memberId: ana.memberId,
            by: ana.memberId,
            role: "editor"
          }),
          as(ana)
        )
        .pipe(Effect.flip, Effect.orDie)
      expect(refused).toBeInstanceOf(NotPermitted)
      expect(refused).toMatchObject({ required: "admin", held: "editor" })
    })
  )

  it.effect(
    "reads an admin's change of role back once MemberRows wrote it, and not before",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { member, control } = yield* hosted(PeopleStillIn)
      const receipt = yield* member.ChangeRole(ivyMadeAdmin, as(hal)).pipe(Effect.orDie)
      // Nothing is delivered until the host is drained, so a read that waits for the change is still waiting when
      // the test clock passes its window.
      // The change commits to the member and to its organization: the read waits for every commit of the receipt.
      const early = yield* member
        .People({}, { ...as(hal), atLeast: receipt.commits })
        .pipe(Effect.timeoutOption("200 millis"), Effect.orDie, Effect.forkChild)
      yield* TestClock.adjust("200 millis")
      const answered = yield* Fiber.join(early)
      assertNone(answered)
      yield* control.drain
      const people = yield* member.People({}, { ...as(hal), atLeast: receipt.commits }).pipe(Effect.orDie)
      expect(A.map(people, (person) => [person.memberId, person.role])).toEqual([
        [hal.memberId, "admin"],
        [ivy.memberId, "admin"]
      ])
      const trail = yield* member
        .AuditTrail({ reader: O.none() }, { ...as(hal), atLeast: receipt.commits })
        .pipe(Effect.orDie)
      expect(A.head(trail).pipe(O.map((line) => line.action))).toEqual(O.some("ChangedRole"))
    })
  )

  it.effect(
    "traces an add from its send to its decision and counts it by its outcome, with no span for a view's events",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const before = yield* addsCounted
      const spans: Array<Tracer.NativeSpan> = []
      yield* Effect.gen(function* () {
        // Hal adds Ivy here. Ana's session says editor, so Ana may not add anyone.
        const { server } = yield* hosted(PeopleStillIn)
        const refused = yield* server
          .AddMember(
            AddMember.Command.make({
              organizationId: ana.organizationId,
              memberId: MemberId.make("bo"),
              by: ana.memberId,
              userId: UserId.make("u-bo"),
              role: "editor"
            }),
            as(ana)
          )
          .pipe(Effect.flip, Effect.orDie)
        expect(refused).toBeInstanceOf(NotPermitted)
      }).pipe(Effect.withTracer(recordInto(spans)), Effect.scoped)
      const after = yield* addsCounted
      const counted = { accepted: after.accepted - before.accepted, refused: after.refused - before.refused }
      expect(counted).toEqual({ accepted: 1, refused: 1 })
      const recorded = spanFixture.Recorded.make({ spans: A.map(spans, seenOf), counted })
      const send = spanFixture.named(recorded, "Domain.send AddMember")
      const decide = spanFixture.named(recorded, "Domain.decide AddMember")
      expect(send.attributes).toMatchObject({ "domain.decision": "AddMember", "domain.outcome": "accepted" })
      expect(decide.attributes).toMatchObject({ "domain.command": "AddMember", "domain.outcome": "accepted" })
      expect(decide.traceId).toBe(send.traceId)
      // The model's views are hosted untraced: one span for each event of each view would drown the commands.
      const views = A.filter(recorded.spans, (span) => Str.startsWith("Domain.view ")(span.name))
      expect(views).toEqual([])
    })
  )
})

const nameOf = Match.type<Servable>().pipe(
  Match.discriminatorsExhaustive("kind")({
    Command: (entry) => entry.tag,
    View: (entry) => entry.viewName,
    Stream: (entry) => entry.streamName,
    Query: (entry) => entry.queryName
  })
)

const viewer = Actor.make({ organizationId: hal.organizationId, memberId: ivy.memberId, role: "viewer" })
const prairieAdmin = Actor.make(Struct.assign(ana, { role: "admin" as const }))
const bo = MemberId.make("bo")
const signedOut = NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
const refusedWith =
  (expected: unknown) =>
  <A, E>(call: Effect.Effect<A, E>) =>
    call.pipe(
      Effect.result,
      Effect.map((result) => assertFailure(result, expected))
    )

type Cases = R.ReadonlyRecord<string, A.NonEmptyReadonlyArray<Effect.Effect<void>>>

// The second organization's admin names themselves as sender. A role check or a forged
// sender check must not mask the check that Harbor is a different organization.
const membershipCases = <A, E>(
  send: (input: { readonly by: MemberId; readonly headers: Headers.Input }) => Effect.Effect<A, E>
): A.NonEmptyReadonlyArray<Effect.Effect<void>> => [
  refusedWith(signedOut)(send({ by: hal.memberId, headers: Headers.empty })),
  refusedWith(NotPermitted.make({ required: "admin", held: "viewer" }))(send({ by: viewer.memberId, ...as(viewer) })),
  refusedWith(PersonNotFound.make({}))(send({ by: prairieAdmin.memberId, ...as(prairieAdmin) }))
]

const casesOf = ({ member, admin, server }: Hosted): Cases => {
  const organizationId = hal.organizationId
  const people = (who: Actor) =>
    member.People({}, as(who)).pipe(
      Effect.orDie,
      Effect.map((rows) => A.map(rows, (row) => row.memberId))
    )
  const trail = (who: Actor) =>
    member.AuditTrail({ reader: O.none() }, as(who)).pipe(
      Effect.orDie,
      Effect.map((rows) => A.map(rows, (row) => [row.organizationId, row.action]))
    )
  return {
    "Member.ChangeRole": membershipCases(({ by, headers }) =>
      member.ChangeRole(ChangeRole.Command.make({ ...ivyMadeAdmin, by }), { headers })
    ),
    "Member.RemoveMember": membershipCases(({ by, headers }) =>
      member.RemoveMember(RemoveMember.Command.make({ organizationId, ...ivy, by }), { headers })
    ),
    "Member.People": [
      refusedWith(signedOut)(member.People({})),
      people(viewer).pipe(Effect.map((ids) => expect(ids).toEqual([hal.memberId, ivy.memberId]))),
      people(prairieAdmin).pipe(Effect.map((ids) => expect(ids).toEqual([ana.memberId, bo])))
    ],
    "Member.AuditTrail": [
      refusedWith(signedOut)(member.AuditTrail({ reader: O.none() })),
      trail(viewer).pipe(
        Effect.map((lines) =>
          expect(lines).toEqual([
            [organizationId, "ChangedRole"],
            [organizationId, "AddedPerson"]
          ])
        )
      ),
      trail(prairieAdmin).pipe(Effect.map((lines) => expect(lines).toEqual([[ana.organizationId, "AddedPerson"]])))
    ],
    "Server.AddMember": membershipCases(({ by, headers }) =>
      server.AddMember(
        AddMember.Command.make({
          organizationId,
          memberId: bo,
          userId: UserId.make("u-bo"),
          role: "editor",
          by
        }),
        { headers }
      )
    ),
    // Only the site has this binding. OrganizationRecord deliberately has no session middleware.
    "Server.OrganizationRecord": [
      server.OrganizationRecord.get(organizationId, { atLeast: [] }).pipe(
        Effect.orDie,
        Effect.map((record) => expect(record).toEqual(Founded.make({ admins: 1 })))
      )
    ],
    // An organization's admin has no operator authority. The CLI test above covers missing credentials.
    "Admin.FoundOrganization": [
      refusedWith(NotAnOperator.make({}))(
        admin.FoundOrganization(foundingOf({ who: hal, name: "Harbor Goods" }), as(hal))
      )
    ],
    "Admin.RemoveOrganization": [
      refusedWith(NotAnOperator.make({}))(
        admin.RemoveOrganization(RemoveOrganization.Command.make({ organizationId }))
      ),
      refusedWith(NotAnOperator.make({}))(
        admin.RemoveOrganization(RemoveOrganization.Command.make({ organizationId }), as(hal))
      )
    ]
  }
}

const served = [
  ...A.map(AccessMemberApi.serves, (entry) => `Member.${nameOf(entry)}`),
  ...A.map(AccessServerApi.serves, (entry) => `Server.${nameOf(entry)}`),
  ...A.map(AccessAdminApi.serves, (entry) => `Admin.${nameOf(entry)}`)
]

it.live.each(served)(
  "%s respects the caller's authority and leaves the event log unchanged",
  Effect.fnUntraced(function* (name: string): Effect.fn.Return<void, never, Scope.Scope> {
    const clients = yield* hosted(sessionsForMembers([hal, viewer, prairieAdmin]))
    const { member, server, control } = clients
    yield* member.ChangeRole(ChangeRole.Command.make({ ...ivyMadeAdmin, role: "viewer" }), as(hal)).pipe(Effect.orDie)
    yield* server
      .AddMember(
        AddMember.Command.make({
          organizationId: ana.organizationId,
          by: ana.memberId,
          memberId: bo,
          userId: UserId.make("u-bo"),
          role: "editor"
        }),
        as(prairieAdmin)
      )
      .pipe(Effect.orDie)
    yield* control.drain
    const cases = yield* R.get(casesOf(clients), name).pipe(
      Effect.fromOption,
      Effect.mapError(() => Invariant.make({ message: `Access serves ${name} without a caller case` })),
      Effect.orDie
    )
    const before = [...control.commits]
    for (const run of cases) {
      yield* run
      expect(control.commits).toEqual(before)
    }
  })
)
