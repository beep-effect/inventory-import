/**
 * The forwarding route (host-04) through the app's own `fetch`, its models a recording stand-in: a call (a POST) and a live read (a WebSocket upgrade) from another site are refused
 * `CrossSiteRequest` (403) before they reach the models; the app's own are handed to the
 * member Api of the model their address names (`/api/model/usage/member`, `/api/model/catalog/member`), and to nothing
 * else; an unhosted model or obsolete address reaches nothing. A live read forwards its addressed member
 * so the model can compare the address against its own session verdict. A named operator can found with an existing
 * founder account and a UUID idempotency key. The route derives both ids from the same key on each resend. The model
 * Worker's tests exercise its own session check.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as Headers from "effect/http/Headers"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { UnknownValue } from "@beep/schema/Wire"

import { OrganizationName } from "@inventory/access-domain/Organization/values/OrganizationName.value"
import * as FoundOrganization from "@inventory/access-domain/People/commands/FoundOrganization.command"
import { CrossSiteRequest } from "@inventory/kernel/AccessError"
import { MemberId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, noVerdict } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import type { FoundingAccountsShape } from "../../src/server/FoundingAccounts.service.ts"
import { FoundingAccounts, StoredFounding } from "../../src/server/FoundingAccounts.service.ts"
import { ModelRoute } from "../../src/server/Model.route.ts"
import type { ModelsShape } from "../../src/server/Models.service.ts"
import { Models } from "../../src/server/Models.service.ts"
import { TestFetch, jsonOf, testOrigin } from "./support/app.ts"

/** One request that reached the models: the model it was handed to, its path, and the member the route read from its address. */
interface Forwarded {
  readonly model: string
  readonly path: string
  readonly addressedMember: O.Option<string>
}

/** What reached the models, in order. */
const forwarded = MutableRef.make<ReadonlyArray<Forwarded>>([])
/** The foundings sent to the access model, in order. */
const foundings = MutableRef.make<ReadonlyArray<FoundOrganization.Command>>([])
const storedReceipt = MutableRef.make<O.Option<string>>(O.none())

const recordStoredFounding = (commandId: string): Effect.Effect<void, FoundOrganization.AlreadyFounded> =>
  MutableRef.get(storedReceipt).pipe(
    O.match({
      onNone: () => Effect.sync(() => MutableRef.set(storedReceipt, O.some(commandId))).pipe(Effect.asVoid),
      onSome: (receipt) =>
        receipt === commandId ? Effect.void : Effect.fail(FoundOrganization.AlreadyFounded.make({}))
    })
  )

const loseNextFoundingAnswer = MutableRef.make(false)
const RecordingModels = Layer.sync(Models, () => {
  const assistant: ModelsShape["assistant"] = () => () =>
    Effect.die(Invariant.make({ message: "Unexpected assistant call" }))
  const usageServer: ModelsShape["usageServer"] = Effect.die(
    Invariant.make({ message: "The route never reaches the server Api." })
  )
  const member: ModelsShape["member"] = Effect.fnUntraced(function* ({
    model,
    request,
    addressedMember
  }): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never> {
    const path = O.match(HttpServerRequest.toURL(request), { onNone: () => "", onSome: (url) => url.pathname })
    MutableRef.update(forwarded, (all) => [...all, { model, path, addressedMember }])
    return yield* Effect.succeed(HttpServerResponse.empty({ status: 204 }))
  })
  const catalogServer: ModelsShape["catalogServer"] = Effect.die(
    Invariant.make({ message: "The route never reaches the catalog server Api." })
  )
  const catalogMcp: ModelsShape["catalogMcp"] = Effect.fn("RecordingModels.catalogMcp")(() =>
    Effect.die(Invariant.make({ message: "No MCP call on a member path." }))
  )
  const catalogMember: ModelsShape["catalogMember"] = Effect.die(
    Invariant.make({ message: "The route never builds a catalog client." })
  )
  const accessServer: ModelsShape["accessServer"] = Effect.die(
    Invariant.make({ message: "The route never builds an access client." })
  )
  const accessMember: ModelsShape["accessMember"] = Effect.die(
    Invariant.make({ message: "The route never builds an access client." })
  )
  const knowledgeServer: ModelsShape["knowledgeServer"] = Effect.die(
    Invariant.make({ message: "The route never builds a knowledge client." })
  )
  const knowledgeMember: ModelsShape["knowledgeMember"] = Effect.die(
    Invariant.make({ message: "The route never builds a knowledge client." })
  )
  const removeOrganization: ModelsShape["removeOrganization"] = ({ request }) =>
    Effect.succeed(HttpServerResponse.empty({ status: request.slug === "Harbor" ? 200 : 409 }))
  const found: ModelsShape["found"] = Effect.fn("RecordingModels.found")(function* ({
    command,
    commandId
  }): Effect.fn.Return<void, StorageUnavailable | FoundOrganization.AlreadyFounded> {
    MutableRef.update(foundings, (all) => [...all, command])
    if (command.organizationId === "org_prairie") yield* recordStoredFounding(commandId)
    if (MutableRef.getAndSet(loseNextFoundingAnswer, false)) {
      return yield* StorageUnavailable.make({ during: "Write" })
    }
  })
  const forgets: ModelsShape["forgets"] = false
  return Models.of({
    assistant,
    usageServer,
    catalogServer,
    catalogMember,
    catalogMcp,
    member,
    accessServer,
    accessMember,
    knowledgeServer,
    knowledgeMember,
    removeOrganization,
    found,
    forgets
  })
})

/** The header a test names the signed-in operator by: the lookup reads it as the operator list's answer. */
const operatorHeader = "x-test-operator"

/** A lookup with no member session, whose operator is the one `operatorHeader` names, if any. */
const OperatorLookup = Layer.sync(SessionLookup, () => {
  const memberNow: SessionLookupShape["memberNow"] = Effect.fn("SessionLookup.memberNow")(() => Effect.succeedNone)
  const operatorOf: SessionLookupShape["operatorOf"] = Effect.fn("SessionLookup.operatorOf")((headers) =>
    Headers.get(headers, "authorization").pipe(
      O.match({
        onNone: () => Headers.get(headers, operatorHeader).pipe(O.map(UserId.make)),
        onSome: (credential) => (credential === "Bearer operator" ? O.some(UserId.make("user_operator")) : O.none())
      }),
      Effect.succeed
    )
  )
  const verdictOf: SessionLookupShape["verdictOf"] = noVerdict
  return SessionLookup.of({ verdictOf, memberNow, operatorOf })
})

const KnownFounders = Layer.sync(FoundingAccounts, () => {
  const canFound: FoundingAccountsShape["canFound"] = (id) => Effect.succeed(id === "usr_hal")
  const storedFounding: FoundingAccountsShape["storedFounding"] = (id) => {
    if (id === "org_unknown") return Effect.succeedNone
    const empty = id === "org_empty"
    return Effect.succeedSome(
      StoredFounding.make({
        name: OrganizationName.make("Prairie Supply"),
        memberId: empty ? O.none() : O.some(MemberId.make("mem_earliest")),
        userId: empty ? O.none() : O.some(UserId.make(id === "org_bad_account" ? "usr_missing" : "usr_hal"))
      })
    )
  }
  return FoundingAccounts.of({ canFound, storedFounding })
})

const App = TestFetch.layer(
  ModelRoute.pipe(Layer.provide(Layer.mergeAll(KnownFounders, RecordingModels, OperatorLookup)))
)
const foundingKey = "0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61"
const foundingBody = (fields: { readonly founder?: string; readonly organizationId?: string }) =>
  UnknownValue.FromJson.encodeEffect({
    name: "Harbor Goods",
    founder: "usr_hal",
    idempotencyKey: foundingKey,
    ...fields
  }).pipe(Effect.orDie)

/** A request as a page of `from` sends it: `Sec-Fetch-Site` and `Origin` as a browser sets them. */
const from = (site: "Own" | "Other") =>
  site === "Own"
    ? { "sec-fetch-site": "same-origin", origin: testOrigin }
    : { "sec-fetch-site": "cross-site", origin: "https://elsewhere.example" }

const upgrade = { upgrade: "websocket", connection: "Upgrade" }

interface RouteAnswer {
  readonly status: number
  readonly body: Effect.Success<ReturnType<typeof jsonOf>>
  readonly forwarded: ReadonlyArray<Forwarded>
}

interface RouteRequest {
  // literal-case: HTTP method names.
  readonly method: "GET" | "POST"
  readonly headers: Record<string, string>
  readonly body?: string
}

const sent: {
  (options: RouteRequest): (path: string) => Effect.Effect<RouteAnswer, never, TestFetch>
  (path: string, options: RouteRequest): Effect.Effect<RouteAnswer, never, TestFetch>
} = dual(
  2,
  Effect.fn("sent")(function* (path: string, request: RouteRequest): Effect.fn.Return<RouteAnswer, never, TestFetch> {
    MutableRef.set(forwarded, [])
    MutableRef.set(foundings, [])
    const { handle } = yield* TestFetch
    const response = yield* handle(new Request(`${testOrigin}${path}`, request))
    return {
      status: response.status,
      body: response.status === 204 ? undefined : yield* jsonOf(response),
      forwarded: MutableRef.get(forwarded)
    }
  })
)

layer(App)("the route a page reaches the models by", (it) => {
  it.effect(
    "refuses a call and a live read from another site and forwards neither",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, TestFetch> {
      const call = yield* sent("/api/model/usage/member", { method: "POST", headers: from("Other") })
      const read = yield* sent("/api/model/usage/member/mem_dana", {
        method: "GET",
        headers: { ...from("Other"), ...upgrade }
      })
      // A browser too old to send Sec-Fetch-Site: its Origin decides.
      const oldBrowser = yield* sent("/api/model/usage/member/mem_dana", {
        method: "GET",
        headers: {
          origin: "https://elsewhere.example",
          ...upgrade
        }
      })
      for (const refused of [call, read, oldBrowser]) {
        expect([refused.status, refused.forwarded]).toEqual([403, []])
        const refusal = yield* CrossSiteRequest.decodeUnknownEffect(refused.body)
        expect(refusal).toEqual(CrossSiteRequest.make({}))
      }
    })
  )

  it.effect(
    "forwards the app's own call and live read to the member Api, and nowhere else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const call = yield* sent("/api/model/usage/member", { method: "POST", headers: from("Own") })
      const read = yield* sent("/api/model/usage/member/mem_dana", {
        method: "GET",
        headers: { ...from("Own"), ...upgrade }
      })
      expect([call.status, call.forwarded]).toEqual([
        204,
        [{ model: "usage", path: "/api/model/usage/member", addressedMember: O.none() }]
      ])
      expect([read.status, read.forwarded]).toEqual([
        204,
        [{ model: "usage", path: "/api/model/usage/member/mem_dana", addressedMember: O.some("mem_dana") }]
      ])
      // The server Api has no address here, and a plain GET is no call.
      const server = yield* sent("/api/model/usage/server", { method: "POST", headers: from("Own") })
      const plainGet = yield* sent("/api/model/usage/member", { method: "GET", headers: from("Own") })
      const upgradePost = yield* sent("/api/model/usage/member/mem_dana", {
        method: "POST",
        headers: { ...from("Own"), ...upgrade }
      })
      expect([server.status, server.forwarded]).toEqual([404, []])
      expect([plainGet.status, plainGet.forwarded]).toEqual([405, []])
      expect([upgradePost.status, upgradePost.forwarded]).toEqual([405, []])
    })
  )

  it.effect(
    "forwards the app's own call and live read to the catalog's member Api, refuses another site's, and never its server",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const call = yield* sent("/api/model/catalog/member", { method: "POST", headers: from("Own") })
      const read = yield* sent("/api/model/catalog/member/mem_dana", {
        method: "GET",
        headers: { ...from("Own"), ...upgrade }
      })
      expect([call.status, call.forwarded]).toEqual([
        204,
        [{ model: "catalog", path: "/api/model/catalog/member", addressedMember: O.none() }]
      ])
      expect([read.status, read.forwarded]).toEqual([
        204,
        [{ model: "catalog", path: "/api/model/catalog/member/mem_dana", addressedMember: O.some("mem_dana") }]
      ])
      const elsewhere = yield* sent("/api/model/catalog/member", { method: "POST", headers: from("Other") })
      expect([elsewhere.status, elsewhere.forwarded]).toEqual([403, []])
      // `StageImport`, `ConfirmImport` and the other server commands have no address a page reaches.
      const server = yield* sent("/api/model/catalog/server", { method: "POST", headers: from("Own") })
      expect([server.status, server.forwarded]).toEqual([404, []])
    })
  )

  it.effect(
    "answers a model it does not host, and usage's address before host-14, as not found, and forwards neither",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const unknownCall = yield* sent("/api/model/nobody/member", { method: "POST", headers: from("Own") })
      const unknownRead = yield* sent("/api/model/nobody/member/mem_dana", {
        method: "GET",
        headers: { ...from("Own"), ...upgrade }
      })
      const oldCall = yield* sent("/api/model/member", { method: "POST", headers: from("Own") })
      const oldRead = yield* sent("/api/model/member/mem_dana", {
        method: "GET",
        headers: { ...from("Own"), ...upgrade }
      })
      for (const notFound of [unknownCall, unknownRead, oldCall, oldRead]) {
        expect([notFound.status, notFound.forwarded]).toEqual([404, []])
      }
      // Judged before the name is read: another site is refused, and not told which models there are.
      const crossSite = yield* sent("/api/model/nobody/member", { method: "POST", headers: from("Other") })
      expect([crossSite.status, crossSite.forwarded]).toEqual([403, []])
    })
  )

  it.effect(
    "forwards the member from query and legacy socket addresses",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      for (const [suffix, query] of [
        ["", "?member=mem_marcus"],
        ["/mem_marcus", ""],
        ["/mem_marcus", "?member=mem_marcus"]
      ]) {
        const path = `/api/model/usage/member${suffix}`
        const answer = yield* sent(`${path}${query}`, { method: "GET", headers: { ...from("Own"), ...upgrade } })
        expect([answer.status, answer.forwarded]).toEqual([
          204,
          [{ model: "usage", path, addressedMember: O.some("mem_marcus") }]
        ])
      }
    })
  )

  it.effect(
    "refuses missing, malformed, duplicate and conflicting assertions on socket addresses",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      for (const suffix of [
        "",
        "/not.a.member",
        "?member=",
        "?member=not.a.member",
        "?member=mem_marcus&member=mem_marcus",
        "/mem_dana?member=mem_marcus",
        "/not.a.member?member=mem_marcus",
        "/mem_marcus?member=not.a.member"
      ]) {
        const read = yield* sent(`/api/model/usage/member${suffix}`, {
          method: "GET",
          headers: { ...from("Own"), ...upgrade }
        })
        expect([read.status, read.forwarded]).toEqual([404, []])
      }
    })
  )

  it.effect(
    "only an operator can send an exact, unmixed departure over a safe request",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const exact = '{"organizationId":"org_harbor","slug":"Harbor"}'
      const post = (headers: Record<string, string>) => (body: string) =>
        sent("/api/model/access/admin/departure", {
          method: "POST",
          headers: { "content-type": "application/json", ...headers },
          body
        })
      const bearer = { ...from("Other"), authorization: "Bearer operator" }
      const anonymous = yield* post({})(exact)
      expect(anonymous.status).toBe(404)
      const member = yield* post({ authorization: "Bearer member" })(exact)
      expect(member.status).toBe(404)
      const mixed = yield* post({ ...bearer, cookie: "session=browser" })(exact)
      expect(mixed.status).toBe(403)
      const forged = yield* post(bearer)('{"organizationId":"org_harbor","slug":"Harbor","by":"forged"}')
      expect(forged.status).toBe(400)
      const wrong = yield* post(bearer)('{"organizationId":"org_harbor","slug":"harbor"}')
      expect(wrong.status).toBe(409)
      const confirmed = yield* post(bearer)(exact)
      expect(confirmed.status).toBe(200)
    })
  )

  it.effect(
    "accepts a cookie-free operator bearer across origins, hides the route from others and checks cookies first",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, TestFetch> {
      const body = yield* foundingBody({})
      const post = (headers: Record<string, string>) =>
        sent("/api/model/access/admin", {
          method: "POST",
          headers: { "content-type": "application/json", ...headers },
          body
        })
      const bearer = { ...from("Other"), authorization: "Bearer operator" }
      const founded = yield* post(bearer)
      expect(founded.status).toBe(201)
      expect(MutableRef.get(foundings)).toHaveLength(1)
      const mixed = yield* post({ ...bearer, cookie: "session=browser" })
      expect([mixed.status, MutableRef.get(foundings)]).toEqual([403, []])
      const member = yield* post({ authorization: "Bearer member" })
      expect([member.status, MutableRef.get(foundings)]).toEqual([404, []])
      const anonymous = yield* post({})
      expect([anonymous.status, MutableRef.get(foundings)]).toEqual([404, []])
    })
  )

  it.effect(
    "founds for a named operator's own call under ids minted here, and for nobody else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, TestFetch> {
      const operator = { [operatorHeader]: "user_operator", "content-type": "application/json" }
      const asked = yield* foundingBody({})
      const call = yield* sent("/api/model/access/admin", {
        method: "POST",
        headers: { ...from("Own"), ...operator },
        body: asked
      })
      const [founding] = MutableRef.get(foundings)
      assertDefined(founding)
      expect(call.status).toBe(201)
      expect(call.body).toEqual({ organizationId: founding.organizationId, memberId: founding.memberId })
      expect([founding.name, founding.userId]).toEqual(["Harbor Goods", "usr_hal"])
      // A member who is no operator is told nothing: the address is not found, and nothing is founded.
      const member = yield* sent("/api/model/access/admin", { method: "POST", headers: from("Own"), body: asked })
      expect([member.status, MutableRef.get(foundings)]).toEqual([404, []])
      // Another site is refused before the session is read, an operator's included.
      const other = yield* sent("/api/model/access/admin", {
        method: "POST",
        headers: { ...from("Other"), ...operator },
        body: asked
      })
      expect([other.status, MutableRef.get(foundings)]).toEqual([403, []])
      const refusal = yield* CrossSiteRequest.decodeUnknownEffect(other.body)
      expect(refusal).toEqual(CrossSiteRequest.make({}))
      const plainGet = yield* sent("/api/model/access/admin", {
        method: "GET",
        headers: { ...from("Own"), ...operator }
      })
      expect([plainGet.status, MutableRef.get(foundings)]).toEqual([405, []])
    })
  )

  it.effect(
    "refuses a request mixing new and stored founding fields and sends nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const operator = { [operatorHeader]: "user_operator", "content-type": "application/json" }
      const body = yield* foundingBody({ organizationId: "org_prairie" })
      const call = yield* sent("/api/model/access/admin", {
        method: "POST",
        headers: { ...from("Own"), ...operator },
        body
      })
      expect([call.status, call.body, MutableRef.get(foundings)]).toEqual([
        400,
        {
          reason:
            "Send a UUID idempotency key with either the stored organization id or the new organization's name and founder's account id."
        },
        []
      ])
    })
  )

  const foundStored = Effect.fnUntraced(function* ({
    organizationId,
    idempotencyKey
  }: {
    readonly organizationId: string
    readonly idempotencyKey: string
  }): Effect.fn.Return<RouteAnswer, never, TestFetch> {
    const body = yield* UnknownValue.FromJson.encodeEffect({ organizationId, idempotencyKey }).pipe(Effect.orDie)
    return yield* sent("/api/model/access/admin", {
      method: "POST",
      headers: { ...from("Own"), [operatorHeader]: "user_operator", "content-type": "application/json" },
      body
    })
  })

  it.effect(
    "founds with the roster's ids and name, replays the same key, and refuses another key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      MutableRef.set(storedReceipt, O.none())
      const request = { organizationId: "org_prairie", idempotencyKey: foundingKey }
      const first = yield* foundStored(request)
      const [command] = MutableRef.get(foundings)
      assertDefined(command)
      expect([first.status, first.body]).toEqual([201, { organizationId: "org_prairie", memberId: "mem_earliest" }])
      expect([command.organizationId, command.memberId, command.userId, command.name]).toEqual([
        "org_prairie",
        "mem_earliest",
        "usr_hal",
        "Prairie Supply"
      ])
      const receipt = MutableRef.get(storedReceipt)
      const resent = yield* foundStored(request)
      expect([resent.status, resent.body, MutableRef.get(storedReceipt)]).toEqual([201, first.body, receipt])
      const another = yield* foundStored({ ...request, idempotencyKey: "0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62" })
      expect(another.status).toBe(409)
    })
  )

  it.effect(
    "refuses a missing organization, a missing eligible admin, and a founder whose account cannot found",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const unknown = yield* foundStored({ organizationId: "org_unknown", idempotencyKey: foundingKey })
      expect([unknown.status, unknown.body, MutableRef.get(foundings)]).toEqual([
        404,
        { reason: "Use the id of an organization stored on this stage." },
        []
      ])
      const empty = yield* foundStored({ organizationId: "org_empty", idempotencyKey: foundingKey })
      expect([empty.status, empty.body, MutableRef.get(foundings)]).toEqual([
        400,
        { reason: "Give an active admin in this organization a linked account, then resend the founding." },
        []
      ])
      const badAccount = yield* foundStored({ organizationId: "org_bad_account", idempotencyKey: foundingKey })
      expect([badAccount.status, badAccount.body, MutableRef.get(foundings)]).toEqual([
        400,
        { reason: "Restore the earliest eligible admin's account on this stage, then resend the founding." },
        []
      ])
    })
  )

  it.effect(
    "resends the same ids after a lost answer and when the operator resubmits the request",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const body = yield* foundingBody({})
      const request: RouteRequest = {
        method: "POST",
        headers: { ...from("Own"), [operatorHeader]: "user_operator", "content-type": "application/json" },
        body
      }
      MutableRef.set(loseNextFoundingAnswer, true)
      const first = yield* sent("/api/model/access/admin", request)
      const writes = MutableRef.get(foundings)
      expect(first.status).toBe(201)
      expect(writes).toHaveLength(2)
      expect(writes[1]).toEqual(writes[0])
      const resend = yield* sent("/api/model/access/admin", request)
      expect([resend.status, resend.body]).toEqual([201, first.body])
      expect(MutableRef.get(foundings)).toEqual([writes[0]])
    })
  )

  it.effect(
    "refuses an unknown founder with a 400 and sends no founding",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const body = yield* foundingBody({ founder: "usr_missing" })
      const refused = yield* sent("/api/model/access/admin", {
        method: "POST",
        headers: { ...from("Own"), [operatorHeader]: "user_operator", "content-type": "application/json" },
        body
      })
      expect([refused.status, refused.body, MutableRef.get(foundings)]).toEqual([
        400,
        { reason: "Choose a founder with an account on this stage's member roster." },
        []
      ])
    })
  )

  it.effect(
    "keeps ordinary RPC calls on the normal session boundary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      for (const suffix of ["?member=mem_dana", "/mem_dana"]) {
        const call = yield* sent(`/api/model/usage/member${suffix}`, { method: "POST", headers: from("Own") })
        expect(call.status).toBe(204)
        expect(call.forwarded[0]?.addressedMember).toEqual(O.none())
      }
    })
  )
})
