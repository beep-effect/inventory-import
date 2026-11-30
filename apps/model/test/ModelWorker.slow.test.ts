/** HTTP requests through the model Worker with a real site-issued session cookie. */
import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as HttpClient from "effect/http/HttpClient"
import type * as RpcMiddleware from "effect/rpc/RpcMiddleware"

import type * as Domain from "@alchemy.run/domain"
import type { MemoryDB } from "better-auth/adapters/memory"

import { signInSentence } from "@inventory/access-domain/Session/Session.rules"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { ImportNotFound } from "@inventory/catalog-domain/Import/Import.rejection"
import { NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { Session } from "@inventory/usage-domain/Actor/Session.middleware"
import type { AllowanceToday } from "@inventory/usage-domain/Allowance/AllowanceToday.view"
import type { DayUsedUp } from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import { NotPermitted } from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import { UsageServerApi } from "@inventory/usage-domain/Usage.api"
import { UsageMemberApi } from "@inventory/usage-domain/UsageMember.api"

import { memberPathOf, serverPathOf } from "../src/HostedModel.schema.ts"
import { ana, as, at, membershipOf, saidPerCall, signedInWorker, stageRequest } from "./support/binding.ts"
import { SignUp, authStore, signedInMember, siteSecret, withWorkerSettings } from "./support/signIn.ts"

/** What the usage model's member Api's read can fail with: its refusals, its session's, and the transport's. */
type AllowanceReadError = Domain.Api.ReadError<(typeof AllowanceToday)["definition"]>

/** What a call taken and read through the two Apis can fail with. */
type UsageCallError = Domain.ConsistencyTimeout | AllowanceReadError | DayUsedUp | NotPermitted

/** What a call was refused with, or what it answered, as a value a test compares. */
const answerOf = <A, E, R>(call: Effect.Effect<A, E, R>): Effect.Effect<E | { readonly accepted: A }, never, R> =>
  Effect.match(call, { onFailure: (refusal) => refusal, onSuccess: (answer) => ({ accepted: answer }) })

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

const workerFor = ({
  store,
  member,
  userId
}: {
  readonly store: MemoryDB
  readonly member: SignUp
  readonly userId: string
}) =>
  signedInWorker({
    store,
    memberships: [
      membershipOf({ member, userId, name: `Member ${member.memberId}`, organizationName: "Example Works (test)" })
    ]
  })

const usageMember = memberPathOf("usage")
const usageServer = serverPathOf("usage")

describe("the model's Worker", () => {
  describe("as the Worker puts itself together, on the one session lookup", () => {
    it.effect(
      "acts as the member whose cookie the call carries: the call is taken, and the member reads the count",
      Effect.fnUntraced(
        function* (): Effect.fn.Return<void, UsageCallError, RpcMiddleware.ForClient<Session> | Scope.Scope> {
          const store = authStore()
          const signedIn = yield* signedInMember({ store, member: dana, secureCookies: false })
          const client = yield* workerFor({ store, member: dana, userId: signedIn.userId })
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
          const signedIn = yield* signedInMember({ store, member: dana, secureCookies: false })
          const client = yield* workerFor({ store, member: dana, userId: signedIn.userId })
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
          const signedIn = yield* signedInMember({ store, member: vic, secureCookies: false })
          const client = yield* workerFor({ store, member: vic, userId: signedIn.userId })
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

    it.effect(
      "refuses a Catalog write from a page opened for another member",
      Effect.fnUntraced(
        function* (): Effect.fn.Return<void, S.SchemaError, RpcMiddleware.ForClient<Session> | Scope.Scope> {
          const store = authStore()
          const signedIn = yield* signedInMember({ store, member: dana, secureCookies: false })
          const client = yield* workerFor({ store, member: dana, userId: signedIn.userId })
          const server = yield* CatalogServerApi.clientHttp(at(serverPathOf("catalog"))).pipe(
            Effect.provideService(HttpClient.HttpClient, client)
          )
          const member = yield* CatalogMemberApi.clientHttp(at(memberPathOf("catalog"))).pipe(
            Effect.provideService(HttpClient.HttpClient, client)
          )
          const input = yield* stageRequest(ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62"))
          const cookie = signedIn.cookie
          const refused = yield* server
            .StageImport(input, {
              headers: { cookie, "x-page-member": `${vic.memberId}/${vic.organizationId}` }
            })
            .pipe(answerOf)
          expect(refused).toEqual(
            NotSignedIn.make({
              reason: "This page was opened for somebody else than is signed in now. Load the page again.",
              cause: "another member"
            })
          )
          const read = yield* member.ImportStatus.get(input.importId, {
            headers: { cookie, "x-page-member": `${dana.memberId}/${dana.organizationId}` },
            atLeast: []
          }).pipe(answerOf)
          expect(read).toBeInstanceOf(ImportNotFound)
        },
        saidPerCall,
        Effect.scoped,
        withWorkerSettings(O.some(siteSecret))
      )
    )
  })
})
