import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as HttpClient from "effect/http/HttpClient"
import type * as RpcMiddleware from "effect/rpc/RpcMiddleware"

import type * as Domain from "@alchemy.run/domain"
import type { CommandIdReused } from "@alchemy.run/domain/Command"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { ImportNotFound } from "@inventory/catalog-domain/Import/Import.rejection"
import * as MatchColumn from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
/** HTTP requests through the model Worker with a real site-issued session cookie. */
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { HostedModel } from "@inventory/model-app/HostedModel"
import type { Session } from "@inventory/usage-domain/Actor/Session.middleware"
import type { AllowanceToday } from "@inventory/usage-domain/Allowance/AllowanceToday.view"
import type { DayUsedUp } from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import { NotPermitted, Command as TakeCall } from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import { UsageServerApi } from "@inventory/usage-domain/Usage.api"
import { UsageMemberApi } from "@inventory/usage-domain/UsageMember.api"

import { ana, as, at, stageRequest, workerForMember } from "./support/binding.ts"
import type { SiteAuthError } from "./support/signIn.ts"
import { SignUp, siteSecret, withWorkerSettings } from "./support/signIn.ts"
import { saidPerCall } from "./support/throughBinding.ts"

/** What the usage model's member Api's read can fail with: its refusals, its session's, and the transport's. */
type AllowanceReadError = Domain.Api.ReadError<(typeof AllowanceToday)["definition"]>

/** What a call taken and read through the two Apis can fail with. */
type UsageCallError = SiteAuthError | Domain.ConsistencyTimeout | AllowanceReadError | DayUsedUp | NotPermitted

const dana = SignUp.make({
  email: "dana@example.test",
  memberId: MemberId.make("mem_dana"),
  organizationId: OrganizationId.make("org_prairie"),
  role: "editor"
})

const vic = SignUp.make({
  email: "vic@example.test",
  memberId: MemberId.make("mem_vic"),
  organizationId: OrganizationId.make("org_prairie"),
  role: "viewer"
})

const usageMember = HostedModel.memberPath("usage")
const usageServer = HostedModel.serverPath("usage")

describe("the model's Worker", () => {
  describe("as the Worker puts itself together, on the one session lookup", () => {
    it.effect(
      "acts as the member whose cookie the call carries: the call is taken, and the member reads the count",
      Effect.fnUntraced(
        function* (): Effect.fn.Return<
          void,
          UsageCallError | CommandIdReused,
          RpcMiddleware.ForClient<Session> | Scope.Scope
        > {
          const { client, headers } = yield* workerForMember({
            member: dana,
            name: `Member ${dana.memberId}`,
            organizationName: "Example Works (test)"
          })
          const withCookie = { headers }
          const server = yield* UsageServerApi.clientHttp(at(usageServer)).pipe(
            Effect.provideService(HttpClient.HttpClient, client)
          )
          const member = yield* UsageMemberApi.clientHttp(at(`${usageMember}/${dana.memberId}`)).pipe(
            Effect.provideService(HttpClient.HttpClient, client)
          )
          const taken = yield* server.TakeCall(
            TakeCall.make({ organizationId: dana.organizationId, purpose: "View" }),
            withCookie
          )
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
          SiteAuthError | Domain.ConsistencyTimeout | AllowanceReadError,
          RpcMiddleware.ForClient<Session> | Scope.Scope
        > {
          const { client, headers } = yield* workerForMember({
            member: dana,
            name: `Member ${dana.memberId}`,
            organizationName: "Example Works (test)"
          })
          const server = yield* UsageServerApi.clientHttp(at(usageServer)).pipe(
            Effect.provideService(HttpClient.HttpClient, client)
          )
          const member = yield* UsageMemberApi.clientHttp(at(`${usageMember}/${dana.memberId}`)).pipe(
            Effect.provideService(HttpClient.HttpClient, client)
          )
          // The test session's header names Dana, and the Worker's own session reads no header for who acts.
          const take = yield* server
            .TakeCall(TakeCall.make({ organizationId: dana.organizationId, purpose: "View" }), as(ana))
            .pipe(Effect.result)
          assertTrue(Result.isFailure(take))
          expect(take.failure).toBeInstanceOf(NotSignedIn)
          expect(take.failure).toMatchObject({ detail: AccessReason.cases.SignIn.make({}) })
          const read = yield* member.AllowanceToday.get(dana.organizationId, {
            headers,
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
      "acts as the viewer whose cookie the call carries: the assistant's call is taken, the suggestions' call is refused NotPermitted",
      Effect.fnUntraced(
        function* (): Effect.fn.Return<
          void,
          UsageCallError | CommandIdReused,
          RpcMiddleware.ForClient<Session> | Scope.Scope
        > {
          const { client, headers } = yield* workerForMember({
            member: vic,
            name: `Member ${vic.memberId}`,
            organizationName: "Example Works (test)"
          })
          const withCookie = { headers }
          const server = yield* UsageServerApi.clientHttp(at(usageServer)).pipe(
            Effect.provideService(HttpClient.HttpClient, client)
          )
          const member = yield* UsageMemberApi.clientHttp(at(`${usageMember}/${vic.memberId}`)).pipe(
            Effect.provideService(HttpClient.HttpClient, client)
          )
          const suggest = yield* server
            .TakeCall(TakeCall.make({ organizationId: vic.organizationId, purpose: "Suggest" }), withCookie)
            .pipe(Effect.result)
          assertFailure(suggest, NotPermitted.make({ required: "editor" }))
          const taken = yield* server.TakeCall(
            TakeCall.make({ organizationId: vic.organizationId, purpose: "View" }),
            withCookie
          )
          // Only the assistant's call is counted: the refused suggestions' call took nothing.
          const read = yield* member.AllowanceToday.get(vic.organizationId, { ...withCookie, atLeast: [taken] })
          expect(read).toMatchObject({ taken: 1 })
        },
        saidPerCall,
        Effect.scoped,
        withWorkerSettings(O.some(siteSecret))
      )
    )

    it.effect(
      "refuses a Catalog write from a page opened for another member",
      Effect.fnUntraced(
        function* (): Effect.fn.Return<
          void,
          SiteAuthError | S.SchemaError,
          RpcMiddleware.ForClient<Session> | Scope.Scope
        > {
          const { client, headers } = yield* workerForMember({
            member: dana,
            name: `Member ${dana.memberId}`,
            organizationName: "Example Works (test)"
          })
          const server = yield* CatalogServerApi.clientHttp(at(HostedModel.serverPath("catalog"))).pipe(
            Effect.provideService(HttpClient.HttpClient, client)
          )
          const member = yield* CatalogMemberApi.clientHttp(at(HostedModel.memberPath("catalog"))).pipe(
            Effect.provideService(HttpClient.HttpClient, client)
          )
          const input = yield* stageRequest(ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62"))
          const { cookie } = headers
          const refused = yield* server
            .StageImport(input, {
              headers: { cookie, "x-page-member": `${vic.memberId}/${vic.organizationId}` }
            })
            .pipe(Effect.result)
          const anotherMember = NotSignedIn.make({
            detail: AccessReason.cases.AnotherMember.make({}),
            cause: "AnotherMember"
          })
          assertFailure(refused, anotherMember)
          // A choice from a shared draft takes this path. Its page names the member the draft was made for.
          const { columns, importId } = input
          const choice = yield* member
            .MatchColumn(MatchColumn.Command.make({ importId, columns, saw: 0, opening: 0 }), {
              headers: { cookie, "x-page-member": `${vic.memberId}/${vic.organizationId}` }
            })
            .pipe(Effect.result)
          assertFailure(choice, anotherMember)
          const read = yield* member.ImportStatus.get(input.importId, {
            headers: { cookie, "x-page-member": `${dana.memberId}/${dana.organizationId}` },
            atLeast: []
          }).pipe(Effect.result)
          assertTrue(Result.isFailure(read))
          expect(read.failure).toBeInstanceOf(ImportNotFound)
        },
        saidPerCall,
        Effect.scoped,
        withWorkerSettings(O.some(siteSecret))
      )
    )
  })
})
