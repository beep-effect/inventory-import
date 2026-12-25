/**
 * Request scope isolation in {@link peopleEndpoints}: capturing only its ports keeps each call on the caller's
 * request `Scope` instead of overwriting it with the layer-build `Scope`.
 *
 * @packageDocumentation
 */

import { expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import type * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import type * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServer from "effect/http/HttpServer"

import { AuthEmail, AuthOrganizationId, AuthSession, AuthUserId } from "@beep/better-auth/BetterAuthSession"
import { BetterAuthTest } from "@beep/better-auth/BetterAuthTest"
import { UnknownValue } from "@beep/schema/Wire"

import { PeopleApi } from "@inventory/access-contract/Access.contract"
import { DirectoryChangeRefused } from "@inventory/access-contract/People/HeldDirectoryChange.rejection"
import { HeldDirectoryKey } from "@inventory/access-contract/People/values/HeldDirectoryChange.value"
import { adminPluginPermissions } from "@inventory/access-contract/People/values/PluginPermissions.value"
import type { Team } from "@inventory/access-contract/People/values/Team.value"
import { AccessMemoryRef, MembershipLink, MemoryMembership } from "@inventory/access-domain/AccessState.memory"
import type { GroupStoreShape } from "@inventory/access-domain/People/GroupStore.port"
import { GroupStore } from "@inventory/access-domain/People/GroupStore.port"
import type { HeldDirectoryChangesShape } from "@inventory/access-domain/People/HeldDirectoryChanges.port"
import { HeldDirectoryChanges } from "@inventory/access-domain/People/HeldDirectoryChanges.port"
import type { MemberCommandsShape } from "@inventory/access-domain/People/MemberCommands.port"
import { MemberCommands } from "@inventory/access-domain/People/MemberCommands.port"
import type { PeopleFoundingShape } from "@inventory/access-domain/People/PeopleFounding.port"
import { PeopleFounding } from "@inventory/access-domain/People/PeopleFounding.port"
import { PeopleStore } from "@inventory/access-domain/People/PeopleStore.port"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { peopleEndpoints } from "@inventory/access-host/Http"
import { SessionIdentityLive } from "@inventory/access-host/SessionIdentity"
import { AccessReason, Forbidden } from "@inventory/kernel/AccessError"
import { CurrentActor } from "@inventory/kernel/Actor"
import type { OrganizationId } from "@inventory/kernel/Ids"
import { MemberId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { Sentence } from "@inventory/kernel/Text"

import { dana, danaAccount, danaMembership } from "./support/dana.ts"

const founded: PeopleFoundingShape["founded"] = () => Effect.succeed(false)
// The model writer and the review store of the directory tests: each act records nothing.
const noCommits: MemberCommandsShape["add"] & MemberCommandsShape["remove"] & MemberCommandsShape["changeRole"] = () =>
  Effect.succeed([])
const nobody: MemberCommandsShape["people"] = () => Effect.succeed([])
const holdsNothing: HeldDirectoryChangesShape["hold"] = () => Effect.void
const storedFounding = Layer.succeed(PeopleFounding, PeopleFounding.of({ founded }))

/** The access ports the people endpoints and the session identity read, without the rows they start from. */
const peoplePorts = Layer.mergeAll(MemberDirectory.memory, PeopleStore.memory, GroupStore.memory)

const twins = Layer.mergeAll(
  peoplePorts.pipe(Layer.provide(AccessMemoryRef.seeded({ accounts: [danaAccount], memberships: [danaMembership] }))),
  SecureRandom.layerWebCrypto,
  storedFounding
)

layer(twins)("peopleEndpoints request scope", (it) => {
  it.effect(
    "preserves each request's Scope instead of overwriting it with the layer-build Scope",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Layer.Success<typeof twins>> {
      const observed = yield* Ref.make<ReadonlyArray<O.Option<Scope.Scope>>>([])
      const base = yield* GroupStore
      const recording: GroupStoreShape = {
        ...base,
        listTeams: Effect.fn("RecordingGroupStore.listTeams")(function* (
          organization: OrganizationId
        ): Effect.fn.Return<ReadonlyArray<Team>, StorageUnavailable> {
          const current = yield* Effect.serviceOption(Scope.Scope)
          yield* Ref.update(observed, (entries) => A.append(entries, current))
          return yield* base.listTeams(organization)
        })
      }
      const layerScope = yield* Scope.make()
      const firstScope = yield* Scope.make()
      const secondScope = yield* Scope.make()
      const exercise = Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        StorageUnavailable,
        Layer.Success<typeof twins>
      > {
        const endpoints = yield* peopleEndpoints.pipe(
          Effect.provideService(GroupStore, recording),
          Effect.provideService(Scope.Scope, layerScope)
        )
        yield* endpoints
          .listTeams()
          .pipe(Effect.provideService(CurrentActor, dana), Effect.provideService(Scope.Scope, firstScope))
        yield* endpoints
          .listTeams()
          .pipe(Effect.provideService(CurrentActor, dana), Effect.provideService(Scope.Scope, secondScope))
      })
      yield* exercise().pipe(
        Effect.ensuring(
          Effect.all(
            [
              Scope.close(firstScope, Exit.void),
              Scope.close(secondScope, Exit.void),
              Scope.close(layerScope, Exit.void)
            ],
            { concurrency: "unbounded", discard: true }
          )
        )
      )

      const seen = yield* Ref.get(observed)
      expect(A.length(seen)).toBe(2)
      const first = A.get(seen, 0).pipe(O.flatten)
      const second = A.get(seen, 1).pipe(O.flatten)
      expect(O.exists(first, (scope) => scope === firstScope)).toBe(true)
      expect(O.exists(second, (scope) => scope === secondScope)).toBe(true)
      expect(O.exists(first, (scope) => scope === layerScope)).toBe(false)
      expect(O.exists(second, (scope) => scope === layerScope)).toBe(false)
    })
  )
})

class TestPeopleApi extends HttpApi.make("test-people").add(PeopleApi) {}

type Implemented<Group extends HttpApiGroup.Constraint> = HttpApiBuilder.Handlers<
  HttpApiEndpoint.Middleware<HttpApiGroup.Endpoints<Group>>,
  Group["endpoints"],
  keyof Group["endpoints"]
>

const TestPeopleLive = HttpApiBuilder.group(
  TestPeopleApi,
  "people",
  Effect.fnUntraced(function* (handlers): Effect.fn.Return<
    Implemented<(typeof TestPeopleApi.groups)["people"]>,
    never,
    Effect.Services<typeof peopleEndpoints>
  > {
    const endpoints = yield* peopleEndpoints
    return handlers.handleAll(endpoints)
  })
)

const impersonationRejection = (request: { readonly path: string; readonly cause: unknown }) =>
  Invariant.make({ message: `${request.path} against TestPeopleApi failed: ${String(request.cause)}` })

it.effect(
  "refuses membership, team and defined-role writes with 403 OperatorMembership when impersonating an organization admin through SessionIdentityLive",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const danaAdmin = Member.make(Struct.assign(dana, { role: "admin" as const }))
    const danaAdminMembership = MemoryMembership.make({
      member: danaAdmin,
      link: MembershipLink.cases.Linked.make({ userId: UserId.make(danaAccount.userId) }),
      joinedAt: O.none()
    })
    const marcusMembership = MemoryMembership.make({
      member: Member.make({
        id: MemberId.make("mem_marcus"),
        name: "Marcus Oyelaran",
        role: "editor",
        organizationId: dana.organizationId,
        organizationName: dana.organizationName
      }),
      link: MembershipLink.cases.Linked.make({ userId: UserId.make("usr_mem_marcus") }),
      joinedAt: O.none()
    })
    const impersonatedTwins = peoplePorts.pipe(
      Layer.provide(
        AccessMemoryRef.seeded({
          accounts: [danaAccount, { userId: "usr_mem_sam", name: "Sam Okafor", email: "sam@example.com" }],
          memberships: [danaAdminMembership, marcusMembership]
        })
      )
    )
    const impersonatedSession = BetterAuthTest.signedIn(
      AuthSession.make({
        userId: AuthUserId.make(danaAccount.userId),
        email: Result.getOrThrow(AuthEmail.decodeResult(danaAccount.email)),
        activeOrganizationId: O.some(AuthOrganizationId.make(dana.organizationId)),
        expiresAt: DateTime.makeUnsafe("1970-01-08T00:00:00.000Z"),
        impersonatorName: O.some("Casey Operator")
      })
    )
    const services = Layer.mergeAll(impersonatedTwins, impersonatedSession, SecureRandom.layerWebCrypto, storedFounding)
    const mounted = TestPeopleApi.pipe(
      HttpApiBuilder.layer,
      Layer.provide(TestPeopleLive),
      Layer.provide(SessionIdentityLive),
      Layer.provide(HttpServer.layerServices),
      Layer.provide(services)
    )

    yield* Effect.acquireUseRelease(
      Effect.sync(() => HttpRouter.toWebHandler(mounted, { disableLogger: true })),
      Effect.fnUntraced(function* ({ handler }): Effect.fn.Return<void, S.SchemaError> {
        const call = (request: { readonly path: string; readonly init: RequestInit }) =>
          Effect.tryPromise({
            try: () => handler(new Request(`http://localhost${request.path}`, request.init)),
            catch: (cause) => impersonationRejection({ path: request.path, cause })
          }).pipe(Effect.orDie)

        for (const readPath of ["/people", "/people/teams"]) {
          const response = yield* call({ path: readPath, init: { method: "GET" } })
          expect(response.status).toBe(200)
        }

        const expected = Forbidden.make({
          detail: AccessReason.cases.OperatorMembership.make({ organization: dana.organizationName }),
          required: "admin"
        })
        const jsonHeaders = { "content-type": "application/json" }
        const refusedRequests: ReadonlyArray<{
          readonly path: string
          readonly method: "POST" | "DELETE"
          readonly body: O.Option<unknown>
        }> = [
          { path: "/people", method: "POST", body: O.some({ email: "sam@example.com", role: "editor" }) },
          { path: "/people/mem_marcus/role", method: "POST", body: O.some({ role: "viewer" }) },
          { path: "/people/mem_marcus", method: "DELETE", body: O.none() },
          { path: "/people/teams", method: "POST", body: O.some({ name: "Floor" }) },
          {
            path: "/people/roles",
            method: "POST",
            body: O.some({ name: "floor-lead", base: "admin", permissions: adminPluginPermissions })
          },
          {
            path: "/people/roles/grants",
            method: "POST",
            body: O.some({ memberId: "mem_marcus", name: "floor-lead" })
          }
        ]
        for (const entry of refusedRequests) {
          const encodedBody = yield* O.map(entry.body, UnknownValue.FromJson.encodeEffect).pipe(Effect.transposeOption)
          const init: RequestInit = O.match(encodedBody, {
            onNone: () => ({ method: entry.method }),
            onSome: (body) => ({ method: entry.method, headers: jsonHeaders, body })
          })
          const response = yield* call({ path: entry.path, init })
          expect(response.status).toBe(403)
          const body: unknown = yield* Effect.tryPromise({
            try: () => response.json(),
            catch: (cause) => impersonationRejection({ path: entry.path, cause })
          }).pipe(Effect.orDie)
          const refusal = yield* Forbidden.decodeUnknownEffect(body)
          expect(refusal).toEqual(expected)
        }
      }),
      ({ dispose }) => Effect.promise(() => dispose())
    )
  })
)

layer(twins)("directory review authorization", (it) => {
  it.effect(
    "shows a viewer no held changes and refuses their confirm and dismiss",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      DirectoryChangeRefused | Forbidden | StorageUnavailable | void,
      Layer.Success<typeof twins>
    > {
      const endpoints = yield* peopleEndpoints
      const viewer = Member.make(Struct.assign(dana, { role: "viewer" as const }))
      const key = HeldDirectoryKey.make({ linkId: "staff-1", revision: 1 })
      const listed = yield* endpoints.directoryChanges().pipe(Effect.provideService(CurrentActor, viewer))
      expect(listed).toEqual([])
      const refused = yield* Effect.all(
        [
          endpoints.confirmDirectoryChange({ payload: key }).pipe(Effect.flip),
          endpoints.dismissDirectoryChange({ payload: key }).pipe(Effect.flip)
        ],
        { concurrency: 1 }
      ).pipe(Effect.provideService(CurrentActor, viewer))
      expect(A.every(refused, Forbidden.is)).toBe(true)
    })
  )
})

layer(twins)("directory review actions", (it) => {
  it.effect(
    "passes the stored People services and preserves a superseded review's refusal",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      DirectoryChangeRefused | Forbidden | StorageUnavailable | void,
      Layer.Success<typeof twins>
    > {
      const admin = Member.make(Struct.assign(dana, { role: "admin" as const }))
      const old = HeldDirectoryKey.make({ linkId: "staff-1", revision: 1 })
      const latest = HeldDirectoryKey.make({ linkId: "staff-1", revision: 2 })
      const replaced = DirectoryChangeRefused.make({
        reason: Sentence.make("A newer directory change replaced this one.")
      })
      const refuseOld = (key: HeldDirectoryKey) => (key.revision === old.revision ? Effect.fail(replaced) : Effect.void)
      const store = yield* PeopleStore
      const writes = MemberCommands.of({
        founded,
        add: noCommits,
        remove: noCommits,
        changeRole: noCommits,
        people: nobody
      })
      const review = HeldDirectoryChanges.of({
        hold: holdsNothing,
        list: Effect.succeed([]),
        dismiss: refuseOld,
        confirm: Effect.fn("HeldDirectoryChanges.confirm")(function* (
          key: HeldDirectoryKey
        ): Effect.fn.Return<
          void,
          DirectoryChangeRefused | Forbidden | StorageUnavailable,
          CurrentActor | MemberCommands | PeopleStore | SecureRandom.SecureRandom
        > {
          const actor = yield* CurrentActor
          const model = yield* MemberCommands
          const isFounded = yield* model.founded(actor.organizationId)
          const served = yield* PeopleStore
          expect(isFounded).toBe(false)
          expect(actor).toEqual(admin)
          expect(served).toBe(store)
          yield* SecureRandom.SecureRandom
          yield* refuseOld(key)
        })
      })
      const endpoints = yield* peopleEndpoints.pipe(
        Effect.provideService(HeldDirectoryChanges, review),
        Effect.provideService(MemberCommands, writes)
      )
      yield* endpoints.confirmDirectoryChange({ payload: latest }).pipe(Effect.provideService(CurrentActor, admin))
      const refusals = yield* Effect.all(
        [
          endpoints.confirmDirectoryChange({ payload: old }).pipe(Effect.flip),
          endpoints.dismissDirectoryChange({ payload: old }).pipe(Effect.flip)
        ],
        { concurrency: 1 }
      ).pipe(Effect.provideService(CurrentActor, admin))
      expect(refusals).toEqual([replaced, replaced])
    })
  )
})
