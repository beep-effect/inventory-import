/**
 * The model Worker's HTTP routing on the memory host behind a test session. Each model's member and server
 * addresses reach their own Api, the access model's three fixed addresses among them, its admin address behind the
 * Worker's own operator check, and unserved paths return an empty 404.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Tracer from "effect/Tracer"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import type * as RpcClientError from "effect/rpc/RpcClientError"
import type * as RpcMessage from "effect/rpc/RpcMessage"
import type * as RpcMiddleware from "effect/rpc/RpcMiddleware"

import * as Domain from "@alchemy.run/domain"
import type { CommandIdReused } from "@alchemy.run/domain/Command"
import type { HttpEffect } from "alchemy/Http"

import type { BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { AuthEmail, AuthSession, AuthUserId } from "@beep/better-auth/BetterAuthSession"
import { UnknownValue } from "@beep/schema/Wire"

import { AccessAdminApi } from "@inventory/access-domain/AccessAdmin.api"
import { AccessMemberApi } from "@inventory/access-domain/AccessMember.api"
import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import { AccessServerApi } from "@inventory/access-domain/AccessServer.api"
import { AccessMemoryRef } from "@inventory/access-domain/AccessState.memory"
import { NotAnOperator } from "@inventory/access-domain/Actor/Operator.rejection"
import * as OrganizationState from "@inventory/access-domain/Organization/Organization.state"
import * as AddMember from "@inventory/access-domain/People/commands/AddMember.command"
import * as ChangeRole from "@inventory/access-domain/People/commands/ChangeRole.command"
import * as FoundOrganization from "@inventory/access-domain/People/commands/FoundOrganization.command"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { UsernameServerApi, usernameServerPath } from "@inventory/access-domain/Username/UsernameServer.api"
import { SessionLookupLive } from "@inventory/access-host/SessionLookup"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { ImportNotFound } from "@inventory/catalog-domain/Import/Import.rejection"
import type { ImportStatus } from "@inventory/catalog-domain/Import/ImportStatus.view"
import * as StageImport from "@inventory/catalog-domain/Import/commands/StageImport.command"
import { NotUploading } from "@inventory/catalog-domain/Upload/Upload.rejection"
import { NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { KnowledgeModelStoresMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import { KnowledgeMember } from "@inventory/knowledge-domain/KnowledgeMember.api"
import { KnowledgeServer } from "@inventory/knowledge-domain/KnowledgeServer.api"
import type { ApiSegment } from "@inventory/model-app/HostedModel"
import { HostedModel, addressedMemberHeader } from "@inventory/model-app/HostedModel"
import { HostedModels, modelsOn, modelsWorker, processReceiptKey } from "@inventory/model-app/Models"
import type { Session } from "@inventory/usage-domain/Actor/Session.middleware"
import { SessionSaidPerCall } from "@inventory/usage-domain/Actor/Session.middleware"
import type { AllowanceToday } from "@inventory/usage-domain/Allowance/AllowanceToday.view"
import type { DayUsedUp } from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import { NotPermitted, Command as TakeCall } from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import { UsageServerApi } from "@inventory/usage-domain/Usage.api"
import { UsageMemberApi } from "@inventory/usage-domain/UsageMember.api"

import { accessAdminPath, accessMemberPath, accessServerPath } from "../src/Model.route.ts"
import { CatalogTwins, PeopleStillIn, ana, as, at, hal, stageRequest } from "./support/binding.ts"
import { throughBinding } from "./support/throughBinding.ts"

/** What the usage model's member Api's read can fail with: its refusals, its session's, and the transport's. */
type AllowanceReadError = Domain.Api.ReadError<(typeof AllowanceToday)["definition"]>

/** What a call taken and read through the two Apis can fail with. */
type UsageCallError = Domain.ConsistencyTimeout | AllowanceReadError | DayUsedUp | NotPermitted

/** The usage model's two addresses on the Worker. */
const usageMember = HostedModel.memberPath("usage")
const usageServer = HostedModel.serverPath("usage")

/** The catalog's two addresses on the Worker. */
const catalogMember = HostedModel.memberPath("catalog")
const catalogServer = HostedModel.serverPath("catalog")

/** What the catalog's member Api's read of an import's status can fail with. */
type ImportStatusReadError = Domain.Api.ReadError<(typeof ImportStatus)["definition"]>

/** An import of Ana's organization, staged through the server address. */
const anasImport = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")

/** An import sent to the wrong address, so never staged. The tests share one model, so it has an id of its own. */
const misroutedImport = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61")

/**
 * Paths that name no hosted model's Api: none of the Worker's, usage's addresses before host-14, a name the Worker
 * does not host, usage with no Api or another after it, and the access model with no Api, one it does not serve, or a
 * member's id after its member address.
 */
const unanswered = [
  "/",
  "/members",
  "/servers/x",
  "/api/model",
  "/member",
  "/member/mem_ana",
  "/server",
  "/nobody/member",
  "/nobody/server",
  "/username/member",
  "/username/member/current",
  "/username/server/extra",
  "/usage",
  "/usage/members",
  "/usage/servers/x",
  "/catalog",
  "/catalog/members",
  "/catalog/servers/x",
  "/access",
  "/access/member/x"
] as const

/** Harbor's editor ivy, whom hal adds and whose role a change names: no person of the tests' lookup. */
const ivy = { memberId: MemberId.make("ivy"), userId: UserId.make("u-ivy") }

/** Hal's change of ivy's role in Harbor to admin. */
const ivyMadeAdmin = ChangeRole.Command.make({
  organizationId: hal.organizationId,
  memberId: ivy.memberId,
  by: hal.memberId,
  role: "admin"
})

/** Hal's addition of ivy to Harbor as an editor. */
const ivyAdded = AddMember.Command.make({
  organizationId: hal.organizationId,
  memberId: ivy.memberId,
  by: hal.memberId,
  userId: ivy.userId,
  role: "editor"
})

/** A Worker's `fetch`, and a client whose requests it answers, for the life of the test. */
const bindingTo = Effect.fnUntraced(function* <E, R>(
  worker: Effect.Effect<{ readonly fetch: HttpEffect }, E, R>
): Effect.fn.Return<HttpClient.HttpClient, E, R | Scope.Scope> {
  const { fetch } = yield* worker
  const scope = yield* Effect.scope
  return throughBinding({ fetch, scope })
})

it.effect(
  "gives each request a scope and keeps it open through body reads",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, HttpClientError.HttpClientError> {
    const requests = yield* Ref.make<ReadonlyArray<Scope.Scope>>([])
    const finalized = yield* Ref.make<ReadonlyArray<Scope.Scope>>([])
    const fetch = Effect.gen(function* () {
      const scope = yield* Effect.scope
      yield* Ref.update(requests, A.append(scope))
      yield* Scope.addFinalizer(scope, Ref.update(finalized, A.append(scope)))
      const body = finalized.pipe(
        Ref.get,
        Effect.map((closed) => (A.contains(closed, scope) ? "closed" : "open")),
        Stream.fromEffect,
        Stream.encodeText
      )
      return HttpServerResponse.stream(body)
    })
    const scopes = yield* Effect.scopedWith(
      Effect.fnUntraced(function* (scope): Effect.fn.Return<
        ReadonlyArray<Scope.Scope>,
        HttpClientError.HttpClientError
      > {
        const client = throughBinding({ fetch, scope })
        const first = yield* client.get(at("/first"))
        const second = yield* client.get(at("/second"))
        const seen = yield* Ref.get(requests)
        expect(seen).toHaveLength(2)
        expect(seen[0]).not.toBe(seen[1])
        expect(seen).not.toContain(scope)
        const firstBody = yield* first.text
        const secondBody = yield* second.text
        const beforeClose = yield* Ref.get(finalized)
        expect([firstBody, secondBody]).toEqual(["open", "open"])
        expect(beforeClose).toEqual([])
        return seen
      })
    )
    const afterClose = yield* Ref.get(finalized)
    expect(afterClose).toEqual(A.reverse(scopes))
  })
)

/** The usage model's `fetch` on the platform and session of the test's layer. */
const binding = bindingTo(modelsWorker)

/** The commands an Api serves, by tag. */
type Serving = { readonly commands: ReadonlyArray<{ readonly tag: string }> }

/**
 * Each hosted model's two Apis as declared: one entry for each name of `HostedModel`, so a model that joins the list
 * fails the type-check here until its Apis are named.
 */
const declared: R.ReadonlyRecord<HostedModel, R.ReadonlyRecord<ApiSegment, Serving>> = {
  usage: { member: UsageMemberApi, server: UsageServerApi },
  catalog: { member: CatalogMemberApi, server: CatalogServerApi },
  access: { member: AccessMemberApi, server: AccessServerApi },
  knowledge: { member: KnowledgeMember, server: KnowledgeServer }
}

describe("the Apis at each hosted model's two addresses", () => {
  it("keeps the four literal prefixes", () => {
    expect([usageMember, usageServer, catalogMember, catalogServer]).toEqual([
      "/usage/member",
      "/usage/server",
      "/catalog/member",
      "/catalog/server"
    ])
  })

  it("member and server command sets are disjoint for every hosted model", () => {
    const tags = (api: Serving) => A.map(api.commands, (command) => command.tag)
    const shared = A.map(HostedModel.literals, (model) => [
      model,
      A.intersection(tags(declared[model].member), tags(declared[model].server))
    ])
    expect(shared).toEqual(A.map(HostedModel.literals, (model) => [model, []]))
    // Said by name for usage: the server's one command is not a member's.
    expect(tags(declared.usage.server)).toEqual(["TakeCall"])
    expect(tags(declared.catalog.member)).toContain("EditItem")
    // The server sends these commands after reading what is stored.
    expect(tags(declared.catalog.server)).toEqual([
      "BeginUpload",
      "DiscardUpload",
      "StageImport",
      "ConfirmImport",
      "MarkItemsWritten",
      "TakeBackImport",
      "MarkItemsTakenBack",
      "RemoveImport",
      "RemoveItem"
    ])
  })
})

describe("the model's Worker", () => {
  layer(
    Layer.merge(
      SessionSaidPerCall,
      modelsOn({
        platform: Domain.InMemory,
        sessions: PeopleStillIn,
        catalogStores: CatalogTwins,
        accessStores: AccessModelStoresMemory,
        knowledgeStores: KnowledgeModelStoresMemory,
        receipts: processReceiptKey
      })
    )
  )("behind a session", (it) => {
    it.effect(
      "reads an unclaimed username through the HTTP RPC client on the private binding",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        RpcClientError.RpcClientError,
        HostedModels | Scope.Scope
      > {
        const registry = yield* UsernameServerApi.clientHttp(at(usernameServerPath)).pipe(
          Effect.provideServiceEffect(HttpClient.HttpClient, binding)
        )
        const username = yield* registry.CurrentUsername({ userId: UserId.make("usr_dana") })
        expect(username).toBeNull()
      }, Effect.scoped)
    )

    it.effect(
      "keeps HTTP RPC metadata from choosing the session address or the server trace",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        HttpClientError.HttpClientError | S.SchemaError,
        HostedModels | Scope.Scope
      > {
        const tag = "AllowanceToday.get"
        const callerTrace = "55aabe889765432155aabe8897654321"
        const spans: Array<Tracer.Span> = []
        const tracer = Tracer.make({
          span: (options) => {
            const span = new Tracer.NativeSpan(options)
            spans.push(span)
            return span
          }
        })
        const { Request } = Data.taggedEnum<RpcMessage.FromClientEncoded>()
        const frame = yield* UnknownValue.FromJson.encodeEffect(
          Request({
            id: "1",
            tag,
            payload: { key: ana.organizationId },
            headers: [[addressedMemberHeader, hal.memberId]],
            traceId: callerTrace,
            spanId: "55aabe8897654321",
            sampled: false
          })
        )
        const client = yield* binding
        const response = yield* client
          .execute(
            HttpClientRequest.post(at(usageMember), as(ana)).pipe(
              HttpClientRequest.bodyText(`${frame}\n`, "application/ndjson")
            )
          )
          .pipe(Effect.withTracer(tracer))
        const body = yield* response.text
        expect(response.status).toBe(200)
        expect(body).toContain('"_tag":"Success"')
        expect(A.some(spans, (span) => span.kind === "server" && Str.endsWith(tag)(span.name))).toBe(true)
        expect(A.some(spans, (span) => span.traceId === callerTrace)).toBe(false)
      }, Effect.scoped)
    )

    it.effect(
      "takes TakeCall at usage's server address, and a member reads the count at its member address",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        UsageCallError | CommandIdReused,
        RpcMiddleware.ForClient<Session> | HostedModels | Scope.Scope
      > {
        const client = yield* binding
        const server = yield* UsageServerApi.clientHttp(at(usageServer)).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )
        const member = yield* UsageMemberApi.clientHttp(at(`${usageMember}/${ana.memberId}`)).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )
        const taken = yield* server.TakeCall(
          TakeCall.make({ organizationId: ana.organizationId, purpose: "View" }),
          as(ana)
        )
        const read = yield* member.AllowanceToday.get(ana.organizationId, { ...as(ana), atLeast: [taken] })
        expect(read).toMatchObject({ taken: 1 })
      }, Effect.scoped)
    )

    it.effect(
      "takes nothing when TakeCall is sent to usage's member address, whose Api serves no command",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        UsageCallError | CommandIdReused,
        RpcMiddleware.ForClient<Session> | HostedModels | Scope.Scope
      > {
        expect(UsageMemberApi.commands).toEqual([])
        const client = yield* binding
        const misrouted = yield* UsageServerApi.clientHttp(at(usageMember)).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )
        const input = TakeCall.make({ organizationId: hal.organizationId, purpose: "View" })
        const actor = as(hal)
        const sent = yield* misrouted.TakeCall(input, actor).pipe(Effect.exit)
        assertSuccess(Exit.findDefect(sent), "Unknown request tag: TakeCall")
        const member = yield* UsageMemberApi.clientHttp(at(`${usageMember}/${hal.memberId}`)).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )
        const read = yield* member.AllowanceToday.get(hal.organizationId, { ...as(hal), atLeast: [] })
        expect(read).toBeNull()
        const server = yield* UsageServerApi.clientHttp(at(usageServer)).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )
        const taken = yield* server.TakeCall(input, actor)
        const updated = yield* member.AllowanceToday.get(hal.organizationId, { ...actor, atLeast: [taken] })
        expect(updated).toMatchObject({ taken: 1 })
      }, Effect.scoped)
    )

    it.effect(
      "stages an import at the catalog's server address, and a member reads its status at the catalog's member address",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | Domain.ConsistencyTimeout
        | ImportStatusReadError
        | StageImport.AlreadyStaged
        | NotUploading
        | S.SchemaError
        | CommandIdReused,
        RpcMiddleware.ForClient<Session> | HostedModels | Scope.Scope
      > {
        const client = yield* binding
        const server = yield* CatalogServerApi.clientHttp(at(catalogServer)).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )
        const member = yield* CatalogMemberApi.clientHttp(at(catalogMember)).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )
        const input = yield* stageRequest(anasImport)
        yield* server.BeginUpload({ uploadId: input.importId, rows: 3, pieces: 1 }, as(ana)).pipe(Effect.orDie)
        const staged = yield* server.StageImport(input, as(ana))
        const read = yield* member.ImportStatus.get(anasImport, { ...as(ana), atLeast: [staged] })
        expect(read).toMatchObject({ status: "Open", organizationId: ana.organizationId, rows: 3, changes: 0 })
        // A member of another organization reads it as not there, as an import never staged reads.
        const elsewhere = yield* member.ImportStatus.get(anasImport, { ...as(hal), atLeast: [staged] }).pipe(
          Effect.result
        )
        assertTrue(Result.isFailure(elsewhere))
        expect(elsewhere.failure).toBeInstanceOf(ImportNotFound)
      }, Effect.scoped)
    )

    it.effect(
      "stages nothing when StageImport is sent to the catalog's member address, whose Api does not serve it",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | Domain.ConsistencyTimeout
        | ImportStatusReadError
        | StageImport.AlreadyStaged
        | NotUploading
        | S.SchemaError
        | CommandIdReused,
        RpcMiddleware.ForClient<Session> | HostedModels | Scope.Scope
      > {
        const client = yield* binding
        const misrouted = yield* CatalogServerApi.clientHttp(at(catalogMember)).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )
        const input = yield* stageRequest(misroutedImport)
        const actor = as(ana)
        const sent = yield* misrouted.StageImport(input, actor).pipe(Effect.exit)
        assertSuccess(Exit.findDefect(sent), "Unknown request tag: StageImport")
        const member = yield* CatalogMemberApi.clientHttp(at(catalogMember)).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )
        const read = yield* member.ImportStatus.get(misroutedImport, { ...as(ana), atLeast: [] }).pipe(Effect.result)
        assertTrue(Result.isFailure(read))
        expect(read.failure).toBeInstanceOf(ImportNotFound)
        const server = yield* CatalogServerApi.clientHttp(at(catalogServer)).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )
        yield* server.BeginUpload({ uploadId: input.importId, rows: 3, pieces: 1 }, actor).pipe(Effect.orDie)
        const staged = yield* server.StageImport(input, actor)
        const updated = yield* member.ImportStatus.get(misroutedImport, { ...actor, atLeast: [staged] })
        expect(updated).toMatchObject({ status: "Open", organizationId: ana.organizationId, rows: 3 })
      }, Effect.scoped)
    )

    it.effect(
      "refuses a change of role sent with no session at the access model's member address",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HostedModels | Scope.Scope> {
        const client = yield* binding
        const member = yield* AccessMemberApi.clientHttp(at(accessMemberPath)).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )
        const refused = yield* member.ChangeRole(ivyMadeAdmin).pipe(Effect.flip, Effect.orDie)
        expect(refused).toBeInstanceOf(NotSignedIn)
      }, Effect.scoped)
    )

    it.effect(
      "refuses an addition sent with no session at the access model's server address",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HostedModels | Scope.Scope> {
        const client = yield* binding
        const server = yield* AccessServerApi.clientHttp(at(accessServerPath)).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )
        const refused = yield* server.AddMember(ivyAdded).pipe(Effect.flip, Effect.orDie)
        expect(refused).toBeInstanceOf(NotSignedIn)
      }, Effect.scoped)
    )

    it.effect(
      "adds nobody when AddMember is sent to the access model's member address, whose Api does not serve it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HostedModels | Scope.Scope> {
        expect(A.map(AccessMemberApi.commands, (command) => command.tag)).not.toContain("AddMember")
        const client = yield* binding
        const misrouted = yield* AccessServerApi.clientHttp(at(accessMemberPath)).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )
        const sent = yield* misrouted.AddMember(ivyAdded, as(hal)).pipe(Effect.exit)
        assertSuccess(Exit.findDefect(sent), "Unknown request tag: AddMember")
      }, Effect.scoped)
    )

    it.effect(
      "answers a path that names no hosted model's Api with a 404 and no body: the old addresses, an unknown model",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        HttpClientError.HttpClientError,
        HostedModels | Scope.Scope
      > {
        const client = yield* binding
        const statuses = yield* Effect.forEach(
          unanswered,
          (path) =>
            client
              .execute(HttpClientRequest.post(at(path)))
              .pipe(
                Effect.flatMap((response) =>
                  Effect.map(response.text, (body) => [path, response.status, body] as const)
                )
              ),
          { concurrency: 1 }
        )
        expect(statuses).toEqual(A.map(unanswered, (path) => [path, 404, ""]))
      }, Effect.scoped)
    )
  })
})

const listedEmail = "operator@example.test"
const unverifiedEmail = "unverified-operator@example.test"
const asOperator = { headers: { "x-test-person": "op" } }
const asUnverified = { headers: { "x-test-person": "unverified" } }
const asImpersonating = { headers: { "x-test-person": "impersonating" } }

/** Better Auth sessions for the real Worker lookup, including listed accounts that cannot act as operators. */
const testAdminSession = (person: string): AuthSession => {
  const email = person === "unverified" ? unverifiedEmail : person === hal.memberId ? "hal@example.test" : listedEmail
  const impersonatorName = person === "impersonating" ? O.some("Another operator") : O.none()
  return AuthSession.make({
    userId: AuthUserId.make(`usr_${person}`),
    email: Result.getOrThrow(AuthEmail.decodeResult(email)),
    activeOrganizationId: O.none(),
    impersonatorName,
    expiresAt: DateTime.makeUnsafe("1970-01-08T00:00:00.000Z")
  })
}

const adminAuthSessions = BetterAuth.sessionsOnly((headers) =>
  O.fromNullOr(headers.get("x-test-person")).pipe(O.map(testAdminSession), Effect.succeed)
)

const AdminAuth = Layer.effect(
  BetterAuth,
  Effect.gen(function* () {
    const auth = yield* BetterAuth
    const adapter: BetterAuthShape["adapter"] = Struct.assign(auth.adapter, {
      findOne: (query: Parameters<BetterAuthShape["adapter"]["findOne"]>[0]) =>
        Effect.succeedSome({ emailVerified: !A.some(query.where, (clause) => clause.value === "usr_unverified") })
    })
    const api: BetterAuthShape["api"] = auth.api
    const endpoint: BetterAuthShape["endpoint"] = auth.endpoint
    const handle: BetterAuthShape["handle"] = auth.handle
    const publicOrigin: BetterAuthShape["publicOrigin"] = auth.publicOrigin
    const session: BetterAuthShape["session"] = auth.session
    return BetterAuth.of({ adapter, api, endpoint, handle, publicOrigin, session })
  })
).pipe(Layer.provide(adminAuthSessions))

const OperatorNamed = SessionLookupLive.pipe(
  Layer.provide(Layer.merge(AdminAuth, MemberDirectory.memory.pipe(Layer.provide(AccessMemoryRef.seeded())))),
  Layer.provide(
    ConfigProvider.layer(
      ConfigProvider.fromUnknown({
        AUTH_OPERATOR_EMAILS: `${listedEmail},${unverifiedEmail}`
      })
    )
  )
)

/** The founding of an organization under `organizationId`, its first admin an account of its own, not the operator's. */
const foundingOf = (organizationId: string) =>
  FoundOrganization.Command.make({
    organizationId: OrganizationId.make(organizationId),
    name: `Organization ${organizationId}`,
    memberId: MemberId.make(`founder-${organizationId}`),
    userId: UserId.make(`u-founder-${organizationId}`)
  })

describe("the model's Worker at the access model's admin address", () => {
  layer(
    modelsOn({
      platform: Domain.InMemory,
      sessions: OperatorNamed,
      catalogStores: CatalogTwins,
      accessStores: AccessModelStoresMemory,
      knowledgeStores: KnowledgeModelStoresMemory,
      receipts: processReceiptKey
    })
  )("behind its own operator check", (it) => {
    it.effect(
      "records one founding for the verified operator and refuses unlisted, unverified, impersonating and signed-out callers",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HostedModels | Scope.Scope> {
        const client = yield* binding
        const admin = yield* AccessAdminApi.clientHttp(at(accessAdminPath)).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )
        const byMember = yield* admin
          .FoundOrganization(foundingOf("org_by_member"), as(hal))
          .pipe(Effect.flip, Effect.orDie)
        const byNobody = yield* admin.FoundOrganization(foundingOf("org_by_nobody")).pipe(Effect.flip, Effect.orDie)
        const byUnverified = yield* admin
          .FoundOrganization(foundingOf("org_by_unverified"), asUnverified)
          .pipe(Effect.flip, Effect.orDie)
        const byImpersonating = yield* admin
          .FoundOrganization(foundingOf("org_by_impersonating"), asImpersonating)
          .pipe(Effect.flip, Effect.orDie)
        expect(byMember).toBeInstanceOf(NotAnOperator)
        expect(byUnverified).toBeInstanceOf(NotAnOperator)
        expect(byImpersonating).toBeInstanceOf(NotAnOperator)
        expect(byNobody).toBeInstanceOf(NotSignedIn)
        const founding = foundingOf("org_by_operator")
        const headers = { ...asOperator, commandId: "founding-test-replay" }
        const founded = yield* admin.FoundOrganization(founding, headers).pipe(Effect.orDie)
        const resent = yield* admin.FoundOrganization(founding, headers).pipe(Effect.orDie)
        expect(resent.commits).toEqual(founded.commits)
        const models = yield* HostedModels
        const server = yield* AccessServerApi.clientInProcess.pipe(Effect.provideContext(models.access))
        const records = yield* Effect.forEach(
          ["org_by_operator", "org_by_member", "org_by_unverified", "org_by_impersonating", "org_by_nobody"],
          (organization) =>
            server.OrganizationRecord.get(OrganizationId.make(organization), { atLeast: founded.commits }),
          { concurrency: 1 }
        ).pipe(Effect.orDie)
        expect(
          A.map(records, (record) => O.fromNullOr(record).pipe(O.exists(OrganizationState.guards.Founded)))
        ).toEqual([true, false, false, false, false])
      }, Effect.scoped)
    )
  })
})
