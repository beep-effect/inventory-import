/**
 * With a database that fails every statement, each access store method returns {@link StorageUnavailable}: reads
 * use "read" and each batch as "write"; a session Better Auth cannot read refuses the same, and the `/api/v1`
 * {@link Identity} answers it as a 503 whose body holds the step and nothing of the database's error.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as Headers from "effect/http/Headers"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as HttpServer from "effect/http/HttpServer"

import { APIError } from "better-auth"

import type { BetterAuthDriverApi, BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { BetterAuthApiError, BetterAuthError } from "@beep/better-auth/BetterAuthError"
import type { D1Shape } from "@beep/d1/D1"
import { D1 } from "@beep/d1/D1"
import { D1Error } from "@beep/d1/D1Error"
import { readerTags } from "@beep/locale/LocaleTag"

import { DefinedRole } from "@inventory/access-contract/People/values/DefinedRole.value"
import { adminPluginPermissions } from "@inventory/access-contract/People/values/PluginPermissions.value"
import { TeamId } from "@inventory/access-contract/People/values/Team.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { AccessMemoryRef } from "@inventory/access-domain/AccessState.memory"
import { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { GroupStore } from "@inventory/access-domain/People/GroupStore.port"
import {
  AddPersonWrite,
  PeopleStore,
  RemovePersonWrite,
  RoleLine,
  SetRoleWrite
} from "@inventory/access-domain/People/PeopleStore.port"
import { Account } from "@inventory/access-domain/People/values/Account.value"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { SignedInUser } from "@inventory/access-domain/Session/values/SignedInUser.value"
import { withActingHeaders } from "@inventory/access-host/AccessTest"
import { AuditTrailStoreD1 } from "@inventory/access-host/AuditTrailStoreD1"
import { GroupStoreD1 } from "@inventory/access-host/GroupStoreD1"
import { MemberDirectoryD1 } from "@inventory/access-host/MemberDirectoryD1"
import { PeopleStoreD1 } from "@inventory/access-host/PeopleStoreD1"
import { ReaderPreferences, ReaderPreferencesD1 } from "@inventory/access-host/ReaderPreferences"
import { SessionIdentityLive } from "@inventory/access-host/SessionIdentity"
import { SessionLookupLive } from "@inventory/access-host/SessionLookup"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { CurrentActor } from "@inventory/kernel/Actor"
import { Identity } from "@inventory/kernel/Identity"
import { ActivityId, MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { DisplayName } from "@inventory/kernel/Text"

import { failingClient } from "./support/binding.ts"
import { danaAccount, dana as danaFixture, danaMembership, danaSession, sevenDayExpiry } from "./support/dana.ts"

/** What the database says when it is down: never on the wire, only in the log. */
const down = new Error("D1_ERROR: the database is unavailable")

/** A `D1Client` whose every statement fails, as D1 does when it cannot be reached. */
const failing = failingClient(down)

/** A {@link D1} whose every statement and batch fails in SQL: nothing of a batch is stored. */
const failingD1 = Layer.sync(D1, () => {
  const run: D1Shape["run"] = () => Effect.fail(D1Error.atExecution(down))
  const batch: D1Shape["batch"] = () => Effect.fail(D1Error.atExecution(down))
  return D1.of({ run, batch })
})

const failingEndpoint = () =>
  Effect.fail(BetterAuthApiError.fromAPIError(new APIError("INTERNAL_SERVER_ERROR", { message: down.message })))

/** A {@link BetterAuth} service that cannot read the session's row or write organization memberships. */
const unreadSessions = Layer.effect(
  BetterAuth,
  Effect.gen(function* () {
    const fails = BetterAuthError.make({ operation: "Session", cause: down })
    const handle: BetterAuthShape["handle"] = () => Effect.fail(fails)
    const session: BetterAuthShape["session"] = () => Effect.fail(fails)
    const publicOrigin: BetterAuthShape["publicOrigin"] = O.none()
    const endpoint: BetterAuthShape["endpoint"] = () => "unknown"
    const base = yield* BetterAuth.memoryApi
    const addMember: BetterAuthDriverApi["addMember"] = failingEndpoint
    const updateMemberRole: BetterAuthDriverApi["updateMemberRole"] = failingEndpoint
    const createTeam: BetterAuthDriverApi["createTeam"] = failingEndpoint
    const updateTeam: BetterAuthDriverApi["updateTeam"] = failingEndpoint
    const removeTeam: BetterAuthDriverApi["removeTeam"] = failingEndpoint
    const addTeamMember: BetterAuthDriverApi["addTeamMember"] = failingEndpoint
    const removeTeamMember: BetterAuthDriverApi["removeTeamMember"] = failingEndpoint
    const createOrgRole: BetterAuthDriverApi["createOrgRole"] = failingEndpoint
    const updateUser: BetterAuthDriverApi["updateUser"] = failingEndpoint
    const api: BetterAuthShape["api"] = {
      ...base,
      addMember,
      updateMemberRole,
      createTeam,
      updateTeam,
      removeTeam,
      addTeamMember,
      removeTeamMember,
      createOrgRole,
      updateUser
    }
    const adapter: BetterAuthShape["adapter"] = {
      createOne: () => Effect.fail(fails),
      findOne: () => Effect.fail(fails),
      findMany: () => Effect.fail(fails),
      count: () => Effect.fail(fails)
    }
    return BetterAuth.of({ handle, endpoint, session, api, adapter, publicOrigin })
  })
)

const stores = Layer.mergeAll(
  PeopleStoreD1,
  GroupStoreD1,
  MemberDirectoryD1,
  AuditTrailStoreD1,
  ReaderPreferencesD1
).pipe(Layer.provide(Layer.mergeAll(failing, failingD1, unreadSessions)))

const prairie = OrganizationId.make("org_prairie")
const dana = MemberId.make("mem_dana")
/** The refusal an effect fails with: what it would have answered is of no interest here. */
const refusal = <A, E, R>(effect: Effect.Effect<A, E, R>) => effect.pipe(Effect.asVoid, Effect.flip)

const read = StorageUnavailable.make({ during: "Read" })
const write = StorageUnavailable.make({ during: "Write" })

const audit = Activity.make({
  id: ActivityId.make("00000000-0000-4000-8000-000000000001"),
  organizationId: prairie,
  actorId: dana,
  actorName: "Dana Whitfield",
  action: "Changed people",
  detail: "Storage refusal test",
  agent: O.none(),
  createdAt: DateTime.makeUnsafe("2026-12-01T00:00:00.000Z")
})

layer(stores)("the access stores when the database cannot be reached", (it) => {
  it.effect(
    "every read refuses as a read",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      void,
      PeopleStore | GroupStore | MemberDirectory | AuditTrailStore | ReaderPreferences
    > {
      const people = yield* PeopleStore
      const groups = yield* GroupStore
      const directory = yield* MemberDirectory
      const activity = yield* AuditTrailStore
      const preferences = yield* ReaderPreferences
      const user = SignedInUser.make({
        userId: UserId.make("usr_dana"),
        email: Result.getOrThrow(AccountEmail.decodeResult("dana@example-works.test")),
        active: OrganizationId.makeOption(prairie)
      })
      const refusals = yield* Effect.all(
        [
          refusal(people.list(prairie)),
          refusal(people.find({ organization: prairie, member: dana })),
          refusal(people.accountByEmail(Result.getOrThrow(AccountEmail.decodeResult("dana@example-works.test")))),
          refusal(groups.listTeams(prairie)),
          refusal(groups.listRoles(prairie)),
          refusal(groups.listGrants(prairie)),
          refusal(directory.byId(dana)),
          refusal(directory.stillIn({ id: dana, organizationId: prairie })),
          refusal(directory.actorFor(user)),
          refusal(directory.inOrganization(prairie)),
          refusal(directory.organizationsOf(UserId.make("usr_dana"))),
          refusal(directory.testAccounts([UserId.make("usr_dana")])),
          refusal(activity.recent(prairie)),
          refusal(activity.count(prairie)),
          refusal(preferences.read(user))
        ],
        { concurrency: 1 }
      )
      expect(refusals).toEqual(A.makeBy(15, () => read))
    })
  )

  it.effect(
    "every batch refuses as a write, so the person reads that nothing was saved",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void, PeopleStore | GroupStore | ReaderPreferences> {
      const people = yield* PeopleStore
      const groups = yield* GroupStore
      const preferences = yield* ReaderPreferences
      const acting = withActingHeaders(new globalThis.Headers())
      const teamId = TeamId.make("team_floor")
      const teamFact = ActivityFact.cases.TeamCreated.make({ team: "Floor" })
      const teamRole = DefinedRole.make({
        name: "floor-lead",
        base: "admin",
        permissions: adminPluginPermissions
      })
      const danaMember = Member.make({
        id: dana,
        name: DisplayName.make("Dana Whitfield"),
        role: "admin",
        organizationId: prairie,
        organizationName: DisplayName.make("Example Works (test)")
      })
      const refusals = yield* Effect.all(
        [
          refusal(
            people.add(
              AddPersonWrite.make({
                member: MemberId.make("mem_new"),
                account: Account.make({ userId: UserId.make("usr_new"), name: DisplayName.make("New Person") }),
                role: "viewer",
                audit
              })
            )
          ),
          refusal(
            people
              .setRole(
                SetRoleWrite.make({
                  member: dana,
                  role: "editor",
                  lines: [RoleLine.make({ from: "admin", audit: audit })]
                })
              )
              .pipe(acting)
          ),
          refusal(people.remove(RemovePersonWrite.make({ member: dana, audit }))),
          refusal(
            groups.createTeam({
              organization: prairie,
              id: teamId,
              name: DisplayName.make("Floor"),
              line: audit,
              fact: teamFact
            })
          ),
          refusal(
            groups
              .renameTeam({
                organization: prairie,
                id: teamId,
                name: DisplayName.make("Warehouse"),
                line: audit,
                fact: teamFact
              })
              .pipe(acting)
          ),
          refusal(groups.deleteTeam({ organization: prairie, id: teamId, line: audit, fact: teamFact })),
          refusal(
            groups
              .addMember({ organization: prairie, id: teamId, member: dana, line: audit, fact: teamFact })
              .pipe(acting)
          ),
          refusal(
            groups
              .removeMember({ organization: prairie, id: teamId, member: dana, line: audit, fact: teamFact })
              .pipe(acting)
          ),
          refusal(groups.defineRole({ organization: prairie, id: "role_floor", role: teamRole }).pipe(acting)),
          refusal(preferences.save({ member: danaMember, language: readerTags.spanish }).pipe(acting))
        ],
        { concurrency: 1 }
      )
      expect(refusals).toEqual(A.makeBy(10, () => write))
    })
  )
})

/** One endpoint behind {@link Identity}, as every `/api/v1` endpoint is. */
class ProbeApi extends HttpApi.make("probe").add(
  HttpApiGroup.make("probe")
    .add(HttpApiEndpoint.get("who", "/who", { success: S.String }))
    .middleware(Identity)
) {}

const ProbeLive = HttpApiBuilder.group(ProbeApi, "probe", (handlers) =>
  handlers.handle(
    "who",
    Effect.fnUntraced(function* (): Effect.fn.Return<MemberId, never, CurrentActor> {
      const actor = yield* CurrentActor
      return actor.id
    })
  )
)

const twins = MemberDirectory.memory.pipe(
  Layer.provide(AccessMemoryRef.seeded({ accounts: [danaAccount], memberships: [danaMembership] }))
)

layer(
  Layer.mergeAll(
    ProbeLive.pipe(Layer.provideMerge(SessionIdentityLive)),
    SessionLookupLive,
    HttpServer.layerServices
  ).pipe(Layer.provide(Layer.merge(twins, unreadSessions)))
)("a session Better Auth cannot read", (it) => {
  it.effect(
    "the lookup refuses as a read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void, SessionLookup> {
      const sessions = yield* SessionLookup
      const refused = yield* refusal(sessions.verdictOf(Headers.empty))
      expect(refused).toEqual(read)
    })
  )

  it.effect(
    "a request behind the identity answers 503 with the step, and nothing of the database's error",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      HttpClientError | NotSignedIn | StorageUnavailable | S.SchemaError,
      Effect.Services<
        ReturnType<typeof HttpApiTest.groups<"probe", (typeof ProbeApi.groups)["probe"], readonly ["probe"]>>
      >
    > {
      const client = yield* HttpApiTest.groups(ProbeApi, ["probe"])
      const answer = yield* client.probe.who({ responseMode: "response-only" })
      const body = yield* answer.text
      const said = yield* StorageUnavailable.FromJson.decodeEffect(body)
      expect([answer.status, said]).toEqual([503, read])
      expect(body).not.toContain("D1_ERROR")
    })
  )
})

const signedInDana = danaSession(sevenDayExpiry)

const storedDanaMember = {
  id: danaFixture.id,
  organizationId: danaFixture.organizationId,
  userId: danaAccount.userId,
  name: danaFixture.name,
  role: danaFixture.role,
  createdAt: null,
  removedAt: null,
  definedRole: null
}

const failingUpdateUser: BetterAuthDriverApi["updateUser"] = Effect.fnUntraced(function* (
  input: Parameters<BetterAuthDriverApi["updateUser"]>[0]
): Effect.fn.Return<unknown, BetterAuthApiError> {
  const mode = input.headers.get("x-update-failure")
  if (mode === "unauthorized") {
    return yield* BetterAuthApiError.fromAPIError(new APIError("UNAUTHORIZED", { message: "Unauthorized" }))
  }
  if (mode === "defect") {
    return yield* Effect.die(down)
  }
  return yield* BetterAuthApiError.fromAPIError(new APIError("INTERNAL_SERVER_ERROR", { message: down.message }))
})

const healthyChecksFailingUpdateUser = Layer.effect(
  BetterAuth,
  Effect.gen(function* () {
    const fails = BetterAuthError.make({ operation: "Handle", cause: down })
    const handle: BetterAuthShape["handle"] = () => Effect.fail(fails)
    const endpoint: BetterAuthShape["endpoint"] = () => "unknown"
    const session: BetterAuthShape["session"] = () => Effect.succeedSome(signedInDana)
    const publicOrigin: BetterAuthShape["publicOrigin"] = O.none()
    const base = yield* BetterAuth.memoryApi
    const updateUser: BetterAuthDriverApi["updateUser"] = failingUpdateUser
    const api: BetterAuthShape["api"] = { ...base, updateUser }
    const adapter: BetterAuthShape["adapter"] = {
      createOne: () => Effect.fail(fails),
      findOne: () => Effect.succeedSome(storedDanaMember),
      findMany: () => Effect.succeed([]),
      count: () => Effect.succeed(0)
    }
    return BetterAuth.of({ handle, endpoint, session, api, adapter, publicOrigin })
  })
)

const preferencesWhenUpdateUserFails = ReaderPreferencesD1.pipe(Layer.provide(healthyChecksFailingUpdateUser))

const saveRefusal = Effect.fnUntraced(function* (
  mode: "server" | "unauthorized" | "defect"
): Effect.fn.Return<StorageUnavailable | NotSignedIn, void, ReaderPreferences> {
  const preferences = yield* ReaderPreferences
  return yield* refusal(
    preferences
      .save({ member: danaFixture, language: readerTags.spanish })
      .pipe(withActingHeaders(new globalThis.Headers({ "x-update-failure": mode })))
  )
})

layer(preferencesWhenUpdateUserFails)("ReaderPreferences.save when BetterAuth.api.updateUser fails", (it) => {
  it.effect(
    "maps a 500 API error to StorageUnavailable(Write)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void, ReaderPreferences> {
      const actual = yield* saveRefusal("server")
      expect(actual).toEqual(write)
    })
  )

  it.effect(
    "maps a 401 API error to NotSignedIn(SignIn)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void, ReaderPreferences> {
      const actual = yield* saveRefusal("unauthorized")
      expect(actual).toEqual(NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
    })
  )

  it.effect(
    "maps a defect from updateUser to StorageUnavailable(Write)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void, ReaderPreferences> {
      const actual = yield* saveRefusal("defect")
      expect(actual).toEqual(write)
    })
  )
})
