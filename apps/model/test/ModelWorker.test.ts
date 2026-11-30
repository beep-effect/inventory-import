/**
 * The model Worker's wiring with no deploy: the usage model hosted on the memory host behind the Worker's own `fetch`,
 * and its two Apis called over HTTP through that `fetch`, as the site's Worker will call them over the service
 * binding. What it holds: `TakeCall` is taken at the server prefix only, a member's read answers at the member prefix,
 * a path that names neither is a 404 (each behind a test session, on the usage model as the Worker hosts it); the
 * Worker's own composition (`workerOn`, which the Worker runs on Durable Objects and this test on `Domain.InMemory`),
 * on the Worker's own session lookup (`sessionsOver`) over its own Better Auth, acts as the member whose cookie the
 * site's Worker forwards, role included (a viewer's check is refused `NotPermitted`), and lets nobody else in; and the
 * Worker's address props keep it off `workers.dev` and off the site's port. What it does not hold: the Durable Objects
 * host, the D1 database (the sign-in store and the member directory are in memory here), the bindings the stack hands
 * the Worker and `alchemy dev`, all of which the harness test beside the stack test holds (`apps/inventory/test/stack`;
 * Benjamin, 2026-11-26, "Beside the stack test"), and the site's Worker forwarding the cookie, which is not built yet.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import type * as RpcMiddleware from "effect/rpc/RpcMiddleware"

import { Memory } from "@alchemy.run/better-auth/Memory"
import * as Domain from "@alchemy.run/domain"
import type { HttpEffect } from "alchemy/Http"
import type { MemoryDB } from "better-auth/adapters/memory"

import type { MemoryMembership } from "@inventory/access-domain/Access.memory"
import { accessMemory } from "@inventory/access-domain/Access.memory"
import { signInSentence } from "@inventory/access-domain/Session/Session.rules"
import { notMatched } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { ImportNotFound } from "@inventory/catalog-domain/Import/Import.rejection"
import type { ImportStatus } from "@inventory/catalog-domain/Import/ImportStatus.view"
import * as StageImport from "@inventory/catalog-domain/Import/commands/StageImport.command"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { Session } from "@inventory/usage-domain/Actor/Session.middleware"
import { SessionSaidPerCall } from "@inventory/usage-domain/Actor/Session.middleware"
import type { AllowanceToday } from "@inventory/usage-domain/Allowance/AllowanceToday.view"
import type { DayUsedUp } from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import { NotPermitted } from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import { UsageServerApi } from "@inventory/usage-domain/Usage.api"
import { UsageMemberApi } from "@inventory/usage-domain/UsageMember.api"

import { address } from "../src/Address.data.ts"
import { HostedModel, memberPathOf, serverPathOf } from "../src/HostedModel.schema.ts"
import type { HostedModels } from "../src/Models.host.ts"
import { modelsOn, modelsWorker, workerOn } from "../src/Models.host.ts"
import { sessionsOver } from "../src/SignIn.layer.ts"
import { CatalogTwins, PeopleStillIn, ana, as, hal, saidPerCall, throughBinding } from "./support/binding.ts"
import { authStore, signedInMember, siteSecret, withWorkerSettings } from "./support/signIn.ts"

/** What the usage model's member Api's read can fail with: its refusals, its session's, and the transport's. */
type AllowanceReadError = Domain.Api.ReadError<(typeof AllowanceToday)["definition"]>

/** What a call taken and read through the two Apis can fail with. */
type UsageCallError = Domain.ConsistencyTimeout | AllowanceReadError | DayUsedUp | NotPermitted

/** The address the binding is reached at: a Worker's binding takes any host, and the path chooses the Api. */
const at = (path: string) => `http://model${path}`

/** The usage model's two addresses on the Worker. */
const usageMember = memberPathOf("usage")
const usageServer = serverPathOf("usage")

/** The catalog's two addresses on the Worker. */
const catalogMember = memberPathOf("catalog")
const catalogServer = serverPathOf("catalog")

/** What the catalog's member Api's read of an import's status can fail with. */
type ImportStatusReadError = Domain.Api.ReadError<(typeof ImportStatus)["definition"]>

/** An import of Ana's organization, staged through the server address. */
const anasImport = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")

/** An import sent to the wrong address, so never staged. The tests share one model, so it has an id of its own. */
const misroutedImport = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61")

/**
 * Paths that name no hosted model's Api: none of the Worker's, usage's addresses before host-14, a name the Worker
 * does not host, and usage with no Api or another after it.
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
  "/usage",
  "/usage/members",
  "/usage/servers/x",
  "/catalog",
  "/catalog/members",
  "/catalog/servers/x"
] as const

/** A Worker's `fetch`, and a client whose requests it answers, for the life of the test. */
const bindingTo = Effect.fnUntraced(function* <E, R>(
  worker: Effect.Effect<{ readonly fetch: HttpEffect }, E, R>
): Effect.fn.Return<HttpClient.HttpClient, E, R | Scope.Scope> {
  const { fetch } = yield* worker
  const scope = yield* Effect.scope
  return throughBinding({ fetch, scope })
})

/** The usage model's `fetch` on the platform and session of the test's layer. */
const binding = bindingTo(modelsWorker)

/** What a call was refused with, or what it answered, as a value a test compares. */
const answerOf = <A, E, R>(call: Effect.Effect<A, E, R>): Effect.Effect<E | { readonly accepted: A }, never, R> =>
  Effect.match(call, { onFailure: (refusal) => refusal, onSuccess: (answer) => ({ accepted: answer }) })

/** A member who signs in on the site's construction, and is a member of an organization there and in the directory. */
const dana = {
  email: "dana@example.test",
  memberId: "mem_dana",
  organizationId: "org_prairie",
  role: "editor"
} as const

/** A viewer of the same organization. */
const vic = {
  email: "vic@example.test",
  memberId: "mem_vic",
  organizationId: "org_prairie",
  role: "viewer"
} as const

/** A member as the directory holds them, signed in as the account `userId`. */
const membershipOf: {
  (userId: string): (member: typeof dana | typeof vic) => MemoryMembership.Encoded
  (member: typeof dana | typeof vic, userId: string): MemoryMembership.Encoded
} = dual(2, (member: typeof dana | typeof vic, userId: string): MemoryMembership.Encoded => ({
  member: Member.make({
    id: MemberId.make(member.memberId),
    name: `Member ${member.memberId}`,
    role: member.role,
    organizationId: OrganizationId.make(member.organizationId),
    organizationName: "Example Works (test)"
  }),
  userId: O.some(UserId.make(userId)),
  joinedAt: O.none(),
  removed: false
}))

/**
 * The Worker's own composition on the memory host, on the Worker's own session lookup (`sessionsOver`) over the
 * model's Better Auth on `store` and a member directory that holds `memberships`.
 */
const signedInWorker = ({
  store,
  memberships
}: {
  readonly store: MemoryDB
  readonly memberships: ReadonlyArray<MemoryMembership.Encoded>
}) =>
  bindingTo(
    workerOn({
      platform: Domain.InMemory,
      sessions: sessionsOver({
        auth: Memory(store),
        directory: accessMemory({ memberships: [...memberships] }),
        secureCookies: false
      }),
      catalogStores: CatalogTwins,
      telemetry: Layer.empty
    })
  )

/** The commands an Api serves, by tag. */
type Serving = { readonly commands: ReadonlyArray<{ readonly tag: string }> }

/**
 * Each hosted model's two Apis as declared: one entry for each name of `HostedModel`, so a model that joins the list
 * fails the type-check here until its Apis are named.
 */
const declared: { readonly [model in HostedModel]: { readonly member: Serving; readonly server: Serving } } = {
  usage: { member: UsageMemberApi, server: UsageServerApi },
  catalog: { member: CatalogMemberApi, server: CatalogServerApi }
}

describe("the Apis at each hosted model's two addresses", () => {
  it("a model's member Api lists none of the commands its server Api serves", () => {
    const tags = (api: Serving) => A.map(api.commands, (command) => command.tag)
    const shared = A.map(HostedModel.literals, (model) => [
      model,
      A.intersection(tags(declared[model].member), tags(declared[model].server))
    ])
    expect(shared).toEqual(A.map(HostedModel.literals, (model) => [model, []]))
    // Said by name for usage: the server's one command is not a member's.
    expect(tags(declared.usage.server)).toEqual(["TakeCall"])
    // And for the catalog: what the server sends after reading what is stored, none of it a member's.
    expect(tags(declared.catalog.server)).toEqual([
      "StageImport",
      "ConfirmImport",
      "MarkItemsWritten",
      "TakeBackImport",
      "MarkItemsTakenBack",
      "RemoveImport",
      "RecordSuggestion"
    ])
  })
})

describe("the model's Worker", () => {
  layer(
    Layer.merge(
      SessionSaidPerCall,
      modelsOn({ platform: Domain.InMemory, sessions: PeopleStillIn, catalogStores: CatalogTwins })
    )
  )("behind a session", (it) => {
    it.effect(
      "takes TakeCall at usage's server address, and a member reads the count at its member address",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        UsageCallError,
        RpcMiddleware.ForClient<Session> | HostedModels | Scope.Scope
      > {
        const client = yield* binding
        const server = yield* UsageServerApi.clientHttp(at(usageServer)).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )
        const member = yield* UsageMemberApi.clientHttp(at(`${usageMember}/${ana.memberId}`)).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )
        const taken = yield* server.TakeCall({ organizationId: ana.organizationId, purpose: "view" }, as(ana))
        const read = yield* member.AllowanceToday.get(ana.organizationId, { ...as(ana), atLeast: [taken] })
        expect(read).toMatchObject({ taken: 1 })
      }, Effect.scoped)
    )

    it.effect(
      "takes nothing when TakeCall is sent to usage's member address, whose Api serves no command",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Domain.ConsistencyTimeout | AllowanceReadError,
        RpcMiddleware.ForClient<Session> | HostedModels | Scope.Scope
      > {
        expect(UsageMemberApi.commands).toEqual([])
        const client = yield* binding
        const misrouted = yield* UsageServerApi.clientHttp(at(usageMember)).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )
        const sent = yield* misrouted
          .TakeCall({ organizationId: hal.organizationId, purpose: "view" }, as(hal))
          .pipe(Effect.exit)
        assertTrue(sent.pipe(Exit.isFailure))
        const member = yield* UsageMemberApi.clientHttp(at(`${usageMember}/${hal.memberId}`)).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )
        const read = yield* member.AllowanceToday.get(hal.organizationId, { ...as(hal), atLeast: [] })
        expect(read).toBeNull()
      }, Effect.scoped)
    )

    it.effect(
      "stages an import at the catalog's server address, and a member reads its status at the catalog's member address",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Domain.ConsistencyTimeout | ImportStatusReadError | StageImport.AlreadyStaged | S.SchemaError,
        RpcMiddleware.ForClient<Session> | HostedModels | Scope.Scope
      > {
        const client = yield* binding
        const server = yield* CatalogServerApi.clientHttp(at(catalogServer)).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )
        const member = yield* CatalogMemberApi.clientHttp(at(catalogMember)).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )
        const columns = yield* S.encodeEffect(ColumnsText)(
          fieldColumnsOf(A.map(fields, (field) => notMatched({ field })))
        )
        const staged = yield* server.StageImport(
          { importId: anasImport, fileName: "items.csv", rows: 3, columns },
          as(ana)
        )
        const read = yield* member.ImportStatus.get(anasImport, { ...as(ana), atLeast: [staged] })
        expect(read).toMatchObject({ status: "Open", organizationId: ana.organizationId, rows: 3, changes: 0 })
        // A member of another organization reads it as not there, as an import never staged reads.
        const elsewhere = yield* member.ImportStatus.get(anasImport, { ...as(hal), atLeast: [staged] }).pipe(answerOf)
        expect(elsewhere).toBeInstanceOf(ImportNotFound)
      }, Effect.scoped)
    )

    it.effect(
      "stages nothing when StageImport is sent to the catalog's member address, whose Api does not serve it",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        S.SchemaError,
        RpcMiddleware.ForClient<Session> | HostedModels | Scope.Scope
      > {
        const client = yield* binding
        const misrouted = yield* CatalogServerApi.clientHttp(at(catalogMember)).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )
        const columns = yield* S.encodeEffect(ColumnsText)(
          fieldColumnsOf(A.map(fields, (field) => notMatched({ field })))
        )
        const sent = yield* misrouted
          .StageImport({ importId: misroutedImport, fileName: "items.csv", rows: 3, columns }, as(ana))
          .pipe(Effect.exit)
        assertTrue(sent.pipe(Exit.isFailure))
        const member = yield* CatalogMemberApi.clientHttp(at(catalogMember)).pipe(
          Effect.provideService(HttpClient.HttpClient, client)
        )
        const read = yield* member.ImportStatus.get(misroutedImport, { ...as(ana), atLeast: [] }).pipe(answerOf)
        expect(read).toBeInstanceOf(ImportNotFound)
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

  describe("as the Worker puts itself together, on the one session lookup", () => {
    it.effect(
      "acts as the member whose cookie the call carries: the call is taken, and the member reads the count",
      Effect.fnUntraced(
        function* (): Effect.fn.Return<void, UsageCallError, RpcMiddleware.ForClient<Session> | Scope.Scope> {
          const store = authStore()
          const signedIn = yield* signedInMember(store, dana)
          const client = yield* signedInWorker({ store, memberships: [membershipOf(dana, signedIn.userId)] })
          const withCookie = { headers: { cookie: signedIn.cookie } }
          const server = yield* UsageServerApi.clientHttp(at(usageServer)).pipe(
            Effect.provideService(HttpClient.HttpClient, client)
          )
          const member = yield* UsageMemberApi.clientHttp(at(`${usageMember}/${dana.memberId}`)).pipe(
            Effect.provideService(HttpClient.HttpClient, client)
          )
          const taken = yield* server.TakeCall({ organizationId: dana.organizationId, purpose: "view" }, withCookie)
          const read = yield* member.AllowanceToday.get(dana.organizationId, { ...withCookie, atLeast: [taken] })
          expect(read).toMatchObject({ taken: 1 })
        },
        saidPerCall,
        Effect.scoped,
        withWorkerSettings(O.some(siteSecret))
      )
    )

    it.effect(
      "refuses every call with no session NotSignedIn, with the sentence to sign in, and takes nothing",
      Effect.fnUntraced(
        function* (): Effect.fn.Return<
          void,
          Domain.ConsistencyTimeout | AllowanceReadError,
          RpcMiddleware.ForClient<Session> | Scope.Scope
        > {
          const store = authStore()
          const signedIn = yield* signedInMember(store, dana)
          const client = yield* signedInWorker({ store, memberships: [membershipOf(dana, signedIn.userId)] })
          const server = yield* UsageServerApi.clientHttp(at(usageServer)).pipe(
            Effect.provideService(HttpClient.HttpClient, client)
          )
          const member = yield* UsageMemberApi.clientHttp(at(`${usageMember}/${dana.memberId}`)).pipe(
            Effect.provideService(HttpClient.HttpClient, client)
          )
          // The test session's header names Dana, and the Worker's own session reads no header for who acts.
          const take = yield* server
            .TakeCall({ organizationId: dana.organizationId, purpose: "view" }, as(ana))
            .pipe(answerOf)
          expect(take).toBeInstanceOf(NotSignedIn)
          expect(take).toMatchObject({ reason: signInSentence })
          const read = yield* member.AllowanceToday.get(dana.organizationId, {
            headers: { cookie: signedIn.cookie },
            atLeast: []
          })
          expect(read).toBeNull()
        },
        saidPerCall,
        Effect.scoped,
        withWorkerSettings(O.some(siteSecret))
      )
    )

    it.effect(
      "acts as the viewer whose cookie the call carries: the assistant's call is taken, a check's is refused NotPermitted",
      Effect.fnUntraced(
        function* (): Effect.fn.Return<void, UsageCallError, RpcMiddleware.ForClient<Session> | Scope.Scope> {
          const store = authStore()
          const signedIn = yield* signedInMember(store, vic)
          const client = yield* signedInWorker({ store, memberships: [membershipOf(vic, signedIn.userId)] })
          const withCookie = { headers: { cookie: signedIn.cookie } }
          const server = yield* UsageServerApi.clientHttp(at(usageServer)).pipe(
            Effect.provideService(HttpClient.HttpClient, client)
          )
          const member = yield* UsageMemberApi.clientHttp(at(`${usageMember}/${vic.memberId}`)).pipe(
            Effect.provideService(HttpClient.HttpClient, client)
          )
          const check = yield* server
            .TakeCall({ organizationId: vic.organizationId, purpose: "check" }, withCookie)
            .pipe(answerOf)
          expect(check).toEqual(NotPermitted.make({ required: "editor" }))
          const taken = yield* server.TakeCall({ organizationId: vic.organizationId, purpose: "view" }, withCookie)
          // Only the assistant's call is counted: the refused check took nothing.
          const read = yield* member.AllowanceToday.get(vic.organizationId, { ...withCookie, atLeast: [taken] })
          expect(read).toMatchObject({ taken: 1 })
        },
        saidPerCall,
        Effect.scoped,
        withWorkerSettings(O.some(siteSecret))
      )
    )

    it("has no public address, and under alchemy dev a port other than the site's", () => {
      expect(address.workersDev).toBe(false)
      expect(address).not.toHaveProperty("domain")
      expect(address).not.toHaveProperty("routes")
      // Alchemy's default port, which the site's Worker keeps (docs/commands.md, `bun run dev:alchemy`).
      expect(address.dev.port).not.toBe(1337)
    })
  })
})
